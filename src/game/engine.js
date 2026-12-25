/**
 * Herní pravidla. Čisté funkce nad objektem stavu — žádný DOM, žádné časovače,
 * žádný localStorage. Všechno, co tady je, jde otestovat v Node.
 *
 * Konvence: funkce, které mění stav, ho mění na místě a vracejí `true`/`false`
 * podle toho, jestli se akce povedla (typicky: dost zdrojů, nebo ne).
 */

import {
  TUNING, TRACKS, BULWARK, DEPTH_YIELD_BONUS, RESONANCE, WARDEN_LEVEL,
  ROSTER, wardenById,
} from './balance.js';

// ─── Ceny ────────────────────────────────────────────────────────────────────

/** Cena dalšího levelu ekonomického tracku (drill | rig | refinery). */
export function trackCost(trackId, level) {
  const t = TRACKS[trackId];
  if (!t) throw new Error(`Neznámý track: ${trackId}`);
  return Math.ceil(t.baseCost * Math.pow(t.growth, level));
}

/** Cena dalšího Wardena v rejstříku, v Jádrech. */
export function resonanceCost(index) {
  return Math.ceil(RESONANCE.baseCost * Math.pow(RESONANCE.growth, index));
}

/** Cena dalšího levelu Wardena, ve Slitině. */
export function wardenLevelCost(level) {
  return Math.ceil(WARDEN_LEVEL.baseCost * Math.pow(WARDEN_LEVEL.growth, level));
}

// ─── Odvozené hodnoty ────────────────────────────────────────────────────────

/** Násobič těžby: Rig + trvalý bonus za každou prolomenou Hradbu. */
export function yieldMultiplier(state) {
  const rig = 1 + state.rig * TRACKS.rig.bonusPerLevel;
  const depth = 1 + (state.stratum - 1) * DEPTH_YIELD_BONUS;
  return rig * depth;
}

/** Sediment za sekundu. */
export function sedimentPerSecond(state) {
  return state.drill * TRACKS.drill.yieldPerLevel * yieldMultiplier(state);
}

/** Slitina za sekundu. Rafinérie taví Sediment, takže ji násobí stejný multiplier. */
export function alloyPerSecond(state) {
  return state.refinery * TRACKS.refinery.yieldPerLevel * yieldMultiplier(state);
}

/**
 * Síla jednoho Wardena na daném levelu.
 *
 * Roste geometricky, ne lineárně — viz zdůvodnění u WARDEN_LEVEL.forceGrowth
 * v balance.js. Level 1 dává přesně power, každý další level ji násobí.
 */
export function wardenForce(warden, level) {
  return warden.power * Math.pow(WARDEN_LEVEL.forceGrowth, level - 1);
}

/** Síla = dmg/s proti Hradbě. Součet přes odemčené Wardeny. */
export function forcePerSecond(state) {
  let total = 0;
  for (const [id, level] of Object.entries(state.wardens)) {
    const w = wardenById(id);
    // Neznámé id může zbýt ze save, ve kterém byl Warden, co už v ROSTER není.
    if (w) total += wardenForce(w, level);
  }
  return total;
}

/** Plné HP Hradby v dané vrstvě. */
export function bulwarkMaxHp(stratum) {
  return Math.ceil(BULWARK.baseHp * Math.pow(BULWARK.hpGrowth, stratum - 1));
}

/** Kolik Jader padne za prolomení Hradby v dané vrstvě. */
export function bulwarkReward(stratum) {
  return Math.ceil(BULWARK.baseCoreReward * Math.pow(BULWARK.coreGrowth, stratum - 1));
}

/** Další Warden v rejstříku, nebo null když je rejstřík vyčerpaný. */
export function nextWarden(state) {
  return ROSTER[state.resonance.index] ?? null;
}

/** Odhad sekund do prolomení aktuální Hradby. null = Síla je nulová, nikdy. */
export function secondsToBreak(state) {
  const force = forcePerSecond(state);
  if (force <= 0) return null;
  return state.bulwarkHp / force;
}

// ─── Akce ────────────────────────────────────────────────────────────────────

/** Ruční úder do vrtáku — dá zlomek sekundy produkce. Vždycky uspěje. */
export function tap(state) {
  state.sediment += sedimentPerSecond(state) * TUNING.tapYieldSeconds;
  return true;
}

/** Koupí level ekonomického tracku. */
export function buyTrack(state, trackId) {
  const track = TRACKS[trackId];
  if (!track) throw new Error(`Neznámý track: ${trackId}`);
  const cost = trackCost(trackId, state[trackId]);
  if (state[track.currency] < cost) return false;
  state[track.currency] -= cost;
  state[trackId] += 1;
  return true;
}

/**
 * Probudí dalšího Wardena z rejstříku. Žádná náhoda — pořadí je dané v ROSTER.
 * Nový Warden nastupuje na level 1.
 */
export function resonate(state) {
  const warden = nextWarden(state);
  if (!warden) return false;
  const cost = resonanceCost(state.resonance.index);
  if (state.cores < cost) return false;
  state.cores -= cost;
  state.wardens[warden.id] = 1;
  state.resonance.index += 1;
  return true;
}

/** Zvedne level odemčeného Wardena za Slitinu. */
export function levelWarden(state, id) {
  const current = state.wardens[id];
  if (current === undefined) return false;
  const cost = wardenLevelCost(current);
  if (state.alloy < cost) return false;
  state.alloy -= cost;
  state.wardens[id] = current + 1;
  return true;
}

// ─── Čas ─────────────────────────────────────────────────────────────────────

/**
 * Posune hru o `dt` sekund: produkce zdrojů + poškození Hradby + případné průrazy.
 *
 * `efficiency` < 1 se používá pro offline dopočet. Vrací souhrn, co se za ten
 * úsek stalo — UI z toho skládá hlášku „zatímco jsi byl pryč".
 */
export function advance(state, dt, efficiency = 1) {
  if (!(dt > 0)) return { sediment: 0, alloy: 0, cores: 0, broken: 0 };

  const gainedSediment = sedimentPerSecond(state) * dt * efficiency;
  const gainedAlloy = alloyPerSecond(state) * dt * efficiency;
  state.sediment += gainedSediment;
  state.alloy += gainedAlloy;
  state.stats.totalSediment += gainedSediment;

  const summary = { sediment: gainedSediment, alloy: gainedAlloy, cores: 0, broken: 0 };

  // Boj. Řeší se ve smyčce, protože za dlouhý offline úsek může padnout víc Hradeb
  // za sebou — a každá další má vyšší HP, takže to nejde spočítat jedním dělením.
  let damage = forcePerSecond(state) * dt * efficiency;
  while (damage > 0 && damage >= state.bulwarkHp) {
    damage -= state.bulwarkHp;
    const reward = bulwarkReward(state.stratum);
    state.cores += reward;
    summary.cores += reward;
    summary.broken += 1;
    state.stats.bulwarksBroken += 1;
    state.stratum += 1;
    state.bulwarkHp = bulwarkMaxHp(state.stratum);
    // Pojistka: s vysokou Silou a dlouhým offline by se dalo projít stovkami
    // vrstev v jednom průchodu. HP roste rychleji než Síla, takže se smyčka
    // zastaví sama — tohle je jen strop proti patologickému save souboru.
    if (summary.broken > 1000) break;
  }
  if (damage > 0) {
    state.bulwarkHp = Math.max(0, state.bulwarkHp - damage);
  }

  state.stats.playtime += dt;
  return summary;
}

/**
 * Dopočítá produkci za dobu, kdy byla hra zavřená.
 * Ořezáno na `offlineCapSeconds` a znásobeno `offlineEfficiency` — jinak by šlo
 * hru farmit přetočením systémových hodin a nebyl by důvod ji vůbec otevírat.
 *
 * Vrací null, když je pauza zanedbatelná (pod 60 s) — nemá cenu kvůli tomu
 * ukazovat hlášku.
 */
export function applyOffline(state, nowMs = Date.now()) {
  const elapsed = (nowMs - state.lastTick) / 1000;
  state.lastTick = nowMs;
  if (!(elapsed >= 60)) return null;

  const capped = Math.min(elapsed, TUNING.offlineCapSeconds);
  const summary = advance(state, capped, TUNING.offlineEfficiency);
  return { ...summary, elapsed, capped, capped_out: elapsed > TUNING.offlineCapSeconds };
}
