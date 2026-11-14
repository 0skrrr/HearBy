
const VIDEO_TYPES = ["video/webm;codecs=vp9", "video/webm", "video/mp4"];
const FRAMES_PER_SECOND = 30;

export function canRecordVideo() {
  return typeof MediaRecorder !== "undefined" && VIDEO_TYPES.some((type) => MediaRecorder.isTypeSupported(type));
}

export function startVideoRecording(canvas, audioTracks = []) {
  const mimeType = VIDEO_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  const stream = new MediaStream([...canvas.captureStream(FRAMES_PER_SECOND).getVideoTracks(), ...audioTracks]);
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks = [];
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size) chunks.push(event.data);
  });
  recorder.start(500);
  return {
    stop: (baseName) =>
      new Promise((resolve) => {
        recorder.addEventListener("stop", () => {
          const extension = mimeType.startsWith("video/mp4") ? "mp4" : "webm";
          resolve({ blob: new Blob(chunks, { type: mimeType }), fileName: `${baseName}.${extension}` });
        });
        recorder.stop();
      }),
  };
}

export function createFeatureTimeline() {
  const timeline = { frames: [], source: "" };
  timeline.reset = (source) => {
    timeline.frames = [];
    timeline.source = source;
  };
  timeline.add = (frame) => {
    timeline.frames.push({ timeMs: Math.round(frame.nowMs), features: structuredClone(frame.features) });
  };
  timeline.toFile = (baseName) => {
    const body = JSON.stringify({ format: "detrio-sound-features", version: 1, source: timeline.source, frames: timeline.frames });
    return { blob: new Blob([body], { type: "application/json" }), fileName: `${baseName}.json` };
  };
  return timeline;
}
