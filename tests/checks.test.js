// Envelope history and checks not taken out yet (Nov 29, docs/MONEY-PROFILE-PLAN.md parts 1 and 2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amountOf, cleanMove, countedMove, movesOf, startId, startMove, withAmounts } from '../public/js/core/cash.js';
import { checkNoIn, checkTitle, cleanCheck, heldCharges, looksLikeCheck, lostChecks, matchChecks, oldChecks, pendingTotal, registerOf, toSpend } from '../public/js/core/checks.js';
import { billHints } from '../public/js/core/bank.js';

const env = (id, amount, extra = {}) => ({ id, data: { name: id, amount, tithe: false, ...extra } });
const mv = (id, envId, date, amount, extra = {}) => ({ id, data: { env: envId, date, at: 1, amount, note: '', ...extra } });

test('an old envelope counts its amount until it has moves; then only the moves count', () => {
  const e = env('gifts', 60);
  assert.equal(amountOf(e, []), 60);
  const start = startMove(e, [], '2026-11-29');
  assert.deepEqual(start, { id: 'start-gifts', data: { env: 'gifts', date: '2026-11-29', at: 0, amount: 60, note: 'Starting amount', start: true } });
  const moves = [start, mv('m1', 'gifts', '2026-12-01', -25, { note: 'Birthday card' })];
  assert.equal(amountOf(e, moves), 35);
  assert.equal(startMove(e, moves, '2026-12-02'), null); // only once
  // A new envelope's typed amount is its starting move the same way.
  assert.equal(amountOf(env('new', 0), []), 0);
});

test('two phones moving an old envelope over write the same starting record, so the cash is never doubled', () => {
  const e = env('feast', 200);
  const a = startMove(e, [], '2026-11-29'), b = startMove(e, [], '2026-11-30');
  assert.equal(a.id, b.id);
  assert.equal(a.id, startId('feast'));
  // Sync keeps one record per id: whichever wins, the total is 200 plus the two new lines.
  const merged = new Map([[a.id, a], [b.id, b]]);
  const moves = [...merged.values(), mv('p1', 'feast', '2026-11-30', -20), mv('p2', 'feast', '2026-11-30', 50)];
  assert.equal(amountOf(e, moves), 230);
  // A record id the Worker takes: 8 to 64 letters, digits, - and _.
  assert.match(startId('AbC-_123xyzQRS45'), /^[A-Za-z0-9_-]{8,64}$/);
});

test('history is newest first; put in, take out and I counted it', () => {
  const moves = [mv('a', 'g', '2026-11-27', 100, { note: 'From payday' }), mv('b', 'g', '2026-12-01', -25), mv('c', 'x', '2026-12-02', 5)];
  assert.deepEqual(movesOf('g', moves).map((m) => m.id), ['b', 'a']);
  assert.equal(cleanMove({ env: 'g', dir: 'in', amount: '$1,200.50', date: '2026-12-01', note: '  From   the ATM ' }).data.amount, 1200.5);
  assert.equal(cleanMove({ env: 'g', dir: 'in', amount: '5', date: '2026-12-01', note: '  From   the ATM ' }).data.note, 'From the ATM');
  assert.equal(cleanMove({ env: 'g', dir: 'out', amount: '25', date: '2026-12-01' }, 75).data.amount, -25);
  assert.match(cleanMove({ env: 'g', dir: 'out', amount: '80', date: '2026-12-01' }, 75).error, /only \$75\.00/);
  assert.match(cleanMove({ env: 'g', dir: 'in', amount: '', date: '2026-12-01' }).error, /how much/);
  assert.match(cleanMove({ env: 'g', dir: 'in', amount: '5', date: '' }).error, /day/);
  assert.deepEqual(countedMove({ env: 'g', counted: '72', date: '2026-12-02' }, 75).data.amount, -3);
  assert.equal(countedMove({ env: 'g', counted: '75.00', date: '2026-12-02' }, 75).same, true);
  assert.match(countedMove({ env: 'g', counted: 'lots', date: '2026-12-02' }, 75).error, /really/);
  assert.deepEqual(withAmounts([env('g', 0, { tithe: true })], moves), [{ id: 'g', name: 'g', tithe: true, amount: 75 }]);
});

// ---- checks ----
const chk = (id, data) => ({ id, data: { acct: 'wf', amount: 120, to: 'Church', checkNo: '', written: '2026-11-20', note: '', status: 'pending', clearedOn: '', auto: false, tx: null, notTx: [], from: null, ...data } });
const accts = (tx) => [{ id: 'wf', tx }, { id: 'ch', tx: [] }];
const t = (id, amount, day, desc = 'Check', pending = false) => ({ id, amount, desc, pending, day });

test('a check needs an account and an amount; the day is today unless she changes it', () => {
  const d = cleanCheck({ acct: 'wf', amount: '$120', to: ' Church ', checkNo: '#1042', written: '' }, '2026-11-29').data;
  assert.equal(d.amount, 120); assert.equal(d.to, 'Church'); assert.equal(d.checkNo, '1042'); assert.equal(d.written, '2026-11-29'); assert.equal(d.status, 'pending');
  assert.match(cleanCheck({ acct: '', amount: '5' }, '2026-11-29').error, /account/);
  assert.match(cleanCheck({ acct: 'wf', amount: '0' }, '2026-11-29').error, /how much/);
  assert.match(cleanCheck({ acct: 'wf', amount: '5', written: '2026-12-01' }, '2026-11-29').error, /after today/);
  assert.equal(checkTitle(d), 'Check 1042 · Church');
  assert.equal(checkTitle({ checkNo: '', to: '' }), 'Check or charge');
});

test('what she can spend: the balance minus checks not taken out yet', () => {
  const list = [chk('a', {}), chk('b', { amount: 30, acct: 'ch' }), chk('c', { status: 'cleared' }), chk('d', { status: 'cancelled' })];
  assert.equal(pendingTotal(list, 'wf'), 120);
  assert.equal(pendingTotal(list), 150);
  assert.equal(toSpend(719.98, 150), 569.98);
});

test('the check number in a bank description', () => {
  assert.equal(checkNoIn('CHECK 1042'), '1042');
  assert.equal(checkNoIn('CHK #01042'), '1042');
  assert.equal(checkNoIn('Check No. 1042 POSTED'), '1042');
  assert.equal(checkNoIn('KROGER #123'), '');
});

test('a pending charge takes the check out, so it never comes off twice', () => {
  const m = matchChecks([chk('a', {})], accts([t('p1', -120, '2026-11-24', 'CHECK', true)]));
  assert.deepEqual(m, { a: { key: 'wf|p1', day: '2026-11-24', pending: true, desc: 'CHECK' } });
});

test('matching: same account, within a cent, on or after the day written; oldest check first; number wins', () => {
  // Before it was written: no.
  assert.deepEqual(matchChecks([chk('a', {})], accts([t('x', -120, '2026-11-19')])), {});
  // Another account: no.
  assert.deepEqual(matchChecks([chk('a', { acct: 'ch' })], accts([t('x', -120, '2026-11-25')])), {});
  // Money in: no. A cent off: yes. Two cents: no.
  assert.deepEqual(matchChecks([chk('a', {})], accts([t('x', 120, '2026-11-25')])), {});
  assert.ok(matchChecks([chk('a', {})], accts([t('x', -120.004, '2026-11-25')])).a);
  assert.deepEqual(matchChecks([chk('a', {})], accts([t('x', -120.02, '2026-11-25')])), {});
  // Two checks for the same amount: the oldest written gets the first charge.
  const two = matchChecks([chk('new', { written: '2026-11-22' }), chk('old', { written: '2026-11-18' })], accts([t('x', -120, '2026-11-23'), t('y', -120, '2026-11-26')]));
  assert.equal(two.old.key, 'wf|x'); assert.equal(two.new.key, 'wf|y');
  // The check number wins over the amount, and a different number never matches.
  const n = matchChecks([chk('a', { checkNo: '1042' }), chk('b', { checkNo: '1043' })], accts([t('x', -120, '2026-11-23', 'CHECK 1043'), t('y', -120, '2026-11-24', 'CHECK 1042')]));
  assert.equal(n.a.key, 'wf|y'); assert.equal(n.b.key, 'wf|x');
  assert.deepEqual(matchChecks([chk('a', { checkNo: '1042' })], accts([t('x', -120, '2026-11-23', 'CHECK 1099')])), {});
  // "Not this one": that charge is never offered for that check again.
  assert.deepEqual(matchChecks([chk('a', { notTx: ['wf|x'] })], accts([t('x', -120, '2026-11-23')])), {});
  // A charge already held by something else isn't used.
  assert.deepEqual(matchChecks([chk('a', {})], accts([t('x', -120, '2026-11-23')]), new Set(['wf|x'])), {});
});

test('a cleared check keeps its charge, even when the bank gives the posted charge a new id', () => {
  const c = chk('a', { status: 'cleared', clearedOn: '2026-11-24', auto: true, tx: { key: 'wf|p1', day: '2026-11-24', pending: true } });
  assert.deepEqual([...heldCharges([c], accts([t('p1', -120, '2026-11-24', 'CHECK', true)]))], ['wf|p1']);
  const posted = accts([t('k', -120, '2026-11-23'), t('z9', -120, '2026-11-25')]);
  assert.deepEqual([...heldCharges([c], posted)], ['wf|z9']); // the one on or after its day
  // A charge a check holds isn't offered as "Looks paid" for a bill with the same amount.
  const snap = { accounts: [{ id: 'wf', tx: [{ id: 'z9', amount: -120, desc: 'CHECK', posted: Date.parse('2026-11-25T15:00:00Z') }] }] };
  const bill = [{ id: 'b1', nextDue: '2026-11-28', amount: 120, record: { name: 'Gas' }, payments: [] }];
  const opts = { today: '2026-11-29', tz: 'America/New_York' };
  assert.ok(billHints(snap, {}, bill, opts).b1);
  assert.deepEqual(billHints(snap, {}, bill, { ...opts, skip: heldCharges([c], [{ id: 'wf', tx: [t('z9', -120, '2026-11-25')] }]) }), {});
});

test('the register: open newest first, taken out for 30 days, old ones noted, lost accounts found', () => {
  const list = [
    chk('a', { written: '2026-11-20' }), chk('b', { written: '2026-11-25' }),
    chk('c', { status: 'cleared', clearedOn: '2026-11-10' }), chk('d', { status: 'cleared', clearedOn: '2026-10-01' }),
    chk('e', { status: 'cancelled' }), chk('f', { written: '2026-09-01', acct: 'gone' }),
  ];
  const r = registerOf(list, '2026-11-29', 'wf');
  assert.deepEqual(r.open.map((c) => c.id), ['b', 'a']);
  assert.deepEqual(r.cleared.map((c) => c.id), ['c']);
  assert.deepEqual(oldChecks(list, '2026-11-29').map((c) => c.id), ['f']);
  assert.deepEqual(lostChecks(list, ['wf', 'ch']).map((c) => c.id), ['f']);
});

test('by amount, only a bank line that looks like a check (Jen, Dec 1)', () => {
  // Her $120 check to the church was taken by a $120 transfer to her tithe account.
  assert.deepEqual(matchChecks([chk('a', {})], accts([t('x', -120, '2026-11-25', 'Online transfer to Truist', true)])), {});
  for (const d of ['ONLINE PAYMENT TO VISA', 'ZELLE TO JOAN', 'POS PURCHASE KROGER', 'CHECKCARD 1124 SHELL', 'ACH DEBIT GEICO']) assert.equal(looksLikeCheck(d), false, d);
  for (const d of ['CHECK', 'Check paid', 'CHK', '', 'SHARE DRAFT']) assert.equal(looksLikeCheck(d), true, d);
  assert.ok(matchChecks([chk('a', {})], accts([t('x', -120, '2026-11-25', '')])).a, 'a line with no words still can');
});
