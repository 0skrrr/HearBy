import { TENSION_SCALES } from "@voice-line/config/look.js";
import { clamp, colorOnScale } from "@voice-line/math.js";

const LOW_HZ = 70;
const HIGH_HZ = 420;
const MAX_GAP_MS = 120;
const PREVIEW_WIDTH = 600;
const PREVIEW_HEIGHT = 120;

const heightForPitch = (hz) => clamp(Math.log(hz / LOW_HZ) / Math.log(HIGH_HZ / LOW_HZ));

export function drawOverview(canvas, frames, { tensionScale = "brand", playheadMs = null, background = "#13130b" } = {}) {
  const context = canvas.getContext("2d");
  const { width, height } = canvas;
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  if (!frames.length) return;
  const durationMs = Math.max(1, frames[frames.length - 1].timeMs);
  const stops = TENSION_SCALES[tensionScale]?.stops || TENSION_SCALES.brand.stops;
  const top = height * 0.12;
  const bottom = height * 0.88;
  let previous = null;
  let lastHeight = 0.4;
  context.lineCap = "round";
  for (const frame of frames) {
    if (!frame.isActive) {
      previous = null;
      continue;
    }
    if (frame.f0) lastHeight = heightForPitch(frame.f0);
    const point = {
      x: (frame.timeMs / durationMs) * width,
      y: bottom - lastHeight * (bottom - top),
      timeMs: frame.timeMs,
    };
    if (previous && point.timeMs - previous.timeMs < MAX_GAP_MS) {
      context.strokeStyle = colorOnScale(stops, frame.tension);
      context.lineWidth = Math.max(1.5, clamp((frame.db + 60) / 50) * height * 0.09);
      context.beginPath();
      context.moveTo(previous.x, previous.y);
      context.lineTo(point.x, point.y);
      context.stroke();
    }
    if (frame.onset) {
      context.fillStyle = "rgba(247,247,247,0.5)";
      context.fillRect(point.x - 0.5, bottom + 4, 1.5, 5);
    }
    previous = point;
  }
  if (playheadMs != null) {
    const x = ((playheadMs % durationMs) / durationMs) * width;
    context.fillStyle = "#ff6200";
    context.fillRect(x - 1, 0, 2, height);
  }
}

export function renderPreviewBlob(frames, tensionScale) {
  const canvas = document.createElement("canvas");
  canvas.width = PREVIEW_WIDTH;
  canvas.height = PREVIEW_HEIGHT;
  drawOverview(canvas, frames, { tensionScale });
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
