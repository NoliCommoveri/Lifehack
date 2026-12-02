// Coming back to a screen puts her where she was on it (Jen, Dec 2: "make it sticky"), the same in
// the app (screens/ui.js) and the prototype. A new screen starts at the top. memo is a list of
// { screen, y } kept for the session; going forward adds where she was, going back takes it off.
export const BACK_SPOTS = 30;
export function backSpot(memo, from, to, y) {
  const last = memo[memo.length - 1];
  if (last && last.screen === to) { memo.pop(); return last.y; }
  if (from) memo.push({ screen: from, y: Math.max(0, Math.round(y || 0)) });
  if (memo.length > BACK_SPOTS) memo.splice(0, memo.length - BACK_SPOTS);
  return 0;
}

// A fold she taps (anything with aria-expanded: a contact, a family, Went, a bucket) stays where it
// was on her screen while the page redraws, so opening or closing one above it never makes her jump
// (Jen, Dec 2). Runs before the tap itself, on the app's and the prototype's page alike.
const FOLD_KEYS = ['id', 'i', 'k', 'v', 'y', 'd'];
// screenOf() → the screen she's on, so a tap that moves her to another screen is left alone.
export function holdFolds(root, screenOf, win = globalThis) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest?.('[aria-expanded][data-act]');
    if (!b) return;
    const q = (v) => (win.CSS?.escape ? win.CSS.escape(v) : String(v).replace(/"/g, '\\"'));
    const sel = `[data-act="${q(b.dataset.act)}"]` + FOLD_KEYS.filter((k) => b.dataset[k] != null).map((k) => `[data-${k}="${q(b.dataset[k])}"]`).join('');
    const top = b.getBoundingClientRect().top, was = screenOf();
    win.requestAnimationFrame(() => {
      if (screenOf() !== was) return; // she moved to another screen
      const now = root.querySelector(sel), d = now ? now.getBoundingClientRect().top - top : 0;
      if (d) win.scrollBy(0, d);
    });
  }, true);
}
