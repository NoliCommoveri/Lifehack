// Big purchases (Phase 12, session C2, docs/CAR-AND-PURCHASES-PLAN.md): her fridge, washer, TV or
// mattress, with the warranty, photos and the manual. The screens and taps are shared with the
// prototype (screens/buyview.js); this file keeps her records on the phone, makes a new purchase's
// price an expense (with its envelope line), and puts a warranty ending on Today and her phone.
//
// Table: 'purchases' (core/purchases.js has its shape), and its expense in 'expenses' (purchase, kind 'Big purchase').
import * as store from '../core/store.js';
import * as pc from '../core/purchases.js';
import * as expensesCore from '../core/expenses.js';
import * as bank from '../core/bank.js';
import * as cc from '../core/car.js';
import { canEdit, offerUndo, render, set, st, toast, today, withMenu, zone } from './ui.js';
import { buyAct, buyEditHtml, buyEditTaps, buyInput, buyItemHtml, buyListHtml, buyOfferHtml, buyTapNames, buyTile, buyTodayHtml, chargeKeepHtml, keepCx } from './buyview.js';
import { carAct, svcFromCharge } from './carview.js';
import { carIo } from './car.js';
import { bankHere, chargeExtras, heldNow } from './balances.js';
import { contactName } from './health.js';
import { addFile, fileBtn } from './files.js';
import { addMove, removeMove, restoreMove, allEnvelopes, envAmount } from './cash.js';
import { spendFrom } from '../core/cash.js';
import { remindersChanged } from './settings.js';
import { depositsOf } from '../core/pay.js';

// Table 'purchaseOfferSeen' (C3): the $300 offers she said No thanks to, { tx }, one per charge.
export async function loadPurchases() { st.purchases = await store.all('purchases'); st.offerSeen = await store.all('purchaseOfferSeen'); }

// A purchase's expense: saved or taken off with its envelope line, as a car service's is.
// Returns a function that puts back what was there before.
async function setExpense(purchaseId, data) {
  const id = pc.buyExpenseId(purchaseId), was = (st.expenses ||= []).find((r) => r.id === id) || null;
  const oldLine = was ? await removeMove(expensesCore.expMoveId(id)) : null;
  if (data) {
    await store.put('expenses', data, { id, date: data.date });
    st.expenses = [...st.expenses.filter((r) => r.id !== id), { id, table: 'expenses', date: data.date, data }];
    const env = data.env ? (st.cash || []).find((r) => r.id === data.env) : null;
    const used = env ? spendFrom({ amount: envAmount(env) }, data.amount).used : 0;
    if (used) await addMove(env, { env: env.id, date: data.date, at: Date.now(), amount: -used, note: expensesCore.lineNote(data.title, ''), from: { expense: id } }, { id: expensesCore.expMoveId(id) });
  } else if (was) {
    await store.remove(id);
    st.expenses = st.expenses.filter((r) => r.id !== id);
  }
  return async () => {
    await removeMove(expensesCore.expMoveId(id));
    if (was) { await store.put('expenses', was.data, { id, date: was.data.date }); st.expenses = [...st.expenses.filter((r) => r.id !== id), was]; }
    else if ((st.expenses || []).some((r) => r.id === id)) { await store.remove(id); st.expenses = st.expenses.filter((r) => r.id !== id); }
    if (oldLine) await restoreMove(oldLine);
  };
}

// What the shared screens read and change.
export const buyIo = {
  get st() { return st; }, // read when used: ui.js may still be loading when this file is
  purchases: () => st.purchases || [],
  expenses: () => st.expenses || [],
  envelopes: () => allEnvelopes(),
  payWith: () => [...(st.cards || []).map((r) => r.data.name), ...(st.settings?.pay ? depositsOf(st.settings.pay).map((d) => d.name) : [])].filter(Boolean),
  started: (x, id = x?.id) => store.startFrom(x, id), // a form opened on a record: its save starts from this version
  async save(id, data, from) {
    id = await store.put('purchases', data, id ? { id, from } : {});
    st.purchases = [...(st.purchases || []).filter((r) => r.id !== id), { id, table: 'purchases', data }];
    return id;
  },
  async remove(id) { await store.remove(id); st.purchases = (st.purchases || []).filter((r) => r.id !== id); },
  setExpense,
  async photo(kind) { const f = await addFile(kind); return f ? { id: f.id, kind: f.kind } : null; },
  fileHtml: (file, title) => fileBtn(file, st.screen, title, 'See it'),
  dropFile: (file) => { if (file?.id) store.removeFile(file.id); },
  copy: (text) => { navigator.clipboard?.writeText(text).then(() => toast('Copied.'), () => toast(text)); },
  go: (screen) => set({ screen, msg: '' }),
  render: () => render(),
  toast: (t) => toast(t),
  undo: (t, fn, files = []) => offerUndo(t, fn, { files: files.map((f) => f.id).filter(Boolean) }),
  confirm: (t) => confirm(t),
  today: () => today(),
  canEdit: () => canEdit(),
  changed: () => remindersChanged(),
  // From a card charge (C3): her phones only, with her bank.
  bankTx: () => (bankHere() && st.bankSnap ? st.bankSnap.accounts.filter((a) => !st.bankLinks?.[a.id]?.hidden).map((a) => {
    const l = st.bankLinks?.[a.id];
    return { id: a.id, label: bank.bankLabel(a), kind: bank.kindOf(a, l), group: l?.group || '',
      tx: (a.tx || []).map((t) => ({ id: t.id, amount: t.amount, desc: t.desc, name: bank.cleanDescription(t.desc), day: bank.txDay(t, zone()), pending: !!t.pending })) };
  }) : []),
  held: () => heldNow(),
  seen: () => st.offerSeen || [],
  async saveSeen(tx) { const id = await store.put('purchaseOfferSeen', { tx }); st.offerSeen = [...(st.offerSeen || []), { id, table: 'purchaseOfferSeen', data: { tx } }]; return id; },
  async removeSeen(id) { await store.remove(id); st.offerSeen = (st.offerSeen || []).filter((r) => r.id !== id); },
  offerSince: () => st.settings?.purchaseOfferSince || '',
  services: () => st.carService || [],
  hasCar: () => (st.cars || []).some((r) => !r.data.gone),
  carShops: () => cc.shopsUsed(st.carService || []).map((w) => (w.contactId ? contactName(w.contactId) : w.text)).filter(Boolean),
  logService: (c, back) => { if (!svcFromCharge(carIo, c, back)) toast('Add your car first, on More → Car.'); },
  openService: (id) => carAct('svcOpen', { id }, carIo),
};
// Under each charge on Balances (C3): what it was kept as, or Keep as big purchase.
chargeExtras.push((acct) => { const cx = keepCx(buyIo); return (t) => chargeKeepHtml(buyIo, cx, acct, t); });
// For the rest of the app: More's tile, Today's card, the phone reminders.
export const buyTileLine = () => buyTile(buyIo);
export const buyToday = () => buyTodayHtml(buyIo);
export const buyOffer = () => buyOfferHtml(buyIo);
export const buyPushes = (tz) => pc.warrantyPushes(st.purchases || [], today(), tz);
// Typing in a Big purchases box (app.js's input listener). True if it was one.
export const buyTyped = (e) => buyInput(e, buyIo);

const draw = (title, inner, back) => withMenu(title, 'washer', inner, back);
const itemName = () => (st.purchases || []).find((r) => r.id === st.buyId)?.data.what || 'Big purchase';
export const section = {
  load: loadPurchases,
  screens: {
    buy: { tab: 'more', draw: () => draw('Big purchases', buyListHtml(buyIo), 'own') },
    buyItem: { tab: 'more', draw: () => draw(itemName(), buyItemHtml(buyIo), 'buy') },
    buyEdit: { tab: 'more', draw: () => draw(st.buyForm?.id ? 'Change' : 'Add a big purchase', buyEditHtml(buyIo), st.buyForm?.back || 'buy') },
  },
  // Every tap goes to the shared handler.
  taps: Object.fromEntries(buyTapNames.map((name) => [name, (b) => buyAct(name, b.dataset, buyIo)])),
  edits: buyEditTaps,
};
