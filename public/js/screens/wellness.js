// Weight and How I feel (Phase 14, docs/WEIGHT-MOOD-FUTURE-WEEKS-PLAN.md): the app's side. The
// screens and taps are shared with the prototype (screens/healthview.js); this file keeps her
// weigh-ins and check-ins on the phone (locked and synced like her sugar readings), and puts the
// daily "How are you feeling today?" reminder on her phone.
//
// Tables: 'weight' { date, lb, note } and 'feel' { date, time, mood, sick, symptoms, other, note },
// both indexed by date. Her goal weight and reminder time are in the health setup record.
import * as store from '../core/store.js';
import { flPushes } from '../core/feel.js';
import { canEdit, offerUndo, render, set, st, toast, today, zone, withMenu, dayLabel } from './ui.js';
import { HV_PAGES, hvAct, hvBack, hvEditTaps, hvInput, hvTapNames } from './healthview.js';
import { remindersChanged } from './settings.js';

const HEALTH_ID = 'health-setup';
const nowHHMM = () => new Intl.DateTimeFormat('en-GB', { timeZone: zone(), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
const flat = (r) => ({ id: r.id, ...r.data });
const KEY = { weight: 'weight', feel: 'feel' };

export async function loadWellness() {
  st.weight = (await store.all('weight')).map(flat);
  st.feel = (await store.all('feel')).map(flat);
}

// What the shared screens read and change.
export const hvIo = {
  get st() { return st; },
  weights: () => st.weight || [],
  checkIns: () => st.feel || [],
  setup: () => st.healthSetup || {},
  async saveSetup(patch) {
    st.healthSetup = { ...(st.healthSetup || { range: null, alert: null, allergies: '' }), ...patch };
    await store.put('health', st.healthSetup, { id: HEALTH_ID });
  },
  started: (x, id = x?.id) => store.startFrom(x, id), // a form opened on a record: its save starts from this version
  async save(table, id, data, from) {
    id = await store.put(table, data, { ...(id ? { id, from } : {}), date: data.date });
    st[KEY[table]] = [...(st[KEY[table]] || []).filter((r) => r.id !== id), { id, ...data }];
    return id;
  },
  async remove(table, id) { await store.remove(id); st[KEY[table]] = (st[KEY[table]] || []).filter((r) => r.id !== id); },
  go: (screen) => { set({ screen }); window.scrollTo?.(0, 0); },
  render: () => render(),
  toast: (t) => toast(t),
  undo: (t, fn) => offerUndo(t, fn),
  confirm: (t) => confirm(t),
  today: () => today(),
  now: () => nowHHMM(),
  dayLabel: (iso) => dayLabel(iso),
  canEdit: () => canEdit(),
  name: () => st.settings?.name || '',
  changed: () => remindersChanged(),
};

// The daily reminder's pushes, for settings.js's list.
export const feelPushes = (tz) => flPushes(st.healthSetup?.feelRemind || '', today(), tz);
// Typing in one of these screens' boxes (app.js's input listener). True if it was one.
export const hvTyped = (e) => hvInput(e, hvIo);

export const section = {
  load: loadWellness,
  screens: Object.fromEntries(Object.entries(HV_PAGES).map(([name, [title, ic, draw]]) => [name, { tab: 'health', draw: () => withMenu(title(st), ic, draw(hvIo), hvBack(name, st)) }])),
  taps: Object.fromEntries(hvTapNames.map((name) => [name, (b) => hvAct(name, b.dataset, hvIo)])),
  edits: hvEditTaps,
};
