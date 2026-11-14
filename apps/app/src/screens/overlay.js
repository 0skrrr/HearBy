import { byId } from "../dom.js";
import { createCamera, enterLandscapeFullscreen } from "../platform/camera.js";
import { onHold } from "../platform/holdGesture.js";
import { saveFile } from "../platform/saveFile.js";
import { canRecordVideo } from "../graph/graphExport.js";
import { createOverlayRecorder } from "../graph/overlayRecorder.js";
import { createGraphCapture } from "../graphFile/graphCapture.js";
import { detrioFileName } from "../graphFile/detrioFormat.js";
import { createLessonPlayer } from "../learn/lessonPlayer.js";
import { t } from "../i18n/language.js";

const FIRST_HINT_VISIBLE_MS = 5000;

export function createOverlayScreen({ graph, router, settings, saveSettings, subtitles, progress, getLook }) {
  const section = document.querySelector('[data-screen="overlay"]');
  const slot = document.querySelector('[data-graph-slot="overlay"]');
  const startButton = byId("overlay-start");
  const hint = byId("overlay-hint");
  const note = byId("overlay-note");
  const video = byId("camera-video");
  const camera = createCamera(video);
  const recordingBadge = byId("recording-badge");
  const recordingTime = byId("recording-time");
  const recorder = createOverlayRecorder({
    screen: section,
    video,
    graphCanvas: graph.canvas,
    getAudioTracks: () => graph.engine.microphoneStream?.getAudioTracks() ?? [],
    isMirrored: () => camera.isMirrored,
  });
  let hintTimer = 0;
  let isActive = false;
  let recordingClock = 0;
  let captureClock = 0;
  const captureBadge = byId("capture-badge");
  const captureTime = byId("capture-time");
  const capture = createGraphCapture({ graph, subtitles, getLook });

  const showRecordingState = () => {
    recordingBadge.hidden = !recorder.isRecording;
  };

  const tickRecordingClock = () => {
    const seconds = Math.floor((performance.now() - recorder.startedAt) / 1000);
    recordingTime.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  };

  const startRecording = () => {
    if (!canRecordVideo()) {
      note.textContent = t("overlay.recordingUnsupported");
      return;
    }
    recorder.start();
    recordingClock = setInterval(tickRecordingClock, 500);
    tickRecordingClock();
    showRecordingState();
  };

  const stopRecording = async () => {
    clearInterval(recordingClock);
    const result = await recorder.stop();
    showRecordingState();
    if (!result) return;
    try {
      note.textContent = await saveFile(result.blob, result.fileName);
    } catch (error) {
      note.textContent = t("overlay.recordingNotSaved");
    }
    setTimeout(() => {
      if (note.textContent !== t("overlay.cameraBlocked")) note.textContent = "";
    }, 4000);
  };

  const startCamera = async () => {
    note.textContent = "";
    try {
      camera.facingMode = settings.cameraFacing || "environment";
      await camera.start();
      section.classList.toggle("mirrored", camera.isMirrored);
    } catch (error) {
      note.textContent = t("overlay.cameraBlocked");
    }
  };

  const isListening = () => graph.sourceMode === "microphone" && graph.engine.context?.state === "running";

  const startListening = async () => {
    enterLandscapeFullscreen();
    try {
      await graph.listen();
    } catch (error) {
      note.textContent = t("overlay.micBlocked");
    }
    startButton.hidden = isListening();
  };

  const openSettings = () => {
    if (isActive) router.go("settings");
  };

  const showCaptureState = () => {
    captureBadge.hidden = !capture.isCapturing;
  };

  const showHint = () => {
    const isFirstTime = !settings.hasSeenOverlayHint;
    if (!isFirstTime) return;
    hint.classList.add("show");
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hint.classList.remove("show"), FIRST_HINT_VISIBLE_MS);
    settings.hasSeenOverlayHint = true;
    saveSettings(settings);
  };

  const tickCaptureClock = () => {
    const seconds = Math.floor((performance.now() - capture.startedAt) / 1000);
    captureTime.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  };

  const captureAudioTrack = () => {
    if (graph.sourceMode === "microphone" && graph.engine.microphoneStream) return graph.engine.microphoneStream.getAudioTracks()[0];
    return graph.engine.subtitleTrack();
  };

  const startCapture = () => {
    capture.start({ audioTrack: captureAudioTrack(), source: "camera", sourceName: "camera" });
    captureClock = setInterval(tickCaptureClock, 500);
    tickCaptureClock();
    showCaptureState();
  };

  const stopCapture = async () => {
    clearInterval(captureClock);
    showCaptureState();
    const blob = await capture.stop();
    showCaptureState();
    if (!blob) {
      note.textContent = t("overlay.nothingHeard");
      return;
    }
    try {
      note.textContent = await saveFile(blob, detrioFileName("camera"));
    } catch (error) {
      note.textContent = t("overlay.graphNotSaved");
    }
    setTimeout(() => {
      if (note.textContent !== t("overlay.cameraBlocked")) note.textContent = "";
    }, 4000);
  };

  const lessons = createLessonPlayer({
    graph,
    subtitles,
    progress,
    onLayout: (isLesson) => {
      section.classList.toggle("lesson-mode", isLesson);
      section.dataset.size = isLesson ? "large" : settings.overlaySize;
    },
    onFinish: () => {
      if (isActive) startListening();
    },
    openLessonList: () => router.go("learn"),
  });

  onHold(section, openSettings);
  byId("overlay-settings").addEventListener("click", openSettings);
  const languageMenu = byId("overlay-language-menu");
  const languageChevron = byId("overlay-subtitle-languages");
  const closeLanguageMenu = () => {
    languageMenu.hidden = true;
    languageChevron.setAttribute("aria-expanded", "false");
    languageChevron.classList.remove("open");
  };
  languageMenu.innerHTML = subtitles.languages
    .map((language) => `<button data-subtitle-language="${language.code}">${language.name}</button>`)
    .join("");
  languageChevron.addEventListener("click", (event) => {
    event.stopPropagation();
    const willOpen = languageMenu.hidden;
    languageMenu.hidden = !willOpen;
    languageChevron.setAttribute("aria-expanded", String(willOpen));
    languageChevron.classList.toggle("open", willOpen);
    if (willOpen) subtitles.setLanguage(subtitles.settings.language);
  });
  languageMenu.addEventListener("click", (event) => {
    if (event.target.closest("[data-subtitle-language]")) setTimeout(closeLanguageMenu, 150);
  });
  document.addEventListener("pointerdown", (event) => {
    if (!languageMenu.hidden && !event.target.closest(".overlay-quick")) closeLanguageMenu();
  });
  byId("overlay-flip-camera").addEventListener("click", () => {
    settings.cameraFacing = settings.cameraFacing === "user" ? "environment" : "user";
    saveSettings(settings);
    if (!isActive) return;
    camera.stop();
    startCamera();
  });
  startButton.addEventListener("click", startListening);
  recordingBadge.addEventListener("click", () => recorder.isRecording && stopRecording());
  captureBadge.addEventListener("click", () => capture.isCapturing && stopCapture());
  document.addEventListener("keydown", (event) => {
    if (isActive && (event.key === "s" || event.key === "Escape")) openSettings();
  });

  return {
    enter: ({ record, capture: captureGraph, lesson } = {}) => {
      isActive = true;
      section.dataset.size = settings.overlaySize;
      graph.mount(slot, { transparent: true });
      startCamera();
      if (lesson) {
        history.replaceState({ name: "overlay", params: {} }, "", "#overlay");
        lessons.start(lesson);
        return;
      }
      const listeningStarted = startListening();
      if (record || captureGraph) {
        history.replaceState({ name: "overlay", params: {} }, "", "#overlay");
        listeningStarted.then(() => {
          if (!isActive) return;
          if (record && !recorder.isRecording) startRecording();
          if (captureGraph && !capture.isCapturing) startCapture();
        });
      }
      showHint();
    },
    leave: () => {
      isActive = false;
      if (recorder.isRecording) stopRecording();
      if (capture.isCapturing) stopCapture();
      if (lessons.isActive) lessons.stop();
      camera.stop();
      clearTimeout(hintTimer);
      hint.classList.remove("show");
    },
  };
}
