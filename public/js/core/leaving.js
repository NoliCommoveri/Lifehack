// Leaving a screen or the app (Jen, Dec 2): her phone's Back button, and how long Lifehack stays
// open after she leaves it. Shared by the app and the prototype, so both behave the same.

// ---------- Back ----------
// Her phone's Back button goes back a screen inside Lifehack, as the arrow at the top does:
// partway through Add, the step before (what she typed is kept); on a screen with the arrow, where
// the arrow goes; on Calendar, Health, More or Add's first step, Today. On Today it does nothing,
// so Lifehack never closes by accident (Jen, Dec 2). A screen with no menu (the recovery sheet,
// the setup questions) stays as it is. Returns the button to tap, or null for "stay".
export function backTap(rootEl, screen) {
  if (screen === 'today') return null;
  return rootEl.querySelector('[data-act="addBack"]')
    || rootEl.querySelector('header.bar [aria-label="Back"]')
    || rootEl.querySelector('nav.menu button'); // Today is the menu's first button
}

// ---------- Lock Lifehack after ----------
// How long Lifehack stays open after she leaves it (switches app, turns the screen off, or the
// phone closes it in the background). A choice for each phone, in Settings. "End of the day" locks
// once the date changes in her time zone.
export const LOCK_CHOICES = [[5, '5 min'], [30, '30 min'], [60, '1 hour'], [240, '4 hours'], ['day', 'End of the day']];
export const LOCK_DEFAULT = 60;
export const lockChoice = (v) => (LOCK_CHOICES.some(([c]) => c === v) ? v : LOCK_DEFAULT);
// Has she been away long enough that it locks? `leftAt` (ms) and `leftDay` (her date) say when she left.
export function lockDue({ after, leftAt, leftDay, now, today }) {
  after = lockChoice(after);
  // The phone's clock was set back to before she left: how long she's been away can't be known.
  if (now < leftAt - 60 * 1000) return true;
  if (after === 'day') return today !== leftDay;
  return now - leftAt > after * 60 * 1000;
}
