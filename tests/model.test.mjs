// Unit tests for the tracker logic. Run: node tests/model.test.mjs  (Node 18+, no dependencies)
import assert from 'node:assert/strict';
import { newJob, moveJob, stats, followUpState, dueFollowUps, normalize, toCSV, salaryText } from '../assets/js/model.js';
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
console.log(`\n${n} tests passed`);
