// Knowledge checks (Bible study part 2, session Q1; docs/LEARNING-PLAN.md sections 2 and 3),
// shared word for word by the app and the prototype, like studyview.js: the Quizzes page,
// taking a quiz and its results, and a quiz from her history.
//
// io is Bible study's (studyview.js) plus:
//   io.quizzes()            her 'quiz' records [{ id, data }]
//   io.load('quiz', id)     that course's questions (the app fetches js/quiz/<id>.js the first time)
// State: io.st.qz { id, back, at, pick } while taking one; io.st.qzp { id, back } a past one;
// io.st.qzv the Quizzes page; io.st.qOffer the offer after saving a class as watched.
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
export const quizIndex = () => QUIZ_INDEX;
export const quizClass = (d) => qz.quizClassOf(d, QUIZ_INDEX);

// The offer after saving a class as watched shows once, on the page she went back to, for 10
// minutes at most. Going to any other page drops it, so it never comes back as a reminder.
export function liveOffer(st) {
  const o = st.qOffer;
  if (o && (o.screen !== st.screen || Date.now() - o.at > 600000)) st.qOffer = null;
  return st.qOffer;
}
export function quizOfferHtml(st, canEdit) {
  const o = canEdit && liveOffer(st);
  if (!o) return '';
  return `<section class="card note stack" style="margin:0"><strong>Watched ${escQ(o.title)}, class ${o.n}. Would you like a knowledge check?</strong><span>10 questions.</span>
    <div class="row"><button class="btn2" data-act="qzStart" data-c="${escQ(o.course)}" data-n="${o.n}">Start it</button><button class="btn2" data-act="qzOfferNo">Not now</button></div></section>`;
}
// After a save: offered when a class with questions has just become watched.
export function offerAfterSave(st, before, data, back) {
  const k = quizClass(data);
  if (k && data.status === 'done' && before?.status !== 'done') st.qOffer = { ...k, screen: back, at: Date.now() };
}

// A class's knowledge check line and button (its row on the course page, and its form).
export function classCheckHtml(quizzes, k, canEdit) {
  if (!k) return '';
  const rec = qz.classRecord(quizzes, k.course, k.n), going = qz.classQuizzes(quizzes, k.course, k.n).find((r) => !r.data.finished);
  const line = rec ? `Knowledge check: ${qz.half(rec.last.data.score)} of ${rec.last.data.of} on ${mdy(rec.last.data.finished)}${rec.count > 1 ? ` · ${rec.count} times` : ''}` : '';
  const btn = !canEdit ? '' : going ? `<button class="btn2" data-act="qzGo" data-id="${escQ(going.id)}">${icon('help', 20)} Keep going (${qz.nextIndex(going.data.items)} of ${going.data.items.length} answered)</button>`
    : `<button class="btn2" data-act="qzStart" data-c="${escQ(k.course)}" data-n="${k.n}">${icon('help', 20)} Knowledge check</button>`;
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
    <p class="muted small" style="margin:0">${escQ(qz.quizName(d))} · Knowledge check · ${at + 1} of ${items.length}</p>
    ${trackH(it.s)}
    <section class="card stack">
      <div>${tagH(it.s)} <span class="muted small">${m ? 'Choose all that apply' : 'Choose one'}</span></div>
      <p class="qq">${escQ(it.q)}</p><p class="muted small" style="margin:0">${escQ(it.ref)}</p>
      <div class="stack">${opts}</div>
      ${!shown && m ? `<button class="btn main" data-act="qzCheck"${pick.length ? '' : ' disabled'}>Check my answer</button>` : ''}
      ${shown ? `<div class="qfb ${it.score === 1 ? 'ok' : 'no'}"><strong>${escQ(headH(it))}</strong><div>${escQ(it.why)}</div></div>
      <button class="btn main" data-act="qzNext">${at === items.length - 1 ? 'See how I did' : 'Next question'}</button>` : ''}
    </section>
    <p class="muted small">Each answer is saved as you go. You can stop and pick up where you left off.</p></main>`;
}
function resultsHtml(r, cx) {
  const d = r.data, miss = d.items.filter((it) => it.score < 1), sc = d.score;
  const say = sc >= d.of * 0.8 ? 'Well done. You know this class well.' : sc >= d.of * 0.5 ? 'Good work. A few to look at again.' : 'Worth watching this class again.';
  return `<main class="screen">
    <section class="card stack"><span class="muted">${escQ(qz.quizName(d))} · Knowledge check · ${escQ(mdy(d.finished))}</span>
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
  const q = (v.q || '').trim().toLowerCase(), found = q ? done.filter((r) => qz.quizName(r.data).toLowerCase().includes(q)) : done;
  const readyShown = v.readyAll ? ready : ready.slice(0, 3);
  const empty = !going.length && !ready.length && !done.length;
  return `<main class="screen">
    ${going.length ? `<section class="card"><p class="label">Pick up where you left off</p>${going.map((r) => `<div class="stack" style="padding:0.5rem 0"><strong>${escQ(qz.quizName(r.data))} · Knowledge check</strong><span class="muted small">${qz.nextIndex(r.data.items)} of ${r.data.items.length} answered</span>
      ${cx.canEdit ? `<div class="row"><button class="btn2" data-act="qzGo" data-id="${escQ(r.id)}">Keep going</button><button class="btn2" data-act="qzDrop" data-id="${escQ(r.id)}">Throw it away</button></div>` : ''}</div>`).join('')}</section>` : ''}
    ${ready.length ? `<section class="card"><p class="label">Ready for you</p>${readyShown.map((k) => `<button class="evrow" data-act="qzStart" data-c="${escQ(k.course)}" data-n="${k.n}"${cx.canEdit ? '' : ' disabled'}><span class="what">${escQ(k.title)}, class ${k.n}<div class="muted small" style="font-weight:400">Knowledge check · 10 questions · watched ${escQ(cx.dayLabel(k.done))}</div></span><span class="chev">${icon('chevron')}</span></button>`).join('')}
      ${ready.length > readyShown.length ? `<button class="btn2" data-act="qzReadyAll">${ready.length - readyShown.length} more</button>` : ''}</section>` : ''}
    ${done.length ? `<section class="card"><p class="label">My quizzes</p>
      ${done.length > 5 ? `<label class="stack"><span class="label">Search</span><input class="input" id="qzSearch" type="search" value="${escQ(v.q || '')}" autocomplete="off" placeholder="A course, like Esther"></label>` : ''}
      <div id="qzFound">${quizRowsHtml(found)}</div></section>` : ''}
    ${empty ? '<section class="card"><p class="muted" style="margin:0">No quizzes yet. When you finish an FI class that has questions, its knowledge check shows here.</p></section>' : ''}
    <p class="muted small">Each FI class can have a 10-question knowledge check. Take it again any time for different questions.</p></main>`;
}
export const quizRowsHtml = (list) => (list.length ? list.map((r) => `<button class="evrow" data-act="qzOpen" data-id="${escQ(r.id)}"><span class="what">${escQ(qz.quizName(r.data))}<div class="muted small" style="font-weight:400">Knowledge check · ${escQ(mdy(r.data.finished))}</div></span><strong>${qz.half(r.data.score)} of ${r.data.of}</strong><span class="chev">${icon('chevron')}</span></button>`).join('')
  : '<p class="muted" style="margin:0">None found.</p>');

// ---------- One quiz from her history ----------
export function quizPastHtml(cx, s) {
  const r = cx.quizzes.find((x) => x.id === s.qzp?.id);
  if (!r) return '<main class="screen"><p class="muted">This quiz is gone.</p></main>';
  const d = r.data;
  return `<main class="screen">
    <section class="card stack"><strong>${escQ(qz.quizName(d))} · Knowledge check</strong><span class="muted">${escQ(mdy(d.finished))}</span>
      <p class="qbig">${qz.half(d.score)} of ${d.of}</p>${barsH(d.items)}</section>
    ${d.items.map((it, i) => `<section class="card stack"><div>${tagH(it.s)} <span class="muted small">${i + 1} of ${d.items.length}</span></div>
      <p class="qq">${escQ(it.q)}</p><p class="muted small" style="margin:0">${escQ(it.ref)}</p><div class="stack">${choicesDoneH(it)}</div>
      <div class="qfb ${it.score === 1 ? 'ok' : 'no'}"><strong>${escQ(headH(it))}</strong><div>${escQ(it.why)}</div></div></section>`).join('')}
    ${cx.canEdit ? `<button class="btn main" data-act="qzAgain" data-id="${escQ(r.id)}">Take it again</button><button class="btn2" data-act="qzRemove" data-id="${escQ(r.id)}">Remove this</button>` : ''}</main>`;
}

// ---------- Taps ----------
export const quizTapNames = ['qzStart', 'qzGo', 'qzDrop', 'qzPick', 'qzCheck', 'qzNext', 'qzAgain', 'qzDone', 'qzOpen', 'qzRemove', 'qzReadyAll', 'qzOfferNo'];
export const quizEditTaps = ['qzStart', 'qzGo', 'qzDrop', 'qzPick', 'qzCheck', 'qzAgain', 'qzRemove'];
const quizPages = ['studyQuiz', 'studyQuizPast'];
const backOf = (s) => (quizPages.includes(s.screen) ? s.qz?.back || s.qzp?.back || 'studyQuizzes' : s.screen);
const recOf = (io, id) => io.quizzes().find((x) => x.id === id);

async function start(io, course, n, back) {
  const s = io.st;
  let bank;
  try { bank = await bankOf(io, course); } catch { io.toast('The questions need a signal the first time. Try again when you have one.'); return; }
  if (!bank?.classes?.[n]) return;
  const data = qz.newCheck(bank, n, io.quizzes());
  const id = await io.save('quiz', null, data);
  s.qOffer = null; s.qz = { id, back, at: 0, pick: [] };
  io.go('studyQuiz'); globalThis.window?.scrollTo?.(0, 0);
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
    case 'qzAgain': { const r = recOf(io, d.id); if (!r) return true; await start(io, r.data.course, r.data.classes[0], s.screen === 'studyQuiz' ? s.qz?.back || 'studyQuizzes' : s.screen === 'studyQuizPast' ? s.qzp?.back || 'studyQuizzes' : s.screen); return true; }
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
// Typing in My quizzes' search: redraws the rows only, so the box keeps its place.
export function quizInput(e, io) {
  if (e.target.id !== 'qzSearch') return false;
  const v = (io.st.qzv ||= {}); v.q = e.target.value;
  const q = v.q.trim().toLowerCase(), list = qz.finishedQuizzes(io.quizzes()).filter((r) => !q || qz.quizName(r.data).toLowerCase().includes(q));
  const box = globalThis.document?.getElementById('qzFound'); if (box) box.innerHTML = quizRowsHtml(list);
  return true;
}
// What the quiz pages read.
export const quizCx = (io) => ({ entries: io.entries(), quizzes: io.quizzes(), today: io.today(), canEdit: io.canEdit(), dayLabel: io.dayLabel });
