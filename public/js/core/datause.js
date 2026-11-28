// Data use (Fix 4): what this phone sends to and gets from Lifehack's server, by month.
// Kept on this phone only (device meta, never synced; store.js counts). Settings → Data use shows it.
// Sizes are the request and response bodies plus an allowance for headers, so it reads "about".

export const HEADER_BYTES = 600; // a request and its answer's headers, roughly, each way together

// The month in her time zone, not the phone's or UTC.
export const monthOf = (d = new Date(), timeZone = 'America/New_York') =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit' }).format(d).slice(0, 7);

// Adds one request to this month's total. Keeps this month and last month.
export function addUse(usage, up, down, now = new Date(), timeZone) {
  const month = monthOf(now, timeZone);
  const u = usage && usage.month === month ? { ...usage } : { month, up: 0, down: 0, requests: 0, last: usage?.month ? { month: usage.month, up: usage.up, down: usage.down, requests: usage.requests } : usage?.last ?? null };
  u.up += up; u.down += down; u.requests += 1;
  return u;
}

export function bytesText(n) {
  if (n < 1024) return `${Math.round(n)} bytes`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
