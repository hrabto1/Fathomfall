/**
 * Všechna laditelná čísla hry na jednom místě.
 * Engine ani UI si nikde nedrží vlastní konstanty — když chceš hru vybalancovat,
 * sahá se jen sem.
 */

export const TUNING = {
  /** Jak často tiká smyčka. Engine počítá z reálného delta času, tohle je jen rozlišení. */
  tickMs: 100,
  /** Maximum offline času, které se započítá (sekundy). Bez stropu by šlo farmit hodinami systému. */
  offlineCapSeconds: 12 * 3600,
  /** Účinnost offline produkce. Pod 1, aby mělo smysl hru otevírat. */
  offlineEfficiency: 0.5,
  /** Kolik Sedimentu dá jeden ruční úder do vrtáku — v násobcích aktuální produkce za sekundu. */
  tapYieldSeconds: 0.5,
};

/** Ekonomické tracky. cost(level) = baseCost * growth^level */
export const TRACKS = {
  drill: {
    label: 'Vrták',
    hint: 'Základní těžba Sedimentu.',
    currency: 'sediment',
    baseCost: 10,
    growth: 1.15,
    /** Sediment/s za level. */
    yieldPerLevel: 1,
  },
  rig: {
    label: 'Rig',
    hint: 'Zpevnění plošiny — násobí veškerou těžbu Sedimentu.',
    currency: 'sediment',
    baseCost: 150,
    growth: 1.25,
    /** +15 % k těžbě za level (aditivně do násobiče). */
    bonusPerLevel: 0.15,
  },
  refinery: {
    label: 'Rafinérie',
    hint: 'Taví Sediment na Slitinu — tou se platí levely Wardenů.',
    currency: 'sediment',
    baseCost: 500,
    growth: 1.3,
    /** Slitina/s za level. */
    yieldPerLevel: 0.05,
  },
};

/** Hradba na konci každé vrstvy — gate, který se láme Silou Wardenů. */
export const BULWARK = {
  baseHp: 60,
  /** HP roste geometricky s hloubkou. */
  hpGrowth: 1.6,
  baseCoreReward: 2,
  coreGrowth: 1.35,
};

/** Každá prolomená Hradba trvale zvedne výtěžnost Sedimentu. Nikdy se neresetuje. */
export const DEPTH_YIELD_BONUS = 0.25;

/**
 * Resonance — deterministické odemykání Wardenů. cost(index) = baseCost * growth^index
 *
 * `growth` musí být výrazně nad `BULWARK.coreGrowth` (1.35), protože Jádra se
 * kumulují — celkový příjem do vrstvy n je zhruba `5.7 * 1.35^n`, zatímco Resonance
 * se platí jednorázově. Při 2.1 se celý rejstřík vyčerpal během první hodiny hraní
 * a hře došel obsah. Při 6 vychází poslední Warden kolem vrstvy 50, tedy po dni
 * až dvou reálného hraní.
 */
export const RESONANCE = {
  currency: 'cores',
  baseCost: 20,
  growth: 6,
};

/**
 * Levelování Wardena. cost(level) = baseCost * growth^level, platí se Slitinou.
 *
 * `forceGrowth` je nejdůležitější číslo celé hry. Kdyby level přidával Sílu lineárně
 * (power × level), rostla by Síla jen logaritmicky s nasbíranou Slitinou — zatímco HP
 * Hradby roste geometricky s hloubkou. Progrese by se nevyhnutelně zastavila kolem
 * vrstvy 30 a dál by se hýbala o jednu vrstvu za dva dny. Geometrický růst Síly z toho
 * dělá mocninnou závislost na Slitině, která si s exponenciálním HP poradí.
 */
export const WARDEN_LEVEL = {
  currency: 'alloy',
  baseCost: 25,
  growth: 1.35,
  forceGrowth: 1.5,
};

/**
 * Resonanční rejstřík — PEVNÉ pořadí, ve kterém Wardeni přicházejí.
 * Tohle je hlavní odlišení od gacha her: hráč vždycky ví, kdo je další na řadě.
 * `power` = Síla (dmg/s) za jeden level.
 */
export const ROSTER = [
  { id: 'cairn',   name: 'Cairn',   epithet: 'Mlčící mohyla',   role: 'Kotva',   power: 2 },
  { id: 'vire',    name: 'Vire',    epithet: 'Dcera proudu',    role: 'Čepel',   power: 5 },
  { id: 'thrum',   name: 'Thrum',   epithet: 'Puls v hloubce',  role: 'Rezonér', power: 11 },
  { id: 'saltgut', name: 'Saltgut', epithet: 'Co zbylo z lodi', role: 'Kotva',   power: 26 },
  { id: 'noct',    name: 'Noct',    epithet: 'Bezoké světlo',   role: 'Čepel',   power: 62 },
  { id: 'kelvar',  name: 'Kelvar',  epithet: 'Kovář tlaku',     role: 'Rezonér', power: 150 },
  { id: 'abyssal', name: 'Abyssal', epithet: 'První sestup',    role: 'Kotva',   power: 380 },
  { id: 'meridian',name: 'Meridian',epithet: 'Konec mapy',      role: 'Čepel',   power: 980 },
  { id: 'quell',   name: 'Quell',   epithet: 'Ticho po tlaku',  role: 'Rezonér', power: 2500 },
  { id: 'harrow',  name: 'Harrow',  epithet: 'Brázda v kameni', role: 'Kotva',   power: 6400 },
  { id: 'lumen',   name: 'Lumen',   epithet: 'Poslední světlo', role: 'Čepel',   power: 16000 },
  { id: 'fathom',  name: 'Fathom',  epithet: 'Jméno hloubky',   role: 'Rezonér', power: 42000 },
];

/** Pojmenované vrstvy. Za koncem seznamu se generují procedurálně. */
export const STRATA = [
  'Mělčina',
  'Zanesená paluba',
  'Solné komory',
  'Potopená věž',
  'Tichý reaktor',
  'Korálová kost',
  'Zlomená osa',
  'Mrtvý příliv',
  'Pod základy',
  'Slepá šachta',
  'Zavřená ústa',
  'Kde končí sůl',
  'Tlaková kaple',
  'Spící kotva',
  'Nultá vrstva',
];

/** Název vrstvy pro libovolnou hloubku. */
export function stratumName(stratum) {
  return STRATA[stratum - 1] ?? `Hloubka ${stratum}`;
}

/** Warden podle id, nebo undefined. */
export function wardenById(id) {
  return ROSTER.find((w) => w.id === id);
}
