// Sabbath and holy day services all year (version 0.71.0, docs/SERVICES-PLAN.md S1). The screens and
// taps are shared with the prototype (screens/svcview.js); the records, the speakers and a service's
// own page are the Feast's (screens/feast.js). This file gives More its tile, Today and the calendar
// their services, and her phone the reminder the night before.
import { dayLabel, esc, set, st, today, withMenu } from './ui.js';
import { feastIo, svcRemindTime, tripDaysNow } from './feast.js';
import { svcEvePushes } from '../core/services.js';
import { svcAct, svcCxF } from './feastview.js';
import { icon } from '../icons.js';
import { anySvcs, servicesHtml, svcAddHtml, svcCalRows, svcMoreText, svcOnDay, svcPrintHtml, svcTodayHtml, svcUsualHtml, svcYearHtml, svcYearTitle, yearSvcAct, yearSvcEditTaps, yearSvcInput, yearSvcTapNames } from './svcview.js';

export const svcTileHtml = () => `<button class="tile t-teal" data-act="go" data-to="services">${icon('mic', 34)}Services<span class="small" style="font-weight:400">${esc(svcMoreText(feastIo))}</span></button>`;
export const svcToday = () => svcTodayHtml(feastIo);
export const svcRows = (iso, showDay = false) => svcCalRows(feastIo, iso, showDay ? dayLabel(iso) : '');
export const svcCount = (iso) => svcOnDay(feastIo, iso).length;
export const svcAny = () => anySvcs(feastIo);
export const svcTyped = (e) => yearSvcInput(e, feastIo);
// The night before each service, for settings.js's list. The Feast trip's days have their own.
export const svcPushes = (tz) => svcEvePushes(svcCxF(feastIo), tripDaysNow(), svcRemindTime(), today(), tz);
// A night-before reminder tapped (…/#svc=2027-01-09): that day's service.
export function openSvcDay(iso) {
  const v = svcOnDay(feastIo, iso)[0];
  set({ screen: 'services', msg: '' });
  if (v) svcAct('svOpen', { id: v.id }, feastIo);
}

const draw = (title, inner, back) => withMenu(title, 'mic', inner, back);
export const section = {
  screens: {
    services: { tab: 'more', draw: () => draw('Services', servicesHtml(feastIo), 'more') },
    svcUsual: { tab: 'more', draw: () => draw('Service times', svcUsualHtml(feastIo), 'services') },
    svcAdd: { tab: 'more', draw: () => draw('Add a service', svcAddHtml(feastIo), 'services') },
    svcYear: { tab: 'more', draw: () => draw(svcYearTitle(feastIo), svcYearHtml(feastIo), 'services') },
    svcPrint: { tab: 'more', draw: () => draw('Print services', svcPrintHtml(feastIo), st.svPrintBack || 'services') },
  },
  taps: Object.fromEntries(yearSvcTapNames.map((name) => [name, (b) => yearSvcAct(name, b.dataset, feastIo)])),
  edits: yearSvcEditTaps,
};
