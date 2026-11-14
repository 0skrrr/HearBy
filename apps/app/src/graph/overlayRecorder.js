import { startVideoRecording } from "./graphExport.js";

const MAX_WIDTH = 1280;

function drawCovering(context, video, width, height, isMirrored) {
  const videoWidth = video.videoWidth;
  const videoHeight = video.videoHeight;
  if (!videoWidth || !videoHeight) {
    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);
    return;
  }
  const scale = Math.max(width / videoWidth, height / videoHeight);
  const drawWidth = videoWidth * scale;
  const drawHeight = videoHeight * scale;
  context.save();
  if (isMirrored) {
    context.translate(width, 0);
    context.scale(-1, 1);
  }
  context.drawImage(video, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
  context.restore();
}

export function createOverlayRecorder({ screen, video, graphCanvas, getAudioTracks, isMirrored }) {
  const composite = document.createElement("canvas");
  const context = composite.getContext("2d");
  const recorder = { isRecording: false, startedAt: 0 };
  let session = null;
  let frameRequest = 0;

  const drawFrame = () => {
    const bounds = screen.getBoundingClientRect();
    const scale = Math.min(1, MAX_WIDTH / bounds.width) * Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(bounds.width * scale);
    const height = Math.round(bounds.height * scale);
    if (composite.width !== width || composite.height !== height) {
      composite.width = width;
      composite.height = height;
    }
    drawCovering(context, video, width, height, isMirrored());
    const graphBounds = graphCanvas.getBoundingClientRect();
    if (graphBounds.width && graphBounds.height) {
      context.fillStyle = "rgba(0, 0, 0, 0.45)";
      context.beginPath();
      context.roundRect(
        (graphBounds.left - bounds.left) * scale,
        (graphBounds.top - bounds.top) * scale,
        graphBounds.width * scale,
        graphBounds.height * scale,
        6 * scale,
      );
      context.fill();
      context.drawImage(
        graphCanvas,
        (graphBounds.left - bounds.left) * scale,
        (graphBounds.top - bounds.top) * scale,
        graphBounds.width * scale,
        graphBounds.height * scale,
      );
    }
    frameRequest = requestAnimationFrame(drawFrame);
  };

  recorder.start = () => {
    if (recorder.isRecording) return;
    drawFrame();
    session = startVideoRecording(composite, getAudioTracks());
    recorder.isRecording = true;
    recorder.startedAt = performance.now();
  };

  recorder.stop = async () => {
    if (!recorder.isRecording) return null;
    recorder.isRecording = false;
    cancelAnimationFrame(frameRequest);
    const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
    return session.stop(`hearby-recording-${stamp}`);
  };

  return recorder;
}
