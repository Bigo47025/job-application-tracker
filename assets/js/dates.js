// Local-date helpers (YYYY-MM-DD strings, no time zones involved).
export const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
export const valid = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parse(s));
export function nice(s) { return valid(s) ? parse(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: parse(s).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) : ''; }
export function ago(s, ref = today()) {
  if (!valid(s)) return ''; const n = daysBetween(s, ref);
  if (n === 0) return 'today'; if (n === 1) return 'yesterday'; if (n === -1) return 'tomorrow';
  if (n < 0) return `in ${-n} days`; if (n < 14) return `${n} days ago`; if (n < 60) return `${Math.round(n / 7)} weeks ago`; return `${Math.round(n / 30)} months ago`;
}
