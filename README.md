# Fathomfall

Idle hra o sestupu do potopené megastruktury. Vrtáš se vrstvami,
lámeš Hradby a probouzíš Wardeny, kteří bojují i když hru zavřeš.

**Žánr:** idle / incremental mining × idle RPG s kolekcí jednotek —
inspirace *Idle Obelisk Miner* (těžba, upgrade stromy, gate boss) a
*AFK Arena* (sbírání jednotek, auto-battle, AFK odměny), ale
**bez gacha náhody**: Wardeni přicházejí v pevném pořadí.

Celý herní design a čím se to od vzorů liší → [`docs/DESIGN.md`](docs/DESIGN.md).

## Stack

Čisté HTML + CSS + JavaScript (ES moduly), **nula runtime závislostí**, žádný build step.
`index.html` jde otevřít přímo v prohlížeči. Stejná cesta, jakou používá
[Hexabox](https://github.com/hrabto1/Hexabox) — odtud se dá projekt kdykoliv
zabalit Capacitorem do `.aab` pro Google Play.

## Spuštění

```bash
# stačí statický server kvůli ES modulům (file:// je blokuje CORS politikou)
npx http-server -p 8080 -s .
# → http://localhost:8080
```

## Testy

```bash
npm test     # node:test, bez závislostí
```

Testuje se herní logika (`src/game/engine.js`) — produkce zdrojů, ceny upgradů,
lámání Hradeb, offline progres. UI se netestuje, protože logika na DOM nesahá.

## Balanc

```bash
node tools/simulate.mjs 7     # autopilot přes 7 dní herního času, vypíše křivku
```

Po každé změně čísel v `src/game/balance.js` to má smysl pustit — simulace odhalí,
jestli se progrese někde nezastavila nebo jestli hře nedojde obsah. Konkrétní nálezy
a co z nich plyne jsou v [`docs/DESIGN.md`](docs/DESIGN.md).

## Struktura

```
index.html            # celé UI, jen kostra — obsah plní main.js
src/
  styles.css
  main.js             # render loop + navázání na DOM (jediné místo, které zná DOM)
  game/
    balance.js        # VŠECHNA laditelná čísla + ROSTER Wardenů + názvy vrstev
    engine.js         # čisté herní funkce (produkce, nákupy, boj, offline)
    state.js          # výchozí stav, save/load do localStorage, migrace verzí
    format.js         # zkracování velkých čísel (1.24K, 8.3M, …)
test/
  engine.test.js
tools/
  simulate.mjs        # headless autopilot pro ověření balance
docs/
  DESIGN.md           # analýza žánru + vlastní designové pilíře
```

## Licence

MIT — viz [LICENSE](LICENSE).
