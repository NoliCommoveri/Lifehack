// Bible study screens (Phase 11, session B1), shared word for word by the app and the
// prototype so the two can't drift: the Bible study page, a sermon, FI class or her own study,
// the speaker and congregation boxes, Speakers, and what each tap does.
//
// Everything here is plain: it draws from what it's given and changes only the state object
// and the records through `io`, which the app (screens/records.js) and the prototype
// (prototype/proto.js) each supply:
//   io.st          the screen state (sv: the Bible study page; sForm, sSpk, sCong: the forms)
//   io.entries()   study records [{ id, data }]      io.marks()   { [book]: Phase 6 record }
//   io.mySpeakers(), io.myCongs()  her records as { [id]: data }
//   io.save(table, id, data) → id   io.remove(table, id)   io.saveMark(book, data)
//   io.go(screen)  io.render()  io.toast(text)  io.undo(text, fn)  io.today()
//   io.dayLabel(iso) ("Today", "Mon 11/30")   io.canEdit()
// The prototype builds this file in (prototype/build.mjs), so names here must not clash with
// the other files it builds in.
import * as sd from '../core/study.js';
import * as bible from '../core/bible.js';
import { mdy } from '../core/dates.js';
import { icon } from '../icons.js';

const escH = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const commasH = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const pctH = (a, b) => (b ? (a / b * 100).toFixed(1) : 0);
const SHOW = 6; // suggestions shown under a box

// What the screens read, worked out once per draw.
export function studyCx(io) {
  const entries = io.entries(), marks = io.marks();
  const speakers = sd.allSpeakers(io.mySpeakers()), congs = sd.allCongs(io.myCongs());
  return { entries, marks, speakers, congs, used: sd.usage(entries), studied: sd.studied(entries, marks), today: io.today(), canEdit: io.canEdit(), dayLabel: io.dayLabel };
}
const congById = (cx, id) => cx.congs.find((c) => c.id === id);
const speakerById = (cx, id) => cx.speakers.find((s) => s.id === id);

// ---------- Today's bar and the Bible study page ----------

export function bibleBarHtml(cx) {
  const last = bible.lastStudied(cx.studied), next = sd.plannedEntries(cx.entries)[0];
  const lastH = last ? `Last studied <strong>${escH(bible.chapterName(last.book, last.ch))}</strong>` : 'Nothing logged yet';
  // With a plan (B2): Next up first, and the last chapter under it.
  if (next) return `<button class="icard biblebar" data-act="go" data-go="bible" data-to="bible">${icon('book', 30)}<div class="body"><div class="title">Bible study</div>
    <div>Next up: <strong>${escH(sd.entryTitle(next.data))}</strong> (${next.data.kind === 'fi' ? 'FI class' : 'sermon'})</div><div class="muted">${last ? `Last studied ${escH(bible.chapterName(last.book, last.ch))} · ` : ''}Tap to log today’s study</div></div><span class="chev">${icon('chevron')}</span></button>`;
  return `<button class="icard biblebar" data-act="go" data-go="bible" data-to="bible">${icon('book', 30)}<div class="body"><div class="title">Bible study</div>
    <div>${lastH}</div><div class="muted">${last ? escH(cx.dayLabel(last.date)) + ' · ' : ''}Tap to log today’s study</div></div><span class="chev">${icon('chevron')}</span></button>`;
}

// Next up (B2): the first planned sermon or class, with I watched it (When? today or an
// earlier day) and the way to her whole plan. With nothing planned, one strip to My plan.
function nextUpHtml(v, cx) {
  const plan = sd.plannedEntries(cx.entries), e = plan[0];
  if (!e) return `<section class="card"><button class="evrow" data-act="go" data-go="studyPlan" data-to="studyPlan"><span class="what">My plan<div class="muted small" style="font-weight:400">Plan sermons and classes to watch next, in your order</div></span><span class="chev">${icon('chevron')}</span></button></section>`;
  const d = e.data, who = [sd.speakerName(d.speaker), d.kind === 'sermon' ? sd.congName(d.cong) : ''].filter(Boolean).join(', ');
  return `<section class="card stack"><p class="label" style="margin:0">Next up</p>
    <button class="evrow" data-act="sOpen" data-id="${escH(e.id)}"><span class="what">${escH(d.kind === 'sermon' && d.title ? `“${d.title}”` : sd.entryTitle(d))} <span class="muted small" style="font-weight:400">· ${escH(sd.STUDY_KINDS[d.kind])}</span>
      ${who ? `<div class="muted small" style="font-weight:400">${escH(who)}</div>` : ''}${d.passages?.length ? `<div class="small" style="font-weight:400">${escH(sd.passagesText(d.passages))}</div>` : ''}</span><span class="chev">${icon('chevron')}</span></button>
    ${cx.canEdit ? watchHtml(v, e, cx) : ''}
    <button class="btn2" data-act="go" data-go="studyPlan" data-to="studyPlan">My plan · ${plan.length} planned</button></section>`;
}
// I watched it, then When? with today already picked.
function watchHtml(v, e, cx) {
  if (v.watch !== e.id) return `<button class="btn main" data-act="sWatch" data-id="${escH(e.id)}">${icon('check', 22)} I watched it</button>`;
  return `<div class="note stack"><label class="stack"><span class="label">When?</span><input class="input" type="date" id="sWatchDay" value="${escH(v.watchDay || cx.today)}" max="${cx.today}"><span class="muted small">Today, or an earlier day.</span></label>
    <div class="row"><button class="btn main" data-act="sWatchSave" data-id="${escH(e.id)}">Save</button><button class="btn2" data-act="sWatchNo">Not now</button></div></div>`;
}

// My plan (B2): her planned sermons and classes in her order, each with ↑ ↓.
export function planHtml(v, cx) {
  const plan = sd.plannedEntries(cx.entries);
  return `<main class="screen">
    ${cx.canEdit ? `<button class="btn2" data-act="sPlanNew">${icon('plus', 22)} Plan a sermon or class</button>` : ''}
    ${plan.length ? `<section class="card">${plan.map((e, i) => `<div class="row" style="align-items:center;flex-wrap:nowrap;gap:0.4rem"><div style="flex:1;min-width:0">${i === 0 ? '<span class="ok small">Next up</span>' : ''}${entryRowHtml(e, cx)}</div>
      ${cx.canEdit ? `<div class="stack" style="flex:0 0 auto;gap:0.3rem"><button class="chip" data-act="sUp" data-id="${escH(e.id)}" aria-label="Move up"${i === 0 ? ' disabled' : ''}>↑</button><button class="chip" data-act="sDown" data-id="${escH(e.id)}" aria-label="Move down"${i === plan.length - 1 ? ' disabled' : ''}>↓</button></div>` : ''}</div>`).join('')}</section>
      <p class="muted small">The first one is Next up on Bible study. ↑ and ↓ change the order.</p>`
    : '<section class="card"><p class="muted" style="margin:0">Nothing planned yet. Sermons and classes you plan show here in your order, and the first one is Next up.</p></section>'}</main>`;
}

// One entry as a row: "“The Book of Ruth” · Sermon", the speaker and congregation, the
// chapters, and the days.
export function entryRowHtml(e, cx) {
  const d = e.data;
  const who = [sd.speakerName(d.speaker), d.kind === 'sermon' ? sd.congName(d.cong) : ''].filter(Boolean).join(', ');
  const days = [d.status === 'planned' ? 'Planned' : '', d.done ? `${d.kind === 'own' || d.kind === 'earlier' ? 'Studied' : 'Watched'} ${dayInTextH(cx, d.done)}` : '', d.given ? `Given ${mdy(d.given)}` : ''].filter(Boolean).join(' · ');
  const title = d.kind === 'sermon' && d.title ? `“${d.title}”` : sd.entryTitle(d);
  return `<button class="evrow" data-act="sOpen" data-id="${escH(e.id)}"><span class="what">${escH(title)} <span class="muted small" style="font-weight:400">· ${escH(sd.STUDY_KINDS[d.kind])}</span>
    ${who ? `<div class="muted small" style="font-weight:400">${escH(who)}</div>` : ''}
    <div class="small" style="font-weight:400">${escH(sd.passagesText(d.passages) || 'No chapters yet')}</div>
    ${days ? `<div class="muted small" style="font-weight:400">${escH(days)}</div>` : ''}</span><span class="chev">${icon('chevron')}</span></button>`;
}

// A tile that opens its own page (the app's data-to, the prototype's data-go).
const tileH = (to, ic, title, sub, tint) => `<button class="tile ${tint}" data-act="go" data-go="${to}" data-to="${to}">${icon(ic, 32)}<span>${escH(title)}</span><span class="small">${escH(sub)}</span></button>`;

// Bible study's front page (Jen, Nov 30: tiles, never a long page): the one main tap, then
// Books, My study, Speakers and Progress, each its own page.
export function bibleHtml(v, cx) {
  const m = cx.studied, n = bible.nextChapter(m), last = bible.lastStudied(m), tot = bible.totals(m);
  const mine = cx.entries.filter((e) => e.data.status !== 'planned').length;
  const count = (k) => cx.entries.filter((e) => e.data.status !== 'planned' && e.data.kind === k).length;
  const heard = new Set(cx.entries.map((e) => e.data.speaker?.id).filter(Boolean)).size;
  const planned = sd.plannedEntries(cx.entries).length > 0;
  return `<main class="screen">
    ${planned ? nextUpHtml(v, cx) : ''}
    <section class="card stack"><p class="label">Log today’s study</p>
      ${last ? `<div class="muted">Last: <strong>${escH(bible.chapterName(last.book, last.ch))}</strong>, ${escH(dayInTextH(cx, last.date))}</div>` : ''}
      ${cx.canEdit ? `<button class="btn main" data-act="sNew" data-k="sermon">Log FI class or sermon</button>
      <button class="btn main" data-act="sNew" data-k="own" data-b="${escH(n.book)}" data-c="${n.ch}">Log independent study</button>
      <p class="muted small" style="margin:0">Next chapter: <strong>${escH(bible.chapterName(n.book, n.ch))}</strong>. Independent study starts with it, and you can change it.</p>` : ''}</section>
    ${planned ? '' : nextUpHtml(v, cx)}
    <div class="tiles worktiles">
      ${tileH('bibleBooks', 'book', 'Books', `${commasH(tot.chapters)} of ${commasH(bible.TOTAL_CHAPTERS)} chapters`, 't-purple')}
      ${tileH('studyList', 'list', 'My study', mine ? `${mine} recorded` : 'Sermons, classes, yours', 't-teal')}
      ${tileH('studySpeakers', 'chat', 'Speakers', heard ? `${heard} heard` : 'Ministers and more', 't-yellow')}
      ${tileH('bibleProgress', 'check', 'Progress', `${tot.books} of 66 books`, 't-green')}
      ${tileH('studySermons', 'mic', 'Sermons', count('sermon') ? `${count('sermon')} watched` : 'None yet', 't-purple')}
      ${tileH('studyClasses', 'cap', 'FI classes', count('fi') ? `${count('fi')} watched` : 'None yet', 't-teal')}
    </div></main>`;
}

// A part of the Bible as one full-width strip: its name and progress; tapped, its books.
function sectionStripH(sec, m, open, act) {
  const ch = sec.books.reduce((a, [, c]) => a + c, 0), done = sec.books.reduce((a, [b]) => a + bible.doneIn(m, b), 0);
  return `<button class="evrow" data-act="${act}" data-s="${sec.id}" aria-expanded="${open}"><span class="what">${escH(sec.name)}<div class="progress" style="margin-top:0.35rem"><span style="width:${pctH(done, ch)}%"></span></div></span><span class="${done === ch ? 'ok' : 'muted'}" style="text-align:right">${done === ch ? 'Done' : `${done} of ${ch}`}</span><span class="chev" style="transform:rotate(${open ? '-90' : '90'}deg)">${icon('chevron')}</span></button>`;
}
const bookTileH = (b, c, m, act = 'bibleBook', note = '') => { const d = bible.doneIn(m, b); return `<button class="${d === c ? 'done' : ''}" data-act="${act}" data-b="${escH(b)}">${escH(b)}<span class="small">${note || (d === c ? 'Done' : d ? `${d} of ${c}` : `${c} ch.`)}</span></button>`; };
const bookRowH = (b, c, m) => { const d = bible.doneIn(m, b); return `<button class="evrow" data-act="bibleBook" data-b="${escH(b)}" style="padding-left:1rem"><span class="what">${escH(b)}</span><span class="${d === c ? 'ok' : 'muted'}" style="min-width:4.5rem;text-align:right">${d === c ? 'Done' : d ? `${d} of ${c}` : `${c} ch.`}</span><span class="chev">${icon('chevron')}</span></button>`; };

// Books: the Testament toggle and its parts as strips, one open at a time; a book's chapters.
export function booksHtml(v, cx) {
  const m = cx.studied, cur = v.book;
  if (cur) {
    const set = new Set(m[cur]?.chapters || []), max = bible.chaptersOf(cur);
    const ins = cx.entries.filter((e) => e.data.status !== 'planned' && sd.isKept(e) && sd.covers(e.data.passages, cur));
    return `<main class="screen"><section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap"><button class="btn2" style="flex:0 0 auto" data-act="bibleBook" data-b="">‹ Books</button><div style="text-align:right;flex:1"><strong>${escH(cur)}</strong><div class="muted small">${set.size} of ${max} chapters</div></div></div>
      ${v.ask ? askHtml(v.ask) : ''}
      <div class="chgrid">${Array.from({ length: max }, (_, i) => i + 1).map((c) => `<button class="chip" data-act="bibleCh" data-c="${c}" aria-pressed="${set.has(c)}" aria-label="${escH(bible.chapterName(cur, c))}">${c}</button>`).join('')}</div>
      <p class="muted small" style="margin:0">Tap a chapter to mark it studied today. Tap again to unmark.</p>
      ${cx.canEdit ? '<div class="row"><button class="btn2" data-act="bibleBookAll">Mark entire book</button><button class="btn2" data-act="bibleBookClear">Clear book</button></div>' : ''}</section>
      ${ins.length ? `<section class="card"><p class="label">Studied in</p>${ins.map((e) => entryRowHtml(e, cx)).join('')}</section>` : ''}</main>`;
  }
  const t = v.testament || 'ot';
  return `<main class="screen"><div class="row seg" role="group" aria-label="Testament">${[['ot', 'Old Testament'], ['nt', 'New Testament']].map(([id, l]) => `<button class="chip" data-act="bibleTestament" data-t="${id}" aria-pressed="${t === id}">${l}</button>`).join('')}</div>
    <section class="card">${bible.SECTIONS.filter((x) => x.testament === t).map((sec) => {
      const open = v.section === sec.id || sec.books.length === 1;
      return sec.books.length === 1 ? bookRowH(sec.books[0][0], sec.books[0][1], m).replace(' style="padding-left:1rem"', '')
        : sectionStripH(sec, m, open, 'bibleSection') + (open ? `<div class="bookgrid">${sec.books.map(([b, c]) => bookTileH(b, c, m)).join('')}</div>` : '');
    }).join('')}</section></main>`;
}

// My study: what she recorded, newest first, ten at a time; Earlier study folded into one strip.
// My study (everything), or one kind: Sermons, FI classes. FI classes are grouped by class,
// one strip each ("Fundamentals of Belief · sessions 1 to 4"), opening to its sessions.
// Search (B2): by title, speaker, congregation, book or note, as she types.
export function studyFoundHtml(v, cx) {
  const all = sd.doneEntries(cx.entries, {}).filter((e) => !v.kind || e.data.kind === v.kind), q = (v[qKey(v)] || '').trim();
  const list = all.filter((e) => sd.matchEntry(e, q)), shown = list.slice(0, v.listN || 10);
  if (!list.length) return `<section class="card"><p class="muted" style="margin:0">${q ? 'None found.' : v.kind === 'sermon' ? 'No sermons yet. Each one you watch shows here, newest first.' : 'Nothing recorded yet. Sermons, FI classes and your independent study show here, newest first.'}</p></section>`;
  return `<section class="card">${shown.map((e) => entryRowHtml(e, cx)).join('')}${list.length > shown.length ? `<button class="btn2" data-act="studyMore">Show ${Math.min(10, list.length - shown.length)} more</button>` : ''}</section>`;
}
const qKey = (v) => (v.kind ? 'q_' + v.kind : 'q'); // My study and Sermons each keep their own search
export function studyListHtml(v, cx) {
  const all = sd.doneEntries(cx.entries, {}), list = v.kind ? all.filter((e) => e.data.kind === v.kind) : all;
  const earlier = v.kind ? [] : sd.earlierEntries(cx.marks);
  if (v.kind === 'fi') return classesHtml(v, cx, list);
  return `<main class="screen">
    ${cx.canEdit ? `<button class="btn2" data-act="sNew" data-k="${v.kind === 'own' ? 'own' : 'sermon'}">${icon('plus', 22)} ${v.kind === 'fi' ? 'Log an FI class' : v.kind === 'sermon' ? 'Log a sermon' : v.kind === 'own' ? 'Log independent study' : 'Log FI class or sermon'}</button>` : ''}
    ${list.length > 3 || v[qKey(v)] ? `<label class="stack"><span class="label">Search</span><input class="input" id="sSearch" type="search" value="${escH(v[qKey(v)] || '')}" autocomplete="off" placeholder="A title, speaker, place, book or note"></label>` : ''}
    <div id="sFound">${studyFoundHtml(v, cx)}</div>
    ${earlier.length ? `<section class="card"><button class="evrow" data-act="studyEarlier" aria-expanded="${!!v.earlierOpen}"><span class="what">Earlier study<div class="muted small" style="font-weight:400">Chapters you marked before, in ${earlier.length} book${earlier.length === 1 ? '' : 's'}</div></span><span class="chev" style="transform:rotate(${v.earlierOpen ? '-90' : '90'}deg)">${icon('chevron')}</span></button>
      ${v.earlierOpen ? `<div class="bookgrid">${earlier.map((e) => { const p = e.data.passages[0]; return bookTileH(p.book, bible.chaptersOf(p.book), { [p.book]: { chapters: p.chapters } }, 'bibleBook', sd.chaptersText(p.book, p.chapters)); }).join('')}</div>` : ''}</section>` : ''}</main>`;
}

function classesHtml(v, cx, list) {
  const groups = new Map();
  for (const e of list) { const k = e.data.course || 'FI class'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
  const sess = (es) => { const n = es.map((e) => e.data.session).filter((x) => x != null).sort((a, b) => a - b); return n.length ? (n.length === 1 ? `session ${n[0]}` : `sessions ${n.join(', ')}`) : `${es.length} watched`; };
  return `<main class="screen">
    ${cx.canEdit ? `<button class="btn2" data-act="sNew" data-k="fi">${icon('plus', 22)} Log an FI class</button>` : ''}
    ${groups.size ? `<section class="card">${[...groups].map(([course, es]) => {
      const open = v.courseOpen === course;
      return `<button class="evrow" data-act="studyCourse" data-c="${escH(course)}" aria-expanded="${open}"><span class="what">${escH(course)}<div class="muted small" style="font-weight:400">${escH(sess(es))} · last ${escH(dayInTextH(cx, es[0].data.done))}</div></span><span class="chev" style="transform:rotate(${open ? '-90' : '90'}deg)">${icon('chevron')}</span></button>
        ${open ? [...es].sort((a, b) => (a.data.session ?? 0) - (b.data.session ?? 0)).map((e) => entryRowHtml(e, cx)).join('') : ''}`;
    }).join('')}</section>` : '<section class="card"><p class="muted" style="margin:0">No FI classes yet. Each class shows here with its sessions.</p></section>'}</main>`;
}

// Progress: the totals, each Testament and each part of the Bible.
export function progressHtml(cx) {
  const m = cx.studied, tot = bible.totals(m);
  const part = (sec) => { const ch = sec.books.reduce((a, [, c]) => a + c, 0), d = sec.books.reduce((a, [b]) => a + bible.doneIn(m, b), 0); return `<div>${escH(sec.name)}<span class="small">${d} of ${ch} ch.</span><div class="progress"><span style="width:${pctH(d, ch)}%"></span></div></div>`; };
  return `<main class="screen">
    <section class="card"><div class="kv"><span>Books finished</span><strong>${tot.books} of 66</strong></div><div class="kv"><span>Chapters studied</span><strong>${commasH(tot.chapters)} of ${commasH(bible.TOTAL_CHAPTERS)}</strong></div>
      <div class="kv"><span>Old Testament</span><span>${tot.ot} of ${tot.otAll} ch.</span></div><div class="progress"><span style="width:${pctH(tot.ot, tot.otAll)}%"></span></div>
      <div class="kv"><span>New Testament</span><span>${tot.nt} of ${tot.ntAll} ch.</span></div><div class="progress"><span style="width:${pctH(tot.nt, tot.ntAll)}%"></span></div></section>
    <section class="card"><p class="label">By part of the Bible</p><div class="bookgrid">${bible.SECTIONS.map(part).join('')}</div></section></main>`;
}
const dayInTextH = (cx, iso) => { const l = cx.dayLabel(iso); return /^(Today|Tomorrow|Yesterday)$/.test(l) ? l.toLowerCase() : l; };

// Taking a chapter (or a book) off something she typed in is asked first.
function askHtml(a) {
  const e = a.entries[0], d = e.data;
  const what = `“${sd.entryTitle(d)}” (${sd.STUDY_KINDS[d.kind].toLowerCase()}${d.done ? ', ' + mdy(d.done) : ''})${a.entries.length > 1 ? ` and ${a.entries.length - 1} more` : ''}`;
  const name = a.ch ? bible.chapterName(a.book, a.ch) : a.book;
  return `<div class="note stack" role="alert"><p style="margin:0">${a.ch ? `${escH(name)} is part of` : `Parts of ${escH(name)} are in`} <strong>${escH(what)}</strong>.</p>
    <div class="row"><button class="btn2" data-act="sOpen" data-id="${escH(e.id)}">Open it</button><button class="btn2" data-act="sAskTake">${a.ch ? `Take ${escH(name)} off it` : `Clear ${escH(name)} anyway`}</button><button class="btn2" data-act="sAskNo">No thanks</button></div></div>`;
}

// ---------- A sermon, an FI class or her own study ----------

export function newForm(kind, today) {
  return { id: null, kind, status: 'done', title: '', course: '', session: '', sessions: '', topic: '', speaker: null, cong: null, given: '', done: today, passages: [], note: '', ui: { congText: '', spText: '', askCong: false, pick: null } };
}
export function formFromEntry(e) {
  const d = e.data;
  return { ...newForm(d.kind, d.done), ...d, id: e.id, session: d.session ?? '', sessions: d.sessions ?? '', given: d.given || '', done: d.done || '', passages: (d.passages || []).map((p) => ({ book: p.book, chapters: [...p.chapters] })), ui: { congText: '', spText: '', askCong: false, pick: null } };
}

// The suggestions under the Congregation box.
export function congListHtml(f, cx) {
  const q = f.ui.congText.trim();
  if (!q) return '';
  const found = sd.findCongs(cx.congs, q, cx.used.cg).slice(0, SHOW);
  return `${found.map((c) => { const m = sd.ministerOf(cx.speakers, c.id); return `<button class="evrow" data-act="sPickCong" data-id="${escH(c.id)}"><span class="what">${escH(sd.congName(c))}${m ? `<div class="muted small" style="font-weight:400">${escH(sd.speakerName(m))}, Minister</div>` : ''}</span></button>`; }).join('')}
    <button class="evrow" data-act="sCongNew"><span class="what">${icon('plus', 20)} Add “${escH(q)}”</span></button>`;
}
// The suggestions under the Speaker (or Instructor) box: the congregation's speakers first.
export function speakerListHtml(f, cx) {
  const q = f.ui.spText.trim();
  const at = f.cong && f.kind === 'sermon' ? sd.speakersAt(cx.speakers, f.cong.id) : [];
  const atIds = new Set(at.map((x) => x.speaker.id));
  const line = (s, role) => `<button class="evrow" data-act="sPickSp" data-id="${escH(s.id)}"><span class="what">${escH(sd.speakerName(s))}<div class="muted small" style="font-weight:400">${escH(role || (s.congs || []).map((c) => sd.congName(congById(cx, c.id))).filter(Boolean).join(' · ') || s.role || '')}</div></span></button>`;
  const here = at.filter((x) => !q || sd.findSpeakers([x.speaker], q).length).map((x) => line(x.speaker, `${x.role || 'Speaker'} at ${sd.congName(f.cong)}`));
  const rest = q ? sd.findSpeakers(cx.speakers, q, cx.used.sp).filter((s) => !atIds.has(s.id)).slice(0, SHOW).map((s) => line(s)) : [];
  return here.join('') + rest.join('') + (q ? `<button class="evrow" data-act="sSpNew"><span class="what">${icon('plus', 20)} Add “${escH(q)}”</span></button>` : '');
}

function speakerBoxHtml(f, cx) {
  const label = f.kind === 'fi' ? 'Instructor' : 'Speaker';
  if (f.speaker) {
    const role = f.kind === 'sermon' && f.cong ? sd.roleAt(speakerById(cx, f.speaker.id), f.cong.id) : '';
    return `<div class="stack"><span class="label">${label}</span><div class="row" style="align-items:center;flex-wrap:nowrap"><strong style="flex:1">${escH(sd.speakerName(f.speaker))}${role ? `<span class="muted small" style="font-weight:400"> · ${escH(role)}</span>` : ''}</strong><button class="btn2" style="flex:0 0 auto" data-act="sSpClear">Change</button></div>
      ${f.ui.askCong ? whichCongHtml(f, cx) : ''}</div>`;
  }
  return `<label class="stack"><span class="label">${label} (optional)</span><input class="input" id="sSpText" value="${escH(f.ui.spText)}" autocomplete="off" placeholder="Type a first or last name"></label>
    <div id="sSpList">${speakerListHtml(f, cx)}</div>`;
}
// Speaker first: Which congregation? His congregations as chips.
function whichCongHtml(f, cx) {
  const s = speakerById(cx, f.speaker.id);
  return `<div class="note stack"><p style="margin:0"><strong>Which congregation?</strong></p><div class="row">${(s?.congs || []).map((c) => congById(cx, c.id)).filter(Boolean).map((c) => `<button class="chip" data-act="sWhich" data-id="${escH(c.id)}">${escH(sd.congName(c))}</button>`).join('')}</div>
    <div class="row"><button class="btn2" data-act="sWhichOther">Another one</button><button class="btn2" data-act="sWhichNo">Not sure</button></div></div>`;
}
function congBoxHtml(f, cx) {
  if (f.cong) return `<div class="stack"><span class="label">Congregation</span><div class="row" style="align-items:center;flex-wrap:nowrap"><strong style="flex:1">${escH(sd.congName(f.cong))}</strong><button class="btn2" style="flex:0 0 auto" data-act="sCongClear">Change</button></div></div>`;
  return `<label class="stack"><span class="label">Congregation (optional)</span><input class="input" id="sCongText" value="${escH(f.ui.congText)}" autocomplete="off" placeholder="Type a city or state"></label>
    <div id="sCongList">${congListHtml(f, cx)}</div>`;
}

// Books and chapters: what's on the entry, and the picker.
// Books and chapters on the form: what's chosen, and a button to the picker (its own page).
const chosenH = (f) => (f.passages.length ? `<div class="row">${sd.sortPassages(f.passages).map((x) => `<button class="chip" data-act="sPassOpen" data-b="${escH(x.book)}" aria-pressed="true">${escH(sd.passagesText([x]))}</button><button class="chip" data-act="sPassDel" data-b="${escH(x.book)}" aria-label="Take ${escH(x.book)} off">✕</button>`).join('')}</div>` : '<p class="muted small" style="margin:0">None yet.</p>');
function passagesHtml(f) {
  return `<div class="stack"><span class="label">Books and chapters</span>${chosenH(f)}<button class="btn2" data-act="sPickOpen">${icon('plus', 20)} ${f.passages.length ? 'Add or change' : 'Add books or chapters'}</button></div>`;
}
// The picker: the parts of the Bible as strips, a part's books as tiles, a book's chapter grid.
export function pickHtml(f) {
  const p = f.ui.pick || { testament: 'ot' };
  const mk = Object.fromEntries(f.passages.map((x) => [x.book, { chapters: x.chapters }]));
  if (!p.book) {
    return `<main class="screen"><section class="card stack"><p class="label" style="margin:0">Chosen</p>${chosenH(f)}</section>
      <div class="row seg" role="group" aria-label="Testament">${[['ot', 'Old Testament'], ['nt', 'New Testament']].map(([id, l]) => `<button class="chip" data-act="sPickT" data-t="${id}" aria-pressed="${(p.testament || 'ot') === id}">${l}</button>`).join('')}</div>
      <section class="card">${bible.SECTIONS.filter((x) => x.testament === (p.testament || 'ot')).map((sec) => {
        const tiles = `<div class="bookgrid">${sec.books.map(([b, c]) => bookTileH(b, c, mk, 'sPickBook', mk[b] ? sd.chaptersText(b, mk[b].chapters) : `${c} ch.`)).join('')}</div>`;
        if (sec.books.length === 1) return tiles;
        const open = p.section === sec.id;
        return `<button class="evrow" data-act="sPickSec" data-s="${sec.id}" aria-expanded="${open}"><span class="what">${escH(sec.name)}</span><span class="chev" style="transform:rotate(${open ? '-90' : '90'}deg)">${icon('chevron')}</span></button>${open ? tiles : ''}`;
      }).join('')}</section>
      <button class="btn main" data-act="sPickDone">Done</button></main>`;
  }
  const max = bible.chaptersOf(p.book), have = new Set(f.passages.find((x) => x.book === p.book)?.chapters || []);
  return `<main class="screen"><section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap"><button class="btn2" style="flex:0 0 auto" data-act="sPickBook" data-b="">‹ Books</button><div style="text-align:right;flex:1"><strong>${escH(p.book)}</strong><div class="muted small">${have.size} of ${max} chapters</div></div></div>
    <button class="btn2" data-act="sPickWhole">${have.size === max ? 'Whole book ✓' : 'Whole book'}</button>
    <div class="chgrid">${Array.from({ length: max }, (_, i) => i + 1).map((c) => `<button class="chip" data-act="sPickCh" data-c="${c}" aria-pressed="${have.has(c)}" aria-label="${escH(bible.chapterName(p.book, c))}">${c}</button>`).join('')}</div></section>
    <button class="btn main" data-act="sPickDone">Done</button></main>`;
}

export function studyFormHtml(f, cx, msg = '') {
  const kinds = [['sermon', 'Sermon'], ['fi', 'FI class']]; // independent study has its own button, so no choice here
  const doneLabel = f.kind === 'own' ? 'Studied on' : 'Watched on', planned = f.status === 'planned';
  return `<main class="screen">
    ${f.kind === 'own' ? '' : `<div class="row seg" role="group" aria-label="What was it?">${kinds.map(([k, l]) => `<button class="chip" data-act="sKind" data-k="${k}" aria-pressed="${f.kind === k}">${l}</button>`).join('')}</div>`}
    ${f.kind === 'sermon' ? `<label class="stack"><span class="label">Title (optional)</span><input class="input" data-sf="title" value="${escH(f.title)}" autocomplete="off" placeholder="For example The Book of Ruth"></label>
      ${congBoxHtml(f, cx)}${speakerBoxHtml(f, cx)}` : ''}
    ${f.kind === 'fi' ? `<label class="stack"><span class="label">Class title (optional)</span><input class="input" data-sf="course" value="${escH(f.course)}" autocomplete="off" placeholder="For example Fundamentals of Belief"></label>
      <div class="row" style="align-items:end;flex-wrap:nowrap"><label class="stack" style="flex:1"><span class="label">Session</span><input class="input" data-sf="session" type="number" inputmode="numeric" min="1" value="${escH(f.session)}" placeholder="3"></label><span style="padding-bottom:0.8rem">of</span><label class="stack" style="flex:1"><span class="label">How many (optional)</span><input class="input" data-sf="sessions" type="number" inputmode="numeric" min="1" value="${escH(f.sessions)}" placeholder="8"></label></div>
      ${speakerBoxHtml(f, cx)}` : ''}
    ${f.kind === 'own' ? `<label class="stack"><span class="label">Topic (optional)</span><input class="input" data-sf="topic" value="${escH(f.topic)}" autocomplete="off" placeholder="For example Faith"></label>` : ''}
    ${planned ? '<p class="muted small" style="margin:0">Planned: it goes on My plan. When you’ve watched it, tap I watched it on Bible study.</p>' : `<label class="stack"><span class="label">${doneLabel}</span><input class="input" type="date" data-sf="done" value="${escH(f.done)}" max="${cx.today}"><span class="muted small">Today, or an earlier day.</span></label>`}
    ${passagesHtml(f)}
    ${f.ui.more || f.given || f.note ? `${f.kind !== 'own' ? `<label class="stack"><span class="label">Given on (optional)</span><input class="input" type="date" data-sf="given" value="${escH(f.given)}" max="${cx.today}"><span class="muted small">The day it was given, if you know it. It can be years ago.</span></label>` : ''}
    <label class="stack"><span class="label">Note (optional)</span><textarea class="input" data-sf="note" rows="3" style="min-height:5.5rem;padding:0.6rem">${escH(f.note)}</textarea></label>`
      : `<button class="evrow" data-act="sMore" aria-expanded="false"><span class="what">${f.kind === 'own' ? 'Add a note' : 'Add a note or the day it was given'}</span><span class="chev" style="transform:rotate(90deg)">${icon('chevron')}</span></button>`}
    ${msg ? `<p class="bad">${escH(msg)}</p>` : ''}
    <button class="btn main" data-act="sSave">Save</button>
    ${f.id && !planned && f.kind !== 'own' && cx.canEdit ? '<button class="btn2" data-act="sToPlan">Move back to my plan</button>' : ''}
    ${f.id ? '<button class="btn2" data-act="sRemove">Remove this</button>' : ''}
    <button class="btn2" data-act="sCancel">Cancel</button></main>`;
}

// ---------- A speaker ----------

const ROLE_CHIPS = [...sd.ROLES, 'Other'];
// Other: her own word, like Evangelist ('\u0000' while she hasn't typed it yet).
function roleChipsHtml(role, act, i) {
  const other = !!role && !sd.ROLES.includes(role);
  return `<div class="row">${ROLE_CHIPS.map((r) => `<button class="chip" data-act="${act}" data-i="${i}" data-r="${escH(r)}" aria-pressed="${r === 'Other' ? other : role === r}">${escH(r)}</button>`).join('')}</div>
    ${other ? `<input class="input" data-spf="other" data-i="${i}" value="${escH(role === '\u0000' ? '' : role)}" autocomplete="off" placeholder="For example Evangelist">` : ''}`;
}
export function newSpeakerForm(text, back, congId) {
  const { first, last } = sd.splitName(text);
  return { id: null, title: 'Mr.', first, last, congs: congId ? [{ id: congId, role: '' }] : [], role: '', back, ui: { congText: '' } };
}
export function speakerFormFrom(s, back) {
  return { id: s.id, mine: !!s.mine, title: s.title || '', first: s.first || '', last: s.last || '', congs: (s.congs || []).map((c) => ({ ...c })), role: s.role || '', back, ui: { congText: '' } };
}
export function spCongListHtml(a, cx) {
  const q = a.ui.congText.trim();
  if (!q) return '';
  const found = sd.findCongs(cx.congs, q, cx.used.cg).filter((c) => !a.congs.some((x) => x.id === c.id)).slice(0, SHOW);
  return found.map((c) => `<button class="evrow" data-act="spCongAdd" data-id="${escH(c.id)}"><span class="what">${escH(sd.congName(c))}</span></button>`).join('')
    + `<button class="evrow" data-act="sCongNew" data-for="speaker"><span class="what">${icon('plus', 20)} Add “${escH(q)}”</span></button>`;
}
export function speakerFormHtml(a, cx, msg = '') {
  const heard = a.id ? cx.entries.filter((e) => e.data.speaker?.id === a.id) : [];
  return `<main class="screen">
    <div class="row" style="flex-wrap:nowrap"><label class="stack" style="flex:0 0 5.5rem"><span class="label">Title</span><input class="input" data-spf="title" value="${escH(a.title)}" autocomplete="off"></label>
      <label class="stack" style="flex:1"><span class="label">First name</span><input class="input" data-spf="first" value="${escH(a.first)}" autocomplete="off"></label></div>
    <label class="stack"><span class="label">Last name</span><input class="input" data-spf="last" value="${escH(a.last)}" autocomplete="off"></label>
    <section class="card stack"><p class="label" style="margin:0">Congregations (if you know them)</p>
      ${a.congs.map((c, i) => { const cg = congById(cx, c.id); return `<div class="stack"><div class="row" style="align-items:center;flex-wrap:nowrap"><strong style="flex:1">${escH(sd.congName(cg) || 'A removed congregation')}</strong><button class="chip" data-act="spCongDel" data-i="${i}" aria-label="Take ${escH(sd.congName(cg))} off">✕</button></div>
        <span class="muted small">He’s a…</span>${roleChipsHtml(c.role, 'spRole', i)}</div>`; }).join('')}
      <label class="stack"><span class="muted small">${a.congs.length ? 'Another congregation' : 'Type a city or state. “Don’t know” is fine: leave it empty.'}</span><input class="input" id="spCongText" value="${escH(a.ui.congText)}" autocomplete="off" placeholder="Type a city or state"></label>
      <div id="spCongList">${spCongListHtml(a, cx)}</div></section>
    ${a.congs.length ? '' : `<section class="card stack"><p class="label" style="margin:0">He’s a… (optional)</p>${roleChipsHtml(a.role, 'spRole', -1)}</section>`}
    ${heard.length ? `<section class="card"><p class="label">You have from him</p>${heard.slice(0, 10).map((e) => entryRowHtml(e, cx)).join('')}</section>` : ''}
    ${msg ? `<p class="bad">${escH(msg)}</p>` : ''}
    <button class="btn main" data-act="spSave">Save</button>
    ${a.id && a.mine && !a.shipped ? '<button class="btn2" data-act="spRemove">Remove this speaker</button>' : ''}
    <button class="btn2" data-act="spCancel">Cancel</button></main>`;
}

// ---------- A congregation ----------

export function newCongForm(text, back) {
  const m = String(text || '').match(/^(.*?),?\s+([A-Za-z]{2})$/);
  const st = m && sd.STATES.some(([c]) => c === m[2].toUpperCase()) ? m[2].toUpperCase() : '';
  return { id: null, city: (st ? m[1] : String(text || '')).trim(), state: st, country: 'US', back };
}
export function congFormHtml(c, cx, msg = '') {
  const us = c.country === 'US';
  const at = c.id ? sd.speakersAt(cx.speakers, c.id) : [];
  return `<main class="screen">
    <label class="stack"><span class="label">City or area</span><input class="input" data-cgf="city" value="${escH(c.city)}" autocomplete="off" placeholder="For example Rome"></label>
    <label class="stack"><span class="label">State</span><select class="input" data-cgf="state">${us && !c.state ? '<option value="" selected>Pick a state</option>' : ''}${sd.STATES.map(([code, name]) => `<option value="${code}"${us && c.state === code ? ' selected' : ''}>${escH(name)}</option>`).join('')}<option value="-"${us ? '' : ' selected'}>Outside the US</option></select></label>
    ${us ? '' : `<label class="stack"><span class="label">Country</span><input class="input" data-cgf="country" value="${escH(c.country)}" autocomplete="off" placeholder="For example Canada"></label>`}
    ${at.length ? `<section class="card"><p class="label">Speakers here</p>${at.map((x) => `<button class="evrow" data-act="spOpen" data-id="${escH(x.speaker.id)}"><span class="what">${escH(sd.speakerName(x.speaker))}<div class="muted small" style="font-weight:400">${escH(x.role || 'Speaker')}</div></span><span class="chev">${icon('chevron')}</span></button>`).join('')}</section>` : ''}
    ${msg ? `<p class="bad">${escH(msg)}</p>` : ''}
    <button class="btn main" data-act="cgSave">Save</button>
    ${c.id && c.mine ? '<button class="btn2" data-act="cgRemove">Remove this congregation</button>' : ''}
    <button class="btn2" data-act="cgCancel">Cancel</button></main>`;
}

// ---------- Speakers and congregations ----------

// Speakers and congregations never list everyone: with nothing typed, the ones she has used or
// added; typing narrows to the first ten.
export function speakersFoundHtml(v, cx) {
  const q = (v.q || '').trim(), more = (n) => (n > 10 ? `<p class="muted small" style="margin:0.4rem 0 0">${n - 10} more. Keep typing to narrow it.</p>` : '');
  if (v.tab === 'congs') {
    const row = (c) => { const n = sd.speakersAt(cx.speakers, c.id).length; return `<button class="evrow" data-act="cgOpen" data-id="${escH(c.id)}"><span class="what">${escH(sd.congName(c))}<div class="muted small" style="font-weight:400">${n} speaker${n === 1 ? '' : 's'}${c.mine ? ' · added by you' : ''}</div></span><span class="chev">${icon('chevron')}</span></button>`; };
    const list = q ? sd.findCongs(cx.congs, q, cx.used.cg) : cx.congs.filter((c) => c.mine || cx.used.cg[c.id]);
    return (q ? '' : '<p class="label">Yours</p>') + (list.slice(0, 10).map(row).join('') || `<p class="muted" style="margin:0">${q ? 'None found.' : `Type a city or state to find one of COGWA’s ${cx.congs.length} congregations.`}</p>`) + more(list.length);
  }
  const row = (s) => `<button class="evrow" data-act="spOpen" data-id="${escH(s.id)}"><span class="what">${escH(sd.speakerName(s))}<div class="muted small" style="font-weight:400">${escH((s.congs || []).map((c) => [sd.congName(congById(cx, c.id)), c.role].filter(Boolean).join(', ')).filter(Boolean).join(' · ') || s.role || '')}</div></span><span class="chev">${icon('chevron')}</span></button>`;
  const list = q ? sd.findSpeakers(cx.speakers, q, cx.used.sp) : sd.findSpeakers(cx.speakers.filter((s) => s.mine || cx.used.sp[s.id]), '', cx.used.sp);
  return (q ? '' : '<p class="label">Yours</p>') + (list.slice(0, 10).map(row).join('') || `<p class="muted" style="margin:0">${q ? 'None found.' : `Type a first or last name to find one of COGWA’s ${cx.speakers.filter((s) => s.id.startsWith('cogwa-')).length} ministers.`}</p>`) + more(list.length);
}
export function speakersHtml(v, cx) {
  const t = v.tab || 'speakers';
  return `<main class="screen">
    <div class="row seg" role="group" aria-label="Show">${[['speakers', 'Speakers'], ['congs', 'Congregations']].map(([id, l]) => `<button class="chip" data-act="spTab" data-t="${id}" aria-pressed="${t === id}">${l}</button>`).join('')}</div>
    <label class="stack"><span class="label">Search</span><input class="input" id="spSearch" value="${escH(v.q || '')}" autocomplete="off" placeholder="${t === 'congs' ? 'A city or state' : 'A first or last name'}"></label>
    ${cx.canEdit ? `<button class="btn2" data-act="${t === 'congs' ? 'cgNew' : 'spNew'}">${icon('plus', 22)} Add a ${t === 'congs' ? 'congregation' : 'speaker'}</button>` : ''}
    <section class="card" id="spFound">${speakersFoundHtml({ ...v, tab: t }, cx)}</section>
    <p class="muted small">COGWA’s ministers and congregations come with Lifehack. Add elders, deacons and anyone else as you hear them.</p></main>`;
}

// ---------- Typing ----------

// Typed text is kept as she types, and the suggestions under a box update. True if handled.
export function studyInput(e, io) {
  const t = e.target, s = io.st, ds = t.dataset;
  const box = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
  if (s.sForm && ds.sf) { s.sForm[ds.sf] = t.value; return true; }
  if (s.sForm && t.id === 'sCongText') { s.sForm.ui.congText = t.value; box('sCongList', congListHtml(s.sForm, studyCx(io))); return true; }
  if (s.sForm && t.id === 'sSpText') { s.sForm.ui.spText = t.value; box('sSpList', speakerListHtml(s.sForm, studyCx(io))); return true; }
  if (s.sSpk && ds.spf) { if (ds.spf === 'other') { const i = Number(ds.i); if (i < 0) s.sSpk.role = t.value; else s.sSpk.congs[i].role = t.value; } else s.sSpk[ds.spf] = t.value; return true; }
  if (s.sSpk && t.id === 'spCongText') { s.sSpk.ui.congText = t.value; box('spCongList', spCongListHtml(s.sSpk, studyCx(io))); return true; }
  if (s.sCong && ds.cgf === 'state') { const out = t.value === '-'; s.sCong.state = out ? '' : t.value; s.sCong.country = out ? (s.sCong.country === 'US' ? '' : s.sCong.country) : 'US'; io.render(); return true; }
  if (s.sCong && ds.cgf) { s.sCong[ds.cgf] = t.value; return true; }
  if (t.id === 'sWatchDay') { (s.sv ||= {}).watchDay = t.value; return true; }
  if (t.id === 'sSearch') { const v = (s.sv ||= {}), kind = s.screen === 'studySermons' ? 'sermon' : null; v[qKey({ kind })] = t.value; v.listN = 10; box('sFound', studyFoundHtml({ ...v, kind }, studyCx(io))); return true; }
  if (t.id === 'spSearch') { (s.spv ||= {}).q = t.value; box('spFound', speakersFoundHtml({ tab: s.spv.tab || 'speakers', q: t.value }, studyCx(io))); return true; }
  return false;
}

// ---------- Taps ----------

async function saveQuick(io, book, chs) {
  const t = sd.quickTap(io.entries(), io.today(), book, chs);
  return io.save('study', t.id, t.data);
}
// Takes chapters off quick-tap entries and the Phase 6 record (her Earlier study), and,
// when asked, off the entries she typed in too. Returns a function that puts it all back.
async function takeOff(io, book, chs, kept = [], except = null) {
  const back = [];
  for (const e of io.entries().filter((x) => x.id !== except && x.data.status !== 'planned' && chs.some((c) => sd.covers(x.data.passages, book, c)) && (!sd.isKept(x) || kept.includes(x.id)))) {
    back.push(['study', e.id, e.data]);
    const passages = sd.removeChapters(e.data.passages, book, chs);
    if (!passages.length && !sd.isKept(e)) await io.remove('study', e.id);
    else await io.save('study', e.id, { ...e.data, passages });
  }
  const mk = io.marks()[book];
  if (mk && mk.chapters.some((c) => chs.includes(c))) {
    back.push(['mark', book, mk]);
    await io.saveMark(book, bible.setChapters(mk, book, chs, false, mk.last?.date || io.today())); // emptied, never deleted
  }
  return async () => { for (const [k, id, d] of back) await (k === 'mark' ? io.saveMark(id, d) : io.save('study', id, d)); }; // a removed quick entry comes back by its id
}

// Earlier marks join a done sermon, class or typed independent study (B2, plan section 4):
// the chapters it covers that are only in quick-tap entries or Earlier study move into it.
// Returns { merged: what it took in, undo }.
async function absorb(io, selfId, data) {
  if (data.status !== 'done' || !sd.isKept({ data })) return { merged: [], undo: async () => {} };
  const take = sd.absorbable(io.entries(), io.marks(), data.passages, selfId), undos = [];
  for (const book of new Set(take.map((x) => x.book))) {
    const chs = [...new Set(take.filter((x) => x.book === book).flatMap((x) => x.chapters))];
    undos.push(await takeOff(io, book, chs, [], selfId));
  }
  return { merged: take.map(({ src, day, book, chapters }) => ({ src, day, book, chapters })), undo: async () => { for (const u of undos.reverse()) await u(); } };
}
// Gives chapters back where they came from: Earlier study, or that day's quick taps.
async function giveBack(io, back) {
  const undos = [];
  for (const m of back) {
    if (m.src === 'earlier') {
      const mk = io.marks()[m.book] || { book: m.book, chapters: [], last: null };
      undos.push(['mark', m.book, mk]);
      await io.saveMark(m.book, bible.setChapters(mk, m.book, m.chapters, true, m.day || io.today()));
    } else {
      const t = sd.quickTap(io.entries(), m.day || io.today(), m.book, m.chapters);
      const was = t.id ? io.entries().find((x) => x.id === t.id)?.data : null;
      undos.push(['study', await io.save('study', t.id, t.data), was]);
    }
  }
  return async () => { for (const [k, id, d] of undos.reverse()) await (k === 'mark' ? io.saveMark(id, d) : d ? io.save('study', id, d) : io.remove('study', id)); };
}

export const studyTapNames = ['bibleTestament', 'bibleBook', 'bibleSection', 'studyMore', 'studyEarlier', 'sPickSec', 'sMore', 'studyCourse', 'bibleCh', 'bibleBookAll', 'bibleBookClear', 'sAskTake', 'sAskNo', 'sNew', 'sOpen', 'sKind', 'sPickCong', 'sCongClear', 'sCongNew', 'sPickSp', 'sSpClear', 'sSpNew', 'sWhich', 'sWhichOther', 'sWhichNo', 'sPickOpen', 'sPickT', 'sPickBook', 'sPickCh', 'sPickWhole', 'sPickDone', 'sPassOpen', 'sPassDel', 'sSave', 'sRemove', 'sCancel', 'spTab', 'spNew', 'spOpen', 'spRole', 'spCongAdd', 'spCongDel', 'spSave', 'spRemove', 'spCancel', 'cgNew', 'cgOpen', 'cgSave', 'cgRemove', 'cgCancel', 'sPlanNew', 'sUp', 'sDown', 'sWatch', 'sWatchSave', 'sWatchNo', 'sToPlan'];
// The taps that change her information (a helper's phone that's only looking can't).
export const studyEditTaps = ['bibleCh', 'bibleBookAll', 'bibleBookClear', 'sAskTake', 'sNew', 'sSave', 'sRemove', 'spNew', 'spSave', 'spRemove', 'cgNew', 'cgSave', 'cgRemove', 'sPlanNew', 'sUp', 'sDown', 'sWatch', 'sWatchSave', 'sToPlan'];

// One tap. d: the button's data-* values. Returns true when it was one of these.
export async function studyAct(act, d, io) {
  const s = io.st, v = (s.sv ||= { testament: 'ot', book: null, ask: null }), f = s.sForm;
  const cx = () => studyCx(io);
  switch (act) {
    // The Bible study page.
    case 'bibleTestament': v.testament = d.t; v.section = null; v.ask = null; io.render(); return true;
    case 'bibleBook': v.book = d.b || null; v.ask = null; if (d.b) v.testament = bible.NT.some(([b]) => b === d.b) ? 'nt' : 'ot'; io.go(d.b ? 'bibleBook' : 'bibleBooks'); return true;
    case 'bibleSection': v.section = v.section === d.s ? null : d.s; io.render(); return true;
    case 'studyMore': v.listN = (v.listN || 10) + 10; io.render(); return true;
    case 'studyCourse': v.courseOpen = v.courseOpen === d.c ? null : d.c; io.render(); return true;
    case 'studyEarlier': v.earlierOpen = !v.earlierOpen; io.render(); return true;
    case 'bibleCh': {
      const book = v.book, ch = Number(d.c), on = !(sd.studied(io.entries(), io.marks())[book]?.chapters || []).includes(ch);
      v.ask = null;
      if (on) { await saveQuick(io, book, [ch]); io.render(); return true; }
      const h = sd.holders(io.entries(), io.marks(), book, ch);
      if (h.kept.length) { v.ask = { book, ch, entries: h.kept }; io.render(); return true; }
      const undo = await takeOff(io, book, [ch]);
      io.render();
      io.undo(`Unmarked ${bible.chapterName(book, ch)}.`, async () => { await undo(); io.render(); });
      return true;
    }
    case 'bibleBookAll': {
      const book = v.book, all = Array.from({ length: bible.chaptersOf(book) }, (_, i) => i + 1);
      await saveQuick(io, book, all); v.ask = null; io.render(); io.toast(`Marked all of ${book} studied today.`); return true;
    }
    case 'bibleBookClear': {
      const book = v.book, h = sd.holders(io.entries(), io.marks(), book, null);
      if (h.kept.length) { v.ask = { book, ch: null, entries: h.kept }; io.render(); return true; }
      const all = Array.from({ length: bible.chaptersOf(book) }, (_, i) => i + 1);
      const undo = await takeOff(io, book, all);
      io.render(); io.undo(`Cleared ${book}.`, async () => { await undo(); io.render(); });
      return true;
    }
    case 'sAskTake': {
      const a = v.ask; if (!a) return true;
      const chs = a.ch ? [a.ch] : Array.from({ length: bible.chaptersOf(a.book) }, (_, i) => i + 1);
      const undo = await takeOff(io, a.book, chs, a.entries.map((e) => e.id));
      v.ask = null; io.render();
      io.undo(a.ch ? `Took ${bible.chapterName(a.book, a.ch)} off.` : `Cleared ${a.book}.`, async () => { await undo(); io.render(); });
      return true;
    }
    case 'sAskNo': v.ask = null; io.render(); return true;
    // A sermon, an FI class or her own study.
    case 'sNew': s.sForm = { ...newForm(['own', 'fi'].includes(d.k) ? d.k : 'sermon', io.today()), back: ['studyList', 'studySermons', 'studyClasses'].includes(s.screen) ? s.screen : 'bible' };
      if (d.k === 'own') { const nx = d.b ? { book: d.b, ch: Number(d.c) } : bible.nextChapter(sd.studied(io.entries(), io.marks())); s.sForm.passages = [{ book: nx.book, chapters: [nx.ch] }]; } s.sMsg = ''; io.go('studyEdit'); return true;
    case 'sOpen': {
      const e = io.entries().find((x) => x.id === d.id); if (!e) return true;
      s.sForm = { ...formFromEntry(e), back: ['studyList', 'studySermons', 'studyClasses', 'bibleBook', 'studySpeaker', 'studyPlan'].includes(s.screen) ? s.screen : 'bible' }; s.sMsg = ''; v.ask = null; v.watch = null; io.go('studyEdit'); return true;
    }
    case 'sKind': f.kind = d.k; if (d.k !== 'sermon') f.ui.askCong = false; io.render(); return true;
    case 'sPickCong': {
      const c = congById(cx(), d.id); f.cong = sd.congRef(c); f.ui.congText = '';
      if (!f.speaker) { const m = sd.ministerOf(cx().speakers, c.id); if (m) f.speaker = sd.speakerRef(m); }
      f.ui.askCong = false; io.render(); return true;
    }
    case 'sCongClear': f.cong = null; io.render(); document.getElementById('sCongText')?.focus(); return true;
    case 'sPickSp': {
      const sp = speakerById(cx(), d.id); f.speaker = sd.speakerRef(sp); f.ui.spText = '';
      if (f.kind === 'sermon' && !f.cong) {
        const cs = (sp.congs || []).filter((c) => congById(cx(), c.id));
        if (cs.length === 1) f.cong = sd.congRef(congById(cx(), cs[0].id));
        else if (cs.length > 1) f.ui.askCong = true;
      }
      io.render(); return true;
    }
    case 'sSpClear': f.speaker = null; f.ui.askCong = false; io.render(); document.getElementById('sSpText')?.focus(); return true;
    case 'sWhich': f.cong = sd.congRef(congById(cx(), d.id)); f.ui.askCong = false; io.render(); return true;
    case 'sWhichOther': f.ui.askCong = false; io.render(); document.getElementById('sCongText')?.focus(); return true;
    case 'sWhichNo': f.ui.askCong = false; io.render(); return true;
    case 'sSpNew': s.sSpk = newSpeakerForm(f.ui.spText, 'studyEdit', f.kind === 'sermon' ? f.cong?.id : null); s.sMsg = ''; io.go('studySpeaker'); return true;
    case 'sCongNew': s.sCong = newCongForm(d.for === 'speaker' ? s.sSpk.ui.congText : f.ui.congText, d.for === 'speaker' ? 'studySpeaker' : 'studyEdit'); s.sMsg = ''; io.go('studyCong'); return true;
    case 'sPickOpen': f.ui.pick = { testament: 'ot', book: null, section: null }; io.go('studyPick'); return true;
    case 'sMore': f.ui.more = true; io.render(); return true;
    case 'sPickT': f.ui.pick.testament = d.t; f.ui.pick.section = null; io.render(); return true;
    case 'sPickSec': f.ui.pick.section = f.ui.pick.section === d.s ? null : d.s; io.render(); return true;
    case 'sPickBook': f.ui.pick.book = d.b || null; io.render(); return true;
    case 'sPassOpen': f.ui.pick = { testament: bible.NT.some(([b]) => b === d.b) ? 'nt' : 'ot', book: d.b }; io.go('studyPick'); return true;
    case 'sPickCh': {
      const b = f.ui.pick.book, c = Number(d.c);
      f.passages = sd.covers(f.passages, b, c) ? sd.removeChapters(f.passages, b, [c]) : sd.addChapters(f.passages, b, [c]);
      io.render(); return true;
    }
    case 'sPickWhole': {
      const b = f.ui.pick.book, max = bible.chaptersOf(b), all = Array.from({ length: max }, (_, i) => i + 1);
      const have = f.passages.find((x) => x.book === b)?.chapters.length || 0;
      f.passages = have === max ? sd.removeChapters(f.passages, b, all) : sd.addChapters(f.passages, b, all);
      io.render(); return true;
    }
    case 'sPickDone': if (f.ui.pick?.book && s.screen === 'studyPick' && d.back) { f.ui.pick.book = null; io.render(); return true; } f.ui.pick = null; io.go('studyEdit'); return true;
    case 'sPassDel': f.passages = f.passages.filter((x) => x.book !== d.b); io.render(); return true;
    case 'sSave': {
      const before = f.id ? io.entries().find((x) => x.id === f.id)?.data : null;
      const r = sd.cleanEntry({ ...before, ...f }, io.today());
      if (r.error) { s.sMsg = r.error; io.render(); return true; }
      let data = { ...r.entry, at: Date.now() }, id = f.id;
      if (before?.quick && f.kind === 'own') data.quick = true;
      if (data.status === 'planned') data.order = before?.order ?? sd.nextOrder(io.entries());
      // A new independent study with no topic or note joins that day's taps (one entry a day).
      if (!before && data.kind === 'own' && !data.topic && !data.note) ({ id, data } = sd.joinDay(io.entries(), data));
      const existed = id ? io.entries().find((x) => x.id === id)?.data : null;
      // Chapters it took in earlier and no longer covers go back; ones it now covers come in.
      const { left, back: givenBack } = sd.mergedLeft(before?.merged, data.status === 'done' ? data.passages : []);
      const undoBack = await giveBack(io, givenBack);
      const got = await absorb(io, id, data);
      if (left.length || got.merged.length) data.merged = [...left, ...got.merged]; else delete data.merged;
      id = await io.save('study', id, data);
      const back = f.back || 'bible'; s.sForm = null; s.sMsg = ''; io.go(back);
      const was = before || existed;
      io.undo(before ? 'Saved your changes.' : `Saved: ${sd.entryTitle(data)}.`, async () => { if (was) await io.save('study', id, was); else await io.remove('study', id); await got.undo(); await undoBack(); io.render(); });
      return true;
    }
    case 'sRemove': {
      const e = io.entries().find((x) => x.id === f.id); if (!e) return true;
      // Chapters it took in from earlier marks go back where they were, so nothing she marked is lost.
      const undoBack = await giveBack(io, e.data.merged || []);
      await io.remove('study', e.id); const back = f.back || 'bible'; s.sForm = null; io.go(back);
      io.undo(`Removed ${sd.entryTitle(e.data)}.`, async () => { await io.save('study', e.id, e.data); await undoBack(); io.render(); });
      return true;
    }
    // Her plan (B2).
    case 'sPlanNew': s.sForm = { ...newForm('sermon', io.today()), status: 'planned', done: '', back: s.screen === 'studyPlan' ? 'studyPlan' : 'bible' }; s.sMsg = ''; io.go('studyEdit'); return true;
    case 'sUp': case 'sDown': {
      for (const x of sd.moveInPlan(io.entries(), d.id, act === 'sUp' ? -1 : 1)) await io.save('study', x.id, x.data);
      io.render(); return true;
    }
    case 'sWatch': v.watch = d.id; v.watchDay = io.today(); io.render(); return true;
    case 'sWatchNo': v.watch = null; io.render(); return true;
    case 'sWatchSave': {
      const e = io.entries().find((x) => x.id === d.id); if (!e) return true;
      const day = v.watchDay || io.today();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > io.today()) { io.toast('Pick today or an earlier day.'); return true; }
      const was = e.data, data = { ...was, status: 'done', done: day, at: Date.now() }; delete data.order;
      const got = await absorb(io, e.id, data);
      if (got.merged.length) data.merged = got.merged;
      await io.save('study', e.id, data);
      v.watch = null; io.render();
      io.undo(`Watched: ${sd.entryTitle(data)}.`, async () => { await io.save('study', e.id, was); await got.undo(); io.render(); });
      return true;
    }
    case 'sToPlan': {
      const e = io.entries().find((x) => x.id === f?.id); if (!e) return true;
      const undoBack = await giveBack(io, e.data.merged || []);
      const first = sd.plannedEntries(io.entries())[0]?.data.order;
      const was = e.data, data = { ...was, status: 'planned', done: null, order: typeof first === 'number' ? first - 1 : 1, at: Date.now() }; delete data.merged;
      await io.save('study', e.id, data);
      s.sForm = null; io.go('studyPlan');
      io.undo(`Moved ${sd.entryTitle(data)} back to your plan.`, async () => { await io.save('study', e.id, was); await undoBack(); io.render(); });
      return true;
    }
    case 'sCancel': { const back = f?.back || 'bible'; s.sForm = null; s.sMsg = ''; io.go(back); return true; }
    // Speakers.
    case 'spTab': (s.spv ||= {}).tab = d.t; s.spv.q = ''; io.render(); return true;
    case 'spNew': s.sSpk = newSpeakerForm('', 'studySpeakers'); s.sMsg = ''; io.go('studySpeaker'); return true;
    case 'spOpen': {
      const sp = speakerById(cx(), d.id); if (!sp) return true;
      s.sSpk = { ...speakerFormFrom(sp, io.st.screen === 'studyCong' ? 'studyCong' : 'studySpeakers'), mine: !!io.mySpeakers()[sp.id], shipped: sd.allSpeakers().some((x) => x.id === sp.id) };
      s.sMsg = ''; io.go('studySpeaker'); return true;
    }
    case 'spRole': {
      const a = s.sSpk, i = Number(d.i), r = d.r === 'Other' ? '\u0000' : d.r;
      if (i < 0) a.role = a.role === r ? '' : r; else a.congs[i].role = a.congs[i].role === r ? '' : r;
      io.render(); return true;
    }
    case 'spCongAdd': s.sSpk.congs.push({ id: d.id, role: '' }); s.sSpk.ui.congText = ''; io.render(); return true;
    case 'spCongDel': s.sSpk.congs.splice(Number(d.i), 1); io.render(); return true;
    case 'spSave': {
      const a = s.sSpk, clean = (x) => String(x || '').trim().replace(/\s+/g, ' ');
      if (!clean(a.first) && !clean(a.last)) { s.sMsg = 'Type his name.'; io.render(); return true; }
      const role = (r) => (r === '\u0000' ? '' : clean(r));
      const data = { title: clean(a.title), first: sd.tidyName(a.first), last: sd.tidyName(a.last), congs: a.congs.map((c) => ({ id: c.id, role: role(c.role) })), role: a.congs.length ? '' : role(a.role), mine: true };
      const taken = new Set(cx().speakers.map((x) => x.id));
      const id = await io.save('speakers', a.id || sd.newSpeakerId(data.first, data.last, taken), data);
      s.sSpk = null; s.sMsg = '';
      if (a.back === 'studyEdit' && s.sForm) { s.sForm.speaker = sd.speakerRef({ id, ...data }); s.sForm.ui.spText = ''; if (s.sForm.kind === 'sermon' && !s.sForm.cong && data.congs.length === 1) s.sForm.cong = sd.congRef(congById(cx(), data.congs[0].id)); else if (s.sForm.kind === 'sermon' && !s.sForm.cong && data.congs.length > 1) s.sForm.ui.askCong = true; }
      io.go(a.back || 'studySpeakers'); io.toast(`Saved ${sd.speakerName(data)}.`);
      return true;
    }
    case 'spRemove': {
      const a = s.sSpk, before = io.mySpeakers()[a.id];
      await io.remove('speakers', a.id); s.sSpk = null; io.go('studySpeakers');
      io.undo(`Removed ${sd.speakerName(before)}. What you recorded from him keeps his name.`, async () => { await io.save('speakers', a.id, before); io.render(); });
      return true;
    }
    case 'spCancel': { const back = s.sSpk?.back || 'studySpeakers'; s.sSpk = null; s.sMsg = ''; io.go(back); return true; }
    // Congregations.
    case 'cgNew': s.sCong = newCongForm('', 'studySpeakers'); s.sMsg = ''; io.go('studyCong'); return true;
    case 'cgOpen': {
      const c = congById(cx(), d.id); if (!c) return true;
      s.sCong = { id: c.id, mine: !!io.myCongs()[c.id] && !sd.allCongs().some((x) => x.id === c.id), city: c.city, state: c.state, country: c.country, back: 'studySpeakers' };
      s.sMsg = ''; io.go('studyCong'); return true;
    }
    case 'cgSave': {
      const c = s.sCong, city = sd.tidyName(c.city);
      const country = c.state ? 'US' : sd.tidyName(c.country);
      if (!city && (!country || country === 'US')) { s.sMsg = 'Type the city or area.'; io.render(); return true; }
      if (country === 'US' && !c.state) { s.sMsg = 'Pick the state, or Outside the US.'; io.render(); return true; }
      const data = { city, state: c.state || '', country, mine: true };
      const id = await io.save('congs', c.id || sd.newCongId(city, data.state, country, new Set(cx().congs.map((x) => x.id))), data);
      s.sCong = null; s.sMsg = '';
      if (c.back === 'studyEdit' && s.sForm) { s.sForm.cong = sd.congRef({ id, ...data }); s.sForm.ui.congText = ''; }
      if (c.back === 'studySpeaker' && s.sSpk) { s.sSpk.congs.push({ id, role: '' }); s.sSpk.ui.congText = ''; }
      io.go(c.back || 'studySpeakers'); io.toast(`Saved ${sd.congName(data)}.`);
      return true;
    }
    case 'cgRemove': {
      const c = s.sCong, before = io.myCongs()[c.id];
      await io.remove('congs', c.id); s.sCong = null; io.go('studySpeakers');
      io.undo(`Removed ${sd.congName(before)}. What you recorded there keeps its name.`, async () => { await io.save('congs', c.id, before); io.render(); });
      return true;
    }
    case 'cgCancel': { const back = s.sCong?.back || 'studySpeakers'; s.sCong = null; s.sMsg = ''; io.go(back); return true; }
  }
  return false;
}
