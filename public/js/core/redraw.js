// When a sync may redraw the screen she's on (Session 1 steps 1 and 6).
// Settings redraws after every sync (it shows the last sync and data use); the other screens
// that only show information redraw when the sync brought changes. Never while she's typing in
// a box, which a redraw would wipe (her first name in Settings), and never mid-move.
// My Collection's search, buckets and Scan aren't here: each says "Not in your collection yet", so
// each refreshes itself, even while she's typing (`refresh` in screens/collection.js).
export const LIVE_SCREENS = ['today', 'calendar', 'event', 'work', 'timeoff', 'contacts', 'contact', 'health', 'activity',
  'birthdays', 'bible', 'desserts', 'spending', 'money', 'tithes', 'titheHistory', 'food', 'more', 'own', 'cash', 'envPage', 'balances', 'collWish', 'collGL'];

export function shouldRedraw({ screen, pulled = 0, typing = false, moving = false }) {
  if (typing || moving) return false;
  return screen === 'settings' || (pulled > 0 && LIVE_SCREENS.includes(screen));
}
