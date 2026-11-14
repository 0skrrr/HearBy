const PROGRESS_KEY = "detrio-app-learning";

export function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
    return { lessons: {}, reviews: 0, ...saved };
  } catch (error) {
    return { lessons: {}, reviews: 0 };
  }
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch (error) {
    return;
  }
}

export function starsForScore(correct, total) {
  if (correct === total) return 3;
  if (correct >= total - 1) return 2;
  if (correct >= Math.ceil(total / 2)) return 1;
  return 0;
}

export function recordLesson(progress, lessonId, correct, total) {
  const stars = starsForScore(correct, total);
  const previous = progress.lessons[lessonId];
  progress.lessons[lessonId] = {
    stars: Math.max(stars, previous?.stars ?? 0),
    lastScore: `${correct}/${total}`,
    completedAt: new Date().toISOString(),
  };
  saveProgress(progress);
  return stars;
}

export function recordReview(progress) {
  progress.reviews += 1;
  saveProgress(progress);
}

export const completedLessonIds = (progress) => Object.keys(progress.lessons);

export const starText = (stars) => "★".repeat(stars) + "☆".repeat(3 - stars);
