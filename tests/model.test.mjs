// Unit tests for the tracker logic. Run: node tests/model.test.mjs  (Node 18+, no dependencies)
import assert from 'node:assert/strict';
import { newJob, moveJob, stats, followUpState, dueFollowUps, normalize, toCSV, salaryText, fromCSV, parseImport, mergeJobs, parseCSV } from '../assets/js/model.js';
import fs from 'node:fs';
import { addDays, daysBetween } from '../assets/js/dates.js';
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  ' + name); };
const D = '2026-03-10';

t('moving to Applied sets the applied date and a 7-day follow-up', () => {
  const j = newJob({ company: 'A' }); moveJob(j, 'applied', D);
  assert.equal(j.applied, D); assert.equal(j.followUp, addDays(D, 7)); assert.equal(j.history.at(-1).stage, 'applied');
});
t('moving to Offer/Rejected sets the decision date and clears the follow-up', () => {
  const j = newJob(); moveJob(j, 'applied', D); moveJob(j, 'rejected', addDays(D, 9));
  assert.equal(j.decision, addDays(D, 9)); assert.equal(j.followUp, '');
});
t('moving to the same stage is a no-op', () => { const j = newJob(); const h = j.history.length; moveJob(j, 'wishlist', D); assert.equal(j.history.length, h); });
t('follow-up states', () => {
  const j = newJob({ stage: 'applied', followUp: D });
  assert.equal(followUpState(j, addDays(D, 1)), 'overdue'); assert.equal(followUpState(j, D), 'today');
  assert.equal(followUpState(j, addDays(D, -2)), 'soon'); assert.equal(followUpState(j, addDays(D, -5)), 'later');
  assert.equal(followUpState({ ...j, stage: 'offer' }, D), null);
  assert.equal(dueFollowUps([j, newJob({ stage: 'applied', followUp: addDays(D, 4) })], D).length, 1);
});
t('stats: response, interview and offer rates', () => {
  const mk = (path) => { const j = newJob(); let d = D; for (const s of path) { d = addDays(d, 5); moveJob(j, s, d); } return j; };
  const jobs = [mk([]), mk(['applied']), mk(['applied']), mk(['applied', 'rejected']), mk(['applied', 'interview']), mk(['applied', 'interview', 'offer'])];
  const s = stats(jobs, addDays(D, 30));
  assert.equal(s.total, 6); assert.equal(s.applied, 5); assert.equal(s.responded, 3); assert.equal(s.responseRate, 60);
  assert.equal(s.interviews, 2); assert.equal(s.interviewRate, 40); assert.equal(s.offers, 1); assert.equal(s.offerRate, 20);
  assert.equal(s.avgDaysToResponse, 5); assert.equal(s.byStage.applied, 2); assert.equal(s.weeks.length, 8);
});
t('stats on an empty board do not divide by zero', () => { const s = stats([], D); assert.equal(s.responseRate, 0); assert.equal(s.avgDaysToResponse, null); });
t('weekly buckets start on Monday', () => {
  const j = newJob(); moveJob(j, 'applied', '2026-03-11'); // a Wednesday
  const s = stats([j], '2026-03-15'); // Sunday of the same week
  assert.equal(s.weeks.at(-1).start, '2026-03-09'); assert.equal(s.weeks.at(-1).count, 1);
});
t('normalize cleans bad input and rejects non-tracker files', () => {
  const d = normalize({ jobs: [{ company: 'X', stage: 'nope', priority: 9, salaryMin: '-5', applied: 'yesterday', contacts: [{ name: 'Q' }] }] });
  assert.equal(d.jobs[0].stage, 'wishlist'); assert.equal(d.jobs[0].priority, 2); assert.equal(d.jobs[0].salaryMin, 0); assert.equal(d.jobs[0].applied, ''); assert.equal(d.jobs[0].contacts[0].name, 'Q');
  assert.throws(() => normalize({ foo: 1 }));
});
t('CSV quotes commas/quotes and neutralizes formula injection', () => {
  const csv = toCSV([newJob({ company: 'Acme, "Inc"', role: '=HYPERLINK("x")', notes: 'line1\nline2' })]);
  assert.ok(csv.includes('"Acme, ""Inc"""')); assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`)); assert.ok(csv.includes('"line1\nline2"'));
  assert.equal(csv.split('\r\n')[0].split(',')[0], 'company');
});
t('salary text', () => {
  assert.equal(salaryText({ salaryMin: 70000, salaryMax: 82000, salaryPeriod: 'year' }), '$70k–$82k');
  assert.equal(salaryText({ salaryMin: 28, salaryMax: 32, salaryPeriod: 'hour' }), '$28–$32/hr');
  assert.equal(salaryText({ salaryMin: 90000, salaryMax: 90000, salaryPeriod: 'year' }), '$90k');
  assert.equal(salaryText({ salaryMin: '', salaryMax: '', salaryPeriod: 'year' }), '');
});
t('daysBetween across a DST change', () => assert.equal(daysBetween('2026-03-07', '2026-03-09'), 2));
t('CSV round trip keeps every field, contacts and stage', () => {
  const j = newJob({ company: 'Acme, Inc', role: '=Analyst', stage: 'interview', salaryMin: 70000, salaryMax: 80000, notes: 'two\nlines', link: 'https://example.com/a', contacts: [{ id: 'c', name: 'Pat', title: 'Recruiter', email: 'pat@example.com', phone: '(555) 010-0101', note: '' }] });
  const back = fromCSV(toCSV([j]))[0];
  assert.equal(back.company, 'Acme, Inc'); assert.equal(back.role, '=Analyst'); assert.equal(back.stage, 'interview'); assert.equal(back.salaryMax, 80000); assert.equal(back.notes, 'two\nlines');
  assert.equal(back.contacts[0].email, 'pat@example.com'); assert.equal(back.contacts[0].title, 'Recruiter'); assert.equal(back.contacts[0].phone, '(555) 010-0101');
});
t('reads the Job Finder add-on CSV and tracker file', () => {
  const csv = 'company,role,stage,priority,location,link,salaryMin,salaryMax,salaryPeriod,added,applied,interview,decision,followUp,contacts,notes\r\nExample Robotics,Operations Manager,Wishlist,2,Remote,https://example.com/jobs/1,,,year,2026-12-01,,,,,,"Saved with Job Finder from: Example board"\r\nSample Co,Analyst,Applied,2,,https://example.com/jobs/2,,,year,2026-12-02,2026-12-03,,,,,\r\n';
  const a = parseImport(csv, 'saved-jobs.csv'); assert.equal(a.length, 2); assert.equal(a[1].stage, 'applied'); assert.equal(a[1].applied, '2026-12-03');
  const file = { v: 1, jobs: [{ id: 'jfx', company: 'Example Robotics', role: 'Operations Manager', stage: 'wishlist', link: 'https://example.com/jobs/1', added: '2026-12-01', history: [{ stage: 'wishlist', date: '2026-12-01' }], contacts: [] }] };
  assert.equal(parseImport(JSON.stringify(file), 'x.json')[0].company, 'Example Robotics');
  assert.throws(() => parseImport('just,some\nwords,here', 'x.csv'));
});
t('merge adds new jobs, folds duplicates and never loses data', () => {
  const mine = [newJob({ company: 'Example Robotics', role: 'Operations Manager', stage: 'applied', applied: '2026-12-02', notes: 'Met the recruiter', link: 'https://www.example.com/jobs/1/' })];
  const inc = [newJob({ company: 'Example Robotics', role: 'Ops Manager (renamed)', stage: 'interview', location: 'Remote', link: 'http://example.com/jobs/1?utm=x', notes: 'From add-on' }),
    newJob({ company: 'example robotics', role: 'Operations  Manager', stage: 'wishlist' }), newJob({ company: 'New Co', role: 'Planner' }), newJob({ company: 'New Co', role: 'Planner' })];
  const r = mergeJobs(mine, inc);
  assert.equal(r.jobs.length, 2); assert.equal(r.added, 1); assert.equal(r.updated, 1); assert.equal(r.skipped, 2);
  const m = r.jobs[0]; assert.equal(m.role, 'Operations Manager'); assert.equal(m.stage, 'interview'); assert.equal(m.location, 'Remote'); assert.match(m.notes, /Met the recruiter[\s\S]*From add-on/); assert.equal(m.applied, '2026-12-02');
  assert.equal(mine[0].stage, 'applied', 'input not mutated');
  const again = mergeJobs(r.jobs, inc); assert.equal(again.added + again.updated, 0, 'importing twice changes nothing');
});
t('CSV parser handles BOM, CRLF and quoted newlines', () => assert.deepEqual(parseCSV('\ufeffa,b\r\n"x\r\ny","q""q"\r\n'), [['a', 'b'], ['x\r\ny', 'q"q']]));
console.log(`\n${n} tests passed`);
