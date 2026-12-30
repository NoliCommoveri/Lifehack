// Bible study (Phase 6, deeper in Phase 11): the page, sermons, FI classes and her own study,
// speakers and congregations. The screens and taps are shared with the prototype
// (screens/studyview.js); this file keeps her records on the phone.
//
// Tables: 'bible' (Phase 6, one per book: shown as Earlier study, never copied), 'study' (one per
// entry), 'speakers' and 'congs' (hers, and her changes to COGWA's list by the same id), and
// 'quiz' (one per knowledge check she starts; Bible study part 2, session Q1), and 'studyReview'
// (one per time she reviewed an entry; session L2).
import * as store from '../core/store.js';
import * as bible from '../core/bible.js';
import * as sd from '../core/study.js';
import { canEdit, dayLabel, offerUndo, render, set, st, toast, today, withMenu } from './ui.js';
import { bibleBarHtml as barHtml, bibleHtml as pageHtml, booksHtml, studyListHtml, planHtml, batchHtml, fiListHtml, fiCourseHtml, studyHistoryHtml, studyHistoryTitle, progressHtml, printChoiceHtml, bookletHtml, pickHtml, congFormHtml, speakerFormHtml, speakersHtml, studyAct, studyCx, studyFormHtml, studyInput, studyTapNames, studyEditTaps } from './studyview.js';
import { quizzesHtml, quizHtml, quizPastHtml, quizPickHtml, quizTitle, quizAct, quizCx, quizInput, quizTapNames, quizEditTaps, quizPrintHtml, quizPrintoutHtml, quizPaperHtml, quizPaperOutHtml, quizPaperOutTitle, quizEnterHtml } from './quizview.js';

export async function loadStudy() {
  st.bibleMarks = {};
  for (const r of await store.all('bible')) st.bibleMarks[r.data.book] = r.data;
  st.study = await sd.fixTitles(await store.all('study'), 'study', store.put, canEdit());
  st.mySpeakers = Object.fromEntries((await store.all('speakers')).map((r) => [r.id, r.data]));
  st.myCongs = Object.fromEntries((await store.all('congs')).map((r) => [r.id, r.data]));
  st.quizzes = await store.all('quiz');
  st.reviews = await store.all('studyReview');
}

// What the shared screens read and change.
export const studyIo = {
  get st() { return st; }, // read when used: ui.js may still be loading when this file is
  entries: () => st.study || [],
  marks: () => st.bibleMarks || {},
  mySpeakers: () => st.mySpeakers || {},
  myCongs: () => st.myCongs || {},
  quizzes: () => st.quizzes || [],
  reviews: () => st.reviews || [],
  started: (x, id = x?.id) => store.startFrom(x, id), // a form opened on a record: its save starts from this version
  async save(table, id, data, from) {
    id = await store.put(table, data, id ? { id, from } : {});
    if (table === 'study') { const list = (st.study ||= []), e = list.find((x) => x.id === id); if (e) e.data = data; else list.push({ id, data }); }
    if (table === 'speakers') (st.mySpeakers ||= {})[id] = data;
    if (table === 'congs') (st.myCongs ||= {})[id] = data;
    if (table === 'quiz') { const list = (st.quizzes ||= []), e = list.find((x) => x.id === id); if (e) e.data = data; else list.push({ id, data }); }
    if (table === 'studyReview') { const list = (st.reviews ||= []), e = list.find((x) => x.id === id); if (e) e.data = data; else list.push({ id, data }); }
    return id;
  },
  async remove(table, id) {
    await store.remove(id);
    if (table === 'study') st.study = (st.study || []).filter((x) => x.id !== id);
    if (table === 'speakers') delete st.mySpeakers?.[id];
    if (table === 'congs') delete st.myCongs?.[id];
    if (table === 'quiz') st.quizzes = (st.quizzes || []).filter((x) => x.id !== id);
    if (table === 'studyReview') st.reviews = (st.reviews || []).filter((x) => x.id !== id);
  },
  async saveMark(book, data) { await store.put('bible', data, { id: bible.bookId(book) }); st.bibleMarks[book] = data; },
  go: (screen) => set({ screen, msg: '' }),
  render: () => render(),
  toast: (t) => toast(t),
  undo: (t, fn) => offerUndo(t, fn),
  today: () => today(),
  dayLabel: (iso) => dayLabel(iso),
  canEdit: () => canEdit(),
  // COGWA's ministers and FI's classes: fetched the first time a page needs them.
  // A course's knowledge-check questions: fetched the first time a quiz on it opens.
  load: (name, id) => (name === 'quiz' ? import(`../quiz/${id}.js`).then((m) => Object.values(m)[0]) : name === 'fi' ? import('../core/fi.js') : import('../core/cogwa.js')),
};

// Today's bar.
export const bibleBarHtml = () => barHtml(studyCx(studyIo));
// Typing in a Bible study box (app.js's input listener). True if it was one.
export const studyTyped = (e) => studyInput(e, studyIo) || quizInput(e, studyIo);

const draw = (title, inner, back) => withMenu(title, 'book', inner, back);
export const section = {
  load: loadStudy,
  screens: {
    bible: { tab: 'more', draw: () => draw('Bible study', pageHtml(st.sv ||= { testament: 'ot', book: null, ask: null }, studyCx(studyIo)), 'more') },
    bibleBooks: { tab: 'more', draw: () => draw('Books', booksHtml({ ...(st.sv ||= {}), book: null }, studyCx(studyIo)), 'bible') },
    bibleBook: { tab: 'more', draw: () => draw(st.sv?.book || 'Books', booksHtml(st.sv ||= {}, studyCx(studyIo)), st.sv?.bookBack || 'bibleBooks') },
    studyList: { tab: 'more', draw: () => draw('My study', studyListHtml({ ...(st.sv ||= {}), kind: null }, studyCx(studyIo)), 'bible') },
    studySermons: { tab: 'more', draw: () => draw('Sermons', studyListHtml({ ...(st.sv ||= {}), kind: 'sermon' }, studyCx(studyIo)), 'bible') },
    studyClasses: { tab: 'more', draw: () => draw('FI classes', studyListHtml({ ...(st.sv ||= {}), kind: 'fi' }, studyCx(studyIo)), 'bible') },
    studyPlan: { tab: 'more', draw: () => draw('My plan', planHtml(st.sv ||= {}, studyCx(studyIo)), 'bible') },
    studyBatch: { tab: 'more', draw: () => draw('Add several', batchHtml(st.batch, studyCx(studyIo)), st.batch?.back || 'bible') },
    studyFi: { tab: 'more', draw: () => draw('FI’s classes', fiListHtml(st.fiv ||= {}, studyCx(studyIo)), { form: 'studyEdit', plan: 'studyPlan' }[st.fiv?.from] || 'studyClasses') },
    studyFiCourse: { tab: 'more', draw: () => draw('FI course', fiCourseHtml(st.fiv ||= {}, studyCx(studyIo)), st.fiv?.back || 'studyFi') },
    // This class or This sermon: every date (L3).
    studyHistory: { tab: 'more', draw: () => draw(studyHistoryTitle(st.hv, studyCx(studyIo)), studyHistoryHtml(st.hv, studyCx(studyIo)), st.hv?.back || 'bible') },
    bibleProgress: { tab: 'more', draw: () => draw('Progress', progressHtml(studyCx(studyIo), studyIo.st.sv || {}), 'bible') },
    studyPrint: { tab: 'more', draw: () => draw('Print my study', printChoiceHtml(st.prv ||= {}, studyCx(studyIo)), 'bible') },
    studyBooklet: { tab: 'more', draw: () => draw('My Bible Study', bookletHtml(st.prv ||= {}, studyCx(studyIo)), 'studyPrint') },
    studyEdit: { tab: 'more', draw: () => (st.sForm ? draw(st.sForm.id ? 'Change' : st.sForm.status === 'planned' ? 'Plan a sermon or class' : st.sForm.kind === 'own' ? 'Independent study' : 'FI class or sermon', studyFormHtml(st.sForm, studyCx(studyIo), st.sMsg), st.sForm.back || 'bible') : draw('Bible study', pageHtml(st.sv ||= {}, studyCx(studyIo)), 'more')) },
    studyPick: { tab: 'more', draw: () => (st.sForm ? draw('Books and chapters', pickHtml(st.sForm), 'studyEdit') : draw('Bible study', pageHtml(st.sv ||= {}, studyCx(studyIo)), 'more')) },
    studySpeaker: { tab: 'more', draw: () => (st.sSpk ? draw(st.sSpk.id ? 'Speaker' : 'Add a speaker', speakerFormHtml(st.sSpk, studyCx(studyIo), st.sMsg), st.sSpk.back || 'studySpeakers') : draw('Speakers', speakersHtml(st.spv ||= {}, studyCx(studyIo)), 'bible')) },
    studyCong: { tab: 'more', draw: () => (st.sCong ? draw(st.sCong.id ? 'Congregation' : 'Add a congregation', congFormHtml(st.sCong, studyCx(studyIo), st.sMsg), st.sCong.back || 'studySpeakers') : draw('Speakers', speakersHtml(st.spv ||= {}, studyCx(studyIo)), 'bible')) },
    studySpeakers: { tab: 'more', draw: () => draw('Speakers', speakersHtml(st.spv ||= {}, studyCx(studyIo)), 'bible') },
    // Knowledge checks (Q1), course quizzes and refresher reviews (Q2).
    studyQuizzes: { tab: 'more', draw: () => draw('Quizzes', quizzesHtml(quizCx(studyIo), st.qzv ||= {}), 'bible') },
    studyQuiz: { tab: 'more', draw: () => draw(quizTitle(st.quizzes || [], st.qz?.id), quizHtml(quizCx(studyIo), st), st.qz?.back || 'studyQuizzes') },
    studyQuizPast: { tab: 'more', draw: () => draw(quizTitle(st.quizzes || [], st.qzp?.id), quizPastHtml(quizCx(studyIo), st), st.qzp?.back || 'studyQuizzes') },
    // Pick classes for a refresher review (Q2).
    studyQuizPick: { tab: 'more', draw: () => (st.qzr ? draw('Pick classes', quizPickHtml(quizCx(studyIo), st.qzr), 'studyQuizzes') : draw('Quizzes', quizzesHtml(quizCx(studyIo), st.qzv ||= {}), 'bible')) },
    // Print my quizzes, a quiz on paper and its answer key, and Enter my answers (Q3).
    studyQuizPrint: { tab: 'more', draw: () => draw('Print my quizzes', quizPrintHtml(quizCx(studyIo), st.qpr ||= { what: 'scores', courses: [], from: '', to: '' }), 'studyQuizzes') },
    studyQuizPrintout: { tab: 'more', draw: () => draw('My Quizzes', quizPrintoutHtml(quizCx(studyIo), st.qpr ||= { what: 'scores', courses: [], from: '', to: '' }), st.qpr.one ? 'studyQuizPast' : 'studyQuizPrint') },
    studyQuizPaper: { tab: 'more', draw: () => draw('On paper', quizPaperHtml(quizCx(studyIo), st), st.qpp?.back || 'studyQuizzes') },
    studyQuizPaperOut: { tab: 'more', draw: () => draw(quizPaperOutTitle(st), quizPaperOutHtml(quizCx(studyIo), st), 'studyQuizPaper') },
    studyQuizEnter: { tab: 'more', draw: () => draw('Enter my answers', quizEnterHtml(quizCx(studyIo), st), st.qze?.back || 'studyQuizzes') },
  },
  // Every tap goes to the shared handler.
  taps: { ...Object.fromEntries(studyTapNames.map((name) => [name, (b) => studyAct(name, b.dataset, studyIo)])), ...Object.fromEntries(quizTapNames.map((name) => [name, (b) => quizAct(name, b.dataset, studyIo)])) },
  edits: [...studyEditTaps, ...quizEditTaps],
};
