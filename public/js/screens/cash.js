// Cash envelopes (Jen, Nov 29): cash she keeps at home for different things (an emergency fund,
// gifts), each with how much is in it. One marked For second tithe counts in her second tithe.
// Envelope history (Nov 29, docs/MONEY-PROFILE-PLAN.md part 2): each envelope has its own page
// with Put money in, Take money out, I counted it, and every line with the date and her note.
// Part of the screens (public/js/app.js is the router). The math is in core/cash.js.
import * as store from '../core/store.js';
import * as cash from '../core/cash.js';
import { expMoveId, lineNote } from '../core/expenses.js';
import { padPress, usd2 } from '../core/money.js';
import { icon } from '../icons.js';
import { canEdit, esc, offerUndo, render, set, shortDay, st, toast, today, VIEW_ONLY, withMenu } from './ui.js';

export async function loadCash() {
  st.cash = await store.all('cash');
  st.cashMoves = await store.all('cash_moves');
}
const moves = () => st.cashMoves || [];
export const envAmount = (r) => cash.amountOf(r, moves());
const list = () => cash.withAmounts(st.cash || [], moves());
export const cashTotal = () => cash.cashTotal(list());
// Her second tithe envelopes, for Tithes: [{ id, name, tithe, amount }]
export const titheEnvelopes = () => list().filter((e) => e.tithe);
// Every envelope, for Paid with on a calendar item's expense (session 7): [{ id, name, tithe, amount }]
export const allEnvelopes = () => cash.sortEnvelopes(st.cash || []).map((r) => ({ id: r.id, name: r.data.name, tithe: !!r.data.tithe, amount: envAmount(r) }));
// Paid with (session 7, shared by a second tithe expense and a calendar item's expense): Card or
// bank (picked to start), or an envelope, which a line then comes out of. `act` is the form's tap
// name (data-e holds the envelope id, '' for Card or bank); `back` is cash already in the envelope
// from this same expense (when changing one), so "now" counts it.
export function paidWithHtml(envs, picked, amount, act, back = 0) {
  if (!envs.length) return '';
  const env = envs.find((e) => e.id === picked) || null, have = env ? env.amount + back : 0;
  return `<section class="card stack"><p class="label" style="margin:0">Paid with</p><div class="chips" role="group" aria-label="Paid with"><button class="chip" data-act="${act}" data-e="" aria-pressed="${!env}">Card or bank</button>${envs.map((e) => `<button class="chip" data-act="${act}" data-e="${esc(e.id)}" aria-pressed="${env?.id === e.id}">${esc(e.name)}</button>`).join('')}</div>
    ${env ? `<p class="muted small" style="margin:0">It comes out of ${esc(env.name)}: ${esc(usd2(have))} now.${amount > have + 0.004 ? ` That's ${esc(usd2(amount - have))} more than is in it.` : ''}</p>` : ''}</section>`;
}
const dayText = (iso) => shortDay(iso).slice(0, 9); // "Tue 12/01"

// ---- writing lines (Tithes uses these too) ----
// Keeps the envelope record's amount in step, for a phone still on an older version.
async function syncAmount(r) {
  const amount = envAmount(r);
  if (Math.abs((r.data.amount || 0) - amount) < 0.005) return;
  const data = { ...r.data, amount };
  await store.put('cash', data, { id: r.id });
  st.cash = (st.cash || []).map((x) => (x.id === r.id ? { ...x, data } : x));
}
const keep = (rec) => { st.cashMoves = [...moves().filter((m) => m.id !== rec.id), rec]; };
// Adds a line to an envelope. Its first line also writes the "Starting amount" it had.
export async function addMove(r, data, { id } = {}) {
  const start = cash.startMove(r, moves(), today());
  if (start) { await store.put('cash_moves', start.data, { id: start.id, date: start.data.date }); keep({ ...start, table: 'cash_moves', date: start.data.date }); }
  const mid = await store.put('cash_moves', data, { id, date: data.date });
  keep({ id: mid, table: 'cash_moves', date: data.date, data });
  await syncAmount(r);
  return mid;
}
export async function removeMove(id) {
  const m = moves().find((x) => x.id === id);
  if (!m) return null;
  await store.remove(id);
  st.cashMoves = moves().filter((x) => x.id !== id);
  const r = (st.cash || []).find((x) => x.id === m.data.env);
  if (r) await syncAmount(r);
  return m;
}
export async function restoreMove(m) {
  await store.put('cash_moves', m.data, { id: m.id, date: m.data.date });
  keep(m);
  const r = (st.cash || []).find((x) => x.id === m.data.env);
  if (r) await syncAmount(r);
}

// The expense of a car service or a big purchase (its own record, `id`): saved with the line it takes
// out of its envelope, or taken off with it (data: null). Returns a function that puts back what was
// there before, for Undo. Which cost may be an expense at all is each one's own rule (core/car.js,
// core/purchases.js).
export async function saveExpense(id, data) {
  const was = (st.expenses ||= []).find((r) => r.id === id) || null;
  const oldLine = was ? await removeMove(expMoveId(id)) : null;
  if (data) {
    await store.put('expenses', data, { id, date: data.date });
    st.expenses = [...st.expenses.filter((r) => r.id !== id), { id, table: 'expenses', date: data.date, data }];
    const env = data.env ? (st.cash || []).find((r) => r.id === data.env) : null;
    const used = env ? cash.spendFrom({ amount: envAmount(env) }, data.amount).used : 0;
    if (used) await addMove(env, { env: env.id, date: data.date, at: Date.now(), amount: -used, note: lineNote(data.title, ''), from: { expense: id } }, { id: expMoveId(id) });
  } else if (was) {
    await store.remove(id);
    st.expenses = st.expenses.filter((r) => r.id !== id);
  }
  return async () => {
    await removeMove(expMoveId(id));
    if (was) { await store.put('expenses', was.data, { id, date: was.data.date }); st.expenses = [...st.expenses.filter((r) => r.id !== id), was]; }
    else if ((st.expenses || []).some((r) => r.id === id)) { await store.remove(id); st.expenses = st.expenses.filter((r) => r.id !== id); }
    if (oldLine) await restoreMove(oldLine);
  };
}

// Money's Cash tile (Jen, Nov 29): the total and how many envelopes, or "Add your cash".
export function cashTileHtml() {
  const n = (st.cash || []).length;
  return `<button class="tile t-teal" data-act="cashOpen" data-back="money">${icon('money', 28)}<span class="tt">Cash</span><span class="small">${n ? `<span class="money">${esc(usd2(cashTotal()))}</span> in ${n} envelope${n === 1 ? '' : 's'}` : 'Add your cash'}</span></button>`;
}

export function cashHtml() {
  const rows = cash.sortEnvelopes(st.cash || []).map((r) => `<button class="evrow" data-act="envPage" data-id="${esc(r.id)}"><span class="what">${esc(r.data.name)}${r.data.tithe ? '<div class="muted small" style="font-weight:400">For second tithe</div>' : ''}</span><span class="money">${esc(usd2(envAmount(r)))}</span><span class="chev">${icon('chevron')}</span></button>`).join('');
  return `<main class="screen">
    <section class="card">${rows ? `${rows}<div class="kv total"><span>Cash</span><span class="money">${esc(usd2(cashTotal()))}</span></div>` : '<p class="muted" style="margin:0">No envelopes yet.</p>'}</section>
    ${canEdit() && (st.cash || []).length < cash.MAX_ENVELOPES ? `<button class="btn main" data-act="envOpen">${icon('plus', 24)} Add an envelope</button>` : ''}
    <p class="muted small">Envelopes marked For second tithe count toward your second tithe.</p></main>`;
}

// One envelope: how much is in it, the two big buttons, and its history.
export function envPageHtml() {
  const r = (st.cash || []).find((x) => x.id === st.envId);
  if (!r) return '<main class="screen"><p>Deleted.</p><button class="btn2" data-act="go" data-to="cash">Back</button></main>';
  const lines = cash.movesOf(r.id, moves()).filter((m) => !(m.data.start && !m.data.amount));
  const old = !moves().some((m) => m.data.env === r.id) && r.data.amount;
  const row = (m) => `<button class="evrow" data-act="envLine" data-id="${esc(m.id)}" ${canEdit() ? '' : 'disabled'}><span class="what">${esc(dayText(m.data.date))}<div class="muted small" style="font-weight:400">${esc(m.data.note || (m.data.amount > 0 ? 'Put in' : 'Took out'))}</div></span><span class="money">${m.data.amount > 0 ? '+' : '−'}${esc(usd2(Math.abs(m.data.amount)))}</span></button>`;
  return `<main class="screen">
    <section class="card stack" style="text-align:center"><p class="label" style="margin:0">${r.data.tithe ? 'For second tithe' : 'In it now'}</p><div class="amount money">${esc(usd2(envAmount(r)))}</div></section>
    ${canEdit() ? `<div class="row"><button class="btn main" style="flex:1" data-act="envMove" data-dir="in">${icon('plus', 22)} Put money in</button><button class="btn main" style="flex:1" data-act="envMove" data-dir="out">Take money out</button></div>` : ''}
    <section class="card"><p class="label">History</p>${lines.length ? lines.map(row).join('') : old ? `<div class="kv"><span>Starting amount</span><span class="money">${esc(usd2(r.data.amount))}</span></div>` : '<p class="muted" style="margin:0">No activity</p>'}</section>
    ${canEdit() ? `<button class="btn2" data-act="envCount">Count cash</button>
    <button class="btn2" data-act="envOpen" data-id="${esc(r.id)}">Edit envelope</button>` : ''}
    <button class="btn2" data-act="go" data-to="${esc(st.envBack || 'cash')}">Back</button></main>`;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
const pad = (act) => `<div class="numpad">${KEYS.map((k) => `<button data-act="${act}" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div>`;
// Put money in or take money out: the number pad, when, and a note.
export function envMoveHtml() {
  const x = st.envMv, r = (st.cash || []).find((e) => e.id === x.env);
  return `<main class="screen">
    <section class="card stack"><div class="amount money" aria-live="polite">${esc(usd2(Number(x.pad || 0)))}</div>${pad('envPad')}
      <p class="muted small" style="margin:0">${esc(r?.data.name || '')}: ${esc(usd2(r ? envAmount(r) : 0))} now.</p></section>
    <label class="stack"><span class="label">When</span><input class="input" type="date" data-mvf="date" value="${esc(x.date)}" max="${esc(today())}"></label>
    <label class="stack"><span class="label">Note (optional)</span><input class="input" data-mvf="note" maxlength="60" autocomplete="off" placeholder="${x.dir === 'in' ? 'For example From payday' : 'For example Birthday card'}" value="${esc(x.note)}"></label>
    ${st.msg ? `<p class="bad" role="alert">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="envMoveSave" ${Number(x.pad || 0) > 0 ? '' : 'disabled'}>Save</button>
    <button class="btn2" data-act="envPage" data-id="${esc(x.env)}">Cancel</button></main>`;
}
// "I counted it": what's really there.
export function envCountHtml() {
  const x = st.envMv, r = (st.cash || []).find((e) => e.id === x.env);
  return `<main class="screen">
    <p>How much is in ${esc(r?.data.name || 'it')} now? The difference is added to the history.</p>
    <section class="card stack"><div class="amount money" aria-live="polite">${esc(usd2(Number(x.pad || 0)))}</div>${pad('envPad')}
      <p class="muted small" style="margin:0">Lifehack has ${esc(usd2(r ? envAmount(r) : 0))}.</p></section>
    ${st.msg ? `<p class="bad" role="alert">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="envCountSave">Save</button>
    <button class="btn2" data-act="envPage" data-id="${esc(x.env)}">Cancel</button></main>`;
}
// One line of the history: change its note, or delete it.
export function envLineHtml() {
  const m = moves().find((x) => x.id === st.envLineId);
  if (!m) return '<main class="screen"><p>This line was deleted.</p><button class="btn2" data-act="go" data-to="cash">Back</button></main>';
  const linked = !!m.data.from, start = !!m.data.start;
  return `<main class="screen">
    <section class="card"><div class="kv"><span>${esc(dayText(m.data.date))}</span><strong class="money">${m.data.amount > 0 ? '+' : '−'}${esc(usd2(Math.abs(m.data.amount)))}</strong></div></section>
    ${start ? `<p class="muted">This is how much was in it when its history started.${canEdit() ? ' To correct it, use Count cash.' : ''}</p>`
    : `<label class="stack"><span class="label">Note</span><input class="input" data-mvf="note" maxlength="60" autocomplete="off" value="${esc(st.envMv?.note ?? m.data.note)}"></label>
    <button class="btn main" data-act="envLineSave">Save</button>
    ${linked ? '<p class="muted small">This came from a second tithe expense. To put the cash back, delete that expense on Tithes.</p>' : '<button class="btn2" data-act="envLineDelete">Delete this line</button>'}`}
    <button class="btn2" data-act="envPage" data-id="${esc(m.data.env)}">Back</button></main>`;
}

export function envEditHtml() {
  const d = st.envDraft;
  return `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" data-envf="name" maxlength="30" autocomplete="off" placeholder="For example Emergency fund" value="${esc(d.name)}"></label>
    ${d.id ? '' : `<label class="stack"><span class="label">How much cash is in it now</span><input class="input money" data-envf="amount" inputmode="decimal" autocomplete="off" placeholder="For example 200" value="${esc(d.amount)}"></label>`}
    <section class="card stack"><p class="label" style="margin:0">Is it for second tithe?</p>
      <div class="row seg" role="group" aria-label="For second tithe"><button class="chip" data-act="envTithe" data-v="1" aria-pressed="${!!d.tithe}">Yes, second tithe</button><button class="chip" data-act="envTithe" data-v="" aria-pressed="${!d.tithe}">No</button></div></section>
    ${st.msg ? `<p class="bad" role="alert">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="envSave">Save</button>
    ${d.id ? '<button class="btn2" data-act="envRemove">Remove this envelope</button>' : ''}
    <button class="btn2" data-act="${d.id ? 'envPage' : 'go'}" data-id="${esc(d.id || '')}" data-to="${esc(d.back || 'cash')}">Cancel</button></main>`;
}

export async function cashAction(act, b) {
  const d = b.dataset;
  switch (act) {
    case 'cashOpen': st.cashBack = d.back || 'money'; set({ screen: 'cash', msg: '' }); return true;
    // Back goes where she came from: Cash, or My money places (session 3d). Its own pages keep it.
    case 'envPage': st.envId = d.id; st.envMv = null; st.envBack = d.back || (/^env/.test(st.screen) ? st.envBack : 'cash'); set({ screen: 'envPage', msg: '' }); return true;
    case 'envOpen': {
      if (!canEdit()) { toast(VIEW_ONLY); return true; }
      const r = (st.cash || []).find((x) => x.id === d.id);
      st.envDraft = r ? { id: r.id, name: r.data.name, amount: String(envAmount(r)), tithe: !!r.data.tithe } : { id: null, name: '', amount: '', tithe: false, back: d.back || 'cash' };
      store.startFrom(st.envDraft, r?.id);
      set({ screen: 'envEdit', msg: '' }); return true;
    }
    case 'envTithe': st.envDraft.tithe = !!d.v; set({}); return true;
    case 'envSave': {
      const x = st.envDraft, others = (st.cash || []).filter((r) => r.id !== x.id).map((r) => r.data);
      const was = (st.cash || []).find((r) => r.id === x.id);
      const { data, error } = cash.cleanEnvelope({ ...x, amount: was ? envAmount(was) : x.amount }, others);
      if (error) { set({ msg: error }); return true; }
      const id = await store.put('cash', data, { id: x.id || undefined, from: x });
      const rec = { id, table: 'cash', data };
      st.cash = [...(st.cash || []).filter((r) => r.id !== id), rec];
      // A new envelope's history starts with the cash she typed.
      if (!was && data.amount) { const s = cash.startMove(rec, moves(), today()); await store.put('cash_moves', s.data, { id: s.id, date: s.data.date }); keep({ ...s, table: 'cash_moves', date: s.data.date }); }
      const back = x.back || 'cash';
      st.envDraft = null; st.envId = id;
      set({ screen: was ? 'envPage' : back, msg: '' });
      offerUndo(`Saved ${data.name}${was ? '' : `: ${usd2(data.amount)}`}.`, async () => {
        if (was) { await store.put('cash', was.data, { id }); st.cash = st.cash.map((r) => (r.id === id ? was : r)); }
        else { await store.remove(id); st.cash = st.cash.filter((r) => r.id !== id); await removeMove(cash.startId(id)); }
      });
      return true;
    }
    case 'envRemove': {
      const r = (st.cash || []).find((x) => x.id === st.envDraft?.id);
      if (!r) return true;
      const gone = moves().filter((m) => m.data.env === r.id);
      await store.remove(r.id); st.cash = st.cash.filter((x) => x.id !== r.id); st.envDraft = null;
      for (const m of gone) await store.remove(m.id);
      st.cashMoves = moves().filter((m) => m.data.env !== r.id);
      set({ screen: st.envBack === 'places' ? 'places' : 'cash', msg: '' });
      offerUndo(`Removed ${r.data.name}.`, async () => { await store.put('cash', r.data, { id: r.id }); st.cash = [...st.cash, r]; for (const m of gone) await restoreMove(m); });
      return true;
    }
    // ---- history ----
    case 'envMove': st.envMv = { env: st.envId, dir: d.dir, pad: '', date: today(), note: '' }; set({ screen: 'envMove', msg: '' }); return true;
    case 'envCount': st.envMv = { env: st.envId, pad: '' }; set({ screen: 'envCount', msg: '' }); return true;
    case 'envPad': st.envMv.pad = padPress(st.envMv.pad || '', d.k); render(); return true;
    case 'envMoveSave': {
      const x = st.envMv, r = (st.cash || []).find((e) => e.id === x.env);
      if (!r) return true;
      const { data, error } = cash.cleanMove({ env: r.id, dir: x.dir, amount: x.pad, date: x.date > today() ? today() : x.date, note: x.note }, envAmount(r));
      if (error) { set({ msg: error }); return true; }
      const id = await addMove(r, data);
      st.envMv = null;
      set({ screen: 'envPage', msg: '' });
      offerUndo(`${data.amount > 0 ? 'Put' : 'Took'} ${usd2(Math.abs(data.amount))} ${data.amount > 0 ? 'in' : 'out of'} ${r.data.name}. ${usd2(envAmount(r))} in it now.`, async () => { await removeMove(id); });
      return true;
    }
    case 'envCountSave': {
      const x = st.envMv, r = (st.cash || []).find((e) => e.id === x.env);
      if (!r) return true;
      const c = cash.countedMove({ env: r.id, counted: x.pad, date: today() }, envAmount(r));
      if (c.error) { set({ msg: c.error }); return true; }
      st.envMv = null;
      if (c.same) { set({ screen: 'envPage', msg: '' }); toast(`That's right: ${usd2(envAmount(r))}.`); return true; }
      const id = await addMove(r, c.data);
      set({ screen: 'envPage', msg: '' });
      offerUndo(`Counted: ${c.data.amount > 0 ? '+' : '−'}${usd2(Math.abs(c.data.amount))}. ${usd2(envAmount(r))} in it now.`, async () => { await removeMove(id); });
      return true;
    }
    case 'envLine': {
      if (!canEdit()) { toast(VIEW_ONLY); return true; }
      const m = moves().find((x) => x.id === d.id);
      st.envLineId = d.id; st.envMv = store.startFrom({ note: m?.data.note || '' }, m?.id);
      set({ screen: 'envLine', msg: '' }); return true;
    }
    case 'envLineSave': {
      const m = moves().find((x) => x.id === st.envLineId);
      if (!m) return true;
      const data = { ...m.data, note: String(st.envMv?.note || '').trim().replace(/\s+/g, ' ').slice(0, 60) };
      await store.put('cash_moves', data, { id: m.id, date: data.date, from: st.envMv }); keep({ ...m, data });
      st.envMv = null; st.envId = m.data.env;
      set({ screen: 'envPage', msg: '' }); toast('Saved.'); return true;
    }
    case 'envLineDelete': {
      const m = moves().find((x) => x.id === st.envLineId);
      if (!m || m.data.from || m.data.start) return true;
      await removeMove(m.id); st.envMv = null; st.envId = m.data.env;
      set({ screen: 'envPage', msg: '' });
      offerUndo(`Deleted the ${usd2(Math.abs(m.data.amount))} line.`, async () => { await restoreMove(m); });
      return true;
    }
  }
  return false;
}

const envName = () => (st.cash || []).find((x) => x.id === st.envId)?.data.name || 'Envelope';
export const section = {
  load: loadCash,
  screens: {
    cash: { tab: 'more', draw: () => withMenu('Cash', 'money', cashHtml(), st.cashBack || 'money') },
    envPage: { tab: 'more', draw: () => withMenu(envName(), 'money', envPageHtml(), st.envBack || 'cash') },
    envMove: { tab: 'more', draw: () => withMenu(st.envMv?.dir === 'in' ? 'Put money in' : 'Take money out', 'money', envMoveHtml(), 'envPage') },
    envCount: { tab: 'more', draw: () => withMenu('Count cash', 'money', envCountHtml(), 'envPage') },
    envLine: { tab: 'more', draw: () => withMenu(envName(), 'money', envLineHtml(), 'envPage') },
    envEdit: { tab: 'more', draw: () => withMenu(st.envDraft?.id ? 'Change envelope' : 'Add an envelope', 'money', envEditHtml(), st.envDraft?.id ? 'envPage' : st.envDraft?.back || 'cash') },
  },
  act: cashAction,
  edits: ['envSave', 'envRemove', 'envTithe', 'envMove', 'envCount', 'envMoveSave', 'envCountSave', 'envLineSave', 'envLineDelete'],
};
