# Fathomfall — herní design

## 1. Odkud to vychází

Hra míchá dva osvědčené mobilní žánry:

| Vzor | Žánr | Co si bereme |
|---|---|---|
| **Idle Obelisk Miner** | idle / incremental / clicker (Simulation, Casual) | těžba suroviny v reálném čase, hluboké upgrade stromy, offline progres, periodická „gate" překážka (Obelisk), kterou prolomíš nahromaděnými staty |
| **AFK Arena** | idle RPG + gacha hero collector | sbírání jednotek, auto-battle bez zásahu hráče, AFK odměny za zavřenou hru, vrstvená progrese (level jednotky × level účtu × postup kapitolou) |

Společný jmenovatel obou: **hra hraje i když ji nehraješ**, hráč jen rozhoduje,
kam investovat nahromaděné zdroje.

## 2. Čím se Fathomfall liší

Tři vlastní pilíře — to je to, co z toho dělá vlastní hru, ne klon:

### 2.1 Deterministická Resonance místo gacha
AFK Arena (a prakticky celý žánr) získává hrdiny náhodným losem s pity systémem.
Fathomfall má **Resonanční rejstřík** — pevné pořadí Wardenů. Vždycky přesně víš,
kdo přijde další a kolik Jader na něj potřebuješ. Žádné kolo štěstí, žádné duplicity.

*Proč:* odstraní to nejhorší část žánru (frustrace z losu) a zároveň to umožní
balancovat postup, protože vývojář ví, co hráč v které fázi má.

### 2.2 Dvě rychlosti místo jedné
Idle Obelisk Miner má jednu osu: víc těžby → silnější Obelisk. Fathomfall má dvě,
které se nedají řešit stejným zdrojem:

- **Sediment** (plyne rychle) → kupuje ekonomiku: Vrták, Rig, Rafinérii.
- **Slitina** (plyne pomalu, z Rafinérie) → levely Wardenů, tedy bojovou sílu.

Hráč tak pořád řeší skutečný trade-off: ekonomika teď, nebo průraz hlubší vrstvou?

### 2.3 Hloubka je jednosměrná a kumulativní
Každá prolomená **Hradba** (`Bulwark`) trvale zvyšuje výtěžnost o +25 %.
Není tu soft-reset / prestige grind známý z incrementalů — postup se nikdy neruší.
Progres jde jen dolů, nikdy zpátky.

## 3. Základní smyčka

```
Vrták těží Sediment ──┐
                      ├─> upgrady ekonomiky  ──> rychlejší Sediment
Rafinérie dělá Slitinu┘            │
                                   v
        Slitina ──> levely Wardenů ──> Síla (dmg/s)
                                   │
                                   v
        Síla láme Hradbu vrstvy ──> Jádra + hlubší vrstva (+25 % výtěžnost)
                                   │
                      Jádra ──> Resonance ──> další Warden v rejstříku
```

## 4. Stavový model

Viz `src/game/state.js`. Shrnutí:

- `sediment`, `alloy`, `cores` — tři měny.
- `stratum` — aktuální vrstva (1..∞), `bulwarkHp` — zbývající HP hradby.
- `drill` / `rig` / `refinery` — levely ekonomických tracků.
- `wardens` — mapa `id → level` (jen odemčení Wardeni).
- `resonance.index` — ukazatel do `ROSTER`, tedy kdo je další na řadě.

Veškerá pravidla jsou čisté funkce v `src/game/engine.js` a čísla v
`src/game/balance.js`. UI (`src/main.js`) se stavu jen ptá — logika nikdy nesahá
na DOM, proto je celá testovatelná v Node bez prohlížeče.

## 5. Offline progres

Při načtení hry se spočítá `now - lastTick`, ořízne se na **12 hodin**
a aplikuje se s **50% účinností**. Důvod pro ořez i penalizaci: bez nich by se
dalo hru „farmit" přetočením systémových hodin a zároveň by nebyl důvod ji
vůbec otevírat.

## 6. Balanc — co se dá a nedá uhodnout od stolu

Čísla jsou v `src/game/balance.js` a ověřují se simulací:

```bash
node tools/simulate.mjs 7   # autopilot přes 7 dní herního času
```

Simulace odhalila dvě chyby, které z designu na papíře nebyly vidět:

### Síla musela začít růst geometricky
Původně dával level Wardena Sílu lineárně (`power × level`). Jenže cena levelu
roste geometricky, takže dosažitelný level roste jen **logaritmicky** s nasbíranou
Slitinou — a HP Hradby roste **exponenciálně** s hloubkou. Ty dvě křivky se
rozejdou: progrese se kolem vrstvy 30 zastavila a dál se hýbala o jednu vrstvu
za dva dny.

Oprava: Síla Wardena je `power × 1.5^(level-1)`. Tím se z ní stane mocninná
funkce nasbírané Slitiny, která si s exponenciálním HP poradí. Po opravě hra
za týden dojde do vrstvy ~75 místo ~34 a nikde se nezasekne.

### Resonance byla moc levná
Jádra se **kumulují** — celkový příjem do vrstvy n je zhruba `5.7 × 1.35^n`.
Resonance se přitom platí jednorázově, takže při růstu ceny 1.6 se celý rejstřík
vyčerpal během první hodiny a hře došel obsah. Růst je teď 6 a poslední Warden
vychází kolem vrstvy 50.

**Poučení pro další ladění:** jednorázová cena placená kumulativní měnou musí růst
rychleji než ta měna, jinak je zadarmo.

## 7. Co ještě není hotové (roadmap)

- [ ] Schopnosti Wardenů (teď přispívají jen plochým `power`)
- [ ] Hradby s vlastnostmi (odolnost vůči roli Wardena)
- [ ] Zvuk a haptika
- [ ] Capacitor wrapper + build `.aab` pro Google Play (viz `docs/` v repu `Hexabox` jako referenci)
- [ ] Cloudová záloha postupu (zatím jen `localStorage`)
