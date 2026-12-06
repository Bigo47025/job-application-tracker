// Job tracker data model, stats and CSV. Pure functions (unit-tested in tests/model.test.mjs).
import { today, addDays, valid, daysBetween, parse, iso } from './dates.js';

export const KEY = 'job-application-tracker:v1';
export const STAGES = [
  { id: 'wishlist', label: 'Wishlist', color: '#64748b' },
  { id: 'applied', label: 'Applied', color: '#2563eb' },
  { id: 'interview', label: 'Interview', color: '#7c3aed' },
  { id: 'offer', label: 'Offer', color: '#15803d' },
  { id: 'rejected', label: 'Rejected', color: '#b91c1c' },
];
export const STAGE_IDS = STAGES.map(s => s.id);
export const uid = () => Math.random().toString(36).slice(2, 10);
const str = (v, n = 300) => typeof v === 'string' ? v.slice(0, n) : (typeof v === 'number' ? String(v) : '');
const num = v => (v === '' || v == null || isNaN(+v)) ? '' : Math.max(0, Math.round(+v));
const date = v => valid(v) ? v : '';

export function newJob(o = {}) {
  const t = today();
  return { id: uid(), company: '', role: '', location: '', link: '', stage: 'wishlist', priority: 2, salaryMin: '', salaryMax: '', salaryPeriod: 'year',
    added: t, applied: '', interview: '', decision: '', followUp: '', notes: '', contacts: [], history: [{ stage: o.stage || 'wishlist', date: t }], ...o };
}
export function normalizeJob(j) {
  const n = newJob();
  for (const k of ['company', 'role', 'location', 'link']) n[k] = str(j[k], k === 'link' ? 500 : 120);
  n.id = str(j.id, 20) || n.id;
  n.stage = STAGE_IDS.includes(j.stage) ? j.stage : 'wishlist';
  n.priority = [1, 2, 3].includes(+j.priority) ? +j.priority : 2;
  n.salaryMin = num(j.salaryMin); n.salaryMax = num(j.salaryMax); n.salaryPeriod = j.salaryPeriod === 'hour' ? 'hour' : 'year';
  for (const k of ['added', 'applied', 'interview', 'decision', 'followUp']) n[k] = date(j[k]);
  if (!n.added) n.added = today();
  n.notes = str(j.notes, 5000);
  n.contacts = (Array.isArray(j.contacts) ? j.contacts : []).slice(0, 20).map(c => ({ id: str(c && c.id, 20) || uid(), name: str(c && c.name, 80), title: str(c && c.title, 80), email: str(c && c.email, 120), phone: str(c && c.phone, 40), note: str(c && c.note, 300) }));
  n.history = (Array.isArray(j.history) ? j.history : []).filter(h => h && STAGE_IDS.includes(h.stage) && valid(h.date)).slice(0, 50).map(h => ({ stage: h.stage, date: h.date }));
  if (!n.history.length) n.history = [{ stage: n.stage, date: n.added }];
  return n;
}
export function normalize(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.jobs)) throw new Error('Not a tracker file');
  return { v: 1, jobs: raw.jobs.slice(0, 2000).filter(j => j && typeof j === 'object').map(normalizeJob) };
}

// Move a job to a stage, filling sensible dates the first time.
export function moveJob(job, stage, on = today()) {
  if (!STAGE_IDS.includes(stage) || job.stage === stage) return job;
  job.stage = stage;
  job.history.push({ stage, date: on });
  if (stage === 'applied') { if (!job.applied) job.applied = on; if (!job.followUp) job.followUp = addDays(on, 7); }
  if (stage === 'interview') { if (!job.applied) job.applied = on; }
  if (stage === 'offer' || stage === 'rejected') { if (!job.decision) job.decision = on; job.followUp = ''; }
  return job;
}

export function followUpState(job, ref = today()) {
  if (!job.followUp || job.stage === 'offer' || job.stage === 'rejected') return null;
  const d = daysBetween(ref, job.followUp);
  return d < 0 ? 'overdue' : d === 0 ? 'today' : d <= 2 ? 'soon' : 'later';
}
export function dueFollowUps(jobs, ref = today()) { return jobs.filter(j => ['overdue', 'today'].includes(followUpState(j, ref))).sort((a, b) => a.followUp.localeCompare(b.followUp)); }

const reached = (j, st) => j.stage === st || j.history.some(h => h.stage === st);
export const wasApplied = j => j.stage !== 'wishlist' || !!j.applied || j.history.some(h => h.stage !== 'wishlist');
export function stats(jobs, ref = today()) {
  const byStage = Object.fromEntries(STAGE_IDS.map(s => [s, jobs.filter(j => j.stage === s).length]));
  const applied = jobs.filter(wasApplied);
  // A "response" is any reply: an interview, an offer, or a rejection after applying.
  const responded = applied.filter(j => reached(j, 'interview') || reached(j, 'offer') || reached(j, 'rejected'));
  const interviews = applied.filter(j => reached(j, 'interview') || reached(j, 'offer'));
  const offers = applied.filter(j => reached(j, 'offer'));
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
  const waits = responded.map(j => { const first = j.history.find(h => ['interview', 'offer', 'rejected'].includes(h.stage)); return j.applied && first ? daysBetween(j.applied, first.date) : null; }).filter(n => n !== null && n >= 0);
  // applications per week, last 8 weeks (weeks start on Monday)
  const monday = d => { const x = parse(d); const day = (x.getDay() + 6) % 7; x.setDate(x.getDate() - day); return iso(x); };
  const thisWeek = monday(ref), weeks = [];
  for (let i = 7; i >= 0; i--) { const start = addDays(thisWeek, -7 * i); weeks.push({ start, count: applied.filter(j => j.applied && monday(j.applied) === start).length }); }
  return {
    total: jobs.length, byStage, applied: applied.length, responded: responded.length, interviews: interviews.length, offers: offers.length,
    responseRate: pct(responded.length, applied.length), interviewRate: pct(interviews.length, applied.length), offerRate: pct(offers.length, applied.length),
    avgDaysToResponse: waits.length ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length) : null,
    active: jobs.filter(j => ['applied', 'interview'].includes(j.stage)).length, dueFollowUps: dueFollowUps(jobs, ref).length, weeks,
  };
}

export function salaryText(j) {
  const f = n => j.salaryPeriod === 'hour' ? `$${n}` : n >= 1000 ? `$${Math.round(n / 1000)}k` : `$${n}`;
  const suf = j.salaryPeriod === 'hour' ? '/hr' : '';
  if (j.salaryMin !== '' && j.salaryMin === j.salaryMax) return `${f(j.salaryMin)}${suf}`;
  if (j.salaryMin !== '' && j.salaryMax !== '') return `${f(j.salaryMin)}–${f(j.salaryMax)}${suf}`;
  if (j.salaryMin !== '') return `${f(j.salaryMin)}+${suf}`;
  if (j.salaryMax !== '') return `up to ${f(j.salaryMax)}${suf}`;
  return '';
}

const CSV_COLS = ['company', 'role', 'stage', 'priority', 'location', 'link', 'salaryMin', 'salaryMax', 'salaryPeriod', 'added', 'applied', 'interview', 'decision', 'followUp', 'contacts', 'notes'];
const cell = v => { const s = String(v ?? ''); const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s; return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
export function toCSV(jobs) {
  const rows = [CSV_COLS.join(',')];
  for (const j of jobs) rows.push(CSV_COLS.map(c => c === 'contacts' ? cell(j.contacts.map(x => [x.name, x.title, x.email, x.phone].filter(Boolean).join(' / ')).join('; ')) : c === 'stage' ? cell(STAGES.find(s => s.id === j.stage).label) : cell(j[c])).join(','));
  return rows.join('\r\n') + '\r\n';
}

// ---------- import + merge (JSON backups, this app's CSV, or the Job Finder add-on's CSV/tracker file) ----------
export function parseCSV(text) {
  const s = String(text).replace(/^\ufeff/, ''), rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}
const unformula = v => /^'[=+\-@\t\r]/.test(v) ? v.slice(1) : v;
const ALIASES = { title: 'role', 'job title': 'role', position: 'role', url: 'link', 'job link': 'link', status: 'stage', 'follow up': 'followUp', followup: 'followUp', 'salary min': 'salaryMin', 'salary max': 'salaryMax', 'salary period': 'salaryPeriod' };
export function fromCSV(text) {
  const rows = parseCSV(text); if (rows.length < 2) throw new Error('No rows in that CSV');
  const keys = rows[0].map(h => { const k = h.trim(); const lk = k.toLowerCase(); return ALIASES[lk] || CSV_COLS.find(c => c.toLowerCase() === lk) || null; });
  if (!keys.includes('company') && !keys.includes('role')) throw new Error('That CSV has no company or role column');
  return rows.slice(1).map(r => {
    const o = {}; keys.forEach((k, i) => { if (k) o[k] = unformula((r[i] || '').trim()); });
    const st = STAGES.find(s => s.label.toLowerCase() === String(o.stage || '').toLowerCase() || s.id === String(o.stage || '').toLowerCase());
    o.stage = st ? st.id : 'wishlist';
    o.contacts = String(o.contacts || '').split(';').map(x => x.trim()).filter(Boolean).map(x => { const p = x.split(' / ').map(y => y.trim()); const email = p.find(y => /@/.test(y)) || ''; const phone = p.find(y => /\d{3}.*\d{4}/.test(y) && !/@/.test(y)) || ''; const rest = p.filter(y => y !== email && y !== phone); return { name: rest[0] || '', title: rest[1] || '', email, phone, note: '' }; });
    if (!o.history) o.history = [{ stage: o.stage, date: valid(o.added) ? o.added : today() }];
    return normalizeJob(o);
  }).filter(j => j.company || j.role);
}
export function parseImport(text, filename = '') {
  const t = String(text).trim();
  if (/\.json$/i.test(filename) || t.startsWith('{') || t.startsWith('[')) { const raw = JSON.parse(t); return normalize(Array.isArray(raw) ? { jobs: raw } : raw).jobs; }
  return fromCSV(t);
}
const squish = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const normLink = s => String(s || '').trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
export function jobKeys(j) { const k = []; if (normLink(j.link)) k.push('l:' + normLink(j.link)); if (squish(j.company) || squish(j.role)) k.push('c:' + squish(j.company) + '|' + squish(j.role)); return k; }
// Adds new jobs and folds duplicates (same link, or same company + role) into the existing card without losing anything.
export function mergeJobs(existing, incoming) {
  const jobs = existing.map(j => JSON.parse(JSON.stringify(j))); const index = new Map();
  const reg = j => jobKeys(j).forEach(k => index.set(k, j)); jobs.forEach(reg);
  let added = 0, updated = 0, skipped = 0;
  for (const inc of incoming) {
    const hit = jobKeys(inc).map(k => index.get(k)).find(Boolean) || jobs.find(j => j.id === inc.id && j.company === inc.company);
    if (!hit) { const n = { ...inc }; if (jobs.some(j => j.id === n.id)) n.id = uid(); jobs.push(n); reg(n); added++; continue; }
    const before = JSON.stringify(hit);
    for (const k of ['company', 'role', 'location', 'link', 'salaryMin', 'salaryMax', 'applied', 'interview', 'decision', 'followUp']) if ((hit[k] === '' || hit[k] == null) && inc[k] !== '' && inc[k] != null) hit[k] = inc[k];
    if (inc.notes && !hit.notes.includes(inc.notes.trim())) hit.notes = [hit.notes, inc.notes.trim()].filter(Boolean).join('\n\n');
    for (const c of inc.contacts) if (!hit.contacts.some(x => (x.email && x.email === c.email) || (x.name && x.name === c.name))) hit.contacts.push({ ...c, id: uid() });
    if (STAGE_IDS.indexOf(inc.stage) > STAGE_IDS.indexOf(hit.stage)) { hit.stage = inc.stage; hit.history.push({ stage: inc.stage, date: today() }); }
    hit.priority = Math.max(hit.priority, inc.priority);
    if (JSON.stringify(hit) !== before) { updated++; reg(hit); } else skipped++;
  }
  return { jobs, added, updated, skipped };
}
