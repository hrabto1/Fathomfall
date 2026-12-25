/**
 * Jediný modul, který zná DOM. Drží herní smyčku, překresluje UI a převádí
 * kliknutí na volání enginu. Žádná herní pravidla tady nejsou — všechna jsou
 * v `game/engine.js`, aby šla testovat bez prohlížeče.
 */

import { TUNING, TRACKS, ROSTER, stratumName, wardenById } from './game/balance.js';
import * as G from './game/engine.js';
import { createState, load, save } from './game/state.js';
import { short, duration } from './game/format.js';

const $ = (id) => document.getElementById(id);

const el = {
  stratumIndex: $('stratum-index'),
  stratumName: $('stratum-name'),
  bulwarkFill: $('bulwark-fill'),
  bulwarkHp: $('bulwark-hp'),
  bulwarkEta: $('bulwark-eta'),
  sediment: $('res-sediment'),
  alloy: $('res-alloy'),
  cores: $('res-cores'),
  rateSediment: $('rate-sediment'),
  rateAlloy: $('rate-alloy'),
  rateForce: $('rate-force'),
  tap: $('tap'),
  tracks: $('tracks'),
  resonance: $('resonance'),
  roster: $('roster'),
  stats: $('stats'),
  toast: $('toast'),
};

let state = load();

// ─── Toast ───────────────────────────────────────────────────────────────────

let toastTimer = 0;
function toast(html, ms = 7000) {
  el.toast.innerHTML = html;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.toast.hidden = true; }, ms);
}

// ─── Statická kostra seznamů ─────────────────────────────────────────────────
// Karty se vytvoří jednou; smyčka pak přepisuje jen textové uzly a `disabled`,
// aby se při 10 překresleních za sekundu nerozbíjel fokus ani scroll.

const trackCards = new Map();

function buildTracks() {
  for (const [id, track] of Object.entries(TRACKS)) {
    const li = document.createElement('li');
    li.className = 'card';
    li.innerHTML = `
      <div class="card__title">${track.label} <span class="card__level"></span></div>
      <div class="card__hint">${track.hint}</div>
      <div class="card__effect"></div>
      <button class="buy" type="button"></button>`;
    const buy = li.querySelector('.buy');
    buy.addEventListener('click', () => {
      if (G.buyTrack(state, id)) render();
    });
    el.tracks.append(li);
    trackCards.set(id, {
      level: li.querySelector('.card__level'),
      effect: li.querySelector('.card__effect'),
      buy,
    });
  }
}

const wardenCards = new Map();

/** Vykreslí karty jen pro odemčené Wardeny; volá se po každé Resonanci. */
function syncRoster() {
  for (const warden of ROSTER) {
    const unlocked = state.wardens[warden.id] !== undefined;
    if (!unlocked || wardenCards.has(warden.id)) continue;

    const li = document.createElement('li');
    li.className = 'card';
    li.innerHTML = `
      <div class="card__title">${warden.name} <span class="card__role">${warden.role}</span>
        <span class="card__level"></span></div>
      <div class="card__hint">&bdquo;${warden.epithet}&ldquo;</div>
      <div class="card__effect"></div>
      <button class="buy buy--alloy" type="button"></button>`;
    const buy = li.querySelector('.buy');
    buy.addEventListener('click', () => {
      if (G.levelWarden(state, warden.id)) render();
    });
    el.roster.append(li);
    wardenCards.set(warden.id, {
      level: li.querySelector('.card__level'),
      effect: li.querySelector('.card__effect'),
      buy,
    });
  }
}

function buildResonance() {
  el.resonance.innerHTML = `
    <div class="resonance__ledger">Resonanční rejstřík &mdash; pořadí je pevné</div>
    <div class="card">
      <div class="card__title"><span id="res-name"></span> <span class="card__role" id="res-role"></span></div>
      <div class="card__hint" id="res-epithet"></div>
      <div class="card__effect" id="res-effect"></div>
      <button class="buy buy--core" type="button" id="res-buy"></button>
    </div>`;
  $('res-buy').addEventListener('click', () => {
    const warden = G.nextWarden(state);
    if (G.resonate(state)) {
      syncRoster();
      toast(`<strong>${warden.name}</strong> se probudil. ${warden.role} &middot; ${short(warden.power)} síly/s na levelu 1.`);
      render();
    }
  });
}

// ─── Překreslení ─────────────────────────────────────────────────────────────

function render() {
  // Hloubka a Hradba
  const maxHp = G.bulwarkMaxHp(state.stratum);
  el.stratumIndex.textContent = state.stratum;
  el.stratumName.textContent = stratumName(state.stratum);
  el.bulwarkFill.style.width = `${(state.bulwarkHp / maxHp) * 100}%`;
  el.bulwarkHp.textContent = `${short(state.bulwarkHp)} / ${short(maxHp)}`;
  el.bulwarkEta.textContent = `průraz za ${duration(G.secondsToBreak(state))}`;

  // Zdroje
  el.sediment.textContent = short(state.sediment);
  el.alloy.textContent = short(state.alloy);
  el.cores.textContent = short(state.cores);
  el.rateSediment.textContent = `${short(G.sedimentPerSecond(state))}/s`;
  el.rateAlloy.textContent = `${short(G.alloyPerSecond(state))}/s`;
  el.rateForce.textContent = `${short(G.forcePerSecond(state))} síly/s`;

  // Ekonomické tracky
  for (const [id, track] of Object.entries(TRACKS)) {
    const card = trackCards.get(id);
    const level = state[id];
    const cost = G.trackCost(id, level);
    card.level.textContent = `lvl ${level}`;
    card.effect.textContent = describeTrack(id, track, level);
    card.buy.textContent = `${short(cost)} Sed.`;
    card.buy.disabled = state.sediment < cost;
  }

  // Resonance
  const next = G.nextWarden(state);
  if (next) {
    const cost = G.resonanceCost(state.resonance.index);
    $('res-name').textContent = next.name;
    $('res-role').textContent = next.role;
    $('res-epithet').textContent = `„${next.epithet}“`;
    $('res-effect').textContent = `${short(next.power)} síly/s na levelu 1 · další na řadě`;
    const buy = $('res-buy');
    buy.textContent = `${short(cost)} Jader`;
    buy.disabled = state.cores < cost;
  } else {
    el.resonance.innerHTML = `
      <div class="resonance__ledger">Resonanční rejstřík</div>
      <div class="card__hint">Rejstřík je vyčerpaný &mdash; všichni Wardeni jsou probuzení.</div>`;
  }

  // Wardeni
  for (const [id, card] of wardenCards) {
    const level = state.wardens[id];
    const cost = G.wardenLevelCost(level);
    const warden = wardenById(id);
    const now = G.wardenForce(warden, level);
    const next = G.wardenForce(warden, level + 1);
    card.level.textContent = `lvl ${level}`;
    card.effect.textContent = `${short(now)} síly/s · další level +${short(next - now)}`;
    card.buy.textContent = `${short(cost)} Slit.`;
    card.buy.disabled = state.alloy < cost;
  }

  // Patička
  el.stats.innerHTML = [
    `Prolomeno hradeb: ${state.stats.bulwarksBroken}`,
    `Sediment celkem: ${short(state.stats.totalSediment)}`,
    `Násobič: &times;${short(G.yieldMultiplier(state))}`,
    `Čas ve hře: ${duration(state.stats.playtime)}`,
  ].map((s) => `<span>${s}</span>`).join('');
}

function describeTrack(id, track, level) {
  if (id === 'rig') return `+${Math.round(level * track.bonusPerLevel * 100)} % k těžbě`;
  const perSecond = level * track.yieldPerLevel * G.yieldMultiplier(state);
  return `${short(perSecond)} ${id === 'refinery' ? 'Slit./s' : 'Sed./s'}`;
}

// ─── Smyčka ──────────────────────────────────────────────────────────────────

let lastFrame = performance.now();

function tick() {
  const now = performance.now();
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;

  const before = state.stratum;
  G.advance(state, dt);
  state.lastTick = Date.now();

  if (state.stratum > before) {
    toast(`Hradba prolomena. Sestupuješ do vrstvy <strong>${state.stratum} &mdash; ${stratumName(state.stratum)}</strong>.`, 4000);
  }
  render();
}

// ─── Start ───────────────────────────────────────────────────────────────────

function greetOffline() {
  const away = G.applyOffline(state);
  if (!away) return;
  const parts = [`Byl jsi pryč ${duration(away.elapsed)}.`];
  if (away.capped_out) parts.push(`Započítáno max. ${duration(away.capped)}.`);
  parts.push(`Natěženo <strong>${short(away.sediment)}</strong> Sedimentu`);
  if (away.alloy >= 1) parts.push(`a <strong>${short(away.alloy)}</strong> Slitiny`);
  if (away.broken > 0) parts.push(`· prolomeno ${away.broken}&times; Hradba (+${short(away.cores)} Jader)`);
  toast(parts.join(' ') + '.', 10000);
}

el.tap.addEventListener('click', () => { G.tap(state); render(); });

document.querySelectorAll('.tabs__btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tabs__btn').forEach((b) => {
      const on = b === btn;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('.panel').forEach((p) => {
      p.classList.toggle('is-active', p.id === `panel-${btn.dataset.tab}`);
    });
  });
});

// Uložení při odchodu. `visibilitychange` je spolehlivější než `beforeunload`,
// hlavně na mobilu, kde se karta často jen uspí a `beforeunload` nepřijde.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') save(state);
});

buildTracks();
buildResonance();
syncRoster();
greetOffline();
render();

setInterval(tick, TUNING.tickMs);
setInterval(() => save(state), 10_000);

// Pro ladění z konzole prohlížeče.
globalThis.fathomfall = {
  get state() { return state; },
  G,
  save: () => save(state),
  reset() { state = createState(); render(); },
};
