// Sample jobs. Every company, person and contact detail here is invented. Dates are relative to today.
import { today, addDays } from './dates.js';
import { newJob, uid } from './model.js';
export function sampleJobs() {
  const t = today(), d = n => addDays(t, n);
  const J = (o, hist) => newJob({ ...o, history: hist.map(([stage, n]) => ({ stage, date: d(n) })) });
  return { v: 1, jobs: [
    J({ company: 'Example Robotics', role: 'Operations Manager', location: 'Springfield (hybrid)', stage: 'interview', priority: 3, salaryMin: 85000, salaryMax: 98000, added: d(-24), applied: d(-21), interview: d(2), followUp: d(3), link: 'https://example.com/jobs/ops-manager',
      notes: 'Second round on Thursday with the Director of Operations. Prep: the scheduling story and the dashboard numbers.', contacts: [{ id: uid(), name: 'Jamie Placeholder', title: 'Director of Operations', email: 'jamie@example.com', phone: '', note: 'Met at the regional meetup' }] },
      [['wishlist', -24], ['applied', -21], ['interview', -12]]),
    J({ company: 'Sample Supply Co.', role: 'Supply Chain Analyst', location: 'Remote', stage: 'applied', priority: 2, salaryMin: 72000, salaryMax: 80000, added: d(-12), applied: d(-10), followUp: d(-1), link: 'https://example.com/careers/analyst' }, [['wishlist', -12], ['applied', -10]]),
    J({ company: 'Fictional Foods Inc.', role: 'Logistics Coordinator', location: 'Riverton', stage: 'applied', priority: 2, salaryMin: 28, salaryMax: 32, salaryPeriod: 'hour', added: d(-6), applied: d(-6), followUp: d(0) }, [['applied', -6]]),
    J({ company: 'Placeholder Parts Inc.', role: 'Senior Operations Analyst', location: 'Riverton', stage: 'offer', priority: 3, salaryMin: 90000, salaryMax: 90000, added: d(-40), applied: d(-38), interview: d(-20), decision: d(-3),
      notes: 'Offer: $90k + 10% bonus. Decision due next Friday. Ask about remote Fridays.', contacts: [{ id: uid(), name: 'Morgan Sample', title: 'Recruiter', email: 'morgan@example.com', phone: '(555) 010-0177', note: '' }] },
      [['applied', -38], ['interview', -27], ['offer', -3]]),
    J({ company: 'Example Freight Co.', role: 'Dispatch Team Lead', location: 'Springfield', stage: 'rejected', priority: 1, added: d(-35), applied: d(-33), decision: d(-18), notes: 'Went with an internal candidate. Recruiter said to apply again in spring.' }, [['applied', -33], ['interview', -25], ['rejected', -18]]),
    J({ company: 'Demo Outfitters', role: 'Inventory Planner', location: 'Remote', stage: 'rejected', priority: 1, added: d(-30), applied: d(-29), decision: d(-15) }, [['applied', -29], ['rejected', -15]]),
    J({ company: 'Mock Mobility', role: 'Fleet Operations Analyst', location: 'Hybrid', stage: 'applied', priority: 2, salaryMin: 70000, salaryMax: 82000, added: d(-17), applied: d(-16), followUp: d(-5) }, [['applied', -16]]),
    J({ company: 'Test Kitchen Co.', role: 'Operations Analyst', location: 'Springfield', stage: 'interview', priority: 2, salaryMin: 68000, salaryMax: 75000, added: d(-15), applied: d(-14), interview: d(5), followUp: d(6) }, [['applied', -14], ['interview', -4]]),
    J({ company: 'Northstar Example Labs', role: 'Business Operations Associate', location: 'Remote', stage: 'wishlist', priority: 3, salaryMin: 75000, salaryMax: 88000, added: d(-2), link: 'https://example.com/jobs/bizops', notes: 'Referral possible through the analytics meetup.' }, [['wishlist', -2]]),
    J({ company: 'Sample Solar', role: 'Project Coordinator', location: 'Riverton', stage: 'wishlist', priority: 2, added: d(-1) }, [['wishlist', -1]]),
    J({ company: 'Example Air Cargo', role: 'Operations Planner', location: 'Onsite', stage: 'applied', priority: 1, added: d(-45), applied: d(-44), followUp: '' }, [['applied', -44]]),
  ] };
}
