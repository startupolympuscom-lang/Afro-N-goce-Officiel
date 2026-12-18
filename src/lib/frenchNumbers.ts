/** Numbers and amounts written in French words, as on official documents ("Arrêté le présent … à la somme de …"). */

const UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];

/** 0–99. `plural` = false keeps "quatre-vingt" invariable (before "mille"). */
function below100(n: number, plural = true): string {
  if (n < 20) return UNITS[n];
  if (n < 70) {
    const t = Math.floor(n / 10); const u = n % 10;
    return TENS[t] + (u === 0 ? '' : u === 1 ? ' et un' : `-${UNITS[u]}`);
  }
  if (n < 80) return n === 71 ? 'soixante et onze' : `soixante-${UNITS[n - 60]}`;
  if (n === 80) return plural ? 'quatre-vingts' : 'quatre-vingt';
  return `quatre-vingt-${UNITS[n - 80]}`;
}

/** 0–999. `plural` = false keeps "cent" and "quatre-vingt" invariable (before "mille"). */
function below1000(n: number, plural = true): string {
  const h = Math.floor(n / 100); const r = n % 100;
  const parts: string[] = [];
  if (h === 1) parts.push('cent');
  else if (h > 1) parts.push(`${UNITS[h]} cent${r === 0 && plural ? 's' : ''}`);
  if (r > 0 || h === 0) parts.push(below100(r, plural));
  return parts.join(' ');
}

export function numberToFrench(value: number): string {
  let n = Math.floor(Math.abs(value));
  if (n === 0) return 'zéro';
  const parts: string[] = [];
  const scale = (size: number, singular: string, pluralName: string) => {
    const k = Math.floor(n / size);
    if (!k) return;
    parts.push(k === 1 ? `un ${singular}` : `${below1000(k)} ${pluralName}`);
    n %= size;
  };
  scale(1_000_000_000, 'milliard', 'milliards');
  scale(1_000_000, 'million', 'millions');
  const thousands = Math.floor(n / 1000);
  if (thousands) parts.push(thousands === 1 ? 'mille' : `${below1000(thousands, false)} mille`);
  n %= 1000;
  if (n) parts.push(below1000(n));
  return `${value < 0 ? 'moins ' : ''}${parts.join(' ')}`;
}

/** "Quarante-huit mille trois cent quatre-vingts dirhams et cinquante centimes" */
export function amountInFrenchWords(value: number, currency: [string, string] = ['dirham', 'dirhams']): string {
  const cents = Math.round(Math.abs(value) * 100);
  const units = Math.floor(cents / 100); const rest = cents % 100;
  let text = `${numberToFrench(units)} ${units > 1 ? currency[1] : currency[0]}`;
  if (rest) text += ` et ${numberToFrench(rest)} centime${rest > 1 ? 's' : ''}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
