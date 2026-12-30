// Hybrid logical clock (Fix 5). Orders edits correctly even when a phone's
// clock is off. Encoded as a fixed-width string so plain string comparison
// sorts correctly: 13-digit ms · 5-digit counter · deviceId.

const MAX_COUNTER = 99999;

export function createClock(deviceId, nowFn = () => Date.now()) {
  let last = 0, counter = 0;
  // The counter has five digits. A full one carries into the milliseconds: a sixth digit would sort wrongly.
  const carry = () => { if (counter > MAX_COUNTER) { last++; counter = 0; } };
  return {
    // Stamp a local edit.
    now() {
      const wall = nowFn();
      if (wall > last) { last = wall; counter = 0; } else { counter++; }
      carry();
      return encode(last, counter, deviceId);
    },
    // Fold in a stamp received from another device so later local edits sort after it.
    receive(stamp) {
      const r = decode(stamp), wall = nowFn();
      const max = Math.max(last, r.ms, wall);
      if (max === last && max === r.ms) counter = Math.max(counter, r.counter) + 1;
      else if (max === last) counter++;
      else if (max === r.ms) counter = r.counter + 1;
      else counter = 0;
      last = max;
      carry();
    },
  };
}

export function encode(ms, counter, deviceId) {
  return `${String(ms).padStart(13, '0')}-${String(counter).padStart(5, '0')}-${deviceId}`;
}

export function decode(stamp) {
  const [ms, counter, ...rest] = stamp.split('-');
  return { ms: Number(ms), counter: Number(counter), deviceId: rest.join('-') };
}

// Higher stamp wins.
export function newer(a, b) {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}
