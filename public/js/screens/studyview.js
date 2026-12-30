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
//   io.load(name)  'cogwa' or 'fi': the module (the app fetches it the first time; the prototype has it built in)
// The prototype builds this file in (prototype/build.mjs), so names here must not clash with
// the other files it builds in.
import * as sd from '../core/study.js';
import * as bible from '../core/bible.js';
import { mdy } from '../core/dates.js';
import { classRecord, classQuizzes, half, isPaper } from '../core/quiz.js';
import { icon } from '../icons.js';
import { quizOfferHtml, offerAfterSave, classCheckHtml, quizClass, courseQuizzesHtml, quizIndex } from './quizview.js';

const escH = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const commasH = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const pctH = (a, b) => (b ? (a / b * 100).toFixed(1) : 0);
const SHOW = 6; // suggestions shown under a box

// The two big lists load only when a page needs them (Jen, Nov 30), so nobody downloads FI's
// classes or COGWA's ministers until they open a page that uses them. After the first time the
// phone keeps them for offline (sw.js, like the photo readers).
const NEEDS = { cogwa: ['studyEdit', 'studyPick', 'studySpeaker', 'studyCong', 'studySpeakers'], fi: ['studyFi', 'studyFiCourse', 'studyClasses'] };
let fiList = null;
const loading = {}, failed = {};
export function useFi(m) { fiList = m.FI_COURSES; }
const listReady = (name) => (name === 'fi' ? !!fiList : sd.cogwaLoaded());
function loadLists(io) {
  for (const [name, screens] of Object.entries(NEEDS)) {
    if (!screens.includes(io.st.screen) || listReady(name) || loading[name] || failed[name] || !io.load) continue;
    loading[name] = Promise.resolve().then(() => io.load(name))
      .then((m) => { if (name === 'fi') useFi(m); else sd.useCogwa(m); })
      .catch(() => { failed[name] = true; })
      .finally(() => { loading[name] = null; io.render(); });
  }
}
// No signal the first time: said once, with Try again (never retried by itself).
const listNoteH = (name) => (failed[name] && !listReady(name) ? `<div class="note stack" style="margin:0"><span>${name === 'fi' ? 'FI’s class list' : 'COGWA’s ministers and congregations'} need a signal the first time. After that they’re kept on your phone.</span><button class="btn2" data-act="listRetry" data-n="${name}">Try again</button></div>` : '');

// What the screens read, worked out once per draw.
export function studyCx(io) {
  loadLists(io);
  const entries = io.entries(), marks = io.marks();
  const speakers = sd.allSpeakers(io.mySpeakers()), congs = sd.allCongs(io.myCongs());
  const quizzes = io.quizzes ? io.quizzes() : [], reviews = io.reviews ? io.reviews() : [];
  const cx = { entries, marks, speakers, congs, quizzes, reviews, used: sd.usage(entries), studied: sd.studied(entries, marks), today: io.today(), canEdit: io.canEdit(), dayLabel: io.dayLabel };
  // The quiz offer after saving (Q1), Where did I stop? or I finished (L1), and Log review time
  // (L2), all in place at the top.
  cx.sheetH = watchSheetH(io.st, cx) + reviewSheetH(io.st, cx);
  cx.offerH = quizOfferHtml(io.st, io.canEdit()) + cx.sheetH;
  return cx;
}
const congById = (cx, id) => cx.congs.find((c) => c.id === id);
const speakerById = (cx, id) => cx.speakers.find((s) => s.id === id);

// ---------- Today's bar and the Bible study page ----------

export function bibleBarHtml(cx) {
  const last = bible.lastStudied(cx.studied), next = sd.plannedEntries(cx.entries)[0], going = sd.startedEntries(cx.entries)[0];
  // Started (L1): Keep watching, before Next up.
  if (going) { const p = sd.progress(lenFill(going.data)); return `<button class="icard biblebar" data-act="go" data-go="bible" data-to="bible">${icon('book', 30)}<div class="body"><div class="title">Bible study</div>
    <div>Keep watching: <strong>${escH(sd.entryTitle(going.data))}</strong>${p.pct != null ? ` (${p.pct}%)` : ''}</div><div class="muted">${last ? `Last studied ${escH(bible.chapterName(last.book, last.ch))} · ` : ''}Tap to log today’s study</div></div><span class="chev">${icon('chevron')}</span></button>`; }
  // With a plan (B2): Next up first, and the last chapter under it. Never a reminder or a count of days.
  if (next) return `<button class="icard biblebar" data-act="go" data-go="bible" data-to="bible">${icon('book', 30)}<div class="body"><div class="title">Bible study</div>
    <div>Next up: <strong>${escH(sd.entryTitle(next.data))}</strong> (${next.data.kind === 'fi' ? 'FI class' : 'sermon'})</div><div class="muted">${last ? `Last studied ${escH(bible.chapterName(last.book, last.ch))} · ` : ''}Tap to log today’s study</div></div><span class="chev">${icon('chevron')}</span></button>`;
  return `<button class="icard biblebar" data-act="go" data-go="bible" data-to="bible">${icon('book', 30)}<div class="body"><div class="title">Bible study</div>
    <div>${last ? `Last studied <strong>${escH(bible.chapterName(last.book, last.ch))}</strong>` : 'Nothing logged yet'}</div><div class="muted">${last ? escH(cx.dayLabel(last.date)) + ' · ' : ''}Tap to log today’s study</div></div><span class="chev">${icon('chevron')}</span></button>`;
}

// "“The Book of Ruth” · Sermon · Mr. Jon Smith"
const entryLineH = (d) => [d.kind === 'sermon' && d.title ? `“${d.title}”` : sd.entryTitle(d), sd.STUDY_KINDS[d.kind], sd.speakerName(d.speaker)].filter(Boolean).join(' · ');

// Next up (B2 review): inside the Log today's study card, in place of its "Last:" line. The
// words open the entry; Start class (Jen, Dec 12) moves it off her plan to Keep watching.
function nextUpH(e, cx) {
  return `<button class="evrow" data-act="sOpen" data-id="${escH(e.id)}" style="padding-top:0"><span class="what"><span class="muted small">Next up</span><div>${escH(entryLineH(e.data))}</div>${e.data.passages?.length ? `<div class="small" style="font-weight:400">${escH(sd.passagesText(e.data.passages))}</div>` : ''}</span><span class="chev">${icon('chevron')}</span></button>
    ${cx.canEdit ? `<button class="btn2" data-act="sStartIt" data-id="${escH(e.id)}">${startWord(e.data)}</button>` : ''}`;
}

// ---------- Watching part of it (L1) ----------
// An FI class's video length, from its transcript (quiz/index.js), when she hasn't typed one.
const fiLenOf = (fi) => (fi ? quizIndex().find((c) => c.id === fi.course)?.len?.[fi.n] || null : null);
const lenFill = (d) => (d.len || !d.fi ? d : { ...d, len: fiLenOf(d.fi) });
// "44% · from 27 min", "from 27 min", or nothing yet.
const fromH = (d) => { const p = sd.progress(d); return [p.pct != null && d.sittings?.length ? `${p.pct}%` : '', d.sittings?.length ? `from ${sd.minsText(p.at)}` : ''].filter(Boolean).join(' · '); };
const watchBtnsH = (e, cx) => (cx.canEdit ? `<div class="row"><button class="btn2" data-act="wStop" data-id="${escH(e.id)}">Where did I stop?</button><button class="btn2" data-act="wFinish" data-id="${escH(e.id)}">${icon('check', 20)} I finished</button></div>` : '');
// Start class, or Start sermon.
const startWord = (d) => (d.kind === 'sermon' ? 'Start sermon' : 'Start class');
// Keep watching: at the top of the Log today's study card, before Next up.
function keepWatchingH(e, cx) {
  const d = lenFill(e.data), from = fromH(d);
  return `<button class="evrow" data-act="sOpen" data-id="${escH(e.id)}" style="padding-top:0"><span class="what"><span class="muted small">Keep watching</span><div>${escH(entryLineH(d))}</div>${from ? `<div class="small" style="font-weight:400">${escH(from)}</div>` : ''}</span><span class="chev">${icon('chevron')}</span></button>
    ${watchBtnsH(e, cx)}`;
}
// Where did I stop? and I finished: one card at the top of the page she's on (it closes in
// place). io.st.wv: { id, screen, mode: 'stop' | 'finish', sit (a sitting being changed), at, day, msg, endAsk }.
function watchSheetH(s, cx) {
  const w = s.wv, e = w && w.screen === s.screen && cx.entries.find((x) => x.id === w.id);
  if (!e || !cx.canEdit) return '';
  const title = escH(sd.entryTitle(e.data)), d = lenFill(e.data), p = sd.progress(d);
  const dayBox = (label) => `<label class="stack"><span class="label">${label}</span><input class="input" type="date" data-wv="day" value="${escH(w.day)}" max="${escH(cx.today)}"><span class="muted small">Today, or an earlier day.</span></label>`;
  if (w.mode === 'finish') return `<section class="card note stack" role="dialog" aria-label="I finished"><strong>${title}</strong><span>When did you finish it?</span>${dayBox('When?')}
    ${w.msg ? `<p class="bad" style="margin:0">${escH(w.msg)}</p>` : ''}<button class="btn main" data-act="wFinSave">${icon('check', 22)} Save as watched</button><button class="btn2" data-act="wClose">Cancel</button></section>`;
  if (w.endAsk) return `<section class="card note stack" role="dialog" aria-label="Did you finish it?"><strong>${title}</strong><span>${escH(sd.minsText(w.endAsk))} is the end of it. Did you finish it?</span>
    <button class="btn main" data-act="wEndYes">${icon('check', 22)} Yes, I watched it all</button><button class="btn2" data-act="wEndNo">Not yet</button></section>`;
  return `<section class="card note stack" role="dialog" aria-label="Where did I stop?"><strong>${title}</strong>${d.sittings?.length ? `<span class="muted small">${escH(sd.progressText(d))}</span>` : ''}
    <label class="stack"><span class="label">Where did you stop?</span><input class="input" data-wv="at" value="${escH(w.at)}" inputmode="text" autocomplete="off" placeholder="27, or 1:05"><span class="muted small">Minutes, like 27, or 1:05 for an hour and 5 minutes${p.len ? `. It’s ${escH(sd.minsText(p.len))} long` : ''}.</span></label>
    ${dayBox('When?')}
    ${w.msg ? `<p class="bad" style="margin:0">${escH(w.msg)}</p>` : ''}<button class="btn main" data-act="wSave">Save</button>
    <button class="btn2" data-act="wFinHere">${icon('check', 20)} I finished</button><span class="muted small">I finished marks it watched on the day above.</span>
    <button class="btn2" data-act="wClose">Cancel</button></section>`;
}

// My plan (B2): her planned sermons and classes in her order, each with ↑ ↓.
export function planHtml(v, cx) {
  const plan = sd.plannedEntries(cx.entries), going = sd.startedEntries(cx.entries);
  return `<main class="screen">
    ${cx.offerH}
    ${going.length ? `<section class="card"><p class="label">Started</p>${going.map((e, i) => `${i === 0 ? '<span class="ok small">Keep watching</span>' : ''}${entryRowHtml(e, cx)}${watchBtnsH(e, cx)}`).join('')}</section>` : ''}
    ${cx.canEdit ? `<button class="btn2" data-act="sPlanNew">${icon('plus', 22)} Plan a sermon or class</button>
    <button class="btn2" data-act="fiOpen" data-from="plan">${icon('cap', 22)} Plan a whole FI course</button>
    <button class="btn2" data-act="bStart" data-k="sermon" data-s="planned">${icon('plus', 22)} Add several</button>` : ''}
    ${plan.length ? `<section class="card">${planGroups(plan).map((g) => {
      const row = (e) => { const i = plan.indexOf(e); return `<div class="row" style="align-items:center;flex-wrap:nowrap;gap:0.4rem"><div style="flex:1;min-width:0">${i === 0 ? '<span class="ok small">Next up</span>' : ''}${entryRowHtml(e, cx)}</div>
      ${cx.canEdit ? `<div class="stack" style="flex:0 0 auto;gap:0.3rem"><button class="chip" data-act="sUp" data-id="${escH(e.id)}" aria-label="Move up"${i === 0 ? ' disabled' : ''}>↑</button><button class="chip" data-act="sDown" data-id="${escH(e.id)}" aria-label="Move down"${i === plan.length - 1 ? ' disabled' : ''}>↓</button></div>` : ''}</div>`; };
      if (g.length < 3) return g.map(row).join('');
      // A course's classes in a row fold into one strip (tiles, never a long page).
      const key = g[0].id, open = v.planOpen === key, first = plan.indexOf(g[0]) === 0, ss = g.map((e) => e.data.session).filter((x) => x != null);
      return `<button class="evrow" data-act="planGroup" data-id="${escH(key)}" aria-expanded="${open}"><span class="what">${first ? '<span class="ok small">Next up: session ' + escH(ss[0] ?? '') + '</span><br>' : ''}${escH(g[0].data.course || 'FI class')}<div class="muted small" style="font-weight:400">${g.length} classes planned${ss.length ? ` · sessions ${ss[0]} to ${ss.at(-1)}` : ''} · ${escH(sd.speakerName(g[0].data.speaker))}</div></span><span class="chev" style="transform:rotate(${open ? '-90' : '90'}deg)">${icon('chevron')}</span></button>
        ${open ? `<div style="padding-left:0.6rem;border-left:3px solid var(--accent-soft)">${g.map(row).join('')}</div>` : ''}`;
    }).join('')}</section>
      <p class="muted small">The first one is Next up on Bible study. ↑ and ↓ change the order.</p>`
    : '<section class="card"><p class="muted" style="margin:0">Nothing planned. Plan a sermon or class you’d like to watch, and it shows as Next up.</p></section>'}</main>`;
}

// Her plan in runs: FI classes of one course next to each other are one run; anything else is its own.
function planGroups(plan) {
  const out = [];
  for (const e of plan) {
    const g = out.at(-1), k = e.data.kind === 'fi' ? e.data.fi?.course || e.data.course : null;
    if (g && k && g.key === k) g.list.push(e); else out.push({ key: k, list: [e] });
  }
  return out.map((g) => g.list);
}

// ---------- FI's class list (B3) ----------

const fiTestament = (c) => { const b = c.classes.flatMap((k) => k.passages)[0]?.book; return b && bible.NT.some(([x]) => x === b) ? 'nt' : 'ot'; };
// Her entry for one FI class: { done, planned } (by the class it was picked from, or its title and session).
function fiStatus(cx, course, n) {
  const hit = cx.entries.filter((e) => e.data.kind === 'fi' && ((e.data.fi?.course === course.id && e.data.fi.n === n) || (!e.data.fi && e.data.course === course.title && Number(e.data.session) === n)));
  return { done: hit.find((e) => e.data.status === 'done') || null, planned: hit.find((e) => e.data.status === 'planned') || null, started: hit.find((e) => e.data.status === 'started') || null };
}
const fiLeft = (cx, course) => course.classes.filter((k) => { const s = fiStatus(cx, course, k.n); return !s.done && !s.planned && !s.started; });

// The courses, Old or New Testament, each one row with how many she has watched; a search box.
const fiWaitH = () => `<main class="screen">${listNoteH('fi') || '<p class="muted">Getting FI’s class list…</p>'}</main>`;
export function fiListHtml(v, cx) {
  if (!fiList) return fiWaitH();
  const t = v.testament || 'ot', q = (v.q || '').trim().toLowerCase();
  const list = fiList.filter((c) => (q ? c.title.toLowerCase().includes(q) || c.classes.some((k) => k.passages.some((p) => p.book.toLowerCase().startsWith(q))) : fiTestament(c) === t));
  return `<main class="screen">
    <label class="stack"><span class="label">Find a course</span><input class="input" id="fiSearch" type="search" value="${escH(v.q || '')}" autocomplete="off" placeholder="A course or a book, like Romans"></label>
    ${q ? '' : `<div class="row seg" role="group" aria-label="Testament">${[['ot', 'Old Testament'], ['nt', 'New Testament']].map(([id, l]) => `<button class="chip" data-act="fiT" data-t="${id}" aria-pressed="${t === id}">${l}</button>`).join('')}</div>`}
    <section class="card">${list.map((c) => { const watched = c.classes.filter((k) => fiStatus(cx, c, k.n).done).length, going = c.classes.filter((k) => { const x = fiStatus(cx, c, k.n); return !x.done && x.started; }).length; return `<button class="evrow" data-act="fiCourse" data-id="${escH(c.id)}"><span class="what">${escH(c.title)}<div class="muted small" style="font-weight:400">${escH(sd.speakerName(c.instructor))} · ${watched} of ${c.classes.length} watched${going ? ` · ${going} started` : ''}</div></span><span class="chev">${icon('chevron')}</span></button>`; }).join('') || '<p class="muted" style="margin:0">None found.</p>'}</section>
    <p class="muted small">FI Online’s classes, with each one’s verses. Tapping a class fills it in for you to check.</p></main>`;
}
// One course: Plan the whole course, then its classes in order, ✓ on the ones she watched.
export function fiCourseHtml(v, cx) {
  if (!fiList) return fiWaitH();
  const c = fiList.find((x) => x.id === v.course);
  if (!c) return '<main class="screen"><p class="muted">Not found.</p></main>';
  const left = fiLeft(cx, c), next = c.classes.find((k) => !fiStatus(cx, c, k.n).done);
  return `<main class="screen">
    ${cx.offerH}
    <section class="card stack"><div><strong>${escH(c.title)}</strong><div class="muted small">${escH(sd.speakerName(c.instructor))} · ${c.classes.length} classes</div>${courseDaysH(cx, c)}</div>
      ${cx.canEdit && left.length ? `<button class="btn main" data-act="fiPlanAll" data-id="${escH(c.id)}">${icon('plus', 22)} Plan the whole course</button><span class="muted small">Puts the ${left.length === c.classes.length ? `${left.length} classes` : `${left.length} classes you haven’t watched, started or planned`} into My plan, first to last.</span>` : ''}
      ${!left.length ? '<span class="muted small">Every class is watched, started or in your plan.</span>' : ''}
      ${cx.canEdit ? fiLogAllH(v, c, cx) : ''}</section>
    ${courseQuizzesHtml(cx, c.id)}
    <section class="card">${c.classes.map((k) => { const s = fiStatus(cx, c, k.n); const tag = s.done ? '<span class="ok small">✓ Watched</span>' : s.started ? `<span class="ok small">${escH(['Started', sd.progress(lenFill(s.started.data)).pct != null && s.started.data.sittings?.length ? `${sd.progress(lenFill(s.started.data)).pct}%` : ''].filter(Boolean).join(' · '))}</span>` : s.planned ? '<span class="muted small">In your plan</span>' : next === k ? '<span class="ok small">Next</span>' : '';
      return `<button class="evrow" data-act="fiPick" data-n="${k.n}"><span class="what">Class ${k.n} ${tag}<div class="small" style="font-weight:400">${escH(sd.passagesText(k.passages) || 'Background')}</div><div class="muted small" style="font-weight:400">${escH(k.about)}</div>${datesLineH(cx, s.done || s.started, false)}</span><span class="chev">${icon('chevron')}</span></button>${s.done ? classCheckHtml(cx.quizzes, quizClass(s.done.data), cx.canEdit) : ''}${s.started ? watchBtnsH(s.started, cx) : ''}${reviewBtnH(s.done || s.started, cx)}${cx.canEdit ? [s.done, s.started, s.planned].filter(Boolean).map((e) => fiChangedH(e, k)).join('') : ''}`; }).join('')}</section></main>`;
}
// A course's first and last day she watched any of its classes (L3): "Watched 11/02/2026 to 11/26/2026".
function courseDaysH(cx, c) {
  const days = c.classes.flatMap((k) => { const s = fiStatus(cx, c, k.n); return s.done ? sd.watchesOf(cx.entries, s.done).filter(sd.entryDone).map((x) => x.data.done) : []; }).filter(Boolean).sort();
  return days.length ? `<div class="muted small">${escH(days[0] === days.at(-1) ? `Watched ${mdy(days[0])}` : `Watched ${mdy(days[0])} to ${mdy(days.at(-1))}`)}</div>` : '';
}
// Log whole course completed (Jen, Nov 30): asks once whether she wants to put in the day she
// finished each class; No logs them all as today. Classes she already logged stay as they are.
const fiUnwatched = (cx, course) => course.classes.filter((k) => !fiStatus(cx, course, k.n).done);
function fiLogAllH(v, c, cx) {
  const todo = fiUnwatched(cx, c), n = todo.length;
  if (!n) return '';
  const cls = (x) => `${x} class${x === 1 ? '' : 'es'}`;
  if (!v.logAll) return `<button class="btn2" data-act="fiLogAll" data-id="${escH(c.id)}">${icon('check', 20)} Log whole course completed</button><span class="muted small">Marks the ${n === c.classes.length ? cls(n) : `${cls(n)} you haven’t logged yet`} as watched.</span>`;
  if (v.logAll === 'ask') return `<div class="note stack" style="margin:0"><strong>Would you like to put in the day you finished each class?</strong>
    <button class="btn2" data-act="fiLogDays">Yes, add the days</button><button class="btn2" data-act="fiLogSave">No, log them all as today</button><button class="btn2" data-act="fiLogCancel">Cancel</button></div>`;
  const days = v.logDays || {};
  return `<div class="note stack" style="margin:0"><strong>The day you finished each class</strong>
    ${todo.map((k) => `<label class="stack"><span class="label">Class ${k.n} · ${escH(sd.passagesText(k.passages) || 'Background')}</span><input class="input" type="date" data-fiday="${k.n}" value="${escH(days[k.n] || cx.today)}" max="${escH(cx.today)}"></label>`).join('')}
    <span class="muted small">Today, or an earlier day.</span>
    ${v.logMsg ? `<p class="bad" style="margin:0">${escH(v.logMsg)}</p>` : ''}
    <button class="btn main" data-act="fiLogSave">${icon('check', 22)} Log ${cls(n)}</button><button class="btn2" data-act="fiLogCancel">Cancel</button></div>`;
}
// FI's list now says … (B3): under the class's row, once, with Use these verses and Keep mine.
function fiChangedH(e, k) {
  const now = sd.fiChanged(e.data, k.passages);
  if (!now) return '';
  return `<div class="note stack" style="margin:0 0 0.6rem"><span>FI’s list now says <strong>${escH(now)}</strong> for this class. Yours ${e.data.status === 'planned' ? '(in your plan) ' : ''}says ${escH(sd.passagesText(e.data.passages) || 'no verses')}.</span>
    <div class="row"><button class="btn2" data-act="fiUse" data-id="${escH(e.id)}">Use these verses</button><button class="btn2" data-act="fiKeep" data-id="${escH(e.id)}">Keep mine</button></div></div>`;
}
// Fills the form from one class; everything stays hers to change.
function fillFromFi(f, c, k) {
  Object.assign(f, { kind: 'fi', course: c.title, session: String(k.n), sessions: String(c.classes.length), speaker: { ...c.instructor }, passages: k.passages.map((p) => ({ book: p.book, chapters: [...p.chapters], ...(p.parts ? { parts: p.parts.map((r) => ({ ...r })) } : {}) })), note: f.note || k.about, fi: { course: c.id, n: k.n, sure: k.sure !== false, v: sd.passagesText(k.passages) } });
}

// ---------- Review time (L2) ----------
// Log review time: on a watched, studied or started one's page, its row on a course page, and
// Bible study's front page (through What did you review?).
const reviewBtnH = (e, cx) => (cx.canEdit && e && sd.reviewable(e) ? `<button class="btn2" data-act="rvOpen" data-id="${escH(e.id)}">${icon('clock', 20)} Log review time</button>` : '');
const reviewsH = (cx, id) => sd.reviewsOf(cx.reviews, id);
// "12/02/2026 · 30 min · Went over my notes, Wrote in my Bible"
const reviewLineH = (r) => [mdy(r.data.day), sd.minsText(r.data.mins), sd.reviewDidText(r.data)].filter(Boolean).join(' · ');
// The Review time card on an entry's page: the summary, each review with Change, then the button.
function reviewCardH(e, cx) {
  const list = reviewsH(cx, e.id);
  if (!list.length) return reviewBtnH(e, cx);
  return `<section class="card stack" style="margin:0"><p class="label" style="margin:0">Review time</p><strong>${escH(sd.reviewSummary(list))}</strong>
    ${list.map((r) => `<div class="stack" style="gap:0.3rem"><span>${escH(reviewLineH(r))}</span>${r.data.note ? `<span class="muted small">${escH(r.data.note)}</span>` : ''}${cx.canEdit ? `<div class="row"><button class="chip" data-act="rvOpen" data-id="${escH(e.id)}" data-r="${escH(r.id)}">Change</button></div>` : ''}</div>`).join('')}
    ${reviewBtnH(e, cx)}</section>`;
}
const rvRowH = (e) => `<button class="evrow" data-act="rvOpen" data-id="${escH(e.id)}"><span class="what">${escH(entryLineH(e.data))}<div class="muted small" style="font-weight:400">${escH(e.data.status === 'started' ? 'Started' : `${e.data.kind === 'own' ? 'Studied' : 'Watched'} ${mdy(e.data.done)}`)}</div></span><span class="chev">${icon('chevron')}</span></button>`;
// What did you review?: her search, under the last 5.
export function rvFoundHtml(q, cx) {
  q = (q || '').trim();
  if (!q) return '';
  const list = sd.recentToReview(cx.entries.filter((e) => sd.matchEntry(e, q)), 10); // newest first, like the 5 above
  return list.length ? list.map(rvRowH).join('') : '<p class="muted" style="margin:0">None found.</p>';
}
// What did you review? (io.st.rvp { screen, q }) and the sheet itself (io.st.rv { id, rid, screen,
// day, mins, h, m, did, other, note, msg }), each a card at the top of the page she's on.
function reviewSheetH(s, cx) {
  if (!cx.canEdit) return '';
  const p = s.rvp;
  if (p && p.screen === s.screen) {
    const recent = sd.recentToReview(cx.entries);
    return `<section class="card note stack" role="dialog" aria-label="What did you review?"><strong>What did you review?</strong>
      ${recent.length ? `<div>${recent.map(rvRowH).join('')}</div>` : ''}
      <label class="stack"><span class="label">Find another</span><input class="input" id="rvSearch" type="search" value="${escH(p.q || '')}" autocomplete="off" placeholder="A title, speaker, book or note"></label>
      <div id="rvFound">${rvFoundHtml(p.q, cx)}</div>
      <button class="btn2" data-act="rvClose">Cancel</button></section>`;
  }
  const w = s.rv, e = w && w.screen === s.screen && cx.entries.find((x) => x.id === w.id);
  if (!e) return '';
  const chips = [...sd.REVIEW_CHIPS.map((m) => [String(m), sd.minsText(m)]), ['other', 'Another time']];
  return `<section class="card note stack" role="dialog" aria-label="${w.rid ? 'Change review time' : 'Log review time'}"><strong>${w.rid ? 'Change review time' : 'Log review time'}</strong><span>${escH(sd.entryTitle(e.data))}</span>
    <label class="stack"><span class="label">When?</span><input class="input" type="date" data-rv="day" value="${escH(w.day)}" max="${escH(cx.today)}"><span class="muted small">Today, or an earlier day.</span></label>
    <div class="stack"><span class="label">How long?</span><div class="chips">${chips.map(([k, l]) => `<button class="chip" data-act="rvMins" data-m="${k}" aria-pressed="${w.mins === k}">${escH(l)}</button>`).join('')}</div>
      ${w.mins === 'other' ? `<div class="row" style="flex-wrap:nowrap;align-items:end"><label class="stack" style="flex:1;min-width:0"><span class="small">Hours</span><input class="input" data-rv="h" type="number" inputmode="numeric" min="0" max="9" value="${escH(w.h)}" placeholder="0"></label>
      <label class="stack" style="flex:1;min-width:0"><span class="small">Minutes</span><input class="input" data-rv="m" type="number" inputmode="numeric" min="0" max="59" value="${escH(w.m)}" placeholder="20"></label></div>` : ''}</div>
    <div class="stack"><span class="label">What did you do? <span class="muted small" style="font-weight:400">(optional)</span></span><div class="chips">${sd.REVIEW_DID.map(([k, l]) => `<button class="chip" data-act="rvDid" data-k="${k}" aria-pressed="${w.did.includes(k)}">${escH(l)}</button>`).join('')}</div>
      ${w.did.includes('other') ? `<input class="input" data-rv="other" value="${escH(w.other)}" autocomplete="off" placeholder="In your own words">` : ''}<span class="muted small">As many as you like.</span></div>
    <label class="stack"><span class="label">Note (optional)</span><textarea class="input" data-rv="note" rows="2" style="min-height:4rem;padding:0.6rem">${escH(w.note)}</textarea></label>
    ${w.msg ? `<p class="bad" style="margin:0">${escH(w.msg)}</p>` : ''}<button class="btn main" data-act="rvSave">Save</button>
    ${w.rid ? '<button class="btn2" data-act="rvDel">Remove</button>' : ''}<button class="btn2" data-act="rvClose">Cancel</button></section>`;
}

// ---------- Every date (L3) ----------
// The latest knowledge check on a class: "Knowledge check 9 of 10" (her latest on rows; Jen, Dec 12).
const kcText = (cx, d) => { const k = quizClass(d), rec = k && classRecord(cx.quizzes, k.course, k.n); return rec ? `Knowledge check ${half(rec.last.data.score)} of ${rec.last.data.of}` : ''; };
// A sermon's or class's dates on its row: "Watched 11/24/2026 · again 12/10/2026" (each class
// counted once), then "Reviewed twice" and its latest knowledge check, over every watch of it.
function datesOf(cx, e, kc = true, full = false) {
  const d = e.data;
  if (d.kind === 'own' || d.kind === 'earlier') return { watched: d.done ? [`Studied ${dayInTextH(cx, d.done)}`] : [], rest: [sd.reviewRowText(reviewsH(cx, e.id))] };
  const ws = sd.watchesOf(cx.entries, e), done = ws.filter((x) => x.data.status === 'done');
  return {
    watched: [...done.map((x, i) => (i ? `again ${mdy(x.data.done)}` : `Watched ${done.length > 1 || full ? mdy(x.data.done) : dayInTextH(cx, x.data.done)}`)), done.length && ws.some((x) => x.data.status === 'started') ? 'started again' : ''],
    rest: [sd.reviewRowText(ws.flatMap((x) => reviewsH(cx, x.id))), kc ? kcText(cx, d) : ''],
  };
}
const datesLineH = (cx, e, kc) => { if (!e) return ''; const t = Object.values(datesOf(cx, e, kc)).flat().filter(Boolean).join(' · '); return t ? `<div class="muted small" style="font-weight:400">${escH(t)}</div>` : ''; };
// "Exodus class 4", "sermon “Songs of Ascent”", for a chapter's dates.
const shortWhat = (d) => (d.kind === 'sermon' ? (d.title ? `sermon “${d.title}”` : 'a sermon') : d.kind === 'fi' ? [d.course || 'FI class', d.session != null ? `class ${d.session}` : ''].filter(Boolean).join(' ') : d.topic ? `“${d.topic}”` : 'your study');
// "Sermon “Songs of Ascent”", "Exodus, session 4 of 19", "Independent study: Faith", for a book's history.
const longWhat = (d) => (d.kind === 'sermon' ? (d.title ? `Sermon “${d.title}”` : 'Sermon') : d.kind === 'fi' ? sd.entryTitle(d) : d.topic ? `Independent study: ${d.topic}` : 'Independent study');
const evRowH = (act, data, what, sub) => `<button class="evrow" data-act="${act}" ${data}><span class="what">${escH(what)}${sub ? `<div class="muted small" style="font-weight:400">${escH(sub)}</div>` : ''}</span><span class="chev">${icon('chevron')}</span></button>`;

// This class (or This sermon): every watch with the times she watched part of it, every review and
// every knowledge check, oldest first, each opening to change it. io.st.hv: { id, back }.
const historyEntry = (hv, cx) => hv && (cx.entries.find((e) => e.id === hv.id) || (hv.key && cx.entries.find((e) => (e.data.status === 'done' || e.data.status === 'started') && sd.watchKey(e) === hv.key)));
export const studyHistoryTitle = (hv, cx) => (historyEntry(hv, cx)?.data.kind === 'sermon' ? 'This sermon' : 'This class');
export function studyHistoryHtml(hv, cx) {
  const e = historyEntry(hv, cx);
  if (!e) return '<main class="screen"><p class="muted">Not found.</p></main>';
  const d = e.data, ws = sd.watchesOf(cx.entries, e), latest = ws.at(-1) || e, open = sd.openWatch(cx.entries, e), done = ws.filter((x) => x.data.status === 'done');
  const k = quizClass(d), kcs = k ? classQuizzes(cx.quizzes, k.course, k.n).filter((r) => r.data.finished) : [];
  const ev = [
    ...ws.map((x, i) => {
      const xd = x.data, again = done.indexOf(x) > 0 || (xd.status === 'started' && done.length > 0);
      const sits = (xd.sittings || []).length ? `Watched part: ${[...xd.sittings].sort((a, b) => (a.day || '').localeCompare(b.day || '') || a.to - b.to).map((y) => `${mdy(y.day)} to ${sd.minsText(y.to)}`).join(' · ')}` : '';
      const what = xd.status === 'done' ? (again ? 'Watched again' : 'Watched') : again ? 'Started again' : 'Started';
      return { day: sd.watchDay(xd), n: 0, h: evRowH('sOpen', `data-id="${escH(x.id)}"`, what, [xd.status === 'done' ? mdy(xd.done) : sd.progressText(lenFill(xd)), sits].filter(Boolean).join(' · ')) };
    }),
    ...ws.flatMap((x) => reviewsH(cx, x.id)).map((r) => ({ day: r.data.day || '', n: 1, h: evRowH('rvOpen', `data-id="${escH(r.data.entry)}" data-r="${escH(r.id)}"`, 'Reviewed', reviewLineH(r)) })),
    ...kcs.map((r) => ({ day: r.data.finished || '', n: 2, h: evRowH('qzOpen', `data-id="${escH(r.id)}"`, 'Knowledge check', [mdy(r.data.finished), `${half(r.data.score)} of ${r.data.of}`, isPaper(r.data) ? 'On paper' : ''].filter(Boolean).join(' · ')) })),
  ].sort((a, b) => (a.day || '9').localeCompare(b.day || '9') || a.n - b.n);
  const line = Object.values(datesOf(cx, e, true, true)).flat().filter(Boolean).join(' · ');
  const btns = !cx.canEdit ? '' : open?.data.status === 'started' ? watchBtnsH(open, cx) : open ? `<span class="muted small">Watching it again is in your plan.</span><button class="btn2" data-act="sStartIt" data-id="${escH(open.id)}">${startWord(d)}</button>`
    : done.length ? `<button class="btn2" data-act="sAgain" data-id="${escH(latest.id)}">Watch it again</button>` : '';
  return `<main class="screen">
    ${cx.sheetH}
    <section class="card stack"><div><strong>${escH(d.kind === 'sermon' && d.title ? `“${d.title}”` : sd.entryTitle(d))}</strong>
      ${d.passages?.length ? `<div class="small">${escH(sd.passagesText(d.passages))}</div>` : ''}
      ${[sd.speakerName(d.speaker), d.kind === 'sermon' ? sd.congName(d.cong) : ''].filter(Boolean).length ? `<div class="muted small">${escH([sd.speakerName(d.speaker), d.kind === 'sermon' ? sd.congName(d.cong) : ''].filter(Boolean).join(', '))}</div>` : ''}</div>
      ${line ? `<span>${escH(line)}</span>` : ''}
      ${btns}${reviewBtnH(sd.reviewable(latest) ? latest : done.at(-1), cx)}</section>
    <section class="card"><p class="label">Every date</p>${ev.length ? ev.map((x) => x.h).join('') : '<p class="muted" style="margin:0">Nothing yet.</p>'}</section></main>`;
}

// One entry as a row: "“The Book of Ruth” · Sermon", the speaker and congregation, the
// chapters, and the days.
export function entryRowHtml(e, cx) {
  const d = e.data;
  const who = [sd.speakerName(d.speaker), d.kind === 'sermon' ? sd.congName(d.cong) : ''].filter(Boolean).join(', ');
  const dt = d.status === 'done' ? datesOf(cx, e) : { watched: [], rest: [sd.reviewRowText(reviewsH(cx, e.id))] };
  const days = [d.status === 'planned' ? 'Planned' : d.status === 'started' ? sd.progressText(lenFill(d)) : '', ...dt.watched, d.given ? `Given ${mdy(d.given)}` : '', ...dt.rest].filter(Boolean).join(' · ');
  const title = d.kind === 'sermon' && d.title ? `“${d.title}”` : sd.entryTitle(d);
  return `<button class="evrow" data-act="sOpen" data-id="${escH(e.id)}"><span class="what">${escH(title)} <span class="muted small" style="font-weight:400">· ${escH(sd.STUDY_KINDS[d.kind])}</span>
    ${who ? `<div class="muted small" style="font-weight:400">${escH(who)}</div>` : ''}
    <div class="small" style="font-weight:400">${escH(sd.passagesText(d.passages) || 'No chapters yet')}</div>
    ${days ? `<div class="muted small" style="font-weight:400">${escH(days)}</div>` : ''}</span><span class="chev">${icon('chevron')}</span></button>`;
}

// A tile that opens its own page (the app's data-to, the prototype's data-go).
const tileH = (to, ic, title, sub, tint) => `<button class="tile ${tint}" data-act="go" data-go="${to}" data-to="${to}">${icon(ic, 32)}<span>${escH(title)}</span><span class="small">${escH(sub)}</span></button>`;

// Bible study's front page (Jen, Nov 30: tiles, never a long page): the one main card, then
// My plan, Books, My study, Speakers and Progress, each its own page.
export function bibleHtml(v, cx) {
  const m = cx.studied, n = bible.nextChapter(m), last = bible.lastStudied(m), tot = bible.totals(m);
  const mine = sd.oneEach(sd.shownEntries(cx.entries, {})).length, plan = sd.plannedEntries(cx.entries);
  const count = (k) => sd.watchedCount(cx.entries, k), going = sd.startedEntries(cx.entries);
  const heard = new Set(cx.entries.map((e) => e.data.speaker?.id).filter(Boolean)).size;
  const quizzes = cx.quizzes.filter((r) => r.data.finished).length;
  return `<main class="screen">
    ${cx.offerH}
    <section class="card stack"><p class="label">Log today’s study</p>
      ${going.length ? keepWatchingH(going[0], cx) : plan.length ? nextUpH(plan[0], cx) : last ? `<div class="muted">Last: <strong>${escH(bible.chapterName(last.book, last.ch))}</strong>, ${escH(dayInTextH(cx, last.date))}</div>` : ''}
      ${cx.canEdit ? `<button class="btn main" data-act="sNew" data-k="sermon">Log FI class or sermon</button>
      <button class="btn main" data-act="sNew" data-k="own" data-b="${escH(n.book)}" data-c="${n.ch}">Log independent study</button>
      <p class="muted small" style="margin:0">Next chapter: <strong>${escH(bible.chapterName(n.book, n.ch))}</strong>. Independent study starts with it, and you can change it.</p>
      ${cx.entries.some(sd.reviewable) ? `<button class="btn2" data-act="rvPick">${icon('clock', 20)} Log review time</button>` : ''}` : ''}</section>
    <div class="tiles worktiles">
      ${tileH('studyPlan', 'calendar', 'My plan', plan.length || going.length ? [plan.length ? `${plan.length} planned` : '', going.length ? `${going.length} started` : ''].filter(Boolean).join(' · ') : 'Sermons and classes to watch', 't-yellow')}
      ${tileH('bibleBooks', 'book', 'Books', `${commasH(tot.chapters)} of ${commasH(bible.TOTAL_CHAPTERS)} chapters`, 't-purple')}
      ${tileH('studyList', 'list', 'My study', mine ? `${mine} recorded` : 'Sermons, classes, yours', 't-teal')}
      ${tileH('studySpeakers', 'chat', 'Speakers', heard ? `${heard} heard` : 'Ministers and more', 't-yellow')}
      ${tileH('bibleProgress', 'check', 'Progress', `${tot.books} of 66 books`, 't-green')}
      ${tileH('studySermons', 'mic', 'Sermons', count('sermon') ? `${count('sermon')} watched` : 'None yet', 't-purple')}
      ${tileH('studyClasses', 'cap', 'FI classes', count('fi') ? `${count('fi')} watched` : 'None yet', 't-teal')}
      ${tileH('studyPrint', 'print', 'Print', 'A booklet of your study', 't-green')}
      ${tileH('studyQuizzes', 'help', 'Quizzes', quizzes ? `${quizzes} taken` : 'Check what you’ve learned', 't-yellow')}
    </div></main>`;
}

// Time reviewing (L2): this month, this year and in all.
function reviewTotalsH(cx) {
  const t = sd.reviewTotals(cx.reviews, cx.today);
  return `<section class="card"><p class="label">Time reviewing</p>${t.all ? `<div class="kv"><span>This month</span><strong>${escH(sd.minsText(t.month))}</strong></div><div class="kv"><span>This year</span><strong>${escH(sd.minsText(t.year))}</strong></div><div class="kv"><span>In all</span><strong>${escH(sd.minsText(t.all))}</strong></div>`
    : '<p class="muted" style="margin:0">None yet. Log review time on anything you’ve watched or studied.</p>'}</section>`;
}
// A part of the Bible as one full-width strip: its name and progress; tapped, its books.
function sectionStripH(sec, m, open, act) {
  const ch = sec.books.reduce((a, [, c]) => a + c, 0), done = sec.books.reduce((a, [b]) => a + bible.doneIn(m, b), 0);
  return `<button class="evrow" data-act="${act}" data-s="${sec.id}" aria-expanded="${open}"><span class="what">${escH(sec.name)}<div class="progress" style="margin-top:0.35rem"><span style="width:${pctH(done, ch)}%"></span></div></span><span class="${done === ch ? 'ok' : 'muted'}" style="text-align:right">${done === ch ? 'Done' : `${done} of ${ch}`}</span><span class="chev" style="transform:rotate(${open ? '-90' : '90'}deg)">${icon('chevron')}</span></button>`;
}
const bookTileH = (b, c, m, act = 'bibleBook', note = '') => { const d = bible.doneIn(m, b); return `<button class="${d === c ? 'done' : ''}" data-act="${act}" data-b="${escH(b)}">${escH(b)}<span class="small">${note || (d === c ? 'Done' : d ? `${d} of ${c}` : `${c} ch.`)}</span></button>`; };
const bookRowH = (b, c, m) => { const d = bible.doneIn(m, b); return `<button class="evrow" data-act="bibleBook" data-b="${escH(b)}" style="padding-left:1rem"><span class="what">${escH(b)}</span><span class="${d === c ? 'ok' : 'muted'}" style="min-width:4.5rem;text-align:right">${d === c ? 'Done' : d ? `${d} of ${c}` : `${c} ch.`}</span><span class="chev">${icon('chevron')}</span></button>`; };

// ---------- Chapters and verses (Jen, Nov 30) ----------
// Tapping a chapter highlights it, and its verses open right under the row that chapter is on,
// already highlighted; tapping a verse takes it off or puts it back. A whole chapter (or book)
// is every verse. The grid packs densely, so the chapters after the tapped one fill out its row
// and the verses sit under that row.
const allV = (book, ch) => Array.from({ length: bible.versesOf(book, ch) }, (_, i) => i + 1);
// The verses of a chapter in studied() output, as a Set.
const studiedVerses = (m, book, ch) => (m[book]?.chapters.includes(ch) ? new Set(allV(book, ch)) : new Set(m[book]?.parts?.[ch] || []));
// o: { book, have(ch) → Set of verses, open, act, vAct, allAct, offAct, canEdit }
function chGridH(o) {
  const out = [], max = bible.chaptersOf(o.book);
  for (let c = 1; c <= max; c++) {
    const n = bible.versesOf(o.book, c), h = o.have(c).size, st = h >= n ? 'true' : h ? 'mixed' : 'false';
    out.push(`<button class="chip${st === 'mixed' ? ' part' : ''}${o.open === c ? ' open' : ''}" data-act="${o.act}" data-c="${c}" aria-pressed="${st}" aria-expanded="${o.open === c}" aria-label="${escH(bible.chapterName(o.book, c))}${st === 'mixed' ? `, ${h} of ${n} verses` : ''}">${c}</button>`);
    if (o.open === c) out.push(versesH(o, c) + chDatesH(o, c));
  }
  return `<div class="chgrid">${out.join('')}</div>`;
}
// A chapter's dates (L3), under its verses: "Studied 03/12/2026 (sermon “Songs of Ascent”) ·
// 11/24/2026 (Exodus class 4) · reviewed 12/02/2026", the first 3, then All dates.
function chDatesH(o, c) {
  const list = o.hist ? o.hist(c) : [];
  if (!list.length) return '';
  const one = (x) => (x.earlier ? 'earlier, no date' : x.r ? `reviewed ${mdy(x.day)}` : `${x.day ? mdy(x.day) : 'no date'} (${shortWhat(x.e.data)}${o.entries && sd.isRewatch(x.e, o.entries) ? ', again' : ''})`);
  const all = o.allDates === c || list.length <= 3, shown = all ? list : list.slice(0, 3);
  return `<p class="small" style="margin:0.2rem 0 0.6rem;grid-column:1/-1">${escH(`Studied ${shown.map(one).join(' · ')}`)}${all ? '' : ` <button class="link" data-act="bibleChDates" data-c="${c}">All dates (${list.length})</button>`}</p>`;
}
function versesH(o, c) {
  const have = o.have(c), n = bible.versesOf(o.book, c), name = bible.chapterName(o.book, c);
  return `<div class="vpanel" role="group" aria-label="Verses of ${escH(name)}"><p style="margin:0"><strong>${escH(name)}</strong> · ${have.size >= n ? `all ${n} verses` : `${have.size} of ${n} verses`}</p>
    <div class="vgrid">${allV(o.book, c).map((x) => `<button class="chip" data-act="${o.vAct}" data-c="${c}" data-v="${x}" aria-pressed="${have.has(x)}" aria-label="${escH(name)}:${x}"${o.canEdit ? '' : ' disabled'}>${x}</button>`).join('')}</div>
    ${o.canEdit ? `<span class="muted small">Tap a verse to take it off or put it back.</span>
    <div class="row">${have.size < n ? `<button class="btn2" data-act="${o.allAct}" data-c="${c}">Every verse</button>` : ''}${have.size ? `<button class="btn2" data-act="${o.offAct}" data-c="${c}">Take ${escH(name)} off</button>` : ''}</div>` : ''}</div>`;
}

// History (L3, was Studied in): the first and last day and how many times, then each entry and
// review that covers the book, newest first, and Earlier study.
function bookHistoryH(h, book, entries) {
  if (!h.rows.length) return '';
  const row = (x) => {
    if (x.earlier) return '<div class="evrow"><span class="what">Marked before, no date<div class="muted small" style="font-weight:400">Chapters you marked before Bible study had dates</div></span></div>';
    const p = sd.passagesText((x.e.data.passages || []).filter((q) => q.book === book));
    if (x.r) return evRowH('rvOpen', `data-id="${escH(x.e.id)}" data-r="${escH(x.r.id)}"`, `${mdy(x.day)} · Reviewed ${longWhat(x.e.data)}`, [sd.minsText(x.r.data.mins), sd.reviewDidText(x.r.data)].filter(Boolean).join(' · '));
    return evRowH('sOpen', `data-id="${escH(x.e.id)}"`, `${x.day ? mdy(x.day) : 'No date'} · ${longWhat(x.e.data)}${sd.isRewatch(x.e, entries) ? ', again' : ''}`, [p, sd.speakerName(x.e.data.speaker)].filter(Boolean).join(' · '));
  };
  return `<section class="card"><p class="label">History</p>${h.times ? `<p class="muted small" style="margin:0 0 0.4rem">${escH(`First studied ${mdy(h.first)} · Last ${mdy(h.last)} · ${h.times === 1 ? 'once' : `${h.times} times`}`)}</p>` : ''}${h.rows.map(row).join('')}</section>`;
}

// Books: the Testament toggle and its parts as strips, one open at a time; a book's chapters.
export function booksHtml(v, cx) {
  const m = cx.studied, cur = v.book;
  if (cur) {
    const full = bible.doneIn(m, cur), part = Object.keys(m[cur]?.parts || {}).length, max = bible.chaptersOf(cur);
    const h = sd.bookHistory(cx.entries, cx.marks, cx.reviews, cur);
    return `<main class="screen">${cx.sheetH}<section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap"><button class="btn2" style="flex:0 0 auto" data-act="bibleBook" data-b="">‹ ${v.bookBack === 'studyList' ? 'My study' : v.bookBack === 'bibleProgress' ? 'Progress' : 'Books'}</button><div style="text-align:right;flex:1"><strong>${escH(cur)}</strong><div class="muted small">${full} of ${max} chapters${part ? ` · ${part} in part` : ''}</div></div></div>
      ${v.ask ? askHtml(v.ask) : ''}
      ${chGridH({ book: cur, have: (c) => studiedVerses(m, cur, c), hist: (c) => sd.chapterHistory(cx.entries, cx.marks, cx.reviews, cur, c), entries: cx.entries, allDates: v.chAll, open: v.openCh, act: 'bibleCh', vAct: 'bibleV', allAct: 'bibleChAll', offAct: 'bibleChOff', canEdit: cx.canEdit })}
      <p class="muted small" style="margin:0">${cx.canEdit ? 'Tap a chapter to mark it studied today and see its verses. A half-filled chapter has only some verses.' : 'Tap a chapter to see its verses.'}</p>
      ${cx.canEdit ? '<div class="row"><button class="btn2" data-act="bibleBookAll">Mark entire book</button><button class="btn2" data-act="bibleBookClear">Clear book</button></div>' : ''}</section>
      ${bookHistoryH(h, cur, cx.entries)}</main>`;
  }
  const t = v.testament || 'ot';
  return `<main class="screen"><div class="row seg" role="group" aria-label="Testament">${[['ot', 'Old Testament'], ['nt', 'New Testament']].map(([id, l]) => `<button class="chip" data-act="bibleTestament" data-t="${id}" aria-pressed="${t === id}">${l}</button>`).join('')}</div>
    <section class="card">${bible.SECTIONS.filter((x) => x.testament === t).map((sec) => {
      const open = v.section === sec.id || sec.books.length === 1;
      return sec.books.length === 1 ? bookRowH(sec.books[0][0], sec.books[0][1], m).replace(' style="padding-left:1rem"', '')
        : sectionStripH(sec, m, open, 'bibleSection') + (open ? `<div class="bookgrid">${sec.books.map(([b, c]) => bookTileH(b, c, m)).join('')}</div>` : '');
    }).join('')}</section></main>`;
}

// My study (everything), or one kind: Sermons, FI classes. Earlier study and chapter taps show
// only what no sermon, class or typed study shows (B2 review: worked out, never written).
// Search (B2): by title, speaker, congregation, book or note, as she types.
const qKey = (v) => (v.kind ? 'q_' + v.kind : 'q'); // each page keeps its own search
// Started ones (L1) first, then what she has watched or studied, newest first.
// A class or sermon watched again is one row (L3), its latest; the row gives every date.
const listOf = (v, cx) => [...sd.startedEntries(cx.entries), ...sd.oneEach(sd.shownEntries(cx.entries, {}))].filter((e) => !v.kind || e.data.kind === v.kind);
export function studyFoundHtml(v, cx) {
  const q = (v[qKey(v)] || '').trim(), list = listOf(v, cx).filter((e) => sd.matchEntry(e, q));
  if (v.kind === 'fi') return classGroupsH(v, cx, list, q);
  const shown = list.slice(0, v.listN || 10);
  if (!list.length) return `<section class="card"><p class="muted" style="margin:0">${q ? 'None found.' : v.kind === 'sermon' ? 'No sermons yet. Each one you watch shows here, newest first.' : 'Nothing recorded yet. Sermons, FI classes and your independent study show here, newest first.'}</p></section>`;
  return `<section class="card">${shown.map((e) => entryRowHtml(e, cx)).join('')}${list.length > shown.length ? `<button class="btn2" data-act="studyMore">Show ${Math.min(10, list.length - shown.length)} more</button>` : ''}</section>`;
}
export function studyListHtml(v, cx) {
  const list = listOf(v, cx), earlier = v.kind ? [] : shownEarlier(cx);
  const add = v.kind === 'fi' ? 'Log an FI class' : v.kind === 'sermon' ? 'Log a sermon' : 'Log FI class or sermon';
  return `<main class="screen">
    ${cx.offerH}
    ${cx.canEdit ? `<button class="btn2" data-act="sNew" data-k="${v.kind === 'fi' ? 'fi' : 'sermon'}">${icon('plus', 22)} ${add}</button>` : ''}
    ${v.kind === 'fi' ? `<button class="btn2" data-act="fiOpen" data-from="list">${icon('cap', 22)} FI’s class list</button>` : ''}
    ${cx.canEdit ? `<button class="btn2" data-act="bStart" data-k="${v.kind === 'fi' ? 'fi' : 'sermon'}">${icon('plus', 22)} Add several</button>` : ''}
    ${list.length > 3 || v[qKey(v)] ? `<label class="stack"><span class="label">Search</span><input class="input" id="sSearch" type="search" value="${escH(v[qKey(v)] || '')}" autocomplete="off" placeholder="A title, speaker, place, book or note"></label>` : ''}
    <div id="sFound">${studyFoundHtml(v, cx)}</div>
    ${earlier.length ? `<section class="card"><button class="evrow" data-act="studyEarlier" aria-expanded="${!!v.earlierOpen}"><span class="what">Earlier study<div class="muted small" style="font-weight:400">Chapters you marked before, in ${earlier.length} book${earlier.length === 1 ? '' : 's'}</div></span><span class="chev" style="transform:rotate(${v.earlierOpen ? '-90' : '90'}deg)">${icon('chevron')}</span></button>
      ${v.earlierOpen ? `<div class="bookgrid">${earlier.map((e) => { const p = e.data.passages[0]; return bookTileH(p.book, bible.chaptersOf(p.book), { [p.book]: { chapters: p.chapters } }, 'bibleBook', sd.chaptersText(p.book, p.chapters, p.parts)); }).join('')}</div>` : ''}</section>` : ''}</main>`;
}
// Earlier study books still shown (a chapter a sermon covers shows under the sermon instead).
const shownEarlier = (cx) => sd.shownEntries(cx.entries, cx.marks).filter((e) => e.earlier);

// Next: class 6 (B3), under a course's strip on FI classes, when it's one of FI's courses and
// she hasn't watched them all: opens that course's page (FI's list loads for this page too).
function fiNextH(cx, es) {
  if (!fiList) return '';
  const id = es.find((e) => e.data.fi?.course)?.data.fi.course;
  const c = fiList.find((x) => x.id === id) || fiList.find((x) => x.title.toLowerCase() === String(es[0].data.course || '').toLowerCase());
  const k = c && c.classes.find((x) => !fiStatus(cx, c, x.n).done && !fiStatus(cx, c, x.n).started);
  return k ? `<button class="btn2" style="margin:0 0 0.6rem" data-act="fiNext" data-id="${escH(c.id)}">Next: class ${k.n} ${icon('chevron', 18)}</button>` : '';
}
// FI classes: each class one strip ("Fundamentals of Belief · sessions 1 to 4"), opening to its sessions.
function classGroupsH(v, cx, list, q) {
  const groups = new Map();
  for (const e of list) { const k = e.data.course || 'FI class'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
  const sess = (es) => { const n = es.map((e) => e.data.session).filter((x) => x != null).sort((a, b) => a - b); return n.length ? (n.length === 1 ? `session ${n[0]}` : `sessions ${n.join(', ')}`) : `${es.length} watched`; };
  if (!groups.size) return `<section class="card"><p class="muted" style="margin:0">${q ? 'None found.' : 'No FI classes yet. Each class shows here with its sessions.'}</p></section>`;
  return `<section class="card">${[...groups].map(([course, es]) => {
    const open = v.courseOpen === course || (q && groups.size === 1);
    return `<button class="evrow" data-act="studyCourse" data-c="${escH(course)}" aria-expanded="${!!open}"><span class="what">${escH(course)}<div class="muted small" style="font-weight:400">${escH([sess(es), es.find((e) => e.data.done) ? `last ${dayInTextH(cx, es.find((e) => e.data.done).data.done)}` : '', es.some((e) => e.data.status === 'started') ? `${es.filter((e) => e.data.status === 'started').length} started` : ''].filter(Boolean).join(' · '))}</div></span><span class="chev" style="transform:rotate(${open ? '-90' : '90'}deg)">${icon('chevron')}</span></button>
      ${fiNextH(cx, es)}
      ${open ? [...es].sort((a, b) => (a.data.session ?? 0) - (b.data.session ?? 0)).map((e) => entryRowHtml(e, cx)).join('') : ''}`;
  }).join('')}</section>`;
}

// Progress: the totals, each Testament and each part of the Bible. Each part opens to its books,
// each with its own bar, and a book opens to its chapters (Jen, Dec 1).
export function progressHtml(cx, v = {}) {
  const m = cx.studied, tot = bible.totals(m);
  const sum = (sec) => ({ ch: sec.books.reduce((a, [, c]) => a + c, 0), d: sec.books.reduce((a, [b]) => a + bible.doneIn(m, b), 0) });
  const open = bible.SECTIONS.find((x) => x.id === v.progPart);
  if (open) {
    const { ch, d } = sum(open);
    return `<main class="screen"><button class="btn2" style="align-self:flex-start" data-act="progPart" data-s="">‹ All parts</button>
    <section class="card"><p class="label">${escH(open.name)}</p><div class="kv"><span>Chapters studied</span><strong>${d} of ${ch}</strong></div><div class="progress"><span style="width:${pctH(d, ch)}%"></span></div></section>
    <section class="card">${open.books.map(([b, c]) => { const n = bible.doneIn(m, b); return `<button class="evrow" data-act="bibleBook" data-b="${escH(b)}"><span class="what">${escH(b)}<div class="muted small" style="font-weight:400">${n} of ${c} ch.</div><div class="progress" style="margin-top:0.3rem"><span style="width:${pctH(n, c)}%"></span></div></span><span class="chev">${icon('chevron')}</span></button>`; }).join('')}</section></main>`;
  }
  const part = (sec) => { const { ch, d } = sum(sec); return `<button data-act="progPart" data-s="${escH(sec.id)}">${escH(sec.name)}<span class="small">${d} of ${ch} ch.</span><div class="progress"><span style="width:${pctH(d, ch)}%"></span></div></button>`; };
  return `<main class="screen">
    <section class="card"><div class="kv"><span>Books finished</span><strong>${tot.books} of 66</strong></div><div class="kv"><span>Chapters studied</span><strong>${commasH(tot.chapters)} of ${commasH(bible.TOTAL_CHAPTERS)}</strong></div>
      <div class="kv"><span>Old Testament</span><span>${tot.ot} of ${tot.otAll} ch.</span></div><div class="progress"><span style="width:${pctH(tot.ot, tot.otAll)}%"></span></div>
      <div class="kv"><span>New Testament</span><span>${tot.nt} of ${tot.ntAll} ch.</span></div><div class="progress"><span style="width:${pctH(tot.nt, tot.ntAll)}%"></span></div></section>
    ${reviewTotalsH(cx)}
    <section class="card"><p class="label">By part of the Bible</p><div class="bookgrid">${bible.SECTIONS.map(part).join('')}</div>
      <p class="muted small" style="margin:0.4rem 0 0">Tap a part to see its books.</p></section></main>`;
}
// ---------- Print (B5) ----------
// Print on Bible study asks What would you like to print? and (optional) which days, then opens
// the booklet: a cover, one section per part of the Bible with a square per chapter, and a last
// page of FI classes and speakers. Android's print screen prints it or saves it as a PDF.
const PRINT_WHAT = [['done', 'Completed', 'What you’ve watched and studied'], ['planned', 'Planned', 'Your plan, class by class'], ['both', 'Both', 'Everything, with what’s left in each part']];
export function printChoiceHtml(p, cx) {
  const what = p.what || 'done';
  return `<main class="screen">
    <section class="card stack"><p class="label">What would you like to print?</p>
      ${PRINT_WHAT.map(([id, l, sub]) => `<button class="chip" style="justify-content:flex-start;text-align:left" data-act="prWhat" data-w="${id}" aria-pressed="${what === id}"><span><strong>${l}</strong><br><span class="small">${sub}</span></span></button>`).join('')}</section>
    ${what === 'planned' ? '' : `<section class="card stack"><p class="label">Which days? <span class="muted small" style="font-weight:400">(you can leave these empty)</span></p>
      <div class="row" style="flex-wrap:nowrap"><label class="stack" style="flex:1;min-width:0"><span class="small">From</span><input class="input" type="date" id="prFrom" max="${escH(cx.today)}" value="${escH(p.from || '')}"></label>
      <label class="stack" style="flex:1;min-width:0"><span class="small">To</span><input class="input" type="date" id="prTo" max="${escH(cx.today)}" value="${escH(p.to || '')}"></label></div>
      <span class="muted small">The days you watched or studied it. Empty prints everything.</span>
      ${p.from || p.to ? '<button class="btn2" data-act="prClear">Every day</button>' : ''}</section>`}
    <button class="btn main" data-act="go" data-go="studyBooklet" data-to="studyBooklet">${icon('print', 22)} Show my booklet</button></main>`;
}
// "started 12/08/2026 · 44%" (L1): when she first sat down to it, and how far along she is.
const startedWhenH = (d) => { const first = [...(d.sittings || [])].map((x) => x.day).sort()[0], p = sd.progress(lenFill(d)); return [first ? `started ${mdy(first)}` : 'started', p.pct != null && d.sittings?.length ? `${p.pct}%` : ''].filter(Boolean).join(' · '); };
const KIND_ICON = { sermon: 'mic', fi: 'cap', own: 'book', earlier: 'book' };
// "Ruth 1–4 · “The Book of Ruth” · Mr. Jon Smith, Akron, OH · given 3/12/2026 · watched 11/30/2026"
// "reviewed 12/02/2026, 12/09/2026 (1 hr 40 min)" (L2), for the days printed.
const bookletReviewedH = (rv, e) => { const list = rv ? rv(e.id) : []; return list.length ? `reviewed ${list.map((x) => mdy(x.data.day)).join(', ')} (${sd.minsText(list.reduce((t, x) => t + (Number(x.data.mins) || 0), 0))})` : ''; };
function bookletRowH(r, rv) {
  const d = r.e.data;
  const what = d.kind === 'sermon' ? (d.title ? `“${d.title}”` : 'Sermon') : d.kind === 'fi' ? sd.entryTitle(d) : d.kind === 'own' ? d.topic || 'Independent study' : 'Marked earlier';
  const who = [sd.speakerName(d.speaker), d.kind === 'sermon' ? sd.congName(d.cong) : ''].filter(Boolean).join(', ');
  const when = r.planned ? '' : r.started ? startedWhenH(d) : d.done ? `${d.kind === 'own' || d.kind === 'earlier' ? 'studied' : r.again ? 'watched again' : 'watched'} ${mdy(d.done)}` : '';
  const line = [r.text, what, who, d.given ? `given ${mdy(d.given)}` : '', when, bookletReviewedH(rv, r.e)].filter(Boolean).join(' · ');
  return `<li class="${r.planned ? 'pl' : ''}">${icon(KIND_ICON[d.kind] || 'book', 16)}<div>${r.planned ? '<strong class="bktag">Planned</strong> ' : r.started ? '<strong class="bktag">Started</strong> ' : ''}${escH(line)}${d.note ? `<div class="bknote">${escH(d.note)}</div>` : ''}</div></li>`;
}
function bookletBookH(b, book, max) {
  const m = b.studied[book], pm = b.planned[book];
  const full = m?.chapters.length || 0, part = Object.keys(m?.parts || {}).length;
  const plan = (pm?.chapters || []).filter((c) => !m?.chapters.includes(c)).length;
  const count = b.what === 'planned' ? `${plan} of ${max} chapter${max === 1 ? '' : 's'} planned`
    : [`${full} of ${max} chapter${max === 1 ? '' : 's'}`, part ? `${part} in part` : '', b.what === 'both' && plan ? `${plan} more planned` : ''].filter(Boolean).join(' · ');
  const sqs = Array.from({ length: max }, (_, i) => { const q = sd.bookletSquare(b, book, i + 1); return q ? `<i class="${q}"></i>` : "<i></i>"; }).join('');
  return `<div class="bkbook"><div class="bkhead"><strong>${escH(book)}</strong><span>${count}</span></div>
    <div class="bksq" aria-hidden="true">${sqs}</div>
    ${b.books[book] ? `<ul class="bkrows">${b.books[book].map((r) => bookletRowH(r, b.rv)).join('')}</ul>` : ''}</div>`;
}
export function bookletHtml(p, cx) {
  const b = sd.booklet(cx.entries, cx.marks, p), t = b.totals, what = PRINT_WHAT.find(([id]) => id === b.what)[1];
  // Review time (L2): each entry's reviews on the days printed, and their total on the cover.
  const rvIn = (r) => (!b.from || r.data.day >= b.from) && (!b.to || r.data.day <= b.to);
  b.rv = (id) => sd.reviewsOf(cx.reviews, id).filter(rvIn);
  const rvMins = b.what === 'planned' ? 0 : (cx.reviews || []).filter((r) => rvIn(r) && cx.entries.some((e) => e.id === r.data.entry && e.data.status !== 'planned')).reduce((n, r) => n + (Number(r.data.mins) || 0), 0);
  const has = (book) => b.books[book] || b.studied[book]?.chapters.length || Object.keys(b.studied[book]?.parts || {}).length || b.planned[book]?.chapters.length || Object.keys(b.planned[book]?.parts || {}).length;
  const days = b.from && b.to ? `${mdy(b.from)} to ${mdy(b.to)}` : b.from ? `From ${mdy(b.from)}` : b.to ? `Up to ${mdy(b.to)}` : b.first ? (b.first === b.last ? mdy(b.first) : `${mdy(b.first)} to ${mdy(b.last)}`) : '';
  const stat = (n, l) => `<div><strong>${n}</strong><span>${l}</span></div>`;
  const plural = (n, one, many) => `${n === 1 ? one : many}`;
  const stats = [
    ...(b.what !== 'planned' ? [stat(`${commasH(t.chapters)}`, `of ${commasH(bible.TOTAL_CHAPTERS)} chapters studied`), stat(t.books, plural(t.books, 'book finished', 'books finished')), stat(t.sermons, plural(t.sermons, 'sermon', 'sermons')), stat(t.classes, plural(t.classes, 'FI class', 'FI classes')),
      ...(t.own ? [stat(t.own, 'independent study')] : []), ...(t.started ? [stat(t.started, 'started')] : []), stat(t.speakers, plural(t.speakers, 'speaker heard', 'speakers heard')), ...(rvMins ? [stat(sd.minsText(rvMins), 'of review')] : []), ...(t.places ? [stat(t.places, plural(t.places, 'state they came from', 'states they came from'))] : [])] : []),
    ...(b.what !== 'done' ? [stat(t.planned, plural(t.planned, 'planned', 'planned')), stat(t.plannedChapters, plural(t.plannedChapters, 'chapter planned', 'chapters planned'))] : []),
  ].join('');
  let ntStarted = false;
  const secs = bible.SECTIONS.map((sec) => {
    const shown = sec.books.filter(([bk]) => has(bk)), notYet = sec.books.filter(([bk]) => !has(bk)).map(([bk]) => bk);
    if (!shown.length && b.what !== 'both') return '';
    const nt = sec.testament === 'nt' && !ntStarted; if (nt) ntStarted = true;
    return `<section class="bksec${nt ? ' bknt' : ''}"><h3>${escH(sec.name)}</h3>
      ${shown.map(([bk, c]) => bookletBookH(b, bk, c)).join('')}
      ${b.what === 'both' && notYet.length ? `<p class="bknot">Not yet: ${escH(notYet.length === sec.books.length && notYet.length > 2 ? `all of ${sec.name}` : notYet.join(', '))}</p>` : ''}</section>`;
  }).join('');
  const anything = secs.trim() && (Object.keys(b.books).length || Object.keys(b.studied).length || Object.keys(b.planned).length);
  const sessH = (r) => { const d = r.e.data; return `<li class="${r.planned ? 'pl' : ''}">${icon('cap', 16)}<div>${r.planned ? '<strong class="bktag">Planned</strong> ' : r.started ? '<strong class="bktag">Started</strong> ' : ''}${escH([d.session != null ? `Session ${d.session}${d.sessions ? ` of ${d.sessions}` : ''}` : 'Session not given', sd.passagesText(d.passages), sd.speakerName(d.speaker), r.planned ? '' : r.started ? startedWhenH(d) : d.done ? `${r.again ? 'watched again' : 'watched'} ${mdy(d.done)}` : '', bookletReviewedH(b.rv, r.e)].filter(Boolean).join(' · '))}</div></li>`; };
  const runOf = (rows) => { const n = rows.filter((r) => !r.planned && !r.started).map((r) => r.e.data.session).filter((x) => x != null).sort((a, z) => a - z); return n.length ? (n.length === 1 ? `session ${n[0]}` : n.at(-1) - n[0] === n.length - 1 ? `sessions ${n[0]} to ${n.at(-1)}` : `sessions ${n.join(', ')}`) : ''; };
  const lastPage = b.classes.length || b.speakers.length ? `<section class="bksec bklast">
      ${b.classes.length ? `<h3>FI classes</h3>${b.classes.map((c) => `<div class="bkbook"><div class="bkhead"><strong>${escH(c.course)}</strong><span>${escH(runOf(c.rows))}</span></div><ul class="bkrows">${c.rows.map(sessH).join('')}</ul></div>`).join('')}` : ''}
      ${b.speakers.length ? `<h3>Speakers you heard</h3><ul class="bkrows">${b.speakers.map((x) => `<li>${icon('mic', 16)}<div>${escH([x.name, x.congs.join('; '), `${x.times} time${x.times === 1 ? '' : 's'}`].filter(Boolean).join(' · '))}</div></li>`).join('')}</ul>` : ''}</section>` : '';
  return `<main class="screen">
    <div class="noprint stack"><button class="btn main" data-act="print">${icon('print', 22)} Print or save as PDF</button><p class="small muted" style="margin:0">Your phone’s print screen can also save it as a PDF to keep or send.</p>
      <button class="btn2" data-act="go" data-go="studyPrint" data-to="studyPrint">Change what’s printed</button></div>
    <article class="booklet">
      <header class="bkcover"><h2>My Bible Study</h2><div>${escH([what, days].filter(Boolean).join(' · '))}</div><div class="bkstats">${stats}</div><div class="small">Printed ${escH(mdy(cx.today))} · From Lifehack</div></header>
      ${anything ? secs : `<p class="muted">${b.what === 'planned' ? 'Nothing planned yet.' : 'Nothing studied on these days yet.'}</p>`}
      ${b.noBook.length ? `<section class="bksec"><h3>No chapters given</h3><ul class="bkrows">${b.noBook.map((r) => bookletRowH(r, b.rv)).join('')}</ul></section>` : ''}
      ${lastPage}
    </article></main>`;
}
const dayInTextH = (cx, iso) => { const l = cx.dayLabel(iso); return /^(Today|Tomorrow|Yesterday)$/.test(l) ? l.toLowerCase() : l; };

// Taking a chapter (or a book) off something she typed in is asked first.
function askHtml(a) {
  const e = a.entries[0], d = e.data;
  const what = `“${sd.entryTitle(d)}” (${sd.STUDY_KINDS[d.kind].toLowerCase()}${d.done ? ', ' + mdy(d.done) : ''})${a.entries.length > 1 ? ` and ${a.entries.length - 1} more` : ''}`;
  const name = a.ch ? bible.chapterName(a.book, a.ch) + (a.v ? ':' + a.v : '') : a.book;
  return `<div class="note stack" role="alert"><p style="margin:0">${a.ch ? `${escH(name)} is part of` : `Parts of ${escH(name)} are in`} <strong>${escH(what)}</strong>.</p>
    <div class="row"><button class="btn2" data-act="sOpen" data-id="${escH(e.id)}">Open it</button><button class="btn2" data-act="sAskTake">${a.ch ? `Take ${escH(name)} off it` : `Clear ${escH(name)} anyway`}</button><button class="btn2" data-act="sAskNo">No thanks</button></div></div>`;
}

// ---------- Add several (B4, as the review reworked it) ----------
// The ordinary form, one after another, each saved the moment she taps Save (so stopping partway
// loses nothing), each filled in from the one above. io.st.batch: { back, status, kind, added:
// [{ id, was, at }] } where was is what the record held before (null for a new one) and at is
// what this sitting last saved, so Undo takes back only what nothing has changed since.
const batchList = (b, cx) => b.added.map((a) => cx.entries.find((e) => e.id === a.id)).filter(Boolean).reverse();
export function batchHtml(b, cx) {
  if (!b) return '<main class="screen"><p class="muted">Nothing being added.</p><button class="btn main" data-act="bDone">Done</button></main>';
  const list = batchList(b, cx), shown = b.open ? list : list.slice(0, 3);
  return `<main class="screen">
    <p class="muted" style="margin:0">Each one is saved as you go, so nothing is lost if you stop partway.</p>
    ${list.length ? `<section class="card"><p class="label">${list.length} added</p>${shown.map((e) => entryRowHtml(e, cx)).join('')}
      ${list.length > 3 ? `<button class="evrow" data-act="bOpenAll" aria-expanded="${!!b.open}"><span class="what">${b.open ? 'Show fewer' : `${list.length - 3} more added`}</span><span class="chev" style="transform:rotate(${b.open ? '-90' : '90'}deg)">${icon('chevron')}</span></button>` : ''}</section>
      <button class="btn main" data-act="bNext">${icon('plus', 22)} Add the next one</button>
      <button class="btn2" data-act="bBlank">Add a different one</button>`
    : `<button class="btn main" data-act="bBlank">${icon('plus', 22)} Add the first one</button>`}
    <button class="btn2" data-act="bDone">Done</button></main>`;
}
// The form for the next one, filled in from the one above: the kind, watched or planned and the
// day; a sermon's speaker and congregation; an FI class's title, sessions, instructor and the next
// session (the next class from FI's list when the one above came from it). Title, chapters,
// Given on and note start empty.
export function nextFromAbove(prev, today) {
  const f = newForm(prev.kind === 'own' ? 'own' : prev.kind, today);
  f.status = prev.status === 'planned' ? 'planned' : 'done';
  f.done = f.status === 'planned' ? '' : prev.done || today;
  if (prev.kind === 'sermon') { f.speaker = prev.speaker ? { ...prev.speaker } : null; f.cong = prev.cong ? { ...prev.cong } : null; }
  if (prev.kind === 'fi') {
    const n = prev.session != null && prev.session !== '' ? Number(prev.session) + 1 : '';
    Object.assign(f, { course: prev.course || '', sessions: prev.sessions ?? '', session: n === '' ? '' : String(n), speaker: prev.speaker ? { ...prev.speaker } : null });
    const c = prev.fi && fiList?.find((x) => x.id === prev.fi.course), k = c?.classes.find((x) => x.n === prev.fi.n + 1);
    if (k) fillFromFi(f, c, k);
  }
  f.ui.fromAbove = true;
  return f;
}
function batchForm(io, b, fromAbove) {
  const prev = fromAbove && batchList(b, studyCx(io))[0];
  const f = prev ? nextFromAbove(prev.data, io.today()) : { ...newForm(b.kind, io.today()), status: b.status, done: b.status === 'planned' ? '' : io.today() };
  return { ...f, back: 'studyBatch', batch: true };
}
// After Done: one Undo for all of them. An entry changed since this sitting saved it is kept.
async function undoBatch(io, added) {
  let kept = 0;
  for (const a of [...added].reverse()) {
    const now = io.entries().find((e) => e.id === a.id);
    if (!now) continue; // already removed
    if (now.data.at !== a.at) { kept++; continue; }
    if (a.was) await io.save('study', a.id, a.was); else await io.remove('study', a.id);
  }
  if (kept) io.toast(`Kept ${kept} you changed since.`);
}

// ---------- A sermon, an FI class or her own study ----------

export function newForm(kind, today) {
  return { id: null, kind, status: kind === 'own' ? 'done' : 'started', title: '', course: '', session: '', sessions: '', topic: '', speaker: null, cong: null, given: '', done: today, passages: [], note: '', lenH: '', lenM: '', stopAt: '', stopDay: today, ui: { congText: '', spText: '', askCong: false, pick: null } };
}
export function formFromEntry(e) {
  const d = e.data;
  return { ...newForm(d.kind, d.done), ...d, id: e.id, session: d.session ?? '', sessions: d.sessions ?? '', given: d.given || '', done: d.done || '', lenH: d.len ? String(Math.floor(d.len / 60)) : '', lenM: d.len ? String(d.len % 60) : '', stopAt: '', stopDay: '', passages: (d.passages || []).map((p) => ({ book: p.book, chapters: [...p.chapters], ...(p.parts ? { parts: p.parts.map((r) => ({ ...r })) } : {}) })), ui: { congText: '', spText: '', askCong: false, pick: null } };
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
    <div id="sSpList">${speakerListHtml(f, cx)}</div>${listNoteH('cogwa')}`;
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

// Books and chapters on the form: what's chosen, and a button to the picker (its own page).
const chosenH = (f) => (f.passages.length ? `<div class="row">${sd.sortPassages(f.passages).map((x) => `<button class="chip" data-act="sPassOpen" data-b="${escH(x.book)}" aria-pressed="true">${escH(sd.passagesText([x]))}</button><button class="chip" data-act="sPassDel" data-b="${escH(x.book)}" aria-label="Take ${escH(x.book)} off">✕</button>`).join('')}</div>` : '<p class="muted small" style="margin:0">None yet.</p>');
function passagesHtml(f) {
  return `<div class="stack"><span class="label">Books, chapters and verses</span>${chosenH(f)}<button class="btn2" data-act="sPickOpen">${icon('plus', 20)} ${f.passages.length ? 'Add or change' : 'Add books or chapters'}</button></div>`;
}
// The picker: the parts of the Bible as strips, a part's books as tiles, a book's chapter grid
// with its verses under the tapped chapter's row.
export function pickHtml(f) {
  const p = f.ui.pick || { testament: 'ot' };
  const mk = Object.fromEntries(f.passages.map((x) => [x.book, x]));
  if (!p.book) {
    return `<main class="screen"><section class="card stack"><p class="label" style="margin:0">Chosen</p>${chosenH(f)}</section>
      <div class="row seg" role="group" aria-label="Testament">${[['ot', 'Old Testament'], ['nt', 'New Testament']].map(([id, l]) => `<button class="chip" data-act="sPickT" data-t="${id}" aria-pressed="${(p.testament || 'ot') === id}">${l}</button>`).join('')}</div>
      <section class="card">${bible.SECTIONS.filter((x) => x.testament === (p.testament || 'ot')).map((sec) => {
        const tiles = `<div class="bookgrid">${sec.books.map(([b, c]) => bookTileH(b, c, mk, 'sPickBook', mk[b] ? sd.chaptersText(b, mk[b].chapters, mk[b].parts) : `${c} ch.`)).join('')}</div>`;
        if (sec.books.length === 1) return tiles;
        const open = p.section === sec.id;
        return `<button class="evrow" data-act="sPickSec" data-s="${sec.id}" aria-expanded="${open}"><span class="what">${escH(sec.name)}</span><span class="chev" style="transform:rotate(${open ? '-90' : '90'}deg)">${icon('chevron')}</span></button>${open ? tiles : ''}`;
      }).join('')}</section>
      <button class="btn main" data-act="sPickDone">Done</button></main>`;
  }
  const max = bible.chaptersOf(p.book), mine = mk[p.book], whole = mine?.chapters.length || 0, part = new Set((mine?.parts || []).map((r) => r.ch)).size;
  return `<main class="screen"><section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap"><button class="btn2" style="flex:0 0 auto" data-act="sPickBook" data-b="">‹ Books</button><div style="text-align:right;flex:1"><strong>${escH(p.book)}</strong><div class="muted small">${whole} of ${max} chapters${part ? ` · ${part} in part` : ''}</div></div></div>
    <button class="btn2" data-act="sPickWhole">${whole === max ? 'Whole book ✓' : 'Whole book'}</button>
    ${chGridH({ book: p.book, have: (c) => sd.versesIn(f.passages, p.book, c), open: p.openCh, act: 'sPickCh', vAct: 'sPickV', allAct: 'sPickChAll', offAct: 'sPickChOff', canEdit: true })}
    <p class="muted small" style="margin:0">Tap a chapter to add it; its verses open under its row. Tap a verse to take it off or put it back.</p></section>
    <button class="btn main" data-act="sPickDone">Done</button></main>`;
}

// The form's buttons (Jen, Dec 12: no "I watched it / I've started" side by side). A new sermon
// or class: Start class, or Save to my plan. A planned one: Start class (straight to Keep
// watching), or Save to my plan. Add several and her own study keep Save.
function formButtonsH(f, cx, saved) {
  const start = startWord(f), planned = f.status === 'planned';
  if (f.kind === 'own' || f.batch || f.ui.check) return `<button class="btn main" data-act="sSave">${f.ui.check ? 'Save as watched' : planned ? 'Save to my plan' : 'Save'}</button>`;
  if (!f.id) return planned ? `<button class="btn main" data-act="sSave">Save to my plan</button><button class="btn2" data-act="sStartSave">${start}</button>`
    : `<button class="btn main" data-act="sSave">${start}</button><button class="btn2" data-act="sPlanSave">Save to my plan</button>`;
  if (saved?.data.status === 'planned' && cx.canEdit) return `<button class="btn main" data-act="sStartIt" data-id="${escH(f.id)}">${start}</button><button class="btn2" data-act="sSave">Save to my plan</button>`;
  return `<button class="btn main" data-act="sSave">Save</button>`;
}

// I've started (L1): how long the video is, and where she stopped (a new one), or the times she
// has watched it so far (one she started before), each with Change and Remove.
function startedBoxesH(f, cx, saved, wasStarted) {
  const fromFi = !!f.fi && !!fiLenOf(f.fi);
  const lenH = `<div class="stack"><span class="label">How long is the video? <span class="muted small" style="font-weight:400">(optional)</span></span>
    <div class="row" style="flex-wrap:nowrap;align-items:end"><label class="stack" style="flex:1;min-width:0"><span class="small">Hours</span><input class="input" data-sf="lenH" type="number" inputmode="numeric" min="0" max="9" value="${escH(f.lenH)}" placeholder="0"></label>
    <label class="stack" style="flex:1;min-width:0"><span class="small">Minutes</span><input class="input" data-sf="lenM" type="number" inputmode="numeric" min="0" max="59" value="${escH(f.lenM)}" placeholder="45"></label></div>
    <span class="muted small">${fromFi ? 'Filled in from the class. You can change it.' : 'With it, you see how far along you are.'}</span></div>`;
  if (!wasStarted) return `${lenH}
    <label class="stack"><span class="label">Where did you stop? <span class="muted small" style="font-weight:400">(optional)</span></span><input class="input" data-sf="stopAt" value="${escH(f.stopAt)}" inputmode="text" autocomplete="off" placeholder="27, or 1:05"><span class="muted small">Minutes, like 27, or 1:05 for an hour and 5 minutes.</span></label>
    <label class="stack"><span class="label">When?</span><input class="input" type="date" data-sf="stopDay" value="${escH(f.stopDay || cx.today)}" max="${escH(cx.today)}"><span class="muted small">Today, or an earlier day. When you finish it, tap I finished on its page.</span></label>`;
  const d = lenFill(saved.data), sits = [...(d.sittings || [])].sort((a, b) => (a.day || '').localeCompare(b.day || '') || a.to - b.to);
  return `<section class="card stack" style="margin:0"><strong>${escH(sd.progressText(d))}</strong>
    ${sits.length ? sits.map((x) => `<div class="stack" style="gap:0.3rem"><span>${escH(mdy(x.day))} · to ${escH(sd.minsText(x.to))}</span>${cx.canEdit ? `<div class="row"><button class="chip" data-act="wStop" data-id="${escH(saved.id)}" data-sit="${escH(x.id)}">Change</button><button class="chip" data-act="wSitDel" data-id="${escH(saved.id)}" data-sit="${escH(x.id)}">Remove</button></div>` : ''}</div>`).join('') : '<span class="muted small">Where you stopped shows here.</span>'}
    ${watchBtnsH(saved, cx)}</section>
    ${lenH}`;
}

export function studyFormHtml(f, cx, msg = '') {
  const kinds = [['sermon', 'Sermon'], ['fi', 'FI class']]; // independent study has its own button, so no choice here
  const doneLabel = f.ui.check ? 'When?' : f.kind === 'own' ? 'Studied on' : 'Watched on', planned = f.status === 'planned', started = f.status === 'started' && !f.ui.check;
  const saved = f.id ? cx.entries.find((e) => e.id === f.id) : null, wasStarted = saved?.data.status === 'started';
  const doneBox = `<label class="stack"><span class="label">${doneLabel}</span><input class="input" type="date" data-sf="done" value="${escH(f.done)}" max="${cx.today}"><span class="muted small">Today, or an earlier day.</span></label>`;
  // Check it and save (B3): I watched it on a planned one shows the same form, When? at the top.
  const missing = f.ui.check ? [f.kind === 'fi' && !f.speaker ? 'No instructor yet.' : '', f.kind === 'fi' && !f.session ? 'No session number yet.' : '', !f.passages.length ? 'No verses yet.' : ''].filter(Boolean) : [];
  return `<main class="screen">
    ${cx.sheetH}
    ${f.ui.again ? '<section class="card note stack" style="margin:0"><strong>Watching it again</strong><span>The first time you watched it stays as it was, and Next chapter stays where it is.</span></section>' : ''}
    ${f.ui.fromAbove ? '<section class="card note stack" style="margin:0"><span>Filled in from the one above. Change anything that’s different.</span><button class="btn2" data-act="bBlankForm">Start blank instead</button></section>' : ''}
    ${f.ui.check ? `<section class="card note stack" style="margin:0"><strong>Check it and save</strong><span>Change anything that’s wrong or missing, then Save as watched.</span>${missing.length ? `<span>${escH(missing.join(' '))} You can add it, or save without it.</span>` : ''}</section>${doneBox}` : ''}
    ${f.kind === 'own' ? '' : `<div class="row seg" role="group" aria-label="What was it?">${kinds.map(([k, l]) => `<button class="chip" data-act="sKind" data-k="${k}" aria-pressed="${f.kind === k}">${l}</button>`).join('')}</div>
`}
    ${f.kind === 'fi' ? (f.fi ? `<section class="card note stack" style="margin:0"><span>Filled in from FI’s list. Check it and change anything that’s wrong or missing.</span>${f.fi.sure === false ? '<strong>Worked out from the class description. Please check the verses.</strong>' : ''}<button class="btn2" data-act="fiOpen" data-from="form">Pick another class</button></section>`
      : `<button class="btn2" data-act="fiOpen" data-from="form">${icon('cap', 22)} Pick from FI’s list</button>`) : ''}
    ${f.kind === 'sermon' ? `<label class="stack"><span class="label">Title (optional)</span><input class="input" data-sf="title" value="${escH(f.title)}" autocomplete="off" placeholder="For example The Book of Ruth"></label>
      ${congBoxHtml(f, cx)}${speakerBoxHtml(f, cx)}` : ''}
    ${f.kind === 'fi' ? `<label class="stack"><span class="label">Class title (optional)</span><input class="input" data-sf="course" value="${escH(f.course)}" autocomplete="off" placeholder="For example Fundamentals of Belief"></label>
      <div class="row" style="align-items:end;flex-wrap:nowrap"><label class="stack" style="flex:1"><span class="label">Session</span><input class="input" data-sf="session" type="number" inputmode="numeric" min="1" value="${escH(f.session)}" placeholder="3"></label><span style="padding-bottom:0.8rem">of</span><label class="stack" style="flex:1"><span class="label">How many (optional)</span><input class="input" data-sf="sessions" type="number" inputmode="numeric" min="1" value="${escH(f.sessions)}" placeholder="8"></label></div>
      ${speakerBoxHtml(f, cx)}` : ''}
    ${f.kind === 'own' ? `<label class="stack"><span class="label">Topic (optional)</span><input class="input" data-sf="topic" value="${escH(f.topic)}" autocomplete="off" placeholder="For example Faith"></label>` : ''}
    ${planned || started || f.ui.check ? '' : doneBox}
    ${started ? startedBoxesH(f, cx, saved, wasStarted) : ''}
    ${passagesHtml(f)}
    ${started && f.passages.length ? '<p class="muted small" style="margin:0">When you finish it, these count as studied.</p>' : ''}
    ${f.ui.more || f.given || f.note ? `${f.kind !== 'own' ? `<label class="stack"><span class="label">Given on (optional)</span><input class="input" type="date" data-sf="given" value="${escH(f.given)}" max="${cx.today}"><span class="muted small">The day it was given, if you know it. It can be years ago.</span></label>` : ''}
    <label class="stack"><span class="label">Note (optional)</span><textarea class="input" data-sf="note" rows="3" style="min-height:5.5rem;padding:0.6rem">${escH(f.note)}</textarea></label>`
      : `<button class="evrow" data-act="sMore" aria-expanded="false"><span class="what">${f.kind === 'own' ? 'Add a note' : 'Add a note or the day it was given'}</span><span class="chev" style="transform:rotate(90deg)">${icon('chevron')}</span></button>`}
    ${msg ? `<p class="bad">${escH(msg)}</p>` : ''}
    ${f.ui.endAsk ? `<section class="card note stack" style="margin:0" role="alert"><span>${escH(sd.minsText(f.ui.endAsk))} is the end of it. Did you finish it?</span><button class="btn main" data-act="sEndYes">${icon('check', 22)} Yes, I watched it all</button><button class="btn2" data-act="sEndNo">Not yet</button></section>` : ''}
    ${formButtonsH(f, cx, saved)}
    ${f.id && f.status === 'done' && saved?.data.status === 'done' && !f.ui.check && f.kind === 'fi' ? classCheckHtml(cx.quizzes, quizClass(cx.entries.find((e) => e.id === f.id)?.data), cx.canEdit) : ''}
    ${saved && !f.ui.check && !f.batch ? reviewCardH(saved, cx) : ''}
    ${saved && !f.ui.check && !f.batch && f.kind !== 'own' && ['done', 'started'].includes(saved.data.status) ? `<button class="btn2" data-act="hOpen" data-id="${escH(saved.id)}">${icon('calendar', 20)} Every date</button>` : ''}
    ${saved && !f.ui.check && !f.batch && f.kind !== 'own' && saved.data.status === 'done' && cx.canEdit && !sd.openWatch(cx.entries, saved) ? `<button class="btn2" data-act="sAgain" data-id="${escH(saved.id)}">Watch it again</button>` : ''}
    ${f.id && !planned && !f.ui.check && f.kind !== 'own' && cx.canEdit ? '<button class="btn2" data-act="sToPlan">Move back to my plan</button>' : ''}
    ${f.ui.rmAsk ? (() => { const n = reviewsH(cx, f.id).length; return `<section class="card note stack" style="margin:0" role="alert"><span>This has ${n === 1 ? '1 review. It’ll go too.' : `${n} reviews. They’ll go too.`}</span><button class="btn main" data-act="sRemove" data-ok="1">Remove it and its ${n === 1 ? 'review' : 'reviews'}</button><button class="btn2" data-act="sRmNo">Cancel</button></section>`; })()
      : f.id ? '<button class="btn2" data-act="sRemove">Remove this</button>' : ''}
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
  // Newest first (started ones by the last time she watched part), one row for a class watched twice (L3).
  const heard = a.id ? sd.oneEach(cx.entries.filter((e) => e.data.speaker?.id === a.id).sort((x, y) => sd.watchDay(y.data).localeCompare(sd.watchDay(x.data)) || (y.data.at || 0) - (x.data.at || 0))) : [];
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
    ${listNoteH('cogwa')}<section class="card" id="spFound">${speakersFoundHtml({ ...v, tab: t }, cx)}</section>
    <p class="muted small">COGWA’s ministers and congregations come with Lifehack. Add elders, deacons and anyone else as you hear them.</p></main>`;
}

// ---------- Typing ----------

// Typed text is kept as she types, and the suggestions under a box update. True if handled.
export function studyInput(e, io) {
  const t = e.target, s = io.st, ds = t.dataset;
  const box = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
  if (s.sForm && ds.sf) { s.sForm[ds.sf] = t.value; if (s.sForm.ui) s.sForm.ui.endAsk = null; return true; }
  if (s.wv && ds.wv) { s.wv[ds.wv] = t.value; s.wv.msg = ''; return true; }
  if (s.rv && ds.rv) { s.rv[ds.rv] = t.value; s.rv.msg = ''; return true; }
  if (s.rvp && t.id === 'rvSearch') { s.rvp.q = t.value; box('rvFound', rvFoundHtml(t.value, studyCx(io))); return true; }
  if (s.sForm && t.id === 'sCongText') { s.sForm.ui.congText = t.value; box('sCongList', congListHtml(s.sForm, studyCx(io))); return true; }
  if (s.sForm && t.id === 'sSpText') { s.sForm.ui.spText = t.value; box('sSpList', speakerListHtml(s.sForm, studyCx(io))); return true; }
  if (s.sSpk && ds.spf) { if (ds.spf === 'other') { const i = Number(ds.i); if (i < 0) s.sSpk.role = t.value; else s.sSpk.congs[i].role = t.value; } else s.sSpk[ds.spf] = t.value; return true; }
  if (s.sSpk && t.id === 'spCongText') { s.sSpk.ui.congText = t.value; box('spCongList', spCongListHtml(s.sSpk, studyCx(io))); return true; }
  if (s.sCong && ds.cgf === 'state') { const out = t.value === '-'; s.sCong.state = out ? '' : t.value; s.sCong.country = out ? (s.sCong.country === 'US' ? '' : s.sCong.country) : 'US'; io.render(); return true; }
  if (s.sCong && ds.cgf) { s.sCong[ds.cgf] = t.value; return true; }
  if (t.id === 'sSearch') { const v = (s.sv ||= {}), kind = { studySermons: 'sermon', studyClasses: 'fi' }[s.screen] || null; v[qKey({ kind })] = t.value; v.listN = 10; box('sFound', studyFoundHtml({ ...v, kind }, studyCx(io))); return true; }
  if (t.id === 'prFrom' || t.id === 'prTo') { (s.prv ||= {})[t.id === 'prFrom' ? 'from' : 'to'] = t.value; return true; }
  if (ds.fiday && s.fiv?.logDays) { s.fiv.logDays[ds.fiday] = t.value; return true; }
  if (t.id === 'fiSearch') { s.fiv.q = t.value; io.render(); document.getElementById('fiSearch')?.focus(); return true; }
  if (t.id === 'spSearch') { (s.spv ||= {}).q = t.value; box('spFound', speakersFoundHtml({ tab: s.spv.tab || 'speakers', q: t.value }, studyCx(io))); return true; }
  return false;
}

// ---------- Taps ----------

async function saveQuick(io, book, chs) {
  const t = sd.quickTap(io.entries(), io.today(), book, chs);
  return io.save('study', t.id, t.data);
}
// Takes chapters (or, with verses, some verses of one chapter) off quick-tap entries and her
// Earlier study, and, when asked, off entries she typed in too, so it really is unmarked. An
// Earlier study chapter that keeps some verses has them kept in a chapter-tap entry on the day it
// was marked (the Phase 6 record holds whole chapters only); the record is emptied, never deleted.
// Returns a function that puts it all back.
async function takeOff(io, book, chs, verses = null, kept = []) {
  const back = [];
  for (const ch of chs) {
    const vs = verses || allV(book, ch);
    for (const e of io.entries().filter((x) => sd.entryDone(x) && vs.some((v) => sd.covers(x.data.passages, book, ch, v)) && (!sd.isKept(x) || kept.includes(x.id)))) {
      back.push(['study', e.id, e.data]);
      const passages = sd.setVerses(e.data.passages, book, ch, [...sd.versesIn(e.data.passages, book, ch)].filter((v) => !vs.includes(v)));
      if (!passages.length && !sd.isKept(e) && !sd.reviewsOf(io.reviews?.() || [], e.id).length) await io.remove('study', e.id);
      else await io.save('study', e.id, { ...e.data, passages });
    }
    const mk = io.marks()[book];
    if (mk?.chapters.includes(ch)) {
      back.push(['mark', book, mk]);
      await io.saveMark(book, bible.setChapters(mk, book, [ch], false, mk.last?.date || io.today()));
      const rest = allV(book, ch).filter((v) => !vs.includes(v));
      if (rest.length) {
        const t = sd.quickVerses(io.entries(), mk.last?.date || io.today(), book, ch, rest);
        const was = t.id ? io.entries().find((x) => x.id === t.id)?.data : null;
        back.push(['study', await io.save('study', t.id, t.data), was]);
      }
    }
  }
  return async () => { for (const [k, id, d] of back.reverse()) await (k === 'mark' ? io.saveMark(id, d) : d ? io.save('study', id, d) : io.remove('study', id)); };
}
// Unmarking on a book's page: asked first when an entry she typed in has it.
async function unmark(io, v, book, ch, verse) {
  const h = sd.holders(io.entries(), io.marks(), book, ch, verse);
  if (h.kept.length) { v.ask = { book, ch, v: verse, entries: h.kept }; io.render(); return; }
  const undo = await takeOff(io, book, ch == null ? allChs(book) : [ch], verse ? [verse] : null);
  if (ch != null && !verse) v.openCh = null;
  io.render();
  const name = ch == null ? book : bible.chapterName(book, ch) + (verse ? ':' + verse : '');
  io.undo(ch == null ? `Cleared ${book}.` : `Unmarked ${name}.`, async () => { await undo(); io.render(); });
}
const allChs = (book) => Array.from({ length: bible.chaptersOf(book) }, (_, i) => i + 1);
// I've started on the form: the class's length (from its transcript) and today, when empty.
function startForm(f, today) {
  const len = !f.lenH && !f.lenM ? fiLenOf(f.fi) : null;
  if (len) { f.lenH = String(Math.floor(len / 60)); f.lenM = String(len % 60); }
  if (!f.stopDay) f.stopDay = today;
}
// After I finished it (or Yes, I watched it all): back where she was, with the knowledge check
// offered as after I watched it, and one Undo.
function finished(io, id, was, data) {
  const s = io.st;
  let back = s.screen;
  if (s.screen === 'studyEdit' && s.sForm?.id === id) { back = s.sForm.back || 'bible'; s.sForm = null; io.go(back); } else io.render();
  offerAfterSave(s, was, data, back, io.entries());
  io.render();
  io.undo(`Watched: ${sd.entryTitle(data)}.`, async () => { await io.save('study', id, was); io.render(); });
  return true;
}
// Where a form goes back to: the page she opened it from.
const BACKS = ['studyList', 'studySermons', 'studyClasses', 'bibleBook', 'studySpeaker', 'studyPlan', 'studyFiCourse', 'studyBatch', 'studyHistory'];

export const studyTapNames = ['bibleTestament', 'bibleBook', 'progPart', 'bibleSection', 'studyMore', 'studyEarlier', 'sPickSec', 'sMore', 'studyCourse', 'bibleCh', 'bibleV', 'bibleChAll', 'bibleChOff', 'bibleBookAll', 'bibleBookClear', 'sAskTake', 'sAskNo', 'sNew', 'sOpen', 'sKind', 'sStatus', 'sPickCong', 'sCongClear', 'sCongNew', 'sPickSp', 'sSpClear', 'sSpNew', 'sWhich', 'sWhichOther', 'sWhichNo', 'sPickOpen', 'sPickT', 'sPickBook', 'sPickCh', 'sPickV', 'sPickChAll', 'sPickChOff', 'sPickWhole', 'sPickDone', 'sPassOpen', 'sPassDel', 'sSave', 'sRemove', 'sCancel', 'spTab', 'spNew', 'spOpen', 'spRole', 'spCongAdd', 'spCongDel', 'spSave', 'spRemove', 'spCancel', 'cgNew', 'cgOpen', 'cgSave', 'cgRemove', 'cgCancel', 'sPlanNew', 'sUp', 'sDown', 'sWatch', 'sCheck', 'sToPlan', 'fiOpen', 'fiT', 'fiCourse', 'fiPick', 'fiPlanAll', 'planGroup', 'listRetry', 'bStart', 'bNext', 'bBlank', 'bBlankForm', 'bOpenAll', 'bDone', 'prWhat', 'prClear', 'fiNext', 'fiUse', 'fiKeep', 'fiLogAll', 'fiLogDays', 'fiLogCancel', 'fiLogSave', 'sStartIt', 'sPlanSave', 'sStartSave', 'sEndYes', 'sEndNo', 'wStop', 'wFinish', 'wClose', 'wSave', 'wEndYes', 'wEndNo', 'wFinSave', 'wSitDel', 'wFinHere', 'sRmNo', 'rvPick', 'rvOpen', 'rvMins', 'rvDid', 'rvSave', 'rvDel', 'rvClose', 'sAgain', 'hOpen', 'bibleChDates'];
// The taps that change her information (a helper's phone that's only looking can't).
export const studyEditTaps = ['bibleV', 'bibleChAll', 'bibleChOff', 'bibleBookAll', 'bibleBookClear', 'sAskTake', 'sNew', 'sSave', 'sRemove', 'spNew', 'spSave', 'spRemove', 'cgNew', 'cgSave', 'cgRemove', 'sPlanNew', 'sUp', 'sDown', 'sWatch', 'sCheck', 'sToPlan', 'fiPlanAll', 'bStart', 'bNext', 'bBlank', 'fiUse', 'fiKeep', 'fiLogAll', 'fiLogDays', 'fiLogCancel', 'fiLogSave', 'sStartIt', 'sPlanSave', 'sStartSave', 'sEndYes', 'sEndNo', 'wStop', 'wFinish', 'wSave', 'wEndYes', 'wEndNo', 'wFinSave', 'wSitDel', 'wFinHere', 'rvPick', 'rvOpen', 'rvSave', 'rvDel', 'sAgain'];

// One tap. d: the button's data-* values. Returns true when it was one of these.
export async function studyAct(act, d, io) {
  const s = io.st, v = (s.sv ||= { testament: 'ot', book: null, ask: null }), f = s.sForm;
  const cx = () => studyCx(io);
  // Where did I stop? closes when she does anything else.
  if (s.wv && !act.startsWith('w')) s.wv = null;
  // So does Log review time (and What did you review?).
  if ((s.rv || s.rvp) && !act.startsWith('rv')) { s.rv = null; s.rvp = null; }
  switch (act) {
    // The Bible study page.
    case 'bibleTestament': v.testament = d.t; v.section = null; v.ask = null; io.render(); return true;
    case 'bibleBook': {
      // Back goes where she came from: Books, or an Earlier study tile on My study.
      if (d.b) { v.bookBack = s.screen === 'studyList' ? 'studyList' : s.screen === 'bibleProgress' ? 'bibleProgress' : 'bibleBooks'; v.testament = bible.NT.some(([b]) => b === d.b) ? 'nt' : 'ot'; }
      const back = v.bookBack || 'bibleBooks';
      v.book = d.b || null; v.ask = null; v.openCh = null; io.go(d.b ? 'bibleBook' : back); return true;
    }
    // Print (B5): what to print, and which days.
    case 'prWhat': (s.prv ||= {}).what = ['done', 'planned', 'both'].includes(d.w) ? d.w : 'done'; io.render(); return true;
    case 'prClear': Object.assign((s.prv ||= {}), { from: '', to: '' }); io.render(); return true;
    case 'bibleSection': v.section = v.section === d.s ? null : d.s; io.render(); return true;
    case 'progPart': v.progPart = d.s || null; io.render(); globalThis.window?.scrollTo?.(0, 0); return true;
    case 'studyMore': v.listN = (v.listN || 10) + 10; io.render(); return true;
    case 'studyCourse': v.courseOpen = v.courseOpen === d.c ? null : d.c; io.render(); return true;
    case 'studyEarlier': v.earlierOpen = !v.earlierOpen; io.render(); return true;
    case 'bibleCh': {
      // A chapter with nothing yet: marked studied today, its verses open. One with something:
      // its verses open (or close), and nothing changes.
      const book = v.book, ch = Number(d.c), has = studiedVerses(sd.studied(io.entries(), io.marks()), book, ch).size;
      v.ask = null;
      if (!has && io.canEdit()) { await saveQuick(io, book, [ch]); v.openCh = ch; io.render(); return true; }
      v.openCh = v.openCh === ch ? null : ch; io.render(); return true;
    }
    case 'bibleV': {
      const book = v.book, ch = Number(d.c), vv = Number(d.v);
      v.ask = null;
      if (!studiedVerses(sd.studied(io.entries(), io.marks()), book, ch).has(vv)) {
        const t = sd.quickVerses(io.entries(), io.today(), book, ch, [vv]);
        await io.save('study', t.id, t.data); io.render(); return true;
      }
      await unmark(io, v, book, ch, vv); return true;
    }
    case 'bibleChAll': await saveQuick(io, v.book, [Number(d.c)]); v.ask = null; io.render(); return true;
    case 'bibleChOff': v.ask = null; await unmark(io, v, v.book, Number(d.c), null); return true;
    case 'bibleBookAll': {
      const book = v.book;
      await saveQuick(io, book, allChs(book)); v.ask = null; io.render(); io.toast(`Marked all of ${book} studied today.`); return true;
    }
    case 'bibleBookClear': v.ask = null; await unmark(io, v, v.book, null, null); return true;
    case 'sAskTake': {
      const a = v.ask; if (!a) return true;
      const undo = await takeOff(io, a.book, a.ch ? [a.ch] : allChs(a.book), a.v ? [a.v] : null, a.entries.map((e) => e.id));
      v.ask = null; if (a.ch && !a.v) v.openCh = null; io.render();
      io.undo(a.ch ? `Took ${bible.chapterName(a.book, a.ch)}${a.v ? ':' + a.v : ''} off.` : `Cleared ${a.book}.`, async () => { await undo(); io.render(); });
      return true;
    }
    case 'sAskNo': v.ask = null; io.render(); return true;
    // A sermon, an FI class or her own study.
    case 'sNew': s.sForm = { ...newForm(['own', 'fi'].includes(d.k) ? d.k : 'sermon', io.today()), back: BACKS.includes(s.screen) ? s.screen : 'bible' };
      if (d.k === 'own') { const nx = d.b ? { book: d.b, ch: Number(d.c) } : bible.nextChapter(sd.studied(io.entries(), io.marks())); s.sForm.passages = [{ book: nx.book, chapters: [nx.ch] }]; } s.sMsg = ''; io.go('studyEdit'); return true;
    case 'sOpen': {
      const e = io.entries().find((x) => x.id === d.id); if (!e) return true;
      s.sForm = { ...formFromEntry(e), back: BACKS.includes(s.screen) ? s.screen : 'bible', batch: s.screen === 'studyBatch' && !!s.batch }; io.started?.(s.sForm); s.sMsg = ''; v.ask = null; io.go('studyEdit'); return true;
    }
    // I watched it (Next up, or a planned entry's form): Check it and save, When? on today.
    case 'sWatch': case 'sCheck': {
      if (act === 'sWatch') { const e = io.entries().find((x) => x.id === d.id); if (!e) return true; s.sForm = { ...formFromEntry(e), back: BACKS.includes(s.screen) ? s.screen : 'bible' }; io.started?.(s.sForm); }
      Object.assign(s.sForm, { status: 'done', done: io.today() }); s.sForm.ui.check = true; s.sMsg = ''; io.go('studyEdit'); return true;
    }
    case 'sStatus': f.status = ['planned', 'started'].includes(d.v) ? d.v : 'done'; f.ui.endAsk = null; if (f.status === 'done' && !f.done) f.done = io.today(); if (f.status === 'started') startForm(f, io.today()); io.render(); return true;
    // Start class (Jen, Dec 12): on Next up or a planned one's page, one tap moves it off her plan
    // to Keep watching (its length filled in from the class), with one Undo.
    case 'sStartIt': {
      const e = io.entries().find((x) => x.id === d.id); if (!e) return true;
      const was = e.data, { order, ...rest } = was, data = { ...rest, status: 'started', done: null, at: Date.now() };
      if (!data.len && fiLenOf(data.fi)) data.len = fiLenOf(data.fi);
      await io.save('study', e.id, data);
      if (s.screen === 'studyEdit' && s.sForm?.id === e.id) { s.sForm = { ...formFromEntry({ id: e.id, data }), back: s.sForm.back }; io.started?.(s.sForm); }
      io.render();
      io.undo(`Started: ${sd.entryTitle(data)}.`, async () => { await io.save('study', e.id, was); io.render(); });
      return true;
    }
    // The form's other button: Save to my plan, or Start class on a new one being planned.
    case 'sPlanSave': case 'sStartSave': if (!f) return true; f.status = act === 'sPlanSave' ? 'planned' : 'started'; if (f.status === 'started') startForm(f, io.today()); return studyAct('sSave', {}, io);
    case 'sEndYes': case 'sEndNo': if (!f) return true; f.ui.endOk = act === 'sEndYes' ? 'yes' : 'no'; f.ui.endAsk = null; return studyAct('sSave', {}, io);
    // Where did I stop? and I finished it (L1).
    case 'wStop': case 'wFinish': {
      const e = io.entries().find((x) => x.id === d.id); if (!e) return true;
      const sit = d.sit ? (e.data.sittings || []).find((x) => x.id === d.sit) : null;
      s.wv = { id: e.id, screen: s.screen, mode: act === 'wStop' ? 'stop' : 'finish', sit: sit?.id || null, at: sit ? String(sit.to) : '', day: sit?.day || io.today(), msg: '', endAsk: null };
      io.render(); globalThis.window?.scrollTo?.(0, 0); return true;
    }
    case 'wClose': s.wv = null; io.render(); return true;
    case 'wSave': case 'wEndYes': case 'wEndNo': {
      const w = s.wv, e = w && io.entries().find((x) => x.id === w.id); if (!e) return true;
      const to = sd.minutesOf(w.at), day = w.day || io.today();
      if (to == null) { w.msg = 'Type the minute you stopped at, like 27 or 1:05.'; io.render(); return true; }
      if (day > io.today()) { w.msg = 'The day can’t be later than today.'; io.render(); return true; }
      const was = e.data;
      let data = w.sit ? sd.changeSitting(was, w.sit, day, to) : sd.addSitting(was, day, to);
      if (!data.len && fiLenOf(data.fi)) data.len = fiLenOf(data.fi);
      if (act === 'wSave' && sd.atEnd(data, to)) { w.endAsk = to; io.render(); return true; }
      data = act === 'wEndYes' ? { ...sd.finishEntry(data, day), at: Date.now() } : { ...data, at: Date.now() };
      await io.save('study', e.id, data);
      s.wv = null;
      if (act === 'wEndYes') return finished(io, e.id, was, data);
      io.render();
      const pct = sd.progress(data).pct;
      io.undo(`Saved: stopped at ${sd.minsText(to)}${pct != null ? `, ${pct}%` : ''}.`, async () => { await io.save('study', e.id, was); io.render(); });
      return true;
    }
    // I finished, inside Where did I stop? (Jen, Dec 12): watched on the popup's day; a minute she
    // typed is kept too.
    case 'wFinHere': {
      const w = s.wv, e = w && io.entries().find((x) => x.id === w.id); if (!e) return true;
      const day = w.day || io.today(), to = sd.minutesOf(w.at);
      if (day > io.today()) { w.msg = 'The day can’t be later than today.'; io.render(); return true; }
      const was = e.data;
      let data = to == null ? was : w.sit ? sd.changeSitting(was, w.sit, day, to) : sd.addSitting(was, day, to);
      data = { ...sd.finishEntry(data, day), at: Date.now() };
      if (!data.len && fiLenOf(data.fi)) data.len = fiLenOf(data.fi);
      await io.save('study', e.id, data);
      s.wv = null;
      return finished(io, e.id, was, data);
    }
    case 'wFinSave': {
      const w = s.wv, e = w && io.entries().find((x) => x.id === w.id); if (!e) return true;
      const day = w.day || io.today();
      if (day > io.today()) { w.msg = 'The day can’t be later than today.'; io.render(); return true; }
      const was = e.data, data = { ...sd.finishEntry(was, day), at: Date.now() };
      if (!data.len && fiLenOf(data.fi)) data.len = fiLenOf(data.fi);
      await io.save('study', e.id, data);
      s.wv = null;
      return finished(io, e.id, was, data);
    }
    case 'wSitDel': {
      const e = io.entries().find((x) => x.id === d.id); if (!e) return true;
      const was = e.data, sit = (was.sittings || []).find((x) => x.id === d.sit); if (!sit) return true;
      await io.save('study', e.id, { ...sd.removeSitting(was, d.sit), at: Date.now() });
      io.render();
      io.undo(`Removed ${mdy(sit.day)} · to ${sd.minsText(sit.to)}.`, async () => { await io.save('study', e.id, was); io.render(); });
      return true;
    }
    // Every date (L3): This class or This sermon; a chapter's dates in full.
    case 'hOpen': { const e = io.entries().find((x) => x.id === d.id); if (!e) return true; s.hv = { id: e.id, key: sd.watchKey(e), back: s.screen === 'studyHistory' ? s.hv?.back : s.screen }; io.go('studyHistory'); globalThis.window?.scrollTo?.(0, 0); return true; }
    case 'bibleChDates': v.chAll = Number(d.c); io.render(); return true;
    // Watch it again (L3): a new one copied from it, started (or Save to my plan); the old one and
    // its date stay as they were. One already started or planned opens instead.
    case 'sAgain': {
      const e = io.entries().find((x) => x.id === d.id); if (!e) return true;
      const open = sd.openWatch(io.entries(), e);
      if (open) return studyAct('sOpen', { id: open.id }, io);
      const x = e.data, f2 = { ...newForm(x.kind, io.today()), status: 'started', done: '', back: BACKS.includes(s.screen) ? s.screen : 'bible' };
      Object.assign(f2, { title: x.title || '', course: x.course || '', session: x.session ?? '', sessions: x.sessions ?? '', speaker: x.speaker || null, cong: x.cong || null, given: x.given || '', again: x.again || e.id,
        passages: (x.passages || []).map((p) => ({ book: p.book, chapters: [...p.chapters], ...(p.parts ? { parts: p.parts.map((r) => ({ ...r })) } : {}) })) });
      if (x.fi) f2.fi = { ...x.fi };
      if (x.len) { f2.lenH = String(Math.floor(x.len / 60)); f2.lenM = String(x.len % 60); }
      f2.ui.again = true; startForm(f2, io.today());
      s.sForm = f2; s.sMsg = ''; v.ask = null; io.go('studyEdit'); globalThis.window?.scrollTo?.(0, 0); return true;
    }
    // Review time (L2).
    case 'rvPick': s.rv = null; s.rvp = { screen: s.screen, q: '' }; io.render(); globalThis.window?.scrollTo?.(0, 0); return true;
    case 'rvOpen': {
      const e = io.entries().find((x) => x.id === d.id); if (!e) return true;
      const r = d.r ? (io.reviews?.() || []).find((x) => x.id === d.r) : null;
      s.rvp = null; s.rv = { id: e.id, rid: r?.id || null, screen: s.screen, ...sd.reviewForm(r, io.today()), msg: '' }; io.started?.(s.rv, s.rv.rid);
      io.render(); globalThis.window?.scrollTo?.(0, 0); return true;
    }
    case 'rvClose': s.rv = null; s.rvp = null; io.render(); return true;
    case 'rvMins': if (s.rv) { s.rv.mins = d.m; s.rv.msg = ''; } io.render(); return true;
    case 'rvDid': if (s.rv) { const has = s.rv.did.includes(d.k); s.rv.did = has ? s.rv.did.filter((k) => k !== d.k) : [...s.rv.did, d.k]; } io.render(); return true;
    case 'rvSave': {
      const w = s.rv, e = w && io.entries().find((x) => x.id === w.id); if (!e) return true;
      const c = sd.cleanReview(w, e, io.today());
      if (c.msg) { w.msg = c.msg; io.render(); return true; }
      const was = w.rid ? (io.reviews?.() || []).find((x) => x.id === w.rid)?.data : null;
      const id = await io.save('studyReview', w.rid, c.data, w);
      s.rv = null; io.render();
      io.undo(`Saved ${sd.minsText(c.data.mins)} of review.`, async () => { if (was) await io.save('studyReview', id, was); else await io.remove('studyReview', id); io.render(); });
      return true;
    }
    case 'rvDel': {
      const w = s.rv, r = w?.rid && (io.reviews?.() || []).find((x) => x.id === w.rid); if (!r) return true;
      await io.remove('studyReview', r.id); s.rv = null; io.render();
      io.undo(`Removed ${sd.minsText(r.data.mins)} of review.`, async () => { await io.save('studyReview', r.id, r.data); io.render(); });
      return true;
    }
    case 'sRmNo': if (f) f.ui.rmAsk = false; io.render(); return true;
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
    case 'sPickBook': f.ui.pick.book = d.b || null; f.ui.pick.openCh = null; io.render(); return true;
    case 'sPassOpen': f.ui.pick = { testament: bible.NT.some(([b]) => b === d.b) ? 'nt' : 'ot', book: d.b }; io.go('studyPick'); return true;
    // A chapter with nothing: added whole, its verses open under its row (all highlighted).
    // One already added: its verses open or close.
    case 'sPickCh': {
      const b = f.ui.pick.book, c = Number(d.c);
      if (!sd.versesIn(f.passages, b, c).size) { f.passages = sd.addChapters(f.passages, b, [c]); f.ui.pick.openCh = c; }
      else f.ui.pick.openCh = f.ui.pick.openCh === c ? null : c;
      io.render(); return true;
    }
    case 'sPickV': {
      const b = f.ui.pick.book, c = Number(d.c), x = Number(d.v), have = sd.versesIn(f.passages, b, c);
      if (have.has(x)) have.delete(x); else have.add(x);
      f.passages = sd.setVerses(f.passages, b, c, [...have]); io.render(); return true;
    }
    case 'sPickChAll': f.passages = sd.addChapters(f.passages, f.ui.pick.book, [Number(d.c)]); io.render(); return true;
    case 'sPickChOff': f.passages = sd.removeChapters(f.passages, f.ui.pick.book, [Number(d.c)]); f.ui.pick.openCh = null; io.render(); return true;
    case 'sPickWhole': {
      const b = f.ui.pick.book, max = bible.chaptersOf(b), all = allChs(b);
      const have = f.passages.find((x) => x.book === b)?.chapters.length || 0;
      f.passages = have === max ? sd.removeChapters(f.passages, b, all) : sd.addChapters(f.passages, b, all);
      io.render(); return true;
    }
    case 'sPickDone': if (f.ui.pick?.book && s.screen === 'studyPick' && d.back) { f.ui.pick.book = null; io.render(); return true; } f.ui.pick = null; io.go('studyEdit'); return true;
    case 'sPassDel': f.passages = f.passages.filter((x) => x.book !== d.b); io.render(); return true;
    case 'sSave': {
      const before = f.id ? io.entries().find((x) => x.id === f.id)?.data : null;
      // I've started (L1): where she stopped is a first sitting; its length is kept with it.
      let sit = null;
      const stopText = String(f.stopAt || '').trim();
      if (f.status === 'started' && before?.status !== 'started' && stopText) {
        const to = sd.minutesOf(stopText), day = f.stopDay || io.today();
        if (to == null) { s.sMsg = 'Type the minute you stopped at, like 27 or 1:05.'; io.render(); return true; }
        if (day > io.today()) { s.sMsg = 'The day you stopped can’t be later than today.'; io.render(); return true; }
        sit = { day, to };
      }
      if (f.kind !== 'own' && ((Number(f.lenM) || 0) > 59 || (Number(f.lenH) || 0) > 9 || Number(f.lenM) < 0 || Number(f.lenH) < 0)) { s.sMsg = 'The video’s length is hours, then minutes up to 59.'; io.render(); return true; }
      const r = sd.cleanEntry({ ...before, ...f, sittings: before?.sittings, len: f.kind === 'own' ? null : { h: f.lenH, m: f.lenM } }, io.today());
      if (r.error) { s.sMsg = r.error; io.render(); return true; }
      let data = { ...r.entry, at: Date.now() }, id = f.id;
      if (sit) {
        data = sd.addSitting(data, sit.day, sit.to);
        if (sd.atEnd(data, sit.to) && !f.ui.endOk) { f.ui.endAsk = sit.to; s.sMsg = ''; io.render(); return true; }
        if (f.ui.endOk === 'yes') data = sd.finishEntry(data, sit.day);
      }
      if (before?.quick && f.kind === 'own') data.quick = true;
      if (data.status === 'planned') data.order = before?.status === 'planned' && typeof before.order === 'number' ? before.order : sd.nextOrder(io.entries());
      // A new independent study with no topic or note joins that day's taps (one entry a day).
      if (!before && data.kind === 'own' && !data.topic && !data.note) ({ id, data } = sd.joinDay(io.entries(), data));
      const existed = id ? io.entries().find((x) => x.id === id)?.data : null;
      id = await io.save('study', id, data, f);
      const back = f.back || 'bible', was = before || existed;
      // Add several: remembered in the sitting (before the page is drawn), a short note, no Undo.
      const inBatch = f.batch && s.batch;
      if (inBatch) { const a = s.batch.added.find((x) => x.id === id); if (a) a.at = data.at; else s.batch.added.push({ id, was: was || null, at: data.at }); }
      s.sForm = null; s.sMsg = ''; io.go(back);
      if (inBatch) { io.toast(before ? 'Saved your changes.' : `Saved: ${sd.entryTitle(data)}.`); return true; }
      offerAfterSave(s, before, data, back, io.entries());
      const pct = data.status === 'started' && data.sittings?.length ? sd.progress(lenFill(data)).pct : null;
      const what = before && before.status !== 'done' && data.status === 'done' ? `Watched: ${sd.entryTitle(data)}.` : data.status === 'started' && before?.status !== 'started' ? `Started: ${sd.entryTitle(data)}.${pct != null ? ` You’re ${pct}% through.` : ''}` : before ? 'Saved your changes.' : data.status === 'planned' ? `Added to your plan: ${sd.entryTitle(data)}.` : `Saved: ${sd.entryTitle(data)}.`;
      io.undo(what, async () => { if (was) await io.save('study', id, was); else await io.remove('study', id); io.render(); });
      return true;
    }
    case 'sRemove': {
      const e = io.entries().find((x) => x.id === f.id); if (!e) return true;
      // An entry with review time (L2) asks first; its reviews go with it, and one Undo brings all back.
      const rv = sd.reviewsOf(io.reviews?.() || [], e.id);
      if (rv.length && !d.ok) { f.ui.rmAsk = true; io.render(); return true; }
      for (const r of rv) await io.remove('studyReview', r.id);
      await io.remove('study', e.id); const back = f.back || 'bible'; s.sForm = null; io.go(back);
      io.undo(rv.length ? `Removed ${sd.entryTitle(e.data)} and its ${rv.length === 1 ? 'review' : `${rv.length} reviews`}.` : `Removed ${sd.entryTitle(e.data)}.`, async () => { await io.save('study', e.id, e.data); for (const r of rv) await io.save('studyReview', r.id, r.data); io.render(); });
      return true;
    }
    case 'sCancel': { const back = f?.back || 'bible'; s.sForm = null; s.sMsg = ''; io.go(back); return true; }
    // Her plan (B2).
    case 'sPlanNew': s.sForm = { ...newForm('sermon', io.today()), status: 'planned', done: '', back: s.screen === 'studyPlan' ? 'studyPlan' : 'bible' }; s.sMsg = ''; io.go('studyEdit'); return true;
    case 'sUp': case 'sDown': {
      const x = sd.moveInPlan(io.entries(), d.id, act === 'sUp' ? -1 : 1);
      if (x) await io.save('study', x.id, x.data);
      io.render(); return true;
    }
    // It was the wrong one: back to her plan, first, keeping everything but Watched on.
    case 'sToPlan': {
      const e = io.entries().find((x) => x.id === f?.id); if (!e) return true;
      const was = e.data, data = { ...was, status: 'planned', done: null, order: sd.firstOrder(io.entries()), at: Date.now() };
      await io.save('study', e.id, data);
      s.sForm = null; io.go('studyPlan');
      io.undo(`Moved ${sd.entryTitle(data)} back to your plan.`, async () => { await io.save('study', e.id, was); io.render(); });
      return true;
    }
    case 'listRetry': failed[d.n] = false; io.render(); return true;
    // Add several (B4).
    case 'bStart': s.batch = { back: BACKS.includes(s.screen) ? s.screen : 'bible', kind: d.k === 'fi' ? 'fi' : 'sermon', status: d.s === 'planned' ? 'planned' : 'done', added: [] }; io.go('studyBatch'); return true;
    case 'bNext': case 'bBlank': if (!s.batch) return true; s.sForm = batchForm(io, s.batch, act === 'bNext'); s.sMsg = ''; io.go('studyEdit'); return true;
    case 'bBlankForm': {
      const f2 = { ...newForm(f.kind, io.today()), status: f.status, done: f.status === 'planned' ? '' : f.done || io.today() };
      s.sForm = { ...f2, back: f.back, batch: f.batch }; s.sMsg = ''; io.render(); return true;
    }
    case 'bOpenAll': if (s.batch) s.batch.open = !s.batch.open; io.render(); return true;
    case 'bDone': {
      const b = s.batch; s.batch = null; io.go(b?.back || 'bible');
      const live = (b?.added || []).filter((a) => io.entries().some((e) => e.id === a.id));
      if (live.length) io.undo(`Added ${live.length} to your ${b.status === 'planned' ? 'plan' : 'study'}.`, async () => { await undoBatch(io, live); io.render(); });
      return true;
    }
    case 'planGroup': v.planOpen = v.planOpen === d.id ? null : d.id; io.render(); return true;
    // FI's class list (B3).
    case 'fiOpen': s.fiv = { from: d.from || 'list', testament: s.fiv?.testament || 'ot', q: '' }; io.go('studyFi'); return true;
    case 'fiT': s.fiv.testament = d.t; io.render(); return true;
    case 'fiCourse': s.fiv.course = d.id; s.fiv.back = null; s.fiv.logAll = null; io.go('studyFiCourse'); return true;
    // Next: class 6 on FI classes: the course's page, its back arrow to FI classes.
    case 'fiNext': s.fiv = { from: 'list', testament: s.fiv?.testament || 'ot', q: '', course: d.id, back: 'studyClasses' }; io.go('studyFiCourse'); return true;
    // FI's list now says … : Use these verses (with Undo), or Keep mine (never asked again for these).
    case 'fiUse': case 'fiKeep': {
      const e = io.entries().find((x) => x.id === d.id), c = fiList?.find((x) => x.id === e?.data.fi?.course), k = c?.classes.find((x) => x.n === e.data.fi.n);
      if (!k) return true;
      const was = e.data, now = sd.passagesText(k.passages);
      if (act === 'fiKeep') { await io.save('study', e.id, { ...was, fi: { ...was.fi, kept: now } }); io.render(); return true; }
      const { kept, ...fi } = was.fi;
      await io.save('study', e.id, { ...was, passages: k.passages.map((p) => ({ book: p.book, chapters: [...p.chapters], ...(p.parts ? { parts: p.parts.map((r) => ({ ...r })) } : {}) })), fi: { ...fi, v: now } });
      io.render();
      io.undo(`Class ${k.n} now has ${now}.`, async () => { await io.save('study', e.id, was); io.render(); });
      return true;
    }
    case 'fiPick': {
      const c = fiList.find((x) => x.id === s.fiv.course), k = c?.classes.find((x) => x.n === Number(d.n)); if (!k) return true;
      // A class she has watched or started opens This class (L3), with every date.
      const has = !['form', 'plan'].includes(s.fiv.from) && fiStatus(studyCx(io), c, k.n);
      if (has && (has.done || has.started)) { const e = has.done || has.started; s.hv = { id: e.id, key: sd.watchKey(e), back: 'studyFiCourse' }; io.go('studyHistory'); globalThis.window?.scrollTo?.(0, 0); return true; }
      if (s.fiv.from !== 'form' || !s.sForm) {
        const planned = s.fiv.from === 'plan';
        s.sForm = { ...newForm('fi', io.today()), status: planned ? 'planned' : 'started', done: '', back: 'studyFiCourse' };
      }
      fillFromFi(s.sForm, c, k);
      if (s.sForm.status === 'started') { s.sForm.lenH = ''; s.sForm.lenM = ''; startForm(s.sForm, io.today()); } s.sMsg = ''; io.go('studyEdit'); return true;
    }
    // Plan the whole course (Jen, Nov 30): every class she hasn't watched or planned goes into My
    // plan, in the course's order, each filled in. One Undo takes them all back.
    case 'fiPlanAll': {
      const c = fiList.find((x) => x.id === d.id); if (!c) return true;
      const left = fiLeft(studyCx(io), c); if (!left.length) return true;
      let order = sd.nextOrder(io.entries());
      const ids = [], now = Date.now();
      for (const [i, k] of left.entries()) {
        const f2 = newForm('fi', io.today()); fillFromFi(f2, c, k);
        const r = sd.cleanEntry({ ...f2, status: 'planned' }, io.today());
        ids.push(await io.save('study', null, { ...r.entry, order: order++, at: now + i }));
      }
      io.go('studyPlan');
      io.undo(`Added ${left.length} ${c.title} class${left.length === 1 ? '' : 'es'} to your plan.`, async () => { for (const id of ids) await io.remove('study', id); io.render(); });
      return true;
    }
    // Log whole course completed: ask about days, then every class she hasn't logged is marked
    // watched (a planned one moves off her plan). One Undo puts it all back.
    case 'fiLogAll': Object.assign(s.fiv, { logAll: 'ask', logDays: {}, logMsg: '' }); io.render(); return true;
    case 'fiLogDays': s.fiv.logAll = 'days'; io.render(); return true;
    case 'fiLogCancel': Object.assign(s.fiv, { logAll: null, logDays: {}, logMsg: '' }); io.render(); return true;
    case 'fiLogSave': {
      const c = fiList.find((x) => x.id === s.fiv.course); if (!c) return true;
      const todo = fiUnwatched(studyCx(io), c); if (!todo.length) return true;
      const asked = s.fiv.logAll === 'days', days = s.fiv.logDays || {}, now = Date.now(), out = [];
      for (const k of todo) {
        const fs = fiStatus(studyCx(io), c, k.n), day = (asked && days[k.n]) || io.today(), plan = fs.started || fs.planned;
        const f2 = plan ? { ...formFromEntry(plan), status: 'done', done: day } : (() => { const x = newForm('fi', io.today()); fillFromFi(x, c, k); return { ...x, status: 'done', done: day }; })();
        const r = sd.cleanEntry(f2, io.today());
        if (r.error) { s.fiv.logMsg = `Class ${k.n}: ${r.error}`; io.render(); return true; }
        out.push([plan, plan ? { ...plan.data, ...r.entry } : { ...r.entry, at: now + k.n }]);
      }
      const back = [];
      for (const [plan, data] of out) back.push([plan && { id: plan.id, data: plan.data }, await io.save('study', plan?.id || null, data)]);
      Object.assign(s.fiv, { logAll: null, logDays: {}, logMsg: '' });
      io.render();
      io.undo(`Logged ${todo.length} ${c.title} class${todo.length === 1 ? '' : 'es'} as watched.`, async () => {
        for (const [plan, id] of back) { if (plan) await io.save('study', plan.id, plan.data); else await io.remove('study', id); }
        io.render();
      });
      return true;
    }
    // Speakers.
    case 'spTab': (s.spv ||= {}).tab = d.t; s.spv.q = ''; io.render(); return true;
    case 'spNew': s.sSpk = newSpeakerForm('', 'studySpeakers'); s.sMsg = ''; io.go('studySpeaker'); return true;
    case 'spOpen': {
      const sp = speakerById(cx(), d.id); if (!sp) return true;
      s.sSpk = { ...speakerFormFrom(sp, io.st.screen === 'studyCong' ? 'studyCong' : 'studySpeakers'), mine: !!io.mySpeakers()[sp.id], shipped: sd.allSpeakers().some((x) => x.id === sp.id) }; io.started?.(s.sSpk);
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
      const id = await io.save('speakers', a.id || sd.newSpeakerId(data.first, data.last, taken), data, a);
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
      s.sCong = { id: c.id, mine: !!io.myCongs()[c.id] && !sd.allCongs().some((x) => x.id === c.id), city: c.city, state: c.state, country: c.country, back: 'studySpeakers' }; io.started?.(s.sCong);
      s.sMsg = ''; io.go('studyCong'); return true;
    }
    case 'cgSave': {
      const c = s.sCong, city = sd.tidyName(c.city);
      const country = c.state ? 'US' : sd.tidyName(c.country);
      if (!city && (!country || country === 'US')) { s.sMsg = 'Type the city or area.'; io.render(); return true; }
      if (country === 'US' && !c.state) { s.sMsg = 'Pick the state, or Outside the US.'; io.render(); return true; }
      const data = { city, state: c.state || '', country, mine: true };
      const id = await io.save('congs', c.id || sd.newCongId(city, data.state, country, new Set(cx().congs.map((x) => x.id))), data, c);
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
