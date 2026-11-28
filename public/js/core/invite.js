// Lifehack: reading the setup link. Plain code, no page or storage, so it's tested in Node.

// The invite from …/#invite=SECRET, read as typed: a password manager's symbols (+ & % #)
// would be mangled by URLSearchParams, and a stray space or line break from pasting is dropped.
export function inviteFromHash(hash = globalThis.location?.hash || '') {
  const m = /(?:^#|[#&])invite=(.*)$/s.exec(hash);
  if (!m) return '';
  let v = m[1];
  try { v = decodeURIComponent(v); } catch { /* not encoded: use it as is */ }
  return v.replace(/\s+/g, '');
}
