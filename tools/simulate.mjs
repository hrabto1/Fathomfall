/**
 * Headless simulace progrese. Pustí autopilota přes týden herního času a vypíše,
 * jak vypadá křivka.
 *
 *   node tools/simulate.mjs [dny]
 *
 * K čemu to je: balanc idle hry se nedá odhadnout od stolu. Tahle simulace
 * odhalila, že původní lineární růst Síly Wardenů (power × level) progresi kolem
 * vrstvy 30 úplně zastavil — Síla rostla logaritmicky, HP Hradeb exponenciálně.
 * Po každé změně čísel v `balance.js` to má smysl pustit znovu.
 *
 * Autopilot hraje chamtivě, ne optimálně: bere, co si zrovna může dovolit.
 * Reálný hráč bude pomalejší, takže čísla níž jsou spíš horní odhad tempa.
 */

import * as G from '../src/game/engine.js';
import { createState } from '../src/game/state.js';
import { ROSTER } from '../src/game/balance.js';
import { short, duration } from '../src/game/format.js';

const days = Number(process.argv[2] ?? 7);
const horizon = days * 24 * 3600;
const marks = [60, 300, 900, 3600, 6 * 3600, 24 * 3600, 3 * 24 * 3600, 7 * 24 * 3600]
  .filter((m) => m <= horizon);

const s = createState(0);
const DT = 1;
let t = 0;
let mark = 0;

const row = (...cells) => console.log(cells.join(' | '));
row('čas'.padEnd(9), 'vrstva', 'Sed/s   ', 'Slit/s ', 'Síla/s  ', 'Wardenů', 'vrták/rig/raf');

while (t < horizon) {
  G.advance(s, DT);
  t += DT;

  // Resonance má vždy přednost — nový Warden je největší skok v Síle.
  while (G.resonate(s));

  // Ekonomika: kupovat, dokud zbývá trojnásobek ceny, ať nezůstane hráč na nule.
  for (const id of ['drill', 'rig', 'refinery']) {
    while (G.buyTrack(s, id) && s.sediment > G.trackCost(id, s[id]) * 3);
  }

  // Slitina jde celá do levelů Wardenů.
  for (const w of ROSTER) {
    if (s.wardens[w.id] !== undefined) while (G.levelWarden(s, w.id));
  }

  if (mark < marks.length && t >= marks[mark]) {
    row(
      duration(t).padEnd(9),
      String(s.stratum).padStart(6),
      short(G.sedimentPerSecond(s)).padStart(8),
      short(G.alloyPerSecond(s)).padStart(7),
      short(G.forcePerSecond(s)).padStart(8),
      String(Object.keys(s.wardens).length).padStart(7),
      `${s.drill}/${s.rig}/${s.refinery}`,
    );
    mark++;
  }
}

console.log(
  `\nPo ${days} dnech: prolomeno ${s.stats.bulwarksBroken} hradeb, ` +
  `rejstřík ${s.resonance.index}/${ROSTER.length}.`,
);

// Dvě vlastnosti, které musí platit, jinak je balanc rozbitý.
const stalled = s.stats.bulwarksBroken < days * 3;
const burned = s.resonance.index >= ROSTER.length && days <= 1;
if (stalled) console.log('VAROVÁNÍ: progrese se zastavila — Síla nestíhá růst HP Hradeb.');
if (burned) console.log('VAROVÁNÍ: rejstřík Wardenů došel během prvního dne — hře dojde obsah.');
