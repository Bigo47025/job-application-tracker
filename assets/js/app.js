// Job Application Tracker: board, editor, reminders, stats, import/export.
import { KEY, STAGES, STAGE_IDS, newJob, normalize, normalizeJob, moveJob, followUpState, dueFollowUps, stats, salaryText, toCSV, uid, parseImport, mergeJobs } from './model.js';
import { today, addDays, nice, ago, daysBetween, valid } from './dates.js';
import { sampleJobs } from './sample.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let data = load(), view = 'board', query = '', dueOnly = false, draft = null;

function load() { try { const r = localStorage.getItem(KEY); if (r) return normalize(JSON.parse(r)); } catch (e) { console.warn(e); } return null; }
function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { toast('Could not save in this browser'); } }
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600); }
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
const stage = id => STAGES.find(s => s.id === id);
const matches = j => (!query || [j.company, j.role, j.location, j.notes, ...j.contacts.map(c => c.name)].join(' ').toLowerCase().includes(query)) && (!dueOnly || ['overdue', 'today'].includes(followUpState(j)));

// ---------- board ----------
function cardHTML(j) {
  const si = STAGE_IDS.indexOf(j.stage), prev = j.stage === 'rejected' ? STAGES[1] : STAGES[si - 1], next = STAGES[si + 1];
  const fu = followUpState(j), sal = salaryText(j);
  const when = j.stage === 'wishlist' ? `Saved ${ago(j.added)}` : j.stage === 'interview' && j.interview ? `Interview ${valid(j.interview) && daysBetween(today(), j.interview) >= 0 ? ago(j.interview) : nice(j.interview)}` : (j.stage === 'offer' || j.stage === 'rejected') && j.decision ? `${stage(j.stage).label} ${ago(j.decision)}` : j.applied ? `Applied ${ago(j.applied)}` : '';
  const fuTxt = fu === 'overdue' ? `Follow-up overdue (${nice(j.followUp)})` : fu === 'today' ? 'Follow up today' : fu === 'soon' ? `Follow up ${ago(j.followUp)}` : '';
  return `<article class="jcard" draggable="true" data-id="${j.id}" style="--c:${stage(j.stage).color}">
    <button type="button" class="open" data-act="edit" data-id="${j.id}" aria-label="Open ${esc(j.company || 'job')}${j.role ? ', ' + esc(j.role) : ''}"></button>
    <span class="prio" aria-label="Priority ${j.priority} of 3">${'★'.repeat(j.priority)}<span class="off">${'★'.repeat(3 - j.priority)}</span></span>
    <div class="co">${esc(j.company || 'Untitled company')}</div>
    <div class="ro">${esc(j.role)}</div>
    <div class="meta">${j.location ? `<span>${esc(j.location)}</span>` : ''}${sal ? `<span>${esc(sal)}</span>` : ''}${when ? `<span>${esc(when)}</span>` : ''}${j.contacts.length ? `<span>${j.contacts.length} contact${j.contacts.length > 1 ? 's' : ''}</span>` : ''}</div>
    ${fuTxt ? `<span class="badge ${fu}">⏰ ${esc(fuTxt)}</span>` : ''}
    <div class="mv">${prev ? `<button type="button" data-act="move" data-id="${j.id}" data-to="${prev.id}" aria-label="Move ${esc(j.company)} back to ${prev.label}">← ${prev.label}</button>` : ''}${next ? `<button type="button" data-act="move" data-id="${j.id}" data-to="${next.id}" aria-label="Move ${esc(j.company)} to ${next.label}">${next.label} →</button>` : ''}</div>
  </article>`;
}
function renderBoard() {
  const jobs = data.jobs.filter(matches);
  $('#board').innerHTML = STAGES.map(s => {
    const list = jobs.filter(j => j.stage === s.id).sort((a, b) => b.priority - a.priority || (b.applied || b.added).localeCompare(a.applied || a.added));
    return `<div class="col" data-stage="${s.id}" aria-labelledby="col-${s.id}">
      <div class="col-h"><span class="dot" style="background:${s.color}"></span><h2 id="col-${s.id}">${s.label}</h2><span class="n" aria-label="${list.length} jobs">${list.length}</span></div>
      <div class="col-list">${list.length ? list.map(cardHTML).join('') : `<div class="col-empty">${query || dueOnly ? 'No matches' : 'Drag a job here'}</div>`}</div>
      ${s.id === 'wishlist' || s.id === 'applied' ? `<button type="button" class="add-in-col" data-act="new" data-stage="${s.id}">+ Add to ${s.label}</button>` : ''}
    </div>`;
  }).join('');
}
function renderDue() {
  const due = dueFollowUps(data.jobs);
  if (!due.length) { $('#due').innerHTML = dueOnly ? `<button type="button" class="pill ok" data-act="due-filter">Showing follow-ups only · show all</button>` : ''; return; }
  $('#due').innerHTML = `<button type="button" class="pill ${due.some(j => followUpState(j) === 'overdue') ? 'bad' : 'warn'}" data-act="due-filter" aria-pressed="${dueOnly}">⏰ ${due.length} follow-up${due.length > 1 ? 's' : ''} due${dueOnly ? ' · show all' : ''}</button>` +
    due.slice(0, 3).map(j => `<span class="hint">${esc(j.company)}: <button type="button" class="chip" data-act="fu-done" data-id="${j.id}" aria-label="Mark follow-up with ${esc(j.company)} done">Done</button> <button type="button" class="chip" data-act="fu-snooze" data-id="${j.id}" aria-label="Snooze ${esc(j.company)} follow-up 3 days">+3 days</button></span>`).join('');
}

// ---------- stats ----------
function renderStats() {
  const s = stats(data.jobs), max = Math.max(1, ...Object.values(s.byStage)), wmax = Math.max(1, ...s.weeks.map(w => w.count));
  const kpi = (v, l, sub) => `<div class="card kpi"><div class="v">${v}</div><div class="l">${l}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
  $('#stats').innerHTML = `<div class="kpis">
      ${kpi(s.total, 'Jobs tracked', `${s.active} active`)}
      ${kpi(s.applied, 'Applications sent', s.weeks[7].count ? `${s.weeks[7].count} this week` : 'none yet this week')}
      ${kpi(s.responseRate + '%', 'Response rate', `${s.responded} of ${s.applied} heard back`)}
      ${kpi(s.interviewRate + '%', 'Interview rate', `${s.interviews} reached an interview`)}
      ${kpi(s.offers, 'Offers', s.offerRate ? `${s.offerRate}% of applications` : '')}
      ${kpi(s.avgDaysToResponse === null ? '–' : s.avgDaysToResponse + 'd', 'Avg. time to reply', 'from applying to first answer')}
    </div>
    <div class="charts">
      <div class="card chart"><h3>Jobs by stage</h3>${STAGES.map(st => `<div class="hbar"><span>${st.label}</span><span class="track"><span style="width:${100 * s.byStage[st.id] / max}%;background:${st.color}"></span></span><b>${s.byStage[st.id]}</b></div>`).join('')}</div>
      <div class="card chart funnel"><h3>Funnel</h3>
        ${[['Applied', s.applied, '#2563eb'], ['Heard back', s.responded, '#0891b2'], ['Interviewed', s.interviews, '#7c3aed'], ['Offer', s.offers, '#15803d']].map(([l, n, c]) => `<div class="hbar"><span>${l}</span><span class="track"><span style="width:${s.applied ? 100 * n / s.applied : 0}%;background:${c}"></span></span><b>${n}${s.applied ? ` <small style="color:#94a3b8;font-weight:600">${Math.round(100 * n / s.applied)}%</small>` : ''}</b></div>`).join('')}
        <p class="note">“Heard back” counts any answer after applying: an interview, an offer or a rejection.</p></div>
      <div class="card chart" style="grid-column:1/-1"><h3>Applications per week</h3>
        <div class="weeks" role="img" aria-label="Applications per week for the last 8 weeks: ${s.weeks.map(w => w.count).join(', ')}">${s.weeks.map(w => `<div class="wk"><span class="c">${w.count || ''}</span><span class="bar" style="height:${Math.round(110 * w.count / wmax)}px"></span><span class="d">${nice(w.start)}</span></div>`).join('')}</div></div>
    </div>`;
}
function render() { renderDue(); if (view === 'board') renderBoard(); else renderStats(); }

// ---------- editor ----------
const F = (k, label, type = 'text', extra = '') => `<label class="field"><span>${label}</span><input type="${type}" data-f="${k}" value="${esc(draft[k])}" ${extra}></label>`;
function openEditor(job, isNew) {
  draft = JSON.parse(JSON.stringify(job)); draft._new = isNew;
  const dlg = $('#editor');
  dlg.innerHTML = `<form method="dialog" id="edForm" novalidate>
    <div class="ed-h"><h2 id="edTitle">${isNew ? 'Add a job' : 'Edit job'}</h2><button type="button" class="icon-btn" data-act="ed-close" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>
    <div class="ed-b">
      <div class="grid2">${F('company', 'Company', 'text', 'required autocomplete="organization"')}${F('role', 'Role')}</div>
      <div class="grid2">${F('location', 'Location')}${F('link', 'Job posting link', 'url', 'placeholder="https://"')}</div>
      <div class="grid2">
        <label class="field"><span>Stage</span><select data-f="stage">${STAGES.map(s => `<option value="${s.id}" ${draft.stage === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}</select></label>
        <div class="field"><span id="prioLbl">Priority</span><div class="stars" role="radiogroup" aria-labelledby="prioLbl">${[1, 2, 3].map(n => `<button type="button" role="radio" aria-checked="${draft.priority === n}" aria-label="${n} star${n > 1 ? 's' : ''}" data-act="prio" data-v="${n}" class="${draft.priority >= n ? 'on' : ''}">★</button>`).join('')}</div></div>
      </div>
      <fieldset><legend>Salary range</legend><div class="sal">
        <label class="field"><span class="sr-only">Minimum</span><input type="number" min="0" inputmode="numeric" data-f="salaryMin" value="${esc(draft.salaryMin)}" placeholder="Min"></label>
        <label class="field"><span class="sr-only">Maximum</span><input type="number" min="0" inputmode="numeric" data-f="salaryMax" value="${esc(draft.salaryMax)}" placeholder="Max"></label>
        <label class="field"><span class="sr-only">Per</span><select data-f="salaryPeriod"><option value="year" ${draft.salaryPeriod === 'year' ? 'selected' : ''}>per year</option><option value="hour" ${draft.salaryPeriod === 'hour' ? 'selected' : ''}>per hour</option></select></label>
      </div></fieldset>
      <fieldset><legend>Dates</legend><div class="grid3">
        ${F('applied', 'Applied', 'date')}${F('interview', 'Interview', 'date')}${F('decision', 'Decision', 'date')}
      </div></fieldset>
      <div class="field"><span>Follow-up reminder</span><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        <input type="date" data-f="followUp" value="${esc(draft.followUp)}" aria-label="Follow-up date" style="max-width:190px">
        ${[3, 7, 14].map(n => `<button type="button" class="chip" data-act="fu-in" data-v="${n}">In ${n} days</button>`).join('')}<button type="button" class="chip" data-act="fu-clear">None</button></div>
        <small class="hint">Shows as a reminder here when it is due. Nothing is sent anywhere.</small></div>
      <label class="field"><span>Notes</span><textarea data-f="notes" rows="4" placeholder="Interview prep, questions to ask, what they said…">${esc(draft.notes)}</textarea></label>
      <fieldset><legend>Contacts</legend><div id="contacts" style="display:flex;flex-direction:column;gap:8px"></div>
        <div><button type="button" class="btn sm" data-act="c-add" style="margin-top:8px">+ Add contact</button></div></fieldset>
      ${!isNew && draft.history.length ? `<div><div class="label" style="margin-bottom:6px">History</div><div class="hist">${draft.history.map(h => `<span>${stage(h.stage).label} · ${nice(h.date)}</span>`).join('')}</div></div>` : ''}
    </div>
    <div class="ed-f">${isNew ? '' : `<button type="button" class="btn danger left" data-act="ed-delete">Delete</button>`}<button type="button" class="btn" data-act="ed-close">Cancel</button><button type="submit" class="btn primary" data-act="ed-save">Save</button></div>
  </form>`;
  renderContacts();
  dlg.showModal();
  setTimeout(() => dlg.querySelector('[data-f="company"]').focus(), 30);
}
function renderContacts() {
  $('#contacts').innerHTML = draft.contacts.length ? draft.contacts.map((c, i) => `<div class="contact">
      <label class="field"><span>Name</span><input data-c="${i}" data-k="name" value="${esc(c.name)}"></label>
      <label class="field"><span>Title</span><input data-c="${i}" data-k="title" value="${esc(c.title)}"></label>
      <button type="button" class="icon-btn" data-act="c-del" data-i="${i}" aria-label="Remove contact ${esc(c.name)}" style="align-self:end"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
      <label class="field"><span>Email</span><input type="email" data-c="${i}" data-k="email" value="${esc(c.email)}"></label>
      <label class="field"><span>Phone</span><input type="tel" data-c="${i}" data-k="phone" value="${esc(c.phone)}"></label>
      <span></span>
      <label class="field wide"><span>Note</span><input data-c="${i}" data-k="note" value="${esc(c.note)}"></label></div>`).join('') : '<span class="hint">Recruiters, hiring managers, referrals.</span>';
}
function saveDraft() {
  if (!draft.company.trim() && !draft.role.trim()) { toast('Add at least a company or a role'); $('[data-f="company"]').focus(); return false; }
  const isNew = draft._new; delete draft._new;
  const clean = normalizeJob(draft);
  const old = data.jobs.find(j => j.id === clean.id);
  if (old && old.stage !== draft.stage) { const s = draft.stage; clean.stage = old.stage; clean.history = old.history; moveJob(clean, s); }
  if (isNew) { if (clean.stage !== 'wishlist') { const s = clean.stage; clean.stage = 'wishlist'; clean.history = [{ stage: 'wishlist', date: today() }]; moveJob(clean, s); clean.history = clean.history.filter(h => h.stage !== 'wishlist'); } data.jobs.push(clean); }
  else data.jobs[data.jobs.findIndex(j => j.id === clean.id)] = clean;
  save(); render(); toast(isNew ? 'Job added' : 'Saved'); return true;
}

// ---------- events ----------
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'search') { query = t.value.trim().toLowerCase(); render(); return; }
  if (!draft) return;
  if (t.dataset.f) draft[t.dataset.f] = t.value;
  if (t.dataset.c !== undefined) draft.contacts[+t.dataset.c][t.dataset.k] = t.value;
});
document.addEventListener('change', e => {
  if (e.target.id === 'importFile') importJson(e.target);
  if (e.target.id === 'mergeFile') importMerge(e.target);
  else if (draft && e.target.dataset.f) draft[e.target.dataset.f] = e.target.value;
});
document.addEventListener('submit', e => { if (e.target.id === 'edForm') { e.preventDefault(); if (saveDraft()) { $('#editor').close(); draft = null; } } });
$('#editor').addEventListener('close', () => { draft = null; });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) { const m = $('#fileMenu'); if (m.open && !m.contains(e.target)) m.open = false; return; }
  const m = $('#fileMenu'); if (m.contains(b)) m.open = false; else if (m.open) m.open = false;
  const a = b.dataset.act, job = b.dataset.id && data.jobs.find(j => j.id === b.dataset.id);
  switch (a) {
    case 'new': openEditor(newJob({ stage: b.dataset.stage || 'wishlist' }), true); break;
    case 'edit': openEditor(job, false); break;
    case 'move': moveJob(job, b.dataset.to); save(); render(); toast(`${job.company || 'Job'} moved to ${stage(b.dataset.to).label}`); document.querySelector(`.jcard[data-id="${job.id}"] .open`)?.focus(); break;
    case 'due-filter': dueOnly = !dueOnly; if (view !== 'board') setView('board'); render(); break;
    case 'fu-done': job.followUp = ''; save(); render(); toast('Follow-up marked done'); break;
    case 'fu-snooze': job.followUp = addDays(today(), 3); save(); render(); toast('Snoozed 3 days'); break;
    case 'prio': draft.priority = +b.dataset.v; b.parentElement.querySelectorAll('button').forEach(x => { x.classList.toggle('on', +x.dataset.v <= draft.priority); x.setAttribute('aria-checked', x === b); }); break;
    case 'fu-in': draft.followUp = addDays(today(), +b.dataset.v); $('[data-f="followUp"]').value = draft.followUp; break;
    case 'fu-clear': draft.followUp = ''; $('[data-f="followUp"]').value = ''; break;
    case 'c-add': draft.contacts.push({ id: uid(), name: '', title: '', email: '', phone: '', note: '' }); renderContacts(); $('#contacts .contact:last-child input').focus(); break;
    case 'c-del': draft.contacts.splice(+b.dataset.i, 1); renderContacts(); break;
    case 'ed-close': $('#editor').close(); break;
    case 'ed-delete': if (confirm(`Delete ${draft.company || 'this job'}?`)) { data.jobs = data.jobs.filter(j => j.id !== draft.id); save(); $('#editor').close(); render(); toast('Job deleted'); } break;
    case 'csv': download(new Blob(['\ufeff' + toCSV(data.jobs)], { type: 'text/csv' }), `job-applications-${today()}.csv`); toast('Spreadsheet exported'); break;
    case 'export-json': download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `job-tracker-backup-${today()}.json`); toast('Backup saved'); break;
    case 'sample': if (!data.jobs.length || confirm('Replace your jobs with the sample jobs? (Save a backup first to keep yours.)')) { data = sampleJobs(); save(); render(); toast('Sample loaded: every company and person is invented'); } break;
    case 'clear': if (confirm('Delete every job and start over? This cannot be undone.')) { data = { v: 1, jobs: [] }; save(); render(); toast('Board cleared'); } break;
  }
});
async function importMerge(inp) {
  const f = inp.files[0]; inp.value = ''; if (!f) return;
  let incoming; try { incoming = parseImport(await f.text(), f.name); } catch (e) { toast('Could not read that file. Use a tracker backup (.json), a tracker CSV or a Job Finder export.'); return; }
  if (!incoming.length) { toast('No jobs found in that file'); return; }
  const r = mergeJobs(data.jobs, incoming); data.jobs = r.jobs; save(); render();
  const dup = r.updated + r.skipped;
  toast(`Imported ${r.added} new job${r.added === 1 ? '' : 's'}` + (dup ? `, ${dup} already on your board${r.updated ? ` (${r.updated} updated)` : ''}` : ''));
}
async function importJson(inp) {
  const f = inp.files[0]; inp.value = ''; if (!f) return;
  if (data.jobs.length && !confirm('Opening a backup replaces your board. To add jobs instead, use Import and merge. Continue?')) return;
  try { data = normalize(JSON.parse(await f.text())); save(); render(); toast(`Backup opened: ${data.jobs.length} jobs`); } catch (e) { toast('That file is not a Job Application Tracker backup'); }
}
function setView(v) {
  view = v;
  document.querySelectorAll('.tabs [role=tab]').forEach(t => t.setAttribute('aria-selected', t.dataset.view === v));
  $('#board').hidden = v !== 'board'; $('#stats').hidden = v !== 'stats'; render();
}
document.querySelectorAll('.tabs [role=tab]').forEach(t => t.addEventListener('click', () => setView(t.dataset.view)));

// drag and drop between columns
let dragId = null;
document.addEventListener('dragstart', e => { const c = e.target.closest?.('.jcard'); if (!c) return; dragId = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); });
document.addEventListener('dragover', e => { if (!dragId) return; const col = e.target.closest('.col'); document.querySelectorAll('.col.over').forEach(c => c !== col && c.classList.remove('over')); if (!col) return; e.preventDefault(); col.classList.add('over'); });
document.addEventListener('drop', e => {
  if (!dragId) return; const col = e.target.closest('.col'); if (!col) return; e.preventDefault();
  const job = data.jobs.find(j => j.id === dragId), to = col.dataset.stage; dragId = null;
  if (job && job.stage !== to) { moveJob(job, to); save(); toast(`${job.company || 'Job'} moved to ${stage(to).label}`); }
  render();
});
document.addEventListener('dragend', () => { dragId = null; document.querySelectorAll('.col.over,.jcard.dragging').forEach(n => n.classList.remove('over', 'dragging')); });

// start
if (!data) { data = sampleJobs(); setTimeout(() => toast('Showing sample jobs with invented companies. Use File → Start over for a blank board.'), 300); }
render();
window.__tracker = { get data() { return data; } };
