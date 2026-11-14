import { byId, setPressed } from "../dom.js";
import { canRecordVideo, createFeatureTimeline, startVideoRecording } from "../graph/graphExport.js";
import { saveFile } from "../platform/saveFile.js";
import { createGraphCapture } from "../graphFile/graphCapture.js";
import { detrioFileName, isDetrioFile, readDetrioFile } from "../graphFile/detrioFormat.js";
import { drawOverview } from "../graphFile/overview.js";
import { t, currentLanguage } from "../i18n/language.js";

const baseNameOf = (fileName) => `hearby-${fileName.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-")}`;
const CAPTURE_TAIL_MS = 250;

const captionAt = (captions, timeMs) => {
  let text = "";
  for (const caption of captions) {
    if (caption.timeMs > timeMs) break;
    text = caption.text;
  }
  return text;
};

export function createGraphFileScreen({ graph, subtitles, getLook }) {
  const note = byId("graph-file-note");
  const recordButton = byId("graph-file-record");
  const dataButton = byId("graph-file-data");
  const saveButton = byId("graph-file-save");
  const overview = byId("graph-file-overview");
  const captionLine = byId("graph-file-captions");
  const timeline = createFeatureTimeline();
  const capture = createGraphCapture({ graph, subtitles, getLook });
  let loadedFile = null;
  let detrio = null;
  let durationMs = 0;
  let recording = null;
  let recordingTimer = 0;
  let captureTimer = 0;
  let isActive = false;
  let overviewFrame = 0;

  recordButton.hidden = !canRecordVideo();
  dataButton.disabled = true;

  graph.onFrame((frame) => {
    if (!isActive || graph.sourceMode !== "file" || frame.nowMs > durationMs) return;
    timeline.add(frame);
    dataButton.disabled = false;
  });

  const drawLoop = () => {
    overviewFrame = 0;
    if (!isActive || !detrio) return;
    const playheadMs = graph.sourceMode === "file" ? (performance.now() - graph.startTime) % Math.max(1, durationMs) : null;
    drawOverview(overview, detrio.frames, { tensionScale: getLook().tensionScale, playheadMs });
    const caption = playheadMs == null ? "" : captionAt(detrio.subtitles, playheadMs);
    captionLine.hidden = !detrio.subtitles.length;
    captionLine.textContent = caption || " ";
    overviewFrame = requestAnimationFrame(drawLoop);
  };

  const showDetrio = (parsed, blob) => {
    detrio = { ...parsed, blob };
    overview.hidden = false;
    saveButton.disabled = false;
    if (!overviewFrame) overviewFrame = requestAnimationFrame(drawLoop);
  };

  const clearDetrio = () => {
    detrio = null;
    overview.hidden = true;
    captionLine.hidden = true;
    saveButton.disabled = true;
  };

  const captureFirstPass = () => {
    clearTimeout(captureTimer);
    if (capture.isCapturing) capture.cancel();
    capture.start({ source: "file", sourceName: loadedFile.name });
    const file = loadedFile;
    captureTimer = setTimeout(async () => {
      const blob = await capture.stop({ audioBlob: file });
      if (!blob || file !== loadedFile) return;
      showDetrio(await readDetrioFile(new File([blob], "capture.detrio")), blob);
      note.textContent = `${note.textContent} ${t("graphFile.ready")}`;
    }, durationMs + CAPTURE_TAIL_MS);
  };

  const play = async ({ fromDetrio = false } = {}) => {
    durationMs = (await graph.playFile(loadedFile)) * 1000;
    timeline.reset(loadedFile.name);
    dataButton.disabled = true;
    if (!fromDetrio) captureFirstPass();
  };

  const keep = async (blob, fileName) => {
    try {
      note.textContent = await saveFile(blob, fileName);
    } catch (error) {
      note.textContent = t("graphFile.notSaved");
    }
  };

  const finishRecording = async () => {
    clearTimeout(recordingTimer);
    if (!recording) return;
    const finished = recording;
    recording = null;
    setPressed(recordButton, false);
    recordButton.textContent = t("graphFile.exportVideo");
    const { blob, fileName } = await finished.stop(baseNameOf(loadedFile?.name || "graph"));
    await keep(blob, fileName);
  };

  const openDetrio = async (file) => {
    const parsed = await readDetrioFile(file);
    loadedFile = parsed.audioFile;
    showDetrio(parsed, file);
    await play({ fromDetrio: true });
    const when = new Date(parsed.meta.createdAt).toLocaleString(currentLanguage());
    note.textContent = t("graphFile.opened", {
      when,
      seconds: Math.round(parsed.meta.durationMs / 1000),
      subtitles: parsed.subtitles.length ? t("graphFile.withSubtitles") : t("graphFile.noSubtitles"),
    });
  };

  const openAudio = async (file) => {
    clearDetrio();
    loadedFile = file;
    await play();
    note.textContent = t("graphFile.playing", { name: file.name, seconds: Math.round(durationMs / 1000) });
  };

  byId("graph-file-input").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    await finishRecording();
    try {
      if (await isDetrioFile(file)) await openDetrio(file);
      else await openAudio(file);
    } catch (error) {
      loadedFile = null;
      clearDetrio();
      note.textContent = t("graphFile.cannotOpen");
    }
  });

  byId("graph-file-play").addEventListener("click", async () => {
    if (!loadedFile) {
      note.textContent = t("graphFile.openFirst");
      return;
    }
    await finishRecording();
    await play({ fromDetrio: Boolean(detrio) });
    note.textContent = t("graphFile.playing", { name: loadedFile.name, seconds: Math.round(durationMs / 1000) });
  });

  byId("graph-file-stop").addEventListener("click", async () => {
    await finishRecording();
    clearTimeout(captureTimer);
    if (capture.isCapturing) capture.cancel();
    graph.stop();
  });

  saveButton.addEventListener("click", () => {
    if (detrio) keep(detrio.blob, detrioFileName(detrio.meta.sourceName));
  });

  recordButton.addEventListener("click", async () => {
    if (recording) return finishRecording();
    if (!loadedFile) {
      note.textContent = t("graphFile.openFirst");
      return;
    }
    await play({ fromDetrio: Boolean(detrio) });
    recording = startVideoRecording(graph.canvas);
    setPressed(recordButton, true);
    recordButton.textContent = t("graphFile.stopAndSave");
    note.textContent = t("graphFile.recordingFromStart");
    recordingTimer = setTimeout(finishRecording, durationMs + 300);
  });

  dataButton.addEventListener("click", () => {
    const { blob, fileName } = timeline.toFile(baseNameOf(loadedFile?.name || "graph"));
    keep(blob, fileName);
  });

  return {
    enter: () => {
      isActive = true;
      graph.mount(document.querySelector('[data-graph-slot="graph-file"]'));
      if (detrio && !overviewFrame) overviewFrame = requestAnimationFrame(drawLoop);
    },
    leave: () => {
      isActive = false;
      finishRecording();
      clearTimeout(captureTimer);
      if (capture.isCapturing) capture.cancel();
      if (graph.sourceMode === "file") graph.stop();
    },
  };
}
