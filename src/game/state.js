/**
 * Výchozí stav, serializace a načítání z localStorage.
 *
 * Engine se o ukládání nestará — bere stav jako prostý objekt. Tenhle modul je
 * jediné místo, které zná `localStorage`, takže se herní logika dá testovat
 * v Node bez jakéhokoliv shimu.
 */

import { bulwarkMaxHp } from './engine.js';
import { ROSTER } from './balance.js';

export const SAVE_KEY = 'fathomfall.save.v1';
export const SAVE_VERSION = 1;

/**
 * Nová hra.
 *
 * Hráč **nezačíná prázdný**: dostává první Wardena z rejstříku na level 1.
 * Bez něj by byla Síla nulová, první Hradba by nešla prolomit, nepadla by
 * Jádra — a bez Jader se nedá resonovat. Start s Cairnem ten kruh rozsekne.
 */
export function createState(nowMs = Date.now()) {
  const first = ROSTER[0];
  return {
    version: SAVE_VERSION,
    lastTick: nowMs,

    // Měny
    sediment: 0,
    alloy: 0,
    cores: 0,

    // Hloubka
    stratum: 1,
    bulwarkHp: bulwarkMaxHp(1),

    // Ekonomické tracky (levely)
    drill: 1,
    rig: 0,
    refinery: 0,

    // Kolekce
    wardens: { [first.id]: 1 },
    resonance: { index: 1 },

    stats: { totalSediment: 0, bulwarksBroken: 0, playtime: 0 },
  };
}

/**
 * Doplní chybějící klíče ze `createState` — aby save z dřívější verze
 * nespadl na `undefined`. Neznámé klíče navíc nechává být.
 */
export function migrate(raw, nowMs = Date.now()) {
  const base = createState(nowMs);
  if (!raw || typeof raw !== 'object') return base;

  const state = { ...base, ...raw };
  state.wardens = { ...base.wardens, ...(raw.wardens ?? {}) };
  state.resonance = { ...base.resonance, ...(raw.resonance ?? {}) };
  state.stats = { ...base.stats, ...(raw.stats ?? {}) };
  state.version = SAVE_VERSION;

  // Save s poškozeným časem by offline dopočet poslal do záporu.
  if (!Number.isFinite(state.lastTick) || state.lastTick > nowMs) state.lastTick = nowMs;
  return state;
}

export function save(state, storage = globalThis.localStorage) {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch {
    // Privátní okno nebo plná kvóta — hra běží dál, jen se neuloží.
    return false;
  }
}

export function load(storage = globalThis.localStorage, nowMs = Date.now()) {
  if (!storage) return createState(nowMs);
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return createState(nowMs);
    return migrate(JSON.parse(raw), nowMs);
  } catch {
    return createState(nowMs);
  }
}

export function wipe(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(SAVE_KEY);
  } catch { /* nevadí */ }
}
