// Knowledge checks, course quizzes and refresher reviews (Bible study part 2, sessions Q1 and Q2;
// docs/LEARNING-PLAN.md sections 2 and 3), shared word for word by the app and the prototype, like
// studyview.js: the Quizzes page, taking a quiz and its results, a quiz from her history, the
// Course quizzes card on a course's page, and Pick classes for a refresher review.
//
// io is Bible study's (studyview.js) plus:
//   io.quizzes()            her 'quiz' records [{ id, data }]
//   io.load('quiz', id)     that course's questions (the app fetches js/quiz/<id>.js the first time)
// State: io.st.qz { id, back, at, pick } while taking one; io.st.qzp { id, back } a past one;
// io.st.qzv the Quizzes page; io.st.qOffer the offer after saving a class as watched;
// io.st.qzr { on: ['esther-1', ..], open: ['esther'], q, size } Pick classes.
// Q3: io.st.qpr { what: 'scores' | 'whole', courses: [..], from, to, ids?, one? } Print my quizzes;
// io.st.qpp { id, back, show: 'quiz' | 'key' } a paper quiz's page; io.st.qze { id, back, day } Enter my answers.
// The prototype builds this file in, so names here must not clash with the other files.
import * as qz from '../core/quiz.js';
import { QUIZ_INDEX } from '../quiz/index.js';
import { mdy } from '../core/dates.js';
import { icon } from '../icons.js';

const escQ = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const banks = {};
async function bankOf(io, id) {
  if (!banks[id]) banks[id] = await io.load('quiz', id);
  return banks[id];
}
// Forgets the questions it has loaded (tests try made-up banks).
export const forgetBanks = () => { for (const k of Object.keys(banks)) delete banks[k]; };
export const quizIndex = () => QUIZ_INDEX;
export const quizClass = (d) => qz.quizClassOf(d, QUIZ_INDEX);

// The offer after saving a class as watched shows once, on the page she went back to, for 10
// minutes at most. Going to any other page drops it, so it never comes back as a reminder.
export function liveOffer(st) {
  const o = st.qOffer;
  if (o && (o.screen !== st.screen || Date.now() - o.at > 600000)) st.qOffer = null;
  return st.qOffer;
}
// "Genesis, classes 1–10" for a part of a course in parts; "Esther" for a whole course.
const partLabel = (p) => qz.quizName({ kind: 'course', title: p.title, part: { from: p.from, to: p.to, of: p.of } });
export function quizOfferHtml(st, canEdit) {
  const o = canEdit && liveOffer(st);
  if (!o) return '';
  const check = `<button class="btn2" data-act="qzStart" data-c="${escQ(o.course)}" data-n="${o.n}">`;
  if (!o.part) return `<section class="card note stack" style="margin:0"><strong>Watched ${escQ(o.title)}, class ${o.n}. Would you like a knowledge check?</strong><span>10 questions.</span>
    <div class="row">${check}Start it</button><button class="btn2" data-act="qzPaper" data-c="${escQ(o.course)}" data-n="${o.n}">Do it on paper</button><button class="btn2" data-act="qzOfferNo">Not now</button></div></section>`;
  // The last class of a part (Q2): one note, both quizzes, she picks (Jen, Dec 12).
  const p = o.part;
  return `<section class="card note stack" style="margin:0"><strong>Watched ${escQ(o.title)}, class ${o.n}. That finishes ${escQ(partLabel(p))}.</strong><span>Would you like a quiz?</span>
    <div class="stack">${o.check ? `${check}Knowledge check · 10 questions</button>` : ''}<button class="btn2" data-act="qzCourse" data-c="${escQ(p.course)}" data-p="${p.i}">${escQ(qz.partName(p.i, p.of))} · ${p.size} questions</button><button class="btn2" data-act="qzOfferNo">Not now</button></div></section>`;
}
// After a save: offered when a class with questions has just become watched, or when it was the
// last class of a part of a course (Q2), the first time she watched it.
export function offerAfterSave(st, before, data, back, entries = []) {
  if (data.status !== 'done' || before?.status === 'done') return;
  const k = quizClass(data), any = qz.fiClassOf(data, QUIZ_INDEX);
  const first = any && entries.filter((e) => e.data.status === 'done' && qz.fiClassOf(e.data, QUIZ_INDEX)?.course === any.course && qz.fiClassOf(e.data, QUIZ_INDEX)?.n === any.n).length <= 1;
  const part = first ? qz.courseParts(entries, QUIZ_INDEX).find((p) => p.open && p.course === any.course && any.n >= p.from && any.n <= p.to) : null;
  if (!k && !part) return;
  const c = QUIZ_INDEX.find((x) => x.id === any.course);
  st.qOffer = { course: any.course, title: c.title, n: any.n, check: !!k, part: part || null, screen: back, at: Date.now() };
}

// The Course quizzes card on a course's page (Q2): only the parts she has opened, each with its
// size, her latest score, and which of its classes don't have questions yet.
const andList = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : `${a[0]}`);
export function courseQuizzesHtml(cx, course) {
  const parts = qz.courseParts(cx.entries, QUIZ_INDEX).filter((p) => p.course === course && p.open);
  if (!parts.length) return '';
  return `<section class="card stack"><p class="label">Course quizzes</p>${parts.map((p) => {
    const rec = qz.partRecord(cx.quizzes, p.course, p.i), going = qz.partQuizzes(cx.quizzes, p.course, p.i).find((r) => !r.data.finished);
    const start = `<button class="btn2" data-act="qzCourse" data-c="${escQ(p.course)}" data-p="${p.i}">${icon('help', 20)} ${escQ(qz.partName(p.i, p.of))}</button><button class="btn2" data-act="qzPaper" data-c="${escQ(p.course)}" data-p="${p.i}">${icon('print', 20)} Do it on paper</button>`;
    const line = [p.of > 1 ? `Classes ${p.from}–${p.to}` : '', `${p.size} questions`, rec ? `Last: ${qz.half(rec.last.data.score)} of ${rec.last.data.of} on ${mdy(rec.last.data.finished)}${rec.count > 1 ? ` · ${rec.count} times` : ''}` : ''].filter(Boolean).join(' · ');
    const miss = p.missing.length ? `<span class="muted small">${p.missing.length > 1 ? `Classes ${andList(p.missing)} don’t` : `Class ${p.missing[0]} doesn’t`} have questions yet.</span>` : '';
    const btn = !cx.canEdit ? '' : going ? goingH(going) : `<div class="stack">${start}</div>`;
    return `<div class="stack" style="margin:0 0 0.6rem"><span class="muted small">${escQ(line)}</span>${miss}${btn}</div>`;
  }).join('')}</section>`;
}
// The title of the quiz pages: what kind of quiz it is.
export function quizTitle(quizzes, id) {
  const r = quizzes.find((x) => x.id === id);
  return r ? qz.quizKind(r.data) : 'Knowledge check';
}

// A quiz under way: Keep going, or for one on paper (Q3) Print again and Enter my answers.
function goingH(r) {
  if (qz.isPaper(r.data)) return `<span class="muted small">On paper · printed ${escQ(mdy(r.data.paper.printed))}</span><div class="row"><button class="btn2" data-act="qzPaperOpen" data-id="${escQ(r.id)}">Print again</button><button class="btn2" data-act="qzEnter" data-id="${escQ(r.id)}">Enter my answers</button></div>`;
  return `<button class="btn2" data-act="qzGo" data-id="${escQ(r.id)}">${icon('help', 20)} Keep going (${qz.nextIndex(r.data.items)} of ${r.data.items.length} answered)</button>`;
}
// A class's knowledge check line and button (its row on the course page, and its form).
export function classCheckHtml(quizzes, k, canEdit) {
  if (!k) return '';
  const rec = qz.classRecord(quizzes, k.course, k.n), going = qz.classQuizzes(quizzes, k.course, k.n).find((r) => !r.data.finished);
  const line = rec ? `Knowledge check: ${qz.half(rec.last.data.score)} of ${rec.last.data.of} on ${mdy(rec.last.data.finished)}${rec.count > 1 ? ` · ${rec.count} times` : ''}` : '';
  const btn = !canEdit ? '' : going ? goingH(going)
    : `<div class="stack"><button class="btn2" data-act="qzStart" data-c="${escQ(k.course)}" data-n="${k.n}">${icon('help', 20)} Knowledge check</button><button class="btn2" data-act="qzPaper" data-c="${escQ(k.course)}" data-n="${k.n}">${icon('print', 20)} Do it on paper</button></div>`;
  return line || btn ? `<div class="stack" style="margin:0 0 0.6rem">${line ? `<span class="muted small">${escQ(line)}</span>` : ''}${btn}</div>` : '';
}

const tagH = (s) => `<span class="qstage ${qz.QUIZ_STAGES[s - 1].tint}">Stage ${s}: ${qz.QUIZ_STAGES[s - 1].n}</span>`;
const trackH = (cur) => `<div class="qtrack">${qz.QUIZ_STAGES.map((x, i) => `<div class="${i + 1 === cur ? 'on' : i + 1 < cur ? 'done' : ''}">${i + 1}. ${x.n}</div>`).join('')}</div>`;
const barsH = (items) => `<div class="stack">${qz.byStage(items).map((x) => `<div><div class="kv"><span>${x.s}. ${qz.QUIZ_STAGES[x.s - 1].n}</span><span>${qz.half(x.got)} of ${x.of}</span></div><div class="progress"><span style="width:${(x.got / x.of * 100).toFixed(1)}%"></span></div></div>`).join('')}</div>`;
// A question's choices after she answered: ✓ on the right ones, ✗ on her wrong ones, "(missed)".
const choicesDoneH = (it) => it.o.map((o, k) => {
  const on = it.picked?.includes(k), ok = it.a.includes(k);
  const c = ok ? (on ? 'right' : 'missed') : on ? 'wrong' : '';
  return `<button class="qopt ${c}" disabled>${ok || on ? `<b>${ok ? '✓' : '✗'}</b> ` : ''}${escQ(o)}${ok && !on ? ' <span class="muted small">(missed)</span>' : ''}</button>`;
}).join('');
const headH = (it) => {
  const m = qz.isMulti(it), n = it.a.length, right = (it.picked || []).filter((k) => it.a.includes(k)).length;
  if (it.score === 1) return 'That’s right.';
  if (m) return `You got ${right} of ${n}${it.picked.length > right ? `, with ${it.picked.length - right} that doesn’t belong` : ''}.`;
  return `Not quite. The answer is: ${it.o[it.a[0]]}`;
};

// The verse, and for a course quiz or a refresher the class it's from: "Esther 3:7 · class 2".
const refLine = (d, it) => [it.ref, qz.itemFrom(d, it)].filter(Boolean).join(' · ');

// ---------- Taking a quiz ----------
export function quizHtml(cx, s) {
  const r = cx.quizzes.find((x) => x.id === s.qz?.id);
  if (!r) return '<main class="screen"><p class="muted">This quiz is gone.</p><button class="btn2" data-act="qzDone">Back</button></main>';
  const d = r.data, items = d.items, at = Math.min(s.qz.at, items.length);
  if (at >= items.length) return resultsHtml(r, cx);
  const it = items[at], m = qz.isMulti(it), shown = !!it.picked, pick = s.qz.pick || [];
  const opts = shown ? choicesDoneH(it) : it.o.map((o, k) => {
    const on = pick.includes(k);
    return `<button class="qopt${on ? ' sel' : ''}" data-act="qzPick" data-k="${k}" aria-pressed="${on}">${m ? `<span class="qbox">${on ? '✓' : ''}</span>` : ''}${escQ(o)}</button>`;
  }).join('');
  return `<main class="screen">
    <p class="muted small" style="margin:0">${escQ(qz.quizName(d))} · ${escQ(qz.quizKind(d))} · ${at + 1} of ${items.length}</p>
    ${trackH(it.s)}
    <section class="card stack">
      <div>${tagH(it.s)} <span class="muted small">${m ? 'Choose all that apply' : 'Choose one'}</span></div>
      <p class="qq">${escQ(it.q)}</p><p class="muted small" style="margin:0">${escQ(refLine(d, it))}</p>
      <div class="stack">${opts}</div>
      ${!shown && m ? `<button class="btn main" data-act="qzCheck"${pick.length ? '' : ' disabled'}>Check my answer</button>` : ''}
      ${shown ? `<div class="qfb ${it.score === 1 ? 'ok' : 'no'}"><strong>${escQ(headH(it))}</strong><div>${escQ(it.why)}</div></div>
      <button class="btn main" data-act="qzNext">${at === items.length - 1 ? 'See how I did' : 'Next question'}</button>` : ''}
    </section>
    <p class="muted small">Each answer is saved as you go. You can stop and pick up where you left off.</p></main>`;
}
function resultsHtml(r, cx) {
  const d = r.data, miss = d.items.filter((it) => it.score < 1), sc = d.score;
  const one = d.kind !== 'review' && d.kind !== 'course', what = one ? 'this class' : d.kind === 'course' && (d.part?.of || 1) === 1 ? 'this course' : 'these classes';
  const say = sc >= d.of * 0.8 ? `Well done. You know ${what} well.` : sc >= d.of * 0.5 ? 'Good work. A few to look at again.' : one ? 'Worth watching this class again.' : `Worth going over ${what} again.`;
  return `<main class="screen">
    <section class="card stack"><span class="muted">${escQ(qz.quizName(d))} · ${escQ(qz.quizKind(d))} · ${escQ(mdy(d.finished))}</span>
      <p class="qbig">${qz.half(sc)} of ${d.of}</p><span>${say}</span>
      ${barsH(d.items)}</section>
    ${miss.length ? `<section class="card"><p class="label">To look at again</p><ul class="qmiss">${miss.map((it) => `<li>${escQ(it.q)} <span class="muted small">(${escQ(it.ref)})</span></li>`).join('')}</ul></section>` : ''}
    ${d.items.some((it) => qz.isMulti(it)) ? '<p class="muted small" style="margin:0">“Choose all” questions count half when some, but not all, of the right answers are picked.</p>' : ''}
    ${cx.canEdit ? `<button class="btn main" data-act="qzAgain" data-id="${escQ(r.id)}">Try it again</button>` : ''}
    <button class="btn2" data-act="qzDone">Done</button></main>`;
}

// ---------- The Quizzes page ----------
export function quizzesHtml(cx, v = {}) {
  const going = qz.unfinished(cx.quizzes), ready = qz.readyChecks(cx.entries, cx.quizzes, QUIZ_INDEX), done = qz.finishedQuizzes(cx.quizzes);
  const parts = qz.readyParts(cx.entries, cx.quizzes, QUIZ_INDEX), canReview = cx.canEdit && qz.finishedClasses(cx.entries, QUIZ_INDEX).length > 0;
  const q = (v.q || '').trim().toLowerCase(), found = q ? done.filter((r) => qz.quizName(r.data).toLowerCase().includes(q)) : done;
  const readyShown = v.readyAll ? ready : ready.slice(0, 3);
  const empty = !going.length && !ready.length && !parts.length && !done.length;
  return `<main class="screen">
    ${going.length ? `<section class="card"><p class="label">Pick up where you left off</p>${going.map((r) => (qz.isPaper(r.data) ? `<div class="stack" style="padding:0.5rem 0"><strong>On paper: ${escQ(qz.quizName(r.data))} · ${escQ(qz.quizKind(r.data))}</strong><span class="muted small">Printed ${escQ(mdy(r.data.paper.printed))} · ${r.data.items.length} questions</span>
      <div class="row"><button class="btn2" data-act="qzPaperOpen" data-id="${escQ(r.id)}">Print again</button>${cx.canEdit ? `<button class="btn2" data-act="qzEnter" data-id="${escQ(r.id)}">Enter my answers</button><button class="btn2" data-act="qzDrop" data-id="${escQ(r.id)}">Throw it away</button>` : ''}</div></div>`
    : `<div class="stack" style="padding:0.5rem 0"><strong>${escQ(qz.quizName(r.data))} · ${escQ(qz.quizKind(r.data))}</strong><span class="muted small">${qz.nextIndex(r.data.items)} of ${r.data.items.length} answered</span>
      ${cx.canEdit ? `<div class="row"><button class="btn2" data-act="qzGo" data-id="${escQ(r.id)}">Keep going</button><button class="btn2" data-act="qzDrop" data-id="${escQ(r.id)}">Throw it away</button></div>` : ''}</div>`)).join('')}</section>` : ''}
    ${ready.length || parts.length ? `<section class="card"><p class="label">Ready for you</p>${readyShown.map((k) => `<button class="evrow" data-act="qzStart" data-c="${escQ(k.course)}" data-n="${k.n}"${cx.canEdit ? '' : ' disabled'}><span class="what">${escQ(k.title)}, class ${k.n}<div class="muted small" style="font-weight:400">Knowledge check · 10 questions · watched ${escQ(cx.dayLabel(k.done).replace(/^(Today|Yesterday)$/, (w) => w.toLowerCase()))}</div></span><span class="chev">${icon('chevron')}</span></button>`).join('')}
      ${ready.length > readyShown.length ? `<button class="btn2" data-act="qzReadyAll">${ready.length - readyShown.length} more</button>` : ''}
      ${parts.map((p) => `<button class="evrow" data-act="qzCourse" data-c="${escQ(p.course)}" data-p="${p.i}"${cx.canEdit ? '' : ' disabled'}><span class="what">${escQ(partLabel(p))}<div class="muted small" style="font-weight:400">${escQ(qz.partName(p.i, p.of))} · ${p.size} questions</div></span><span class="chev">${icon('chevron')}</span></button>`).join('')}</section>` : ''}
    ${canReview ? `<section class="card stack"><button class="btn2" data-act="qzReview">${icon('help', 20)} Refresher review</button><span class="muted small">Questions from any classes you’ve finished, in any mix.</span></section>` : ''}
    ${done.length ? `<section class="card"><p class="label">My quizzes</p>
      ${done.length > 5 ? `<label class="stack"><span class="label">Search</span><input class="input" id="qzSearch" type="search" value="${escQ(v.q || '')}" autocomplete="off" placeholder="A course, like Esther"></label>` : ''}
      <div id="qzFound">${quizRowsHtml(found)}</div></section>
    <section class="card stack"><button class="btn2" data-act="qzPrint">${icon('print', 20)} Print</button><span class="muted small">Your scores, or whole quizzes with your answers.</span></section>` : ''}
    ${empty ? '<section class="card"><p class="muted" style="margin:0">No quizzes yet. When you finish an FI class that has questions, its knowledge check shows here.</p></section>' : ''}
    <p class="muted small">Each FI class can have a 10-question knowledge check. Take it again any time for different questions. A course quiz opens once you’ve watched every class it covers.</p></main>`;
}
export const quizRowsHtml = (list) => (list.length ? list.map((r) => `<button class="evrow" data-act="qzOpen" data-id="${escQ(r.id)}"><span class="what">${escQ(qz.quizName(r.data))}<div class="muted small" style="font-weight:400">${escQ(qz.quizKind(r.data))} · ${escQ(mdy(r.data.finished))}${qz.isPaper(r.data) ? ' · On paper' : ''}</div></span><strong>${qz.half(r.data.score)} of ${r.data.of}</strong><span class="chev">${icon('chevron')}</span></button>`).join('')
  : '<p class="muted" style="margin:0">None found.</p>');

// ---------- One quiz from her history ----------
export function quizPastHtml(cx, s) {
  const r = cx.quizzes.find((x) => x.id === s.qzp?.id);
  if (!r) return '<main class="screen"><p class="muted">This quiz is gone.</p></main>';
  const d = r.data;
  return `<main class="screen">
    <section class="card stack"><strong>${escQ(qz.quizName(d))} · ${escQ(qz.quizKind(d))}</strong><span class="muted">${escQ(mdy(d.finished))}${qz.isPaper(d) ? ' · On paper' : ''}</span>
      <p class="qbig">${qz.half(d.score)} of ${d.of}</p>${barsH(d.items)}</section>
    ${d.items.map((it, i) => `<section class="card stack"><div>${tagH(it.s)} <span class="muted small">${i + 1} of ${d.items.length}</span></div>
      <p class="qq">${escQ(it.q)}</p><p class="muted small" style="margin:0">${escQ(refLine(d, it))}</p><div class="stack">${choicesDoneH(it)}</div>
      <div class="qfb ${it.score === 1 ? 'ok' : 'no'}"><strong>${escQ(headH(it))}</strong><div>${escQ(it.why)}</div></div></section>`).join('')}
    ${cx.canEdit ? `<button class="btn main" data-act="qzAgain" data-id="${escQ(r.id)}">Take it again</button>` : ''}
    <button class="btn2" data-act="qzPrintOne" data-id="${escQ(r.id)}">${icon('print', 20)} Print this quiz</button>
    ${cx.canEdit ? `<button class="btn2" data-act="qzRemove" data-id="${escQ(r.id)}">Remove this</button>` : ''}</main>`;
}

// ---------- Pick classes, for a refresher review ----------
// Her finished classes with questions, a strip per course (the course she finished a class of most
// recently first), each opening to its classes.
function pickGroups(cx) {
  const groups = [];
  for (const k of qz.finishedClasses(cx.entries, QUIZ_INDEX)) {
    let g = groups.find((x) => x.course === k.course);
    if (!g) groups.push((g = { course: k.course, title: k.title, classes: [] }));
    g.classes.push(k);
  }
  groups.forEach((g) => g.classes.sort((a, b) => a.n - b.n));
  return groups;
}
const pickKey = (c, n) => `${c}-${n}`;
export function pickStripsHtml(cx, v) {
  const q = (v.q || '').trim().toLowerCase(), groups = pickGroups(cx).filter((g) => !q || g.title.toLowerCase().includes(q));
  if (!groups.length) return '<p class="muted" style="margin:0">None found.</p>';
  return groups.map((g) => {
    const on = g.classes.filter((k) => v.on.includes(pickKey(k.course, k.n))).length, open = v.open.includes(g.course), all = on === g.classes.length;
    return `<div class="stack" style="margin:0 0 0.6rem"><button class="evrow" data-act="qzrOpen" data-c="${escQ(g.course)}" aria-expanded="${open}"><span class="what">${escQ(g.title)}<div class="muted small" style="font-weight:400">${on} of ${g.classes.length} picked</div></span><span class="chev">${icon('chevron')}</span></button>
      <div class="chips"><button class="chip" data-act="qzrAll" data-c="${escQ(g.course)}" aria-pressed="${all}">Whole course</button></div>
      ${open ? g.classes.map((k) => { const sel = v.on.includes(pickKey(k.course, k.n)); return `<button class="qopt${sel ? ' sel' : ''}" data-act="qzrPick" data-c="${escQ(k.course)}" data-n="${k.n}" aria-pressed="${sel}"><span class="qbox">${sel ? '✓' : ''}</span>Class ${k.n} <span class="muted small">· finished ${escQ(mdy(k.done))}</span></button>`; }).join('') : ''}</div>`;
  }).join('');
}
export function quizPickHtml(cx, v) {
  const n = v.on.length;
  return `<main class="screen">
    <section class="card stack"><label class="stack"><span class="label">Search</span><input class="input" id="qzrSearch" type="search" value="${escQ(v.q || '')}" autocomplete="off" placeholder="A course or a book, like Esther"></label>
      <div id="qzrList">${pickStripsHtml(cx, v)}</div></section>
    <section class="card stack"><p class="label">How many questions?</p>
      <div class="chips">${[10, 20, 30].map((x) => `<button class="chip" data-act="qzrSize" data-n="${x}" aria-pressed="${v.size === x}">${x}</button>`).join('')}</div>
      <span class="muted small">${n === 1 ? '1 class picked' : `${n} classes picked`}</span>
      <button class="btn main" data-act="qzrStart"${n ? '' : ' disabled'}>Start</button>
      <button class="btn2" data-act="qzrPaper"${n ? '' : ' disabled'}>${icon('print', 20)} Do it on paper</button></section>
    <p class="muted small">The questions are spread over the classes you pick. Take it again later for new ones.</p></main>`;
}

// ---------- Print my quizzes (Q3) ----------
// What to print (scores or whole quizzes), which courses, which days; then the printout, with
// Print or save as PDF at the top as on Print my study. Android's print screen prints it or saves it.
const QP_WHAT = [['scores', 'Scores only', 'A table of your scores, and how each quiz went over time'], ['whole', 'Whole quizzes', 'Every question, with your answers and the why']];
const qpCountH = (cx, v) => { const n = qz.printList(cx.quizzes, v).length; return n === 1 ? '1 quiz' : `${n} quizzes`; };
export function quizPrintHtml(cx, v) {
  const courses = qz.printCourses(cx.quizzes);
  return `<main class="screen">
    <section class="card stack"><p class="label">What would you like to print?</p>
      ${QP_WHAT.map(([id, l, sub]) => `<button class="chip" style="justify-content:flex-start;text-align:left" data-act="qpWhat" data-w="${id}" aria-pressed="${v.what === id}"><span><strong>${l}</strong><br><span class="small">${sub}</span></span></button>`).join('')}</section>
    ${courses.length > 1 ? `<section class="card stack"><p class="label">Which courses?</p><div class="chips"><button class="chip" data-act="qpCourse" data-c="" aria-pressed="${!v.courses.length}">All</button>${courses.map((c) => `<button class="chip" data-act="qpCourse" data-c="${escQ(c.id)}" aria-pressed="${v.courses.includes(c.id)}">${escQ(c.title)}</button>`).join('')}</div></section>` : ''}
    <section class="card stack"><p class="label">Which days? <span class="muted small" style="font-weight:400">(you can leave these empty)</span></p>
      <div class="row" style="flex-wrap:nowrap"><label class="stack" style="flex:1;min-width:0"><span class="small">From</span><input class="input" type="date" id="qpFrom" max="${escQ(cx.today)}" value="${escQ(v.from || '')}"></label>
      <label class="stack" style="flex:1;min-width:0"><span class="small">To</span><input class="input" type="date" id="qpTo" max="${escQ(cx.today)}" value="${escQ(v.to || '')}"></label></div>
      <span class="muted small">The days you took them. Empty prints everything.</span></section>
    <p class="muted" style="margin:0" id="qpCount">${qpCountH(cx, v)}</p>
    <button class="btn main" data-act="qpShow">${icon('print', 22)} Show my printout</button></main>`;
}
const qpChipH = (s) => `<span class="qstage ${qz.QUIZ_STAGES[s - 1].tint}">${s}. ${qz.QUIZ_STAGES[s - 1].n}</span>`;
const QP_L = 'ABCDEFGH';
const qpPrintBar = (more = '') => `<div class="noprint stack"><button class="btn main" data-act="print">${icon('print', 22)} Print or save as PDF</button><p class="small muted" style="margin:0">Your phone’s print screen can also save it as a PDF to keep or send.</p>${more}</div>`;
const qpDays = (v, list) => {
  if (v.from && v.to) return `${mdy(v.from)} to ${mdy(v.to)}`;
  if (v.from) return `From ${mdy(v.from)}`;
  if (v.to) return `Up to ${mdy(v.to)}`;
  const a = list.at(-1)?.data.finished, z = list[0]?.data.finished;
  return !a ? '' : a === z ? mdy(a) : `${mdy(a)} to ${mdy(z)}`;
};
const qpStageCells = (d) => [1, 2, 3, 4].map((st) => { const x = qz.byStage(d.items).find((y) => y.s === st); return `<td class="n">${x ? `${qz.half(x.got)}/${x.of}` : '–'}</td>`; }).join('');
function qpScoresH(list) {
  const rows = list.map((r) => `<tr><td>${escQ(mdy(r.data.finished))}</td><td><strong>${escQ(qz.quizName(r.data))}</strong><div class="small">${escQ(qz.quizKind(r.data))}${qz.isPaper(r.data) ? ' · On paper' : ''}</div></td><td class="n"><strong>${qz.half(r.data.score)} of ${r.data.of}</strong></td>${qpStageCells(r.data)}</tr>`).join('');
  const sum = qz.overTime(list).map((g) => `<tr><td><strong>${escQ(g.name)}</strong><div class="small">${escQ(g.kind)}</div></td><td class="n">${g.times}</td><td class="n">${qz.half(g.first.score)} of ${g.first.of}<div class="small">${escQ(mdy(g.first.finished))}</div></td><td class="n">${g.latest ? `${qz.half(g.latest.score)} of ${g.latest.of}<div class="small">${escQ(mdy(g.latest.finished))}</div>` : '–'}</td></tr>`).join('');
  return `<table class="qptab"><thead><tr><th>Date</th><th>Quiz</th><th class="n">Score</th><th class="n">1. Re&shy;member</th><th class="n">2. Under&shy;stand</th><th class="n">3. Con&shy;nect</th><th class="n">4. Think deeper</th></tr></thead><tbody>${rows}</tbody></table>
    <h4>Each quiz over time</h4>
    <table class="qptab"><thead><tr><th>Quiz</th><th class="n">Times</th><th class="n">First</th><th class="n">Latest</th></tr></thead><tbody>${sum}</tbody></table>`;
}
// One quiz as she took it: its score, each stage, and every question with her answer.
function qpWholeH(r) {
  const d = r.data;
  return `<section class="qpquiz"><div class="qphead"><div><h3>${escQ(qz.quizName(d))}</h3><div>${escQ(qz.quizKind(d))} · ${escQ(mdy(d.finished))}${qz.isPaper(d) ? ' · On paper' : ''}</div></div><div class="qpscore">${qz.half(d.score)} of ${d.of}</div></div>
    <div class="qpstages">${qz.byStage(d.items).map((x) => `<span>${x.s}. ${escQ(qz.QUIZ_STAGES[x.s - 1].n)}: <strong>${qz.half(x.got)} of ${x.of}</strong></span>`).join('')}</div>
    ${d.items.map((it, i) => { const m = qz.isMulti(it), picked = it.picked || []; return `<div class="qpq"><div class="qpqh"><strong>${i + 1}.</strong> ${qpChipH(it.s)} <span class="small">${m ? 'Choose all that apply' : 'Choose one'}</span><span class="qpmark ${it.score === 1 ? 'ok' : it.score ? 'half' : 'no'}">${it.score === 1 ? '✓ Right' : it.score ? '½ Half' : it.picked ? '✗ Not quite' : '✗ Not answered'}</span></div>
      <p class="qpqq">${escQ(it.q)}</p><div class="small qpref">${escQ([it.ref, qz.itemFrom(d, it)].filter(Boolean).join(' · '))}</div>
      <ol class="qpopts">${it.o.map((o, k) => { const ok = it.a.includes(k), on = picked.includes(k); return `<li class="${ok ? 'ok' : ''}${on ? ' on' : ''}"><span class="qpl">${QP_L[k]}</span><span class="qpt">${escQ(o)}</span><span class="qptag">${on ? (ok ? '✓ Your answer' : '✗ Your answer') : ok ? '✓ Right answer' : ''}</span></li>`; }).join('')}</ol>
      <div class="qpwhy"><strong>Why:</strong> ${escQ(it.why)}</div></div>`; }).join('')}</section>`;
}
export function quizPrintoutHtml(cx, v) {
  const list = v.ids ? v.ids.map((id) => cx.quizzes.find((r) => r.id === id)).filter((r) => r?.data.finished) : qz.printList(cx.quizzes, v);
  const titles = v.ids ? [] : qz.printCourses(cx.quizzes).filter((c) => !v.courses.length || v.courses.includes(c.id)).map((c) => c.title);
  const what = v.what === 'whole' ? 'Whole quizzes' : 'Scores only';
  const sub = [what, v.ids ? (list[0] ? qz.quizName(list[0].data) : '') : v.courses.length ? titles.join(', ') : 'All courses', qpDays(v, list)].filter(Boolean).join(' · ');
  const nCourses = new Set(list.flatMap((r) => qz.quizCourses(r.data))).size;
  const stats = v.what === 'whole' ? '' : `<div class="bkstats"><div><strong>${list.length}</strong><span>${list.length === 1 ? 'quiz taken' : 'quizzes taken'}</span></div><div><strong>${nCourses}</strong><span>${nCourses === 1 ? 'course' : 'courses'}</span></div></div>`;
  let body = '';
  if (!list.length) body = '<p class="muted">No quizzes on these days.</p>';
  else if (v.what === 'whole') body = list.map(qpWholeH).join('');
  else {
    // A section per course, then the refresher reviews (they can mix courses).
    const secs = qz.printCourses(cx.quizzes).map((c) => [c.title, list.filter((r) => r.data.kind !== 'review' && r.data.course === c.id)]);
    secs.push(['Refresher reviews', list.filter((r) => r.data.kind === 'review')]);
    body = secs.filter(([, l]) => l.length).map(([t, l]) => `<section class="qpsec"><h3>${escQ(t)}</h3>${qpScoresH(l)}</section>`).join('')
      + (list.some((r) => r.data.items.some((it) => qz.isMulti(it))) ? '<p class="small qpnote">“Choose all” questions count half when some, but not all, of the right answers are picked.</p>' : '');
  }
  return `<main class="screen">
    ${qpPrintBar(v.one ? '' : '<button class="btn2" data-act="qpChange">Change what’s printed</button>')}
    <article class="qprint" data-pdf="My quizzes">
      <header class="qpcover"><h2>My Quizzes</h2><div>${escQ(sub)}</div>${stats}<div class="small">Printed ${escQ(mdy(cx.today))} · From Lifehack</div></header>
      ${body}</article></main>`;
}

// ---------- A quiz on paper (Q3) ----------
// The page after Do it on paper: the quiz and its answer key, each printed by itself.
export function quizPaperHtml(cx, s) {
  const r = cx.quizzes.find((x) => x.id === s.qpp?.id);
  if (!r) return '<main class="screen"><p class="muted">This quiz is gone.</p></main>';
  const d = r.data;
  return `<main class="screen">
    <section class="card stack"><strong>${escQ(qz.quizName(d))} · ${escQ(qz.quizKind(d))}</strong><span class="muted">${d.items.length} questions · printed ${escQ(mdy(d.paper?.printed || cx.today))}</span>
      <button class="btn main" data-act="qzPaperShow" data-w="quiz">${icon('print', 22)} Print the quiz</button>
      <button class="btn2" data-act="qzPaperShow" data-w="key">${icon('print', 20)} Print the answer key</button>
      <span class="muted small">Print each one by itself, so they’re two separate pages or PDFs.</span></section>
    <p class="muted small">When you’ve done it, you can enter your answers for a score from Quizzes, under Pick up where you left off. You don’t have to.</p>
    <button class="btn2" data-act="qzPaperDone">Done</button></main>`;
}
// The blank quiz, or its answer key.
export function quizPaperOutHtml(cx, s) {
  const r = cx.quizzes.find((x) => x.id === s.qpp?.id);
  if (!r) return '<main class="screen"><p class="muted">This quiz is gone.</p></main>';
  const d = r.data, printed = mdy(d.paper?.printed || cx.today), name = qz.quizName(d), kind = qz.quizKind(d), n = d.items.length;
  if (s.qpp.show === 'key') {
    return `<main class="screen">${qpPrintBar()}
    <article class="qprint" data-pdf="${escQ(`${name} answer key`)}">
      <header class="qpcover key"><h2>Answer key</h2><div><strong>${escQ(name)} · ${escQ(kind)}</strong></div><div>For the quiz printed ${escQ(printed)} · ${n} questions</div>
        <div class="small">Count 1 for each right answer. A “choose all” with some right and none wrong counts ½.</div></header>
      ${d.items.map((it, i) => `<div class="qpk"><div class="qpkn">${i + 1}.</div><div><div class="qpka"><strong>${qz.quizLetters(it.a)}</strong> ${qz.isMulti(it) ? `<span class="small">(choose all: ${it.a.length} right)</span>` : ''}</div>
        <div>${it.a.map((k) => escQ(it.o[k])).join('<br>')}</div><div class="qpwhy small"><strong>Why:</strong> ${escQ(it.why)} <span class="qpref">(${escQ([it.ref, qz.itemFrom(d, it)].filter(Boolean).join(' · '))})</span></div></div></div>`).join('')}</article></main>`;
  }
  return `<main class="screen">${qpPrintBar()}
    <article class="qprint" data-pdf="${escQ(`${name} quiz`)}">
      <header class="qpcover"><h2>${escQ(name)}</h2><div>${escQ(kind)} · ${n} questions · printed ${escQ(printed)}</div>
        <div class="qpline"><span>Day I did it:</span><i></i><span>Score:</span><i class="short"></i><span>of ${n}</span></div>
        <div class="qphow"><span><span class="qpbox ci"></span> <strong>Choose one:</strong> fill in one circle.</span><span><span class="qpbox sq"></span> <strong>Choose all that apply:</strong> tick every right box.</span></div></header>
      ${d.items.map((it, i) => { const m = qz.isMulti(it); return `<div class="qpq"><div class="qpqh"><strong>${i + 1}.</strong> ${qpChipH(it.s)} <span class="small"><strong>${m ? 'Choose all that apply' : 'Choose one'}</strong></span></div>
        <p class="qpqq">${escQ(it.q)}</p><div class="small qpref">${escQ([it.ref, qz.itemFrom(d, it)].filter(Boolean).join(' · '))}</div>
        <ol class="qpopts blank">${it.o.map((o, k) => `<li><span class="qpbox ${m ? 'sq' : 'ci'}"></span><span class="qpl">${QP_L[k]}</span><span class="qpt">${escQ(o)}</span></li>`).join('')}</ol></div>`; }).join('')}
      <p class="small qpnote">The answers are on a separate printout, the answer key.</p></article></main>`;
}
export const quizPaperOutTitle = (s) => (s.qpp?.show === 'key' ? 'Answer key' : 'The quiz');
// Enter my answers: the day she did it, then each question's letters to tap. Saved as she taps.
const qeShort = (q) => (q.length > 70 ? `${q.slice(0, 68).replace(/\s+\S*$/, '')}…` : q);
export function quizEnterHtml(cx, s) {
  const r = cx.quizzes.find((x) => x.id === s.qze?.id);
  if (!r) return '<main class="screen"><p class="muted">This quiz is gone.</p></main>';
  const d = r.data, entered = d.items.filter((it) => it.picked).length;
  return `<main class="screen">
    <section class="card stack"><strong>${escQ(qz.quizName(d))} · ${escQ(qz.quizKind(d))}</strong><span class="muted">On paper · printed ${escQ(mdy(d.paper?.printed || cx.today))}</span>
      <label class="stack"><span class="label">When did you do it?</span><input class="input" type="date" id="qzeDay" max="${escQ(cx.today)}" value="${escQ(s.qze.day || cx.today)}"></label></section>
    <section class="card stack"><p class="label">Your answers</p>
      ${d.items.map((it, i) => { const m = qz.isMulti(it), p = it.picked || []; return `<div class="qerow"><div><strong>${i + 1}.</strong> ${escQ(qeShort(it.q))} <span class="muted small">${m ? 'Choose all that apply' : 'Choose one'}</span></div>
        <div class="qelets">${it.o.map((_, k) => `<button class="chip" data-act="qzeLetter" data-i="${i}" data-k="${k}" aria-pressed="${p.includes(k)}">${QP_L[k]}</button>`).join('')}</div></div>`; }).join('')}
      <span class="muted small">${entered} of ${d.items.length} entered. Any you leave count 0.</span>
      <button class="btn main" data-act="qzeDone"${entered ? '' : ' disabled'}>See my score</button></section>
    <p class="muted small">Each answer is saved as you tap. You can stop and come back.</p></main>`;
}

// ---------- Taps ----------
export const quizTapNames = ['qzStart', 'qzGo', 'qzDrop', 'qzPick', 'qzCheck', 'qzNext', 'qzAgain', 'qzDone', 'qzOpen', 'qzRemove', 'qzReadyAll', 'qzOfferNo', 'qzCourse', 'qzReview', 'qzrOpen', 'qzrAll', 'qzrPick', 'qzrSize', 'qzrStart',
  'qzPaper', 'qzrPaper', 'qzPaperOpen', 'qzPaperShow', 'qzPaperDone', 'qzEnter', 'qzeLetter', 'qzeDone', 'qzPrint', 'qpWhat', 'qpCourse', 'qpShow', 'qpChange', 'qzPrintOne'];
export const quizEditTaps = ['qzStart', 'qzGo', 'qzDrop', 'qzPick', 'qzCheck', 'qzAgain', 'qzRemove', 'qzCourse', 'qzReview', 'qzrStart', 'qzPaper', 'qzrPaper', 'qzEnter', 'qzeLetter', 'qzeDone'];
const quizPages = ['studyQuiz', 'studyQuizPast', 'studyQuizPick', 'studyQuizPrint', 'studyQuizPrintout', 'studyQuizPaper', 'studyQuizPaperOut', 'studyQuizEnter'];
const backOf = (s) => (s.screen === 'studyQuizPaper' || s.screen === 'studyQuizPaperOut' ? s.qpp?.back || 'studyQuizzes'
  : s.screen === 'studyQuizEnter' ? s.qze?.back || 'studyQuizzes'
    : quizPages.includes(s.screen) ? s.qz?.back || s.qzp?.back || 'studyQuizzes' : s.screen);
const recOf = (io, id) => io.quizzes().find((x) => x.id === id);

const NEED_SIGNAL = 'The questions need a signal the first time. Try again when you have one.';
// A new quiz: taken on the phone, or on paper (Q3): kept as On paper with the day it was printed,
// then the page with Print the quiz and Print the answer key.
async function begin(io, data, back, paper = false) {
  const s = io.st;
  const id = await io.save('quiz', null, paper ? qz.newPaper(data, io.today()) : data);
  s.qOffer = null;
  if (paper) { s.qpp = { id, back, show: 'quiz' }; io.go('studyQuizPaper'); }
  else { s.qz = { id, back, at: 0, pick: [] }; io.go('studyQuiz'); }
  globalThis.window?.scrollTo?.(0, 0);
}
async function start(io, course, n, back, paper = false) {
  let bank;
  try { bank = await bankOf(io, course); } catch { io.toast(NEED_SIGNAL); return; }
  if (!bank?.classes?.[n]) return;
  await begin(io, qz.newCheck(bank, n, io.quizzes()), back, paper);
}
async function startCourse(io, course, i, back, paper = false) {
  const c = QUIZ_INDEX.find((x) => x.id === course);
  let bank;
  try { bank = await bankOf(io, course); } catch { io.toast(NEED_SIGNAL); return; }
  if (!bank || !c || i >= qz.partsOf(c.total).length) return;
  await begin(io, qz.newCourseQuiz(bank, c.total, i, io.quizzes()), back, paper);
}
// picked: [{ course, n }].
async function startReview(io, picked, size, back, paper = false) {
  const banks = {};
  try { for (const id of new Set(picked.map((p) => p.course))) banks[id] = await bankOf(io, id); } catch { io.toast(NEED_SIGNAL); return; }
  const data = qz.newReview(banks, picked, size, io.quizzes());
  if (!data.items.length) return;
  await begin(io, data, back, paper);
}
// Every question answered: the quiz is finished, with its score and day.
async function finish(io, r) {
  if (r.data.finished) return;
  const items = r.data.items;
  await io.save('quiz', r.id, { ...r.data, finished: io.today(), score: qz.total(items), of: items.length });
}
async function answer(io, picked) {
  const s = io.st, r = recOf(io, s.qz?.id); if (!r) return;
  const it = r.data.items[s.qz.at]; if (!it || it.picked) return;
  const items = r.data.items.map((x, i) => (i === s.qz.at ? { ...x, picked, score: qz.scoreOf(x, picked) } : x));
  await io.save('quiz', r.id, { ...r.data, items });
  s.qz.pick = []; io.render();
}

// One tap. Returns true when it was one of these.
export async function quizAct(act, d, io) {
  const s = io.st;
  switch (act) {
    case 'qzStart': await start(io, d.c, Number(d.n), backOf(s)); return true;
    case 'qzOfferNo': s.qOffer = null; io.render(); return true;
    case 'qzGo': {
      const r = recOf(io, d.id); if (!r) return true;
      const at = qz.nextIndex(r.data.items);
      if (at >= r.data.items.length) await finish(io, r); // she answered them all but stopped before her score
      s.qz = { id: r.id, back: backOf(s), at, pick: [] }; io.go('studyQuiz'); return true;
    }
    case 'qzDrop': {
      const r = recOf(io, d.id); if (!r) return true;
      await io.remove('quiz', r.id); io.render();
      io.undo(`Threw away ${qz.quizName(r.data)}.`, async () => { await io.save('quiz', r.id, r.data); io.render(); });
      return true;
    }
    case 'qzPick': {
      const r = recOf(io, s.qz?.id), it = r?.data.items[s.qz.at]; if (!it || it.picked) return true;
      const k = Number(d.k);
      if (!qz.isMulti(it)) { await answer(io, [k]); return true; }
      const p = s.qz.pick || [];
      s.qz.pick = p.includes(k) ? p.filter((x) => x !== k) : [...p, k]; io.render(); return true;
    }
    case 'qzCheck': if (s.qz?.pick?.length) await answer(io, [...s.qz.pick].sort((a, b) => a - b)); return true;
    case 'qzNext': {
      const r = recOf(io, s.qz?.id); if (!r) return true;
      s.qz.at += 1; s.qz.pick = [];
      if (s.qz.at >= r.data.items.length) await finish(io, r);
      io.render(); globalThis.window?.scrollTo?.(0, 0); return true;
    }
    case 'qzAgain': {
      const r = recOf(io, d.id); if (!r) return true;
      const back = s.screen === 'studyQuiz' ? s.qz?.back || 'studyQuizzes' : s.screen === 'studyQuizPast' ? s.qzp?.back || 'studyQuizzes' : s.screen, x = r.data;
      // New questions from the same classes.
      if (x.kind === 'course') await startCourse(io, x.course, x.part?.i || 0, back);
      else if (x.kind === 'review') await startReview(io, (x.covers || []).flatMap((c) => c.classes.map((n) => ({ course: c.course, n }))), x.size || x.items.length, back);
      else await start(io, x.course, x.classes[0], back);
      return true;
    }
    case 'qzCourse': await startCourse(io, d.c, Number(d.p), backOf(s)); return true;
    case 'qzReview': {
      const groups = pickGroups(quizCx(io));
      s.qzr = { on: [], open: groups.length === 1 ? [groups[0].course] : [], q: '', size: 20 };
      io.go('studyQuizPick'); globalThis.window?.scrollTo?.(0, 0); return true;
    }
    case 'qzrOpen': { const v = s.qzr; if (!v) return true; v.open = v.open.includes(d.c) ? v.open.filter((x) => x !== d.c) : [...v.open, d.c]; io.render(); return true; }
    case 'qzrAll': {
      const v = s.qzr, g = v && pickGroups(quizCx(io)).find((x) => x.course === d.c); if (!g) return true;
      const keys = g.classes.map((k) => pickKey(k.course, k.n)), all = keys.every((k) => v.on.includes(k));
      v.on = all ? v.on.filter((k) => !keys.includes(k)) : [...v.on, ...keys.filter((k) => !v.on.includes(k))];
      io.render(); return true;
    }
    case 'qzrPick': { const v = s.qzr; if (!v) return true; const k = pickKey(d.c, d.n); v.on = v.on.includes(k) ? v.on.filter((x) => x !== k) : [...v.on, k]; io.render(); return true; }
    case 'qzrSize': if (s.qzr) { s.qzr.size = Number(d.n); io.render(); } return true;
    case 'qzrStart': case 'qzrPaper': {
      const v = s.qzr; if (!v?.on.length) return true;
      const picked = pickGroups(quizCx(io)).flatMap((g) => g.classes).filter((k) => v.on.includes(pickKey(k.course, k.n))).map((k) => ({ course: k.course, n: k.n }));
      if (!picked.length) return true;
      await startReview(io, picked, v.size, 'studyQuizzes', act === 'qzrPaper');
      if (s.screen === 'studyQuiz' || s.screen === 'studyQuizPaper') s.qzr = null;
      return true;
    }
    // ---- On paper (Q3) ----
    case 'qzPaper':
      if (d.p != null) await startCourse(io, d.c, Number(d.p), backOf(s), true);
      else await start(io, d.c, Number(d.n), backOf(s), true);
      return true;
    case 'qzPaperOpen': { if (!recOf(io, d.id)) return true; s.qpp = { id: d.id, back: backOf(s), show: 'quiz' }; io.go('studyQuizPaper'); globalThis.window?.scrollTo?.(0, 0); return true; }
    case 'qzPaperShow': if (s.qpp) { s.qpp.show = d.w === 'key' ? 'key' : 'quiz'; io.go('studyQuizPaperOut'); globalThis.window?.scrollTo?.(0, 0); } return true;
    case 'qzPaperDone': { const back = s.qpp?.back || 'studyQuizzes'; s.qpp = null; io.go(back); return true; }
    case 'qzEnter': { if (!recOf(io, d.id)) return true; s.qze = { id: d.id, back: backOf(s), day: io.today() }; io.go('studyQuizEnter'); globalThis.window?.scrollTo?.(0, 0); return true; }
    case 'qzeLetter': {
      const r = recOf(io, s.qze?.id), i = Number(d.i), k = Number(d.k), it = r?.data.items[i]; if (!it || r.data.finished) return true;
      const p = it.picked || [];
      const picked = qz.isMulti(it) ? (p.includes(k) ? p.filter((x) => x !== k) : [...p, k].sort((a, b) => a - b)) : p.includes(k) ? [] : [k];
      await io.save('quiz', r.id, qz.enterPick(r.data, i, picked)); io.render(); return true;
    }
    case 'qzeDone': {
      const r = recOf(io, s.qze?.id); if (!r || !r.data.items.some((it) => it.picked)) return true;
      const day = s.qze.day && s.qze.day <= io.today() ? s.qze.day : io.today();
      if (!r.data.finished) await io.save('quiz', r.id, qz.enterDone(r.data, day));
      s.qz = { id: r.id, back: s.qze.back, at: r.data.items.length, pick: [] }; s.qze = null;
      io.go('studyQuiz'); globalThis.window?.scrollTo?.(0, 0); return true;
    }
    // ---- Print my quizzes (Q3) ----
    case 'qzPrint': {
      const v = s.qpr && !s.qpr.one ? s.qpr : { what: 'scores', courses: [], from: '', to: '' };
      s.qpr = v; io.go('studyQuizPrint'); globalThis.window?.scrollTo?.(0, 0); return true;
    }
    case 'qpWhat': if (s.qpr) { s.qpr.what = d.w === 'whole' ? 'whole' : 'scores'; io.render(); } return true;
    case 'qpCourse': {
      const v = s.qpr; if (!v) return true;
      v.courses = !d.c ? [] : v.courses.includes(d.c) ? v.courses.filter((x) => x !== d.c) : [...v.courses, d.c];
      io.render(); return true;
    }
    case 'qpShow': if (s.qpr) { io.go('studyQuizPrintout'); globalThis.window?.scrollTo?.(0, 0); } return true;
    case 'qpChange': io.go('studyQuizPrint'); return true;
    case 'qzPrintOne': s.qpr = { what: 'whole', courses: [], from: '', to: '', ids: [d.id], one: true }; io.go('studyQuizPrintout'); globalThis.window?.scrollTo?.(0, 0); return true;
    case 'qzDone': { const back = s.qz?.back || 'studyQuizzes'; s.qz = null; io.go(back); return true; }
    case 'qzOpen': s.qzp = { id: d.id, back: s.screen === 'studyQuizPast' ? s.qzp?.back : s.screen }; io.go('studyQuizPast'); globalThis.window?.scrollTo?.(0, 0); return true;
    case 'qzRemove': {
      const r = recOf(io, d.id); if (!r) return true;
      await io.remove('quiz', r.id); const back = s.qzp?.back || 'studyQuizzes'; s.qzp = null; io.go(back);
      io.undo(`Removed ${qz.quizName(r.data)}, ${mdy(r.data.finished)}.`, async () => { await io.save('quiz', r.id, r.data); io.render(); });
      return true;
    }
    case 'qzReadyAll': (s.qzv ||= {}).readyAll = true; io.render(); return true;
  }
  return false;
}
// Typing in My quizzes' or Pick classes' search: redraws the rows only, so the box keeps its place.
export function quizInput(e, io) {
  const t = e.target;
  if ((t.id === 'qpFrom' || t.id === 'qpTo') && io.st.qpr) {
    io.st.qpr[t.id === 'qpFrom' ? 'from' : 'to'] = t.value;
    const box = globalThis.document?.getElementById('qpCount'); if (box) box.textContent = qpCountH(quizCx(io), io.st.qpr);
    return true;
  }
  if (t.id === 'qzeDay' && io.st.qze) { io.st.qze.day = t.value; return true; }
  if (e.target.id === 'qzrSearch') {
    const v = io.st.qzr; if (!v) return true;
    v.q = e.target.value;
    const box = globalThis.document?.getElementById('qzrList'); if (box) box.innerHTML = pickStripsHtml(quizCx(io), v);
    return true;
  }
  if (e.target.id !== 'qzSearch') return false;
  const v = (io.st.qzv ||= {}); v.q = e.target.value;
  const q = v.q.trim().toLowerCase(), list = qz.finishedQuizzes(io.quizzes()).filter((r) => !q || qz.quizName(r.data).toLowerCase().includes(q));
  const box = globalThis.document?.getElementById('qzFound'); if (box) box.innerHTML = quizRowsHtml(list);
  return true;
}
// What the quiz pages read.
export const quizCx = (io) => ({ entries: io.entries(), quizzes: io.quizzes(), today: io.today(), canEdit: io.canEdit(), dayLabel: io.dayLabel });
