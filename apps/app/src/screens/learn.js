import { byId } from "../dom.js";
import { LESSONS } from "../learn/lessons.js";
import { completedLessonIds, starText } from "../learn/progress.js";
import { t, localize, onLanguageChange } from "../i18n/language.js";

const MIN_LESSONS_FOR_REVIEW = 2;

export function createLearnScreen({ router, progress }) {
  const grid = byId("lesson-grid");
  const reviewButton = byId("learn-review");

  const render = () => {
    grid.innerHTML = LESSONS.map((lesson) => {
      const result = progress.lessons[lesson.id];
      return `<article class="lesson-tile${result ? " done" : ""}">
        <h3><span>${lesson.number}</span>${localize(lesson.title)}</h3>
        <p>${t("learn.tileLook", { focus: localize(lesson.focus) })}</p>
        <div class="lesson-tile-bottom"><span class="stars">${result ? starText(result.stars) : t("learn.new")}</span><button class="${result ? "" : "primary"}" data-lesson="${lesson.id}">${result ? t("learn.again") : t("common.start")}</button></div>
      </article>`;
    }).join("");
    const done = completedLessonIds(progress).length;
    byId("learn-summary").textContent = t("learn.summary", { done, total: LESSONS.length });
    reviewButton.disabled = done < MIN_LESSONS_FOR_REVIEW;
    reviewButton.title = reviewButton.disabled ? t("learn.reviewLocked", { count: MIN_LESSONS_FOR_REVIEW }) : t("learn.reviewReady");
  };

  grid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-lesson]");
    if (button) router.go("overlay", { lesson: button.dataset.lesson });
  });
  reviewButton.addEventListener("click", () => router.go("overlay", { lesson: "review" }));
  onLanguageChange(render);

  return { enter: render };
}
