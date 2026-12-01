// Tony's service days: Tuesday first (his preference), then Friday (Dec 1, 2026).
// The Zapier "Scoopy Doo AVL - Online booking to Jobber" workflow re-checks every booking
// against the same ZIPs and days, so keep the two in step.
// Weekly / every-other-week / one-time customers stay on the day they start; twice-weekly
// customers get Tuesday and Friday, and can start on either.
export const SERVICE_ZIPS = [
  '28801', '28802', '28803', '28804', '28805', '28806', '28810', '28813', '28814', '28815', '28816',
  '28704', '28715', '28732', '28711', '28778', '28787', '28730', '28759', '28757', '28701', '28791', '28792',
];
export const SERVICE_DAYS = ['TU', 'FR'];

export const DAY_NAME = { MO: 'Monday', TU: 'Tuesday', WE: 'Wednesday', TH: 'Thursday', FR: 'Friday' };
const DOW_CODE = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

// Earliest first visit is this many days after today, so Tony sees it coming.
export const LEAD_DAYS = 2;
// Dates we skip (holidays or full days), as YYYY-MM-DD.
export const BLOCKED_DATES = ['2026-12-25', '2027-01-01'];

function easternToday() {
  // YYYY-MM-DD in Eastern time, whatever the visitor's clock zone is.
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}

function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n, 12));
  return dt.toISOString().slice(0, 10);
}

export function dayCodeOf(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return DOW_CODE[new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()];
}

export function inServiceArea(zip) {
  return SERVICE_ZIPS.includes(String(zip || '').slice(0, 5));
}

// The next `count` dates on one service day, at least LEAD_DAYS out.
function nextDatesOn(code, count, today) {
  const out = [];
  let iso = addDays(today, LEAD_DAYS);
  for (let i = 0; i < 60 && out.length < count; i += 1) {
    if (dayCodeOf(iso) === code && !BLOCKED_DATES.includes(iso)) out.push(iso);
    iso = addDays(iso, 1);
  }
  return out;
}

// Start dates to offer, grouped by day: Tuesdays first, then Fridays.
export function startDateGroups(zip, count = 3, today = easternToday()) {
  if (!inServiceArea(zip)) return [];
  return SERVICE_DAYS.map(code => ({ code, dates: nextDatesOn(code, count, today) }));
}

export function prettyDate(iso, opts = { weekday: 'long', month: 'long', day: 'numeric' }) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });
}
