/** Formátování čísel pro UI. */

const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

/** 1234 → "1.23K", 0.42 → "0.42", 7 → "7". */
export function short(n) {
  if (!Number.isFinite(n)) return '—';
  const sign = n < 0 ? '-' : '';
  n = Math.abs(n);
  if (n < 1) return sign + (n === 0 ? '0' : n.toFixed(2));
  if (n < 1000) return sign + (n < 100 ? n.toFixed(1).replace(/\.0$/, '') : Math.floor(n));

  const tier = Math.min(Math.floor(Math.log10(n) / 3), UNITS.length - 1);
  const scaled = n / Math.pow(1000, tier);
  return sign + scaled.toFixed(scaled < 100 ? 2 : 0) + UNITS[tier];
}

/** 95 → "1 m 35 s", 7400 → "2 h 3 m". null → "nikdy". */
export function duration(seconds) {
  if (seconds === null || !Number.isFinite(seconds)) return 'nikdy';
  if (seconds < 1) return 'hned';
  if (seconds < 60) return `${Math.ceil(seconds)} s`;
  if (seconds < 3600) {
    const m = Math.floor(seconds / 60);
    return `${m} m ${Math.floor(seconds % 60)} s`;
  }
  if (seconds < 86400) {
    const h = Math.floor(seconds / 3600);
    return `${h} h ${Math.floor((seconds % 3600) / 60)} m`;
  }
  return `${Math.floor(seconds / 86400)} d ${Math.floor((seconds % 86400) / 3600)} h`;
}
