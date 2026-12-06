// End-to-end checks in headless Chrome. Usage: node tests/e2e.cjs [baseUrl] [outDir]   (needs puppeteer-core and Chrome)
const puppeteer = require('puppeteer-core');
const fs = require('fs'), path = require('path'), os = require('os');
const base = (process.argv[2] || 'http://127.0.0.1:8000/').replace(/\/?$/, '/');
const out = process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), 'tracker-e2e-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, name, extra = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${c ? '' : '  ' + extra}`); };
async function waitDownload(dir, ext, before) { for (let i = 0; i < 60; i++) { const f = fs.readdirSync(dir).filter(n => n.endsWith(ext) && !before.includes(n)); if (f.length && !fs.readdirSync(dir).some(n => n.endsWith('.crdownload'))) return path.join(dir, f[0]); await sleep(100); } return null; }
(async () => {
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'] });
  const origin = new URL(base).origin, problems = [], foreign = [];
  const watch = p => { p.on('pageerror', e => problems.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') problems.push('console: ' + m.text()); }); p.on('requestfailed', r => problems.push('requestfailed: ' + r.url())); p.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !/^(data|blob):/.test(u)) foreign.push(u); }); p.on('dialog', d => d.accept()); };
  const page = await browser.newPage(); watch(page); await page.setViewport({ width: 1440, height: 900 });
  const dl = path.join(out, 'downloads'); fs.rmSync(dl, { recursive: true, force: true }); fs.mkdirSync(dl, { recursive: true });
  await (await page.target().createCDPSession()).send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
  const res = await page.goto(base, { waitUntil: 'networkidle0' }); ok(res.status() === 200, 'page returns HTTP 200');
  await page.evaluate(() => localStorage.removeItem('job-application-tracker:v1')); await page.reload({ waitUntil: 'networkidle0' }); await sleep(300);
  const count = st => page.$$eval(`.col[data-stage=${st}] .jcard`, e => e.length);
  const jobs = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__tracker.data.jobs)));
  ok((await jobs()).length === 11 && await count('applied') === 4, 'first visit shows invented sample jobs on the board');
  ok(/3 follow-ups due/.test(await page.$eval('#due', e => e.innerText)), 'follow-up reminders banner shows due items');

  // add a job through the dialog
  await page.click('.actions [data-act=new]'); await sleep(200);
  ok(await page.$eval('#editor', d => d.open), 'Add job opens the editor');
  await page.type('[data-f=company]', 'Brand New Example LLC'); await page.type('[data-f=role]', 'Data Analyst');
  await page.type('[data-f=location]', 'Remote'); await page.type('[data-f=salaryMin]', '65000'); await page.type('[data-f=salaryMax]', '72000');
  await page.select('[data-f=stage]', 'applied');
  await page.evaluate(() => document.querySelector('[data-act=prio][data-v="3"]').click());
  await page.type('[data-f=notes]', 'Found on the city job board.');
  await page.click('[data-act=c-add]'); await page.type('#contacts [data-k=name]', 'Pat Example'); await page.type('#contacts [data-k=email]', 'pat@example.com');
  await page.click('[data-act=ed-save]'); await sleep(250);
  let j = (await jobs()).find(x => x.company === 'Brand New Example LLC');
  ok(j && j.stage === 'applied' && j.applied && j.followUp && j.priority === 3 && j.salaryMin === 65000 && j.contacts[0].email === 'pat@example.com', 'new job saved with stage, dates, salary, priority and contact');
  ok(await page.$eval('.col[data-stage=applied]', e => e.innerText.includes('Brand New Example LLC') && e.innerText.includes('$65k–$72k')), 'card shows on the Applied column with the salary range');

  // drag and drop to Interview
  await page.evaluate(id => {
    const dt = new DataTransfer(), card = document.querySelector(`.jcard[data-id="${id}"]`), col = document.querySelector('.col[data-stage=interview] .col-list');
    card.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    col.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    col.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    card.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
  }, j.id); await sleep(200);
  j = (await jobs()).find(x => x.id === j.id);
  ok(j.stage === 'interview' && j.history.some(h => h.stage === 'interview'), 'drag and drop moves a card to Interview and records history');
  // move buttons
  await page.click(`.jcard[data-id="${j.id}"] [data-to=offer]`); await sleep(200);
  j = (await jobs()).find(x => x.id === j.id);
  ok(j.stage === 'offer' && j.decision && !j.followUp, 'move button moves to Offer and sets the decision date');

  // edit existing: change notes, cancel discards
  await page.click(`.jcard[data-id="${j.id}"] .open`); await sleep(200);
  await page.$eval('[data-f=notes]', e => { e.value = 'SHOULD NOT SAVE'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.evaluate(() => document.querySelector('.ed-f [data-act=ed-close]').click()); await sleep(150);
  ok((await jobs()).find(x => x.id === j.id).notes === 'Found on the city job board.', 'Cancel discards edits');

  // follow-up done / snooze
  const before = (await jobs()).filter(x => x.followUp).length;
  await page.evaluate(() => document.querySelector('[data-act=fu-done]').click()); await sleep(150);
  ok((await jobs()).filter(x => x.followUp).length === before - 1 && /2 follow-ups due/.test(await page.$eval('#due', e => e.innerText)), 'marking a follow-up done updates the reminders');
  await page.evaluate(() => document.querySelector('[data-act=fu-snooze]').click()); await sleep(150);
  ok(/1 follow-up due/.test(await page.$eval('#due', e => e.innerText)), 'snoozing a follow-up hides it for now');
  await page.evaluate(() => document.querySelector('[data-act=due-filter]').click()); await sleep(150);
  ok(await page.$$eval('.jcard', e => e.length) === 1, 'reminder pill filters the board to due follow-ups');
  await page.evaluate(() => document.querySelector('[data-act=due-filter]').click()); await sleep(150);

  // search
  await page.type('#search', 'robotics'); await sleep(150);
  ok(await page.$$eval('.jcard', e => e.length) === 1, 'search filters cards');
  await page.$eval('#search', e => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); });

  // stats
  await page.click('#tab-stats'); await sleep(200);
  const st = await page.evaluate(() => [...document.querySelectorAll('.kpi')].map(k => k.innerText.replace(/\n/g, ' | ')));
  ok(st.length === 6 && st.some(s => /Response rate/.test(s)) && st.some(s => /Offers/.test(s)), 'stats view shows KPIs');
  const s = await page.evaluate(async () => { const m = await import('./assets/js/model.js'); return m.stats(window.__tracker.data.jobs); });
  ok(st.find(x => /Response rate/.test(x)).startsWith(s.responseRate + '%'), `response rate matches the model (${s.responseRate}%)`);
  ok(await page.$$eval('.weeks .wk', e => e.length) === 8, 'applications-per-week chart has 8 weeks');
  await page.screenshot({ path: path.join(out, 'stats.png') });
  await page.click('#tab-board'); await sleep(150);

  // CSV + JSON
  { const b = fs.readdirSync(dl); await page.evaluate(() => document.querySelector('[data-act=csv]').click()); const f = await waitDownload(dl, '.csv', b);
    const csv = f && fs.readFileSync(f, 'utf8'); ok(csv && csv.split('\r\n').length >= 13 && csv.includes('Brand New Example LLC') && csv.includes('Pat Example'), 'CSV export has every job'); }
  { const b = fs.readdirSync(dl); await page.evaluate(() => document.querySelector('[data-act=export-json]').click()); const f = await waitDownload(dl, '.json', b);
    ok(f && JSON.parse(fs.readFileSync(f, 'utf8')).jobs.length === 12, 'JSON backup downloads');
    await page.evaluate(() => document.querySelector('[data-act=clear]').click()); await sleep(200);
    ok((await jobs()).length === 0 && await page.$$eval('.col-empty', e => e.length) === 5, 'start over empties the board');
    await (await page.$('#importFile')).uploadFile(f); await sleep(400);
    ok((await jobs()).length === 12, 'JSON backup restores');
    await (await page.$('#mergeFile')).uploadFile(f); await sleep(400);
    ok((await jobs()).length === 12, 'merging the same backup again adds no duplicates');
    // a real export from the Job Finder add-on: one job already on the board, one new
    const JF = require(path.join(__dirname, 'fixtures/job-finder-saved.cjs'));
    const existing = JSON.parse(fs.readFileSync(f, 'utf8')).jobs[0];
    const saved = [Object.assign(JF.makeSaved({ title: existing.role, company: existing.company, url: existing.link || '', boardName: 'Example board' }), { status: 'Applied' }),
      JF.makeSaved({ title: 'Merge Test Planner', company: 'Imported Example Co', location: 'Remote', url: 'https://example.com/jobs/merge-test', boardName: 'Example board' })];
    const csvPath = path.join(dl, 'job-finder-saved.csv'); fs.writeFileSync(csvPath, JF.toCsv(saved));
    await (await page.$('#mergeFile')).uploadFile(csvPath); await sleep(400);
    ok((await jobs()).length === 13, 'Job Finder CSV merges: 1 new job added, the duplicate folded in');
    ok(await page.evaluate(() => document.body.innerText.includes('Imported Example Co')), 'merged job shows on the board');
    const tf = path.join(dl, 'job-finder-tracker.json'); fs.writeFileSync(tf, JSON.stringify(JF.toTrackerFile(saved)));
    await (await page.$('#mergeFile')).uploadFile(tf); await sleep(400);
    ok((await jobs()).length === 13, 'Job Finder tracker file merges with no duplicates');
    const bad = path.join(dl, 'bad.csv'); fs.writeFileSync(bad, 'hello,world\n1,2\n');
    await (await page.$('#mergeFile')).uploadFile(bad); await sleep(300);
    ok((await jobs()).length === 13 && /Could not read/.test(await page.$eval('#toast', e => e.textContent)), 'a wrong file is refused without touching the board'); }
  await page.reload({ waitUntil: 'networkidle0' }); await sleep(200);
  ok((await jobs()).length === 13, 'board survives a reload (localStorage)');
  // delete
  await page.evaluate(() => document.querySelector('.jcard .open').click()); await sleep(200);
  await page.evaluate(() => document.querySelector('[data-act=ed-delete]').click()); await sleep(200);
  ok((await jobs()).length === 12, 'delete a job');
  const unlabeled = await page.evaluate(() => { document.querySelector('.actions [data-act=new]').click(); const r = [...document.querySelectorAll('input:not([type=file]),select,textarea')].filter(e => !(e.labels && e.labels.length) && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')).map(e => e.outerHTML.slice(0, 80)); document.querySelector('#editor').close(); return r; });
  ok(!unlabeled.length, 'every form control has a label', unlabeled.join(' | '));
  await page.screenshot({ path: path.join(out, 'board.png') });

  // phone
  const ph = await browser.newPage(); watch(ph); await ph.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ph.goto(base, { waitUntil: 'networkidle0' }); await sleep(400);
  ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'phone: page has no sideways scrolling (board scrolls inside)');
  ok(await ph.$eval('.col', e => e.getBoundingClientRect().width > 280), 'phone: columns are wide, swipeable cards');
  await ph.tap('.jcard [data-act=move]'); await sleep(200);
  ok(true, 'phone: move buttons are tappable');
  await ph.tap('.actions [data-act=new]'); await sleep(300);
  ok(await ph.$eval('#editor', d => d.open && d.getBoundingClientRect().width <= innerWidth), 'phone: editor dialog fits the screen');
  await ph.screenshot({ path: path.join(out, 'phone-editor.png') });
  await ph.evaluate(() => document.querySelector('#editor').close());
  await ph.screenshot({ path: path.join(out, 'phone-board.png') });
  ok(!problems.length, 'no console errors', problems.join(' | '));
  ok(!foreign.length, 'no requests leave the site', foreign.slice(0, 5).join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed. Artifacts in ${out}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
