<div align="center">

<a href="https://bigo47025.github.io/job-application-tracker/"><img src="docs/hero.png" alt="Job Application Tracker screenshot" width="100%"></a>

# Job Application Tracker

**Drag jobs from Wishlist to Offer, get follow-up reminders and see your real response rate.**

<a href="https://bigo47025.github.io/job-application-tracker/"><img alt="Live demo" src="https://img.shields.io/badge/Live_demo-open-2563eb?style=for-the-badge&logo=githubpages&logoColor=white"></a>
<img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black">
<img alt="HTML5" src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white">
<img alt="CSS" src="https://img.shields.io/badge/CSS-663399?style=for-the-badge&logo=css&logoColor=white">
<a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-3fb950?style=for-the-badge"></a>

### [Open the live app →](https://bigo47025.github.io/job-application-tracker/)

</div>

A free kanban board for your job search. Drag jobs from **Wishlist → Applied → Interview → Offer** (or **Rejected**), keep notes, contacts and salary ranges in one place, get follow-up reminders, and see your real response rate. No sign-up; everything stays in your browser.

## Features

| Area | What you get |
| --- | --- |
| **Board** | Five columns with drag and drop, plus ← / → move buttons on every card for keyboard and phone use. Cards show company, role, location, salary range, priority stars and how long ago you applied |
| **Job details** | Company, role, location, posting link, stage, priority, salary range (per year or per hour), applied / interview / decision dates, notes and any number of **contacts** (name, title, email, phone, note), plus an automatic stage history |
| **Smart dates** | Moving a job to Applied fills in today's date and sets a follow-up for a week later; Offer and Rejected record the decision date and clear the reminder |
| **Follow-up reminders** | A banner lists follow-ups that are due or overdue, with **Done** and **+3 days** buttons. Tap it to show only those jobs. Cards show overdue / today / soon badges. Reminders are in-app only; nothing is sent anywhere |
| **Stats** | Response rate, interview rate, offers, average days to a reply, jobs by stage, a funnel, and applications per week for the last 8 weeks |
| **Search** | Filter by company, role, location, notes or contact name |
| **Export** | CSV spreadsheet (opens in Excel or Google Sheets, safe against formula injection) and JSON backup / restore |
| **Import and merge** | **File → Import and merge** adds jobs from a tracker backup (.json), a tracker CSV, or the [Job Finder add-on](https://bigo47025.github.io/job-finder-extension/)'s CSV or tracker file *without replacing your board*. Duplicates (same posting link, or same company and role) are folded into the existing card: empty fields are filled, notes and contacts are added, and the stage only moves forward. Importing the same file twice changes nothing |
| **Everywhere** | Swipeable full-width columns on phones, accessible dialog editor, every field labeled |

## Screenshots

Screenshots use the built-in sample jobs. **Every company, person and contact detail is invented.**

| Stats | Job details |
| :---: | :---: |
| <img src="docs/screenshots/stats.png" width="440" alt="Stats view with response rate, funnel and applications per week"> | <img src="docs/screenshots/job-editor.png" width="400" alt="Job editor with salary, dates, follow-up and notes"> |

<p align="center"><img src="docs/screenshots/phone.png" width="420" alt="Board and stats on a phone"></p>

## How it works

- `assets/js/model.js` holds the rules: moving between stages, follow-up states, stats and CSV. It has no DOM code and is covered by unit tests.
- **Response rate** counts any answer after applying (an interview, an offer or a rejection) out of all jobs you applied to. Interview rate counts jobs that reached an interview or offer.
- Dates are stored as plain `YYYY-MM-DD` strings so time zones and daylight saving never shift them.

## Privacy

No server, no account, no analytics, no third-party requests. Your board lives in this browser's localStorage (`job-application-tracker:v1`). Use **File → Save a backup** to move it to another device.

## Tech

- JavaScript (ES modules)
- HTML
- CSS
- localStorage
- No build step, no framework, no server: static files on GitHub Pages

## Run locally

```sh
git clone https://github.com/Bigo47025/job-application-tracker.git
cd job-application-tracker
```

```sh
python3 -m http.server 8080   # then open http://localhost:8080
```

#### Tests

```sh
npm test                                   # 15 unit tests: stage moves, reminders, stats, CSV escaping and round trip, merge and de-duplication
npm i --no-save puppeteer-core
node tests/e2e.cjs http://127.0.0.1:8080/  # 34 end-to-end checks in headless Chrome, incl. merging a real Job Finder export
```

## Project structure

```text
job-application-tracker/
├── assets/
│   ├── css/  # styles
│   │   ├── app.css
│   │   ├── base.css
│   │   └── fonts.css
│   ├── img/  # icons and images
│   │   ├── icon-192.png
│   │   ├── icon-512.png
│   │   └── icon.svg
│   ├── js/  # app code
│   │   ├── app.js
│   │   ├── dates.js
│   │   ├── model.js
│   │   └── sample.js
│   └── vendor/  (5 files)
├── docs/
│   ├── screenshots/  # screenshots used in this README
│   │   ├── job-editor.png
│   │   ├── phone.png
│   │   └── stats.png
│   ├── hero.png  # README hero image
│   └── social-preview.png  # 1280×640 link preview image
├── tests/  # automated tests
│   ├── fixtures/job-finder-saved.cjs  # the Job Finder add-on's export code, used to make test files
│   ├── e2e.cjs
│   └── model.test.mjs
├── index.html  # the page (GitHub Pages serves it from the repo root)
├── LICENSE  # MIT
└── package.json
```

## Credits and sources

### Credits

- [Inter](https://github.com/rsms/inter) font (SIL Open Font License 1.1), bundled in `assets/vendor/fonts/`.

## Part of a free career toolkit

All six run in the browser with no sign-up and cross-link in their footers:
[Resume Builder](https://bigo47025.github.io/resume-builder/) · [Cover Letter Builder](https://bigo47025.github.io/cover-letter-builder/) · [Job Application Tracker](https://bigo47025.github.io/job-application-tracker/) · [Job Finder add-on](https://bigo47025.github.io/job-finder-extension/) · [Job Post Decoder](https://bigo47025.github.io/job-post-decoder/) · [Interview Prep Cards](https://bigo47025.github.io/interview-prep-cards/)

## License

Released under the [MIT License](LICENSE).
