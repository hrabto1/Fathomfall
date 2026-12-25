import test from 'node:test';
import assert from 'node:assert/strict';

import * as G from '../src/game/engine.js';
import { createState, migrate, SAVE_VERSION } from '../src/game/state.js';
import { TUNING, TRACKS, ROSTER, DEPTH_YIELD_BONUS, stratumName } from '../src/game/balance.js';
import { short, duration } from '../src/game/format.js';

/**
 * Stav nové hry s doplněnými zdroji — zkratka pro testy nákupů.
 *
 * Částka musí pokrýt i Resonanci posledního Wardena v rejstříku. Ta roste
 * geometricky, takže se po přidání dalších Wardenů do ROSTER násobí — proto se
 * tu nedává pevné číslo, ale spočítá se z aktuálního rejstříku.
 */
function rich(overrides = {}) {
  const enough = ROSTER.reduce((sum, _, i) => sum + G.resonanceCost(i), 0) * 1000;
  return Object.assign(createState(0), { sediment: enough, alloy: enough, cores: enough }, overrides);
}

// ─── Start hry ───────────────────────────────────────────────────────────────

test('nová hra není zablokovaná — hráč má Sílu i produkci hned od začátku', () => {
  const s = createState(0);
  // Bez prvního Wardena by Síla byla 0, Hradba by nikdy nepadla, nepadla by Jádra
  // a bez Jader se nedá resonovat. Tohle hlídá, aby ten kruh zůstal rozseknutý.
  assert.ok(G.forcePerSecond(s) > 0, 'Síla musí být kladná');
  assert.ok(G.sedimentPerSecond(s) > 0, 'těžba musí běžet od začátku');
  assert.equal(s.wardens[ROSTER[0].id], 1);
  assert.equal(s.resonance.index, 1, 'ukazatel rejstříku přeskakuje už darovaného Wardena');
});

// ─── Ceny ────────────────────────────────────────────────────────────────────

test('ceny tracků rostou geometricky a vždy jsou celá čísla', () => {
  for (const id of Object.keys(TRACKS)) {
    const a = G.trackCost(id, 0);
    const b = G.trackCost(id, 1);
    assert.equal(a, Math.ceil(TRACKS[id].baseCost));
    assert.ok(b > a, `${id}: cena musí růst`);
    assert.equal(b, Math.ceil(b), `${id}: cena musí být celé číslo`);
  }
});

test('neznámý track vyhodí chybu, místo aby tiše počítal s undefined', () => {
  assert.throws(() => G.trackCost('neexistuje', 0), /Neznámý track/);
  assert.throws(() => G.buyTrack(createState(0), 'neexistuje'), /Neznámý track/);
});

// ─── Nákupy ──────────────────────────────────────────────────────────────────

test('nákup tracku strhne přesnou cenu a zvedne level', () => {
  const s = rich();
  const cost = G.trackCost('drill', s.drill);
  const before = s.sediment;

  assert.equal(G.buyTrack(s, 'drill'), true);
  assert.equal(s.drill, 2);
  assert.equal(s.sediment, before - cost);
});

test('nákup bez zdrojů selže a stav nechá netknutý', () => {
  const s = createState(0);
  s.sediment = G.trackCost('drill', s.drill) - 1;
  const snapshot = JSON.stringify(s);

  assert.equal(G.buyTrack(s, 'drill'), false);
  assert.equal(JSON.stringify(s), snapshot, 'neúspěšný nákup nesmí nic změnit');
});

// ─── Odvozené hodnoty ────────────────────────────────────────────────────────

test('Rig i hloubka se promítají do násobiče těžby', () => {
  const s = createState(0);
  assert.equal(G.yieldMultiplier(s), 1, 'na startu je násobič neutrální');

  s.rig = 2;
  assert.ok(Math.abs(G.yieldMultiplier(s) - 1.3) < 1e-9, '2 levely Rigu = +30 %');

  s.rig = 0;
  s.stratum = 3;
  const expected = 1 + 2 * DEPTH_YIELD_BONUS;
  assert.ok(Math.abs(G.yieldMultiplier(s) - expected) < 1e-9, 'dvě prolomené Hradby = +50 %');
});

test('Rafinérie vyrábí Slitinu až od prvního levelu', () => {
  const s = createState(0);
  assert.equal(G.alloyPerSecond(s), 0);
  s.refinery = 4;
  assert.ok(G.alloyPerSecond(s) > 0);
});

test('Síla je součtem přes Wardeny a ignoruje neznámá id ze starého save', () => {
  const s = createState(0);
  s.wardens = { [ROSTER[0].id]: 2, [ROSTER[1].id]: 3, smazany_warden: 99 };
  const expected = G.wardenForce(ROSTER[0], 2) + G.wardenForce(ROSTER[1], 3);
  assert.ok(Math.abs(G.forcePerSecond(s) - expected) < 1e-9);
});

test('Síla Wardena roste geometricky — jinak by se progrese nevyhnutelně zastavila', () => {
  const w = ROSTER[0];
  assert.equal(G.wardenForce(w, 1), w.power, 'level 1 dává přesně power');

  const step = G.wardenForce(w, 6) - G.wardenForce(w, 5);
  const earlierStep = G.wardenForce(w, 2) - G.wardenForce(w, 1);
  assert.ok(step > earlierStep * 2, 'přírůstek za level musí sám růst, ne být plochý');
  assert.ok(
    G.wardenForce(w, 11) / G.wardenForce(w, 1) > Math.pow(G.bulwarkMaxHp(11) / G.bulwarkMaxHp(1), 0.5),
    'růst Síly musí být srovnatelný s růstem HP Hradeb, ne o řád pomalejší',
  );
});

test('HP Hradby roste s hloubkou rychleji než lineárně', () => {
  const hp = [1, 2, 3, 4].map(G.bulwarkMaxHp);
  assert.ok(hp[1] > hp[0] && hp[2] > hp[1] && hp[3] > hp[2]);
  assert.ok(hp[3] / hp[2] > 1.5, 'růst musí zůstat geometrický, jinak hloubka přestane být brzda');
});

test('secondsToBreak vrací null, když je Síla nulová', () => {
  const s = createState(0);
  s.wardens = {};
  assert.equal(G.secondsToBreak(s), null);
  assert.equal(duration(G.secondsToBreak(s)), 'nikdy');
});

// ─── Resonance ───────────────────────────────────────────────────────────────

test('Resonance je deterministická — pořadí odpovídá rejstříku, žádná náhoda', () => {
  const s = rich();
  const unlocked = [ROSTER[0].id];

  while (G.nextWarden(s)) {
    const expected = G.nextWarden(s).id;
    assert.equal(G.resonate(s), true);
    unlocked.push(expected);
  }

  assert.deepEqual(unlocked, ROSTER.map((w) => w.id));
  assert.equal(Object.keys(s.wardens).length, ROSTER.length);
});

test('Resonance na vyčerpaném rejstříku selže a nic nestrhne', () => {
  const s = rich({ resonance: { index: ROSTER.length } });
  const before = s.cores;
  assert.equal(G.nextWarden(s), null);
  assert.equal(G.resonate(s), false);
  assert.equal(s.cores, before);
});

test('nový Warden nastupuje na level 1', () => {
  const s = rich();
  const next = G.nextWarden(s);
  G.resonate(s);
  assert.equal(s.wardens[next.id], 1);
});

test('levelWarden funguje jen na odemčeného Wardena', () => {
  const s = rich();
  assert.equal(G.levelWarden(s, 'neexistuje'), false);
  assert.equal(G.levelWarden(s, ROSTER[5].id), false, 'ještě neprobuzený Warden nejde levelovat');
  assert.equal(G.levelWarden(s, ROSTER[0].id), true);
  assert.equal(s.wardens[ROSTER[0].id], 2);
});

// ─── Plynutí času ────────────────────────────────────────────────────────────

test('advance přičte produkci úměrně uplynulému času', () => {
  const s = createState(0);
  s.wardens = {}; // boj stranou, tady jde čistě o ekonomiku
  s.refinery = 10;

  const rate = G.sedimentPerSecond(s);
  G.advance(s, 10);

  assert.ok(Math.abs(s.sediment - rate * 10) < 1e-9);
  assert.ok(Math.abs(s.stats.totalSediment - rate * 10) < 1e-9);
  assert.equal(s.stats.playtime, 10);
});

test('advance s nulovým nebo záporným dt nic nedělá', () => {
  const s = createState(0);
  const snapshot = JSON.stringify(s);
  for (const dt of [0, -5, NaN]) {
    const summary = G.advance(s, dt);
    assert.equal(summary.broken, 0);
  }
  assert.equal(JSON.stringify(s), snapshot);
});

test('prolomení Hradby dá Jádra, posune vrstvu a nasadí novou Hradbu', () => {
  const s = createState(0);
  const reward = G.bulwarkReward(1);
  const summary = G.advance(s, s.bulwarkHp / G.forcePerSecond(s));

  assert.equal(summary.broken, 1);
  assert.equal(summary.cores, reward);
  assert.equal(s.cores, reward);
  assert.equal(s.stratum, 2);
  assert.equal(s.bulwarkHp, G.bulwarkMaxHp(2));
  assert.equal(s.stats.bulwarksBroken, 1);
});

test('jeden dlouhý tick umí prolomit víc Hradeb za sebou', () => {
  const s = createState(0);
  s.wardens = { [ROSTER[7].id]: 50 }; // hodně Síly
  const summary = G.advance(s, 60);

  assert.ok(summary.broken > 1, 'při velké Síle musí padnout víc vrstev najednou');
  assert.equal(s.stratum, 1 + summary.broken);
  assert.ok(s.bulwarkHp >= 0);
});

test('přebytečné poškození se přelije do nové Hradby, nepropadne', () => {
  const s = createState(0);
  const force = G.forcePerSecond(s);
  const dt = (s.bulwarkHp + force * 2) / force; // přesně o 2 sekundy přes

  G.advance(s, dt);

  assert.equal(s.stratum, 2);
  const expectedRemaining = G.bulwarkMaxHp(2) - force * 2;
  assert.ok(Math.abs(s.bulwarkHp - expectedRemaining) < 1e-6);
});

test('HP Hradby nikdy nespadne pod nulu', () => {
  const s = createState(0);
  s.wardens = {};
  s.bulwarkHp = 5;
  s.wardens = { [ROSTER[0].id]: 1 };
  G.advance(s, 1000);
  assert.ok(s.bulwarkHp >= 0);
});

// ─── Offline ─────────────────────────────────────────────────────────────────

test('krátká pauza se ignoruje, jen se posune lastTick', () => {
  const s = createState(0);
  assert.equal(G.applyOffline(s, 30_000), null, 'pod 60 s nemá smysl nic hlásit');
  assert.equal(s.lastTick, 30_000);
  assert.equal(s.sediment, 0);
});

test('offline produkce běží s penalizací, ne na plný výkon', () => {
  const s = createState(0);
  s.wardens = {};
  const rate = G.sedimentPerSecond(s);

  const away = G.applyOffline(s, 600_000); // 10 minut
  assert.ok(away);
  assert.equal(away.elapsed, 600);
  assert.equal(away.capped_out, false);
  assert.ok(Math.abs(away.sediment - rate * 600 * TUNING.offlineEfficiency) < 1e-6);
});

test('offline je oříznutý stropem — přetočené hodiny nedají nekonečno', () => {
  const s = createState(0);
  s.wardens = {};
  const year = 365 * 24 * 3600 * 1000;

  const away = G.applyOffline(s, year);
  assert.equal(away.capped, TUNING.offlineCapSeconds);
  assert.equal(away.capped_out, true);

  const cappedMax = G.sedimentPerSecond(s) * TUNING.offlineCapSeconds * TUNING.offlineEfficiency;
  assert.ok(s.sediment <= cappedMax + 1e-6);
});

// ─── Save / migrace ──────────────────────────────────────────────────────────

test('migrate doplní chybějící klíče ze starého save', () => {
  const old = { sediment: 500, stratum: 4 };
  const s = migrate(old, 1000);

  assert.equal(s.sediment, 500);
  assert.equal(s.stratum, 4);
  assert.equal(s.version, SAVE_VERSION);
  assert.equal(s.drill, 1, 'chybějící track dostane výchozí level');
  assert.ok(s.stats, 'chybějící statistiky se doplní');
  assert.equal(s.wardens[ROSTER[0].id], 1);
});

test('migrate opraví save s časem v budoucnosti', () => {
  const s = migrate({ lastTick: 9e15 }, 1000);
  assert.equal(s.lastTick, 1000, 'budoucí lastTick by poslal offline dopočet do záporu');

  assert.equal(migrate({ lastTick: 'rozbito' }, 1000).lastTick, 1000);
  assert.equal(migrate(null, 1000).lastTick, 1000);
});

// ─── Formátování ─────────────────────────────────────────────────────────────

test('short zkracuje velká čísla a nespadne na krajních hodnotách', () => {
  assert.equal(short(0), '0');
  assert.equal(short(7), '7');
  assert.equal(short(1500), '1.50K');
  assert.equal(short(2_400_000), '2.40M');
  assert.equal(short(-1500), '-1.50K');
  assert.equal(short(Infinity), '—');
  assert.equal(short(NaN), '—');
  assert.ok(short(1e40).length < 12, 'i absurdní číslo musí zůstat krátké');
});

test('duration mluví lidsky', () => {
  assert.equal(duration(0.4), 'hned');
  assert.equal(duration(42), '42 s');
  assert.equal(duration(95), '1 m 35 s');
  assert.equal(duration(7400), '2 h 3 m');
  assert.equal(duration(null), 'nikdy');
});

test('každá vrstva má jméno, i za koncem pojmenovaného seznamu', () => {
  assert.equal(typeof stratumName(1), 'string');
  assert.match(stratumName(9999), /9999/);
});
