import { byId } from "../dom.js";
import { LESSONS, findLesson } from "./lessons.js";
import { t, localize, currentLanguage } from "../i18n/language.js";
import { completedLessonIds, recordLesson, recordReview, starText } from "./progress.js";

const QUIZ_LENGTH = 4;
const REVIEW_LENGTH = 6;
const GAP_BETWEEN_CLIPS_MS = 700;
const SIDES = ["a", "b"];

const shuffle = (items) => {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
};

function lessonQuiz(lesson) {
  const sides = shuffle([...SIDES, ...SIDES, ...SIDES]).slice(0, QUIZ_LENGTH);
  if (!sides.includes("a")) sides[0] = "a";
  if (!sides.includes("b")) sides[1] = "b";
  return sides.map((side) => ({ lesson, side }));
}

function reviewQuiz(progress) {
  const lessons = completedLessonIds(progress).map(findLesson).filter(Boolean);
  return Array.from({ length: REVIEW_LENGTH }, () => ({
    lesson: lessons[Math.floor(Math.random() * lessons.length)],
    side: SIDES[Math.floor(Math.random() * 2)],
  }));
}

export function createLessonPlayer({ graph, subtitles, progress, onLayout, onFinish, openLessonList }) {
  const card = byId("lesson-card");
  const focusLabel = byId("lesson-focus");
  const player = { isActive: false };
  let state = null;
  let stopWatching = null;
  let timers = [];

  const language = () => currentLanguage();
  const label = (lesson, side) => localize(lesson[side].label);
  const focusOf = (lesson) => localize(lesson.focus);
  const sentenceFor = (lesson, side) => (lesson[side].sentence ?? lesson.sentence)[language()];
  const later = (callback, milliseconds) => timers.push(setTimeout(callback, milliseconds));

  const clearWork = () => {
    for (const timer of timers) clearTimeout(timer);
    timers = [];
    stopWatching?.();
    stopWatching = null;
  };

  const render = ({ heading, text = "", sentence = "", feedback = "", actions = [] }) => {
    byId("lesson-title").textContent = state.mode === "review" ? t("lesson.reviewTitle") : t("lesson.title", { number: state.lesson.number, title: localize(state.lesson.title) });
    byId("lesson-step").textContent = state.stepLabel;
    byId("lesson-heading").textContent = heading;
    byId("lesson-text").textContent = text;
    byId("lesson-sentence").textContent = sentence ? t("lesson.quoted", { sentence }) : "";
    byId("lesson-feedback").textContent = feedback;
    const actionRow = byId("lesson-actions");
    actionRow.innerHTML = actions.map((action, index) => `<button data-action="${index}" class="${action.primary ? "primary" : ""}">${action.label}</button>`).join("");
    actions.forEach((action, index) => actionRow.querySelector(`[data-action="${index}"]`).addEventListener("click", action.onClick));
  };

  const playSide = (lesson, side, onEnd) => graph.playClip(lesson[side].clip(language()), onEnd);

  const showLook = () => {
    const { lesson } = state;
    state.stepLabel = t("lesson.stepLook");
    render({
      heading: t("lesson.lookAt", { focus: focusOf(lesson) }),
      text: localize(lesson.look),
      actions: [{ label: t("common.next"), primary: true, onClick: showCompare }],
    });
  };

  const showCompare = () => {
    clearWork();
    const { lesson } = state;
    state.stepLabel = t("lesson.stepCompare");
    const compareActions = (playing) => [
      { label: `▶ ${label(lesson, "a").toLowerCase()}`, onClick: () => playAndDescribe("a") },
      { label: `▶ ${label(lesson, "b").toLowerCase()}`, onClick: () => playAndDescribe("b") },
      { label: t("common.next"), primary: !playing, onClick: () => startQuiz(lessonQuiz(lesson)) },
    ];
    const playAndDescribe = (side, then) => {
      render({
        heading: label(lesson, side),
        text: localize(lesson.explain[side]),
        sentence: sentenceFor(lesson, side),
        feedback: t("lesson.watch", { focus: focusOf(lesson) }),
        actions: compareActions(true),
      });
      playSide(lesson, side, () => then?.());
    };
    playAndDescribe("a", () => later(() => playAndDescribe("b", () => render({
      heading: t("lesson.compareHeading"),
      text: `${label(lesson, "a")}: ${localize(lesson.explain.a)} ${label(lesson, "b")}: ${localize(lesson.explain.b)}`,
      feedback: t("lesson.replayEither"),
      actions: compareActions(false),
    })), GAP_BETWEEN_CLIPS_MS));
  };

  const startQuiz = (items) => {
    clearWork();
    state.quiz = items;
    state.quizIndex = 0;
    state.correct = 0;
    showQuizItem();
  };

  const showQuizItem = () => {
    clearWork();
    const item = state.quiz[state.quizIndex];
    const { lesson } = item;
    const position = { index: state.quizIndex + 1, count: state.quiz.length };
    state.stepLabel = state.mode === "review" ? t("lesson.stepReview", position) : t("lesson.stepSpot", position);
    let answered = false;
    const answer = (side) => {
      if (answered) return;
      answered = true;
      const isRight = side === item.side;
      if (isRight) state.correct++;
      const isLast = state.quizIndex === state.quiz.length - 1;
      render({
        heading: isRight ? t("lesson.right") : t("lesson.wrong", { label: label(lesson, item.side).toLowerCase() }),
        text: localize(lesson.explain[item.side]),
        feedback: t("lesson.soFar", { correct: state.correct, count: state.quizIndex + 1 }),
        actions: [
          { label: t("lesson.replay"), onClick: () => playSide(lesson, item.side) },
          { label: isLast ? t("lesson.finish") : t("common.next"), primary: true, onClick: nextQuizItem },
        ],
      });
    };
    render({
      heading: localize(lesson.question),
      text: state.mode === "review" ? t("lesson.reviewText", { number: lesson.number, title: localize(lesson.title), focus: focusOf(lesson) }) : t("lesson.decide"),
      sentence: lesson.sentence[language()] || "",
      actions: [
        { label: label(lesson, "a").toLowerCase(), onClick: () => answer("a") },
        { label: label(lesson, "b").toLowerCase(), onClick: () => answer("b") },
        { label: t("lesson.replay"), onClick: () => playSide(lesson, item.side) },
      ],
    });
    playSide(lesson, item.side);
  };

  const nextQuizItem = () => {
    state.quizIndex++;
    if (state.quizIndex < state.quiz.length) return showQuizItem();
    if (state.mode === "review") return showDone();
    return showPractice();
  };

  const showPractice = () => {
    clearWork();
    graph.stop();
    graph.clearGraph();
    const { practice } = state.lesson;
    state.stepLabel = t("lesson.stepReal");
    const canCheck = Boolean(practice.check || practice.phraseEnd);
    const succeed = () => {
      clearWork();
      render({
        heading: t("lesson.sawItHeading"),
        text: localize(practice.text),
        feedback: t("lesson.realVoice"),
        actions: [{ label: t("lesson.finish"), primary: true, onClick: showDone }],
      });
    };
    render({
      heading: t("lesson.tryReal"),
      text: localize(practice.text),
      feedback: canCheck ? t("lesson.listening") : t("lesson.tellLesson"),
      actions: canCheck
        ? [{ label: t("lesson.skip"), onClick: showDone }]
        : [{ label: t("lesson.sawIt"), primary: true, onClick: succeed }, { label: t("lesson.skip"), onClick: showDone }],
    });
    graph.listen().catch(() => {
      byId("lesson-feedback").textContent = t("lesson.micBlocked");
    });
    if (practice.check) {
      const check = practice.check;
      stopWatching = graph.onFrame((frame) => {
        if (graph.sourceMode === "microphone" && check(frame)) succeed();
      });
    } else if (practice.phraseEnd) {
      stopWatching = graph.onPhraseEnd((text) => {
        if (graph.sourceMode === "microphone" && practice.phraseEnd(text)) succeed();
      });
    }
  };

  const showDone = () => {
    clearWork();
    graph.stop();
    state.stepLabel = t("lesson.stepDone");
    const total = state.quiz.length;
    if (state.mode === "review") {
      recordReview(progress);
      render({
        heading: t("lesson.reviewScore", { correct: state.correct, total }),
        text: state.correct === total ? t("lesson.allCorrect") : t("lesson.missed"),
        actions: [
          { label: t("lesson.anotherReview"), primary: true, onClick: () => player.start("review") },
          { label: t("lesson.allLessons"), onClick: () => finish(openLessonList) },
          { label: t("lesson.close"), onClick: () => finish() },
        ],
      });
      return;
    }
    const stars = recordLesson(progress, state.lesson.id, state.correct, total);
    const next = LESSONS.find((lesson) => lesson.number === state.lesson.number + 1);
    render({
      heading: `${starText(stars)}  ${t("lesson.reviewScore", { correct: state.correct, total })}`,
      text: t("lesson.canRead", { element: localize(state.lesson.element), focus: focusOf(state.lesson) }),
      actions: [
        ...(next ? [{ label: t("lesson.nextLesson", { title: localize(next.title).toLowerCase() }), primary: true, onClick: () => player.start(next.id) }] : []),
        { label: t("lesson.allLessons"), primary: !next, onClick: () => finish(openLessonList) },
        { label: t("lesson.close"), onClick: () => finish() },
      ],
    });
  };

  const finish = (then) => {
    player.stop();
    onFinish();
    then?.();
  };

  player.start = (lessonId) => {
    clearWork();
    const isReview = lessonId === "review";
    const lesson = isReview ? null : findLesson(lessonId) || LESSONS[0];
    state = { mode: isReview ? "review" : "lesson", lesson, quiz: [], quizIndex: 0, correct: 0, stepLabel: "" };
    player.isActive = true;
    card.hidden = false;
    focusLabel.hidden = isReview;
    focusLabel.textContent = isReview ? "" : t("lesson.focusLabel", { focus: focusOf(lesson) });
    onLayout(true);
    graph.stop();
    graph.clearGraph();
    if (isReview) {
      state.lesson = LESSONS[0];
      startQuiz(reviewQuiz(progress));
    } else {
      showLook();
    }
  };

  player.stop = () => {
    clearWork();
    if (graph.sourceMode === "lesson") graph.stop();
    player.isActive = false;
    card.hidden = true;
    focusLabel.hidden = true;
    onLayout(false);
  };

  byId("lesson-close").addEventListener("click", () => finish());

  return player;
}
