// Cash envelopes (Jen, Nov 29): cash she keeps at home for different things (an emergency fund,
// gifts), each with how much is in it. One marked For second tithe counts in her second tithe.
// Part of the screens (public/js/app.js is the router). The math is in core/cash.js.
import * as store from '../core/store.js';
import * as cash from '../core/cash.js';
import { usd2 } from '../core/money.js';
import { icon } from '../icons.js';
import { canEdit, esc, offerUndo, set, st, toast, VIEW_ONLY, withMenu } from './ui.js';

export async function loadCash() {
  st.cash = await store.all('cash');
}
const list = () => (st.cash || []).map((r) => r.data);
export const cashTotal = () => cash.cashTotal(list());
// Her second tithe envelopes, for Tithes: [{ id, name, amount }]
export const titheEnvelopes = () => (st.cash || []).filter((r) => r.data.tithe).map((r) => ({ id: r.id, ...r.data }));

// The Cash card on Money: the total, or "Add your cash".
export function cashCardHtml() {
  const n = (st.cash || []).length;
  return `<button class="icard" data-act="cashOpen" data-back="money">${icon('money', 28)}<div class="body"><div class="title">Cash</div>
    <div class="muted">${n ? `<span class="money">${esc(usd2(cashTotal()))}</span> in ${n} envelope${n === 1 ? '' : 's'}` : 'Cash you keep in envelopes, like an emergency fund or gifts'}</div></div><span class="chev">${icon('chevron')}</span></button>`;
}

export function cashHtml() {
  const rows = cash.sortEnvelopes(st.cash || []).map((r) => `<button class="evrow" data-act="envOpen" data-id="${esc(r.id)}"><span class="what">${esc(r.data.name)}${r.data.tithe ? '<div class="muted small" style="font-weight:400">For second tithe</div>' : ''}</span><span class="money">${esc(usd2(r.data.amount))}</span><span class="chev">${icon('chevron')}</span></button>`).join('');
  return `<main class="screen">
    <section class="card">${rows ? `${rows}<div class="kv total"><span>Cash</span><span class="money">${esc(usd2(cashTotal()))}</span></div>` : '<p class="muted" style="margin:0">No envelopes yet.</p>'}</section>
    ${canEdit() && (st.cash || []).length < cash.MAX_ENVELOPES ? `<button class="btn main" data-act="envOpen">${icon('plus', 24)} Add an envelope</button>` : ''}
    <p class="muted small">Cash you keep at home, in envelopes for different things. Tap one to change how much is in it. Mark one For second tithe, and it counts in your second tithe with your second tithe account.</p></main>`;
}

export function envEditHtml() {
  const d = st.envDraft;
  return `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" data-envf="name" maxlength="30" autocomplete="off" placeholder="For example Emergency fund" value="${esc(d.name)}"></label>
    <label class="stack"><span class="label">How much cash is in it</span><input class="input money" data-envf="amount" inputmode="decimal" autocomplete="off" placeholder="For example 200" value="${esc(d.amount)}"></label>
    <section class="card stack"><p class="label" style="margin:0">Is it for second tithe?</p>
      <div class="row seg" role="group" aria-label="For second tithe"><button class="chip" data-act="envTithe" data-v="1" aria-pressed="${!!d.tithe}">Yes, second tithe</button><button class="chip" data-act="envTithe" data-v="" aria-pressed="${!d.tithe}">No</button></div>
      <p class="muted small" style="margin:0">Second tithe cash counts in your second tithe, with your second tithe account.</p></section>
    ${st.msg ? `<p class="bad" role="alert">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="envSave">Save</button>
    ${d.id ? '<button class="btn2" data-act="envRemove">Remove this envelope</button>' : ''}
    <button class="btn2" data-act="go" data-to="cash">Cancel</button></main>`;
}

export async function cashAction(act, b) {
  const d = b.dataset;
  switch (act) {
    case 'cashOpen': st.cashBack = d.back || 'money'; set({ screen: 'cash', msg: '' }); return true;
    case 'envOpen': {
      if (!canEdit()) { toast(VIEW_ONLY); return true; }
      const r = (st.cash || []).find((x) => x.id === d.id);
      st.envDraft = r ? { id: r.id, name: r.data.name, amount: String(r.data.amount), tithe: !!r.data.tithe } : { id: null, name: '', amount: '', tithe: false };
      set({ screen: 'envEdit', msg: '' }); return true;
    }
    case 'envTithe': st.envDraft.tithe = !!d.v; set({}); return true;
    case 'envSave': {
      const x = st.envDraft, others = (st.cash || []).filter((r) => r.id !== x.id).map((r) => r.data);
      const { data, error } = cash.cleanEnvelope(x, others);
      if (error) { set({ msg: error }); return true; }
      const was = (st.cash || []).find((r) => r.id === x.id);
      const id = await store.put('cash', data, { id: x.id || undefined });
      st.cash = [...(st.cash || []).filter((r) => r.id !== id), { id, table: 'cash', data }];
      st.envDraft = null;
      set({ screen: 'cash', msg: '' });
      offerUndo(`Saved ${data.name}: ${usd2(data.amount)}.`, async () => {
        if (was) { await store.put('cash', was.data, { id }); st.cash = st.cash.map((r) => (r.id === id ? was : r)); }
        else { await store.remove(id); st.cash = st.cash.filter((r) => r.id !== id); }
      });
      return true;
    }
    case 'envRemove': {
      const r = (st.cash || []).find((x) => x.id === st.envDraft?.id);
      if (!r) return true;
      await store.remove(r.id); st.cash = st.cash.filter((x) => x.id !== r.id); st.envDraft = null;
      set({ screen: 'cash', msg: '' });
      offerUndo(`Removed ${r.data.name}.`, async () => { await store.put('cash', r.data, { id: r.id }); st.cash = [...st.cash, r]; });
      return true;
    }
  }
  return false;
}

export const section = {
  load: loadCash,
  screens: {
    cash: { tab: 'more', draw: () => withMenu('Cash', 'money', cashHtml(), st.cashBack || 'money') },
    envEdit: { tab: 'more', draw: () => withMenu(st.envDraft?.id ? 'Change envelope' : 'Add an envelope', 'money', envEditHtml(), 'cash') },
  },
  act: cashAction,
  edits: ['envSave', 'envRemove', 'envTithe'],
};
