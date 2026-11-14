import { clamp, colorWithAlpha, semitonesFromHz } from "../math.js";
import { THEMES } from "../config/look.js";
import { PITCH_DISPLAY_LOW_SEMITONES, PITCH_DISPLAY_HIGH_SEMITONES } from "./visualState.js";

const HEAD_POSITION = 0.8;
const RING_LIFETIME_SECONDS = 1.2;
const GRID_FREQUENCIES_HZ = [100, 150, 200, 300];
const BEAT_COLOR = "rgb(247,247,247)";
const LABEL_FONT = "500 10px Outfit, system-ui, sans-serif";
const EDGE_FONT = "600 9px Outfit, system-ui, sans-serif";
const SHARP_ATTACK = 0.75;
const SHARP_COLOR = "rgb(255,98,0)";

const attackToSharpness = (attackMs) => clamp(1 - (attackMs - 35) / 130);

export function createVoiceLineRenderer(canvas) {
  const context = canvas.getContext("2d");
  const glowLayer = document.createElement("canvas");
  const glowContext = glowLayer.getContext("2d");
  const renderer = {
    points: [], rings: [], grains: [], nextPointId: 1, zigzagSign: 1, openPause: null, lastSize: null,
    labels: { high: "HIGH", low: "LOW", pause: (seconds) => `pause ${seconds.toFixed(1)} s` },
  };

  const PITCH_TOP_PX = 56;
  const PITCH_BOTTOM_MARGIN_PX = 50;

  const followResize = (size) => {
    const previous = renderer.lastSize;
    renderer.lastSize = { width: size.width, height: size.height };
    if (!previous || (previous.width === size.width && previous.height === size.height)) return;
    if (!previous.width || !previous.height) return;
    const widthRatio = size.width / previous.width;
    const previousRange = previous.height - PITCH_BOTTOM_MARGIN_PX - PITCH_TOP_PX;
    const nextRange = size.height - PITCH_BOTTOM_MARGIN_PX - PITCH_TOP_PX;
    const heightRatio = previousRange > 0 ? nextRange / previousRange : 1;
    const moveY = (y) => PITCH_TOP_PX + (y - PITCH_TOP_PX) * heightRatio;
    for (const point of renderer.points) {
      point.x *= widthRatio;
      point.y = moveY(point.y);
    }
    for (const ring of renderer.rings) {
      ring.x *= widthRatio;
      ring.y = moveY(ring.y);
    }
  };

  const pitchToY = (height, look, size) => {
    const top = PITCH_TOP_PX;
    const bottom = size.height - PITCH_BOTTOM_MARGIN_PX;
    const zoomed = 0.5 + (height - 0.5) * look.pitchZoom;
    return clamp(bottom - zoomed * (bottom - top), 20, size.height - 24);
  };

  renderer.clear = () => {
    renderer.points = [];
    renderer.rings = [];
    renderer.openPause = null;
  };

  renderer.addPoint = ({ visual, features, memory, look, mappings, isRunning, reduceMotion, deltaSeconds, size }) => {
    followResize(size);
    const headX = size.width * HEAD_POSITION;
    for (const point of renderer.points) point.x -= visual.scrollSpeed * deltaSeconds;
    while (renderer.points.length && renderer.points[0].x < -80) renderer.points.shift();
    for (const ring of renderer.rings) {
      ring.x -= visual.scrollSpeed * deltaSeconds;
      ring.age += deltaSeconds;
    }
    while (renderer.rings.length && renderer.rings[0].age > RING_LIFETIME_SECONDS) renderer.rings.shift();

    renderer.zigzagSign *= -1;
    const isSilent = !isRunning || !features.form.isActive;
    const point = {
      id: renderer.nextPointId++,
      scatter: Array.from({ length: 6 }, () => Math.random()),
      x: headX,
      y: pitchToY(visual.height, look, size),
      width: visual.width * (1 + visual.pulse * (reduceMotion ? 0.25 : 0.7)),
      roughness: visual.roughness,
      glow: visual.glow,
      gloss: visual.gloss,
      shimmer: visual.shimmer,
      color: visual.color,
      isSilent,
      isVoiced: !!features.pitch.f0,
      zigzag: renderer.zigzagSign * (0.55 + Math.random() * 0.45),
      fuzz: Math.random() * 2 - 1,
      isNoise: features.source === "noise",
    };

    if (features.rhythm.onset && mappings.rhythm) {
      point.isOnset = true;
      const attackMs = features.articulation.attackTimeMs;
      point.sharpness = attackMs != null ? attackToSharpness(attackMs) : 0.5;
    }
    if (memory.attackJustMeasured) {
      memory.attackJustMeasured = false;
      for (let index = renderer.points.length - 1; index >= 0 && index > renderer.points.length - 30; index--) {
        if (renderer.points[index].isOnset) {
          renderer.points[index].sharpness = attackToSharpness(memory.lastAttackMs);
          break;
        }
      }
    }
    if (features.form.segmentBoundary && mappings.form) point.isBoundary = true;

    if (isRunning) {
      const previousPoint = renderer.points[renderer.points.length - 1];
      if (isSilent && !renderer.openPause && previousPoint && !previousPoint.isSilent) renderer.openPause = { start: previousPoint };
      if (!isSilent && renderer.openPause) {
        const pauseMs = memory.lastPauseMs || 0;
        if (pauseMs > 400 && mappings.form) {
          renderer.openPause.start.pauseEnd = point;
          renderer.openPause.start.pauseMs = pauseMs;
        }
        renderer.openPause = null;
        memory.lastPauseMs = 0;
      }
    }

    renderer.points.push(point);
    if (point.isOnset && !reduceMotion && look.showRings) {
      renderer.rings.push({ x: headX, y: point.y, age: 0, color: visual.color, width: visual.width });
    }
  };

  const drawChip = (text, rightX, centerY, theme, { font = LABEL_FONT, alpha = 0.7, spacing = "0.04em", rgb = "255,98,0" } = {}) => {
    context.font = font;
    context.letterSpacing = spacing;
    const textWidth = context.measureText(text).width;
    const chipWidth = textWidth + 12;
        const left = rightX - chipWidth;
    context.fillStyle = `rgba(${rgb},${Math.min(1, alpha + 0.25)})`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, left + chipWidth / 2, centerY + 0.5);
    context.letterSpacing = "0px";
    context.textAlign = "start";
    return left;
  };

  const drawBackground = ({ visual, look, mappings, isRunning, reduceMotion, roomNoise, deltaSeconds, size }) => {
    const { width, height } = size;
    const theme = THEMES[look.theme];
    if (visual.novelty > 0.05 && !reduceMotion) {
      const flash = context.createRadialGradient(width * 0.8, height * 0.45, 10, width * 0.8, height * 0.45, width * 0.6);
      flash.addColorStop(0, `rgba(247,247,247,${visual.novelty * 0.08})`);
      flash.addColorStop(1, "rgba(0,0,0,0)");
      context.fillStyle = flash;
      context.fillRect(0, 0, width, height);
    }

    const grainCount = Math.floor((mappings.texture && isRunning ? roomNoise : 0) * 260);
    while (renderer.grains.length < grainCount) {
      renderer.grains.push({ x: Math.random() * width, y: Math.random() * height, speed: 0.3 + Math.random() });
    }
    while (renderer.grains.length > grainCount) renderer.grains.pop();
    context.fillStyle = `rgba(${theme.gridRgb},0.32)`;
    for (const grain of renderer.grains) {
      grain.x -= visual.scrollSpeed * deltaSeconds * grain.speed * 0.5;
      if (grain.x < 0) {
        grain.x = width;
        grain.y = Math.random() * height;
      }
      context.fillRect(grain.x, grain.y, 1.4, 1.4);
    }

    context.save();
    if (look.showGrid) {
      for (const hz of GRID_FREQUENCIES_HZ) {
        const normalized = (semitonesFromHz(hz) - PITCH_DISPLAY_LOW_SEMITONES) / (PITCH_DISPLAY_HIGH_SEMITONES - PITCH_DISPLAY_LOW_SEMITONES);
        const y = pitchToY(normalized, look, size);
        context.setLineDash([2, 6]);
        context.strokeStyle = `rgba(${theme.gridRgb},0.12)`;
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(width - 64, y);
        context.stroke();
        context.setLineDash([]);
        drawChip(`${hz} Hz`, width - 10, y, theme, { rgb: theme.gridRgb });
      }
      context.setLineDash([]);
      drawChip(`↑ ${renderer.labels.high}`, width - 10, 50, theme, { font: EDGE_FONT, alpha: 0.55, spacing: "0.12em", rgb: theme.gridRgb });
      drawChip(`↓ ${renderer.labels.low}`, width - 10, height - 36, theme, { font: EDGE_FONT, alpha: 0.55, spacing: "0.12em", rgb: theme.gridRgb });
    }
    context.setLineDash([]);
    const beatLineY = height - 16;
    context.strokeStyle = `rgba(${theme.gridRgb},${look.showBeats ? 0.18 : 0})`;
    context.beginPath();
    context.moveTo(0, beatLineY);
    context.lineTo(width, beatLineY);
    context.stroke();
    context.restore();
  };

  const drawSectionDividers = (look, size) => {
    if (!look.showPauses) return;
    context.save();
    context.setLineDash([4, 6]);
    context.strokeStyle = `rgba(${THEMES[look.theme].gridRgb},0.2)`;
    for (const point of renderer.points) {
      if (!point.isBoundary) continue;
      context.beginPath();
      context.moveTo(point.x, 46);
      context.lineTo(point.x, size.height - 24);
      context.stroke();
    }
    context.restore();
  };

  const drawGlow = (look, size) => {
    if (glowLayer.width !== canvas.width || glowLayer.height !== canvas.height) {
      glowLayer.width = canvas.width;
      glowLayer.height = canvas.height;
    }
    glowContext.setTransform(size.pixelRatio, 0, 0, size.pixelRatio, 0, 0);
    glowContext.clearRect(0, 0, size.width, size.height);
    const isBright = Boolean(THEMES[look.theme].brightGlow);
    const glowReach = (isBright ? 26 : 30) * Math.min(1.5, look.glow);
    let hasGlow = false;
    for (let index = 1; index < renderer.points.length; index++) {
      const from = renderer.points[index - 1];
      const to = renderer.points[index];
      if (to.glow < 0.08 || to.isSilent) continue;
      hasGlow = true;
      const fromSpread = from.isSilent ? 0 : from.width * 0.5 + from.glow * glowReach;
      const toSpread = to.width * 0.5 + to.glow * glowReach;
      glowContext.fillStyle = colorWithAlpha(to.color, clamp(to.glow * (isBright ? 2 : 1.6)));
      glowContext.beginPath();
      glowContext.moveTo(from.x, from.y - fromSpread);
      glowContext.lineTo(to.x + 1, to.y - toSpread);
      glowContext.lineTo(to.x + 1, to.y + toSpread);
      glowContext.lineTo(from.x, from.y + fromSpread);
      glowContext.closePath();
      glowContext.fill();
    }
    if (!hasGlow || look.glow <= 0) return;
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = isBright ? clamp(0.85 * look.glow) : clamp(0.6 * look.glow);
    context.filter = isBright ? "blur(8px)" : "blur(9px)";
    context.drawImage(glowLayer, 0, 0);
    context.restore();
  };

  const ribbonEdges = (point, look) => {
    const halfWidth = point.width / 2;
    const jag = point.roughness * (4 + point.width * 0.35) * point.zigzag * look.jaggedness;
    const fuzz = point.glow * 2 * point.fuzz;
    return [point.y - halfWidth - Math.max(0, jag) + fuzz, point.y + halfWidth + Math.max(0, -jag) - fuzz];
  };

  const segmentFill = (to, index, fade, theme) => {
    if (to.isSilent) return { color: theme.silenceColor, alpha: fade };
    if (to.isNoise) return { color: index % 4 < 2 ? "rgb(140,133,128)" : "rgba(0,0,0,0)", alpha: fade };
    let alpha = to.isVoiced ? fade : fade * 0.55;
    if (to.shimmer > 0.15 && index % 3 === 0) alpha *= 1 - to.shimmer * 0.5;
    return { color: to.color, alpha };
  };

  const drawSegment = (from, to, look, size) => {
    const style = look.lineStyle;
    if (style === "ribbon") {
      const [fromTop, fromBottom] = ribbonEdges(from, look);
      const [toTop, toBottom] = ribbonEdges(to, look);
      context.beginPath();
      context.moveTo(from.x, fromTop);
      context.lineTo(to.x + 0.6, toTop);
      context.lineTo(to.x + 0.6, toBottom);
      context.lineTo(from.x, fromBottom);
      context.closePath();
      context.fill();
    } else if (style === "line") {
      context.strokeStyle = context.fillStyle;
      context.lineCap = "round";
      context.lineWidth = to.isSilent ? 1 : Math.max(2, to.width * 0.28);
      context.beginPath();
      context.moveTo(from.x, from.y + from.roughness * look.jaggedness * 5 * from.zigzag);
      context.lineTo(to.x, to.y + to.roughness * look.jaggedness * 5 * to.zigzag);
      context.stroke();
    } else if (style === "beads") {
      if (to.id % 7 !== 0) return;
      const radius = to.isSilent ? 1.5 : Math.max(2.5, to.width * 0.5);
      const spikiness = to.roughness * look.jaggedness;
      context.beginPath();
      if (spikiness > 0.4) {
        for (let corner = 0; corner < 10; corner++) {
          const angle = (corner / 10) * Math.PI * 2;
          const cornerRadius = radius * (corner % 2 ? 1 : 1 - spikiness * 0.35);
          context.lineTo(to.x + Math.cos(angle) * cornerRadius, to.y + Math.sin(angle) * cornerRadius);
        }
        context.closePath();
      } else {
        context.arc(to.x, to.y, radius, 0, Math.PI * 2);
      }
      context.fill();
    } else if (style === "particles") {
      if (to.isSilent) {
        if (to.id % 3 === 0) context.fillRect(to.x, to.y, 1.2, 1.2);
        return;
      }
      const particleCount = Math.min(6, Math.max(1, Math.ceil(to.width / 7)));
      for (let particle = 0; particle < particleCount; particle++) {
        const offset = (to.scatter[particle] * 2 - 1) * (to.width / 2 + to.glow * 14 * look.glow);
        const particleSize = 1.5 + to.scatter[(particle + 3) % 6] * 2.2 * (1 + to.roughness * look.jaggedness);
        context.fillRect(to.x, to.y + offset, particleSize, particleSize);
      }
    } else if (style === "mirror") {
      const centerY = size.height / 2 - 14;
      const amplitude = (point) => (1 - (point.y - 56) / (size.height - 106)) * (size.height / 2 - 60) * 0.55 + point.width * 0.6;
      const fromReach = (from.isSilent ? 1 : amplitude(from)) + from.roughness * look.jaggedness * 6 * from.zigzag;
      const toReach = (to.isSilent ? 1 : amplitude(to)) + to.roughness * look.jaggedness * 6 * to.zigzag;
      context.beginPath();
      context.moveTo(from.x, centerY - fromReach);
      context.lineTo(to.x + 0.6, centerY - toReach);
      context.lineTo(to.x + 0.6, centerY + toReach);
      context.lineTo(from.x, centerY + fromReach);
      context.closePath();
      context.fill();
    }
  };

  const drawGlossyCore = (from, to, fade, look) => {
    if (look.lineStyle !== "ribbon" || to.isSilent || to.gloss <= 0.15 || to.width <= 6) return;
    context.globalAlpha = fade * to.gloss * 0.55;
    context.fillStyle = "#ffffff";
    const coreHeight = Math.max(1, to.width * 0.12);
    context.fillRect(from.x, (from.y + to.y) / 2 - coreHeight / 2 - to.width * 0.12, to.x - from.x + 0.6, coreHeight);
  };

  const drawBeatMark = (to, look, mappings, size) => {
    if (!to.isOnset || !look.showBeats) return;
    const sharpness = to.sharpness ?? 0.5;
    const isSharp = mappings.articulation && sharpness > SHARP_ATTACK;
    if (isSharp) {
      const [top] = ribbonEdges(to, look);
      context.strokeStyle = SHARP_COLOR;
      context.lineWidth = 1.6;
      context.beginPath();
      context.moveTo(to.x, top - 2);
      context.lineTo(to.x, top - 4 - sharpness * 16);
      context.stroke();
    }
    context.fillStyle = isSharp ? SHARP_COLOR : THEMES[look.theme]?.neutralColor || BEAT_COLOR;
    context.beginPath();
    if (isSharp) {
      context.moveTo(to.x, size.height - 21);
      context.lineTo(to.x + 4.5, size.height - 12);
      context.lineTo(to.x - 4.5, size.height - 12);
      context.closePath();
    } else {
      context.arc(to.x, size.height - 16, 3.4, 0, Math.PI * 2);
    }
    context.fill();
  };

  const drawPauseLabel = (from, to, look) => {
    if (!look.showPauses || !to.pauseEnd || to.pauseEnd.x <= to.x + 20) return;
    const middleX = (to.x + to.pauseEnd.x) / 2;
    const theme = THEMES[look.theme];
    const bracketY = Math.max(from.y, to.pauseEnd.y) + 16;
    context.strokeStyle = `rgba(${theme.gridRgb},0.35)`;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(to.x + 4, bracketY - 4);
    context.lineTo(to.x + 4, bracketY);
    context.lineTo(to.pauseEnd.x - 4, bracketY);
    context.lineTo(to.pauseEnd.x - 4, bracketY - 4);
    context.stroke();
    const text = renderer.labels.pause(to.pauseMs / 1000);
    context.font = LABEL_FONT;
    context.letterSpacing = "0.04em";
    const chipWidth = context.measureText(text).width + 12;
    context.letterSpacing = "0px";
    drawChip(text, middleX + chipWidth / 2, bracketY + 12, theme, { alpha: 0.75 });
  };

  const drawHead = ({ visual, look, mappings, reduceMotion, size }) => {
    const head = renderer.points[renderer.points.length - 1];
    const headY = look.lineStyle === "mirror" ? size.height / 2 - 14 : head.y;
    context.fillStyle = head.isSilent ? "rgba(247,247,247,0.5)" : head.color;
    context.shadowColor = head.color;
    context.shadowBlur = head.isSilent ? 0 : 16 + visual.pulse * (reduceMotion ? 4 : 20);
    const radius = Math.max(3, (look.lineStyle === "line" ? head.width * 0.2 : (head.width / 2) * 0.55) + 2);
    context.beginPath();
    context.arc(head.x, headY, radius, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;

    const showArrow = look.showArrow && !head.isSilent && mappings.pitch && Math.abs(visual.pitchTrend) > 2.5 && head.isVoiced;
    if (!showArrow) return;
    const direction = visual.pitchTrend > 0 ? -1 : 1;
    const arrowX = head.x + Math.max(14, head.width / 2 + 10);
    const tipX = arrowX + 12;
    const tipY = head.y + 8 * direction;
    context.strokeStyle = "rgba(247,247,247,.85)";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(arrowX, head.y - 8 * direction);
    context.lineTo(tipX, tipY);
    context.stroke();
    context.beginPath();
    context.moveTo(tipX, tipY);
    context.lineTo(arrowX + 5, head.y + 7 * direction);
    context.moveTo(tipX, tipY);
    context.lineTo(arrowX + 11, head.y + direction);
    context.stroke();
  };

  renderer.draw = (frame) => {
    const { look, mappings, isRunning, size } = frame;
    const theme = THEMES[look.theme];
    context.clearRect(0, 0, size.width, size.height);
    drawBackground(frame);
    if (renderer.points.length < 2) return;
    drawSectionDividers(look, size);
    drawGlow(look, size);

    for (let index = 1; index < renderer.points.length; index++) {
      const from = renderer.points[index - 1];
      const to = renderer.points[index];
      const fade = clamp((to.x + 80) / 200);
      const fill = segmentFill(to, index, fade, theme);
      context.globalAlpha = fill.alpha;
      context.fillStyle = fill.color;
      drawSegment(from, to, look, size);
      drawGlossyCore(from, to, fade, look);
      context.globalAlpha = fade;
      drawBeatMark(to, look, mappings, size);
      drawPauseLabel(from, to, look);
    }
    context.globalAlpha = 1;

    for (const ring of renderer.rings) {
      const progress = ring.age / RING_LIFETIME_SECONDS;
      context.strokeStyle = colorWithAlpha(ring.color, 0.45 * (1 - progress));
      context.lineWidth = 2;
      context.beginPath();
      context.arc(ring.x, ring.y, ring.width / 2 + 6 + progress * 38, 0, Math.PI * 2);
      context.stroke();
    }
    if (isRunning) drawHead(frame);
  };

  renderer.context = context;
  return renderer;
}
