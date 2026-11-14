export const TAU = Math.PI * 2;

export function clamp(value, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value));
}

export function lerp(from, to, amount) {
  return from + (to - from) * amount;
}

export function smoothingFactor(deltaSeconds, timeConstantSeconds) {
  return 1 - Math.exp(-deltaSeconds / timeConstantSeconds);
}

export function easeRate(rate, deltaSeconds) {
  return 1 - Math.exp(-rate * deltaSeconds);
}

export const SEMITONE_REFERENCE_HZ = 55;

export function semitonesFromHz(hz) {
  return 12 * Math.log2(hz / SEMITONE_REFERENCE_HZ);
}

export function hzFromSemitones(semitones) {
  return SEMITONE_REFERENCE_HZ * Math.pow(2, semitones / 12);
}

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

export function createSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function hsla(hue, saturation, lightness, alpha) {
  const wrappedHue = ((hue % 360) + 360) % 360;
  return `hsla(${wrappedHue},${saturation}%,${lightness}%,${clamp(alpha).toFixed(3)})`;
}

export function colorWithAlpha(color, alpha) {
  if (color.startsWith("hsl")) {
    return color.replace("hsl(", "hsla(").replace(")", `,${alpha})`);
  }
  const packed = parseInt(color.slice(1), 16);
  return `rgba(${packed >> 16},${(packed >> 8) & 255},${packed & 255},${alpha})`;
}

export function hueOfColor(color) {
  if (color.startsWith("hsl")) {
    return Number(color.slice(4).split(",")[0]);
  }
  const packed = parseInt(color.slice(1), 16);
  const red = (packed >> 16) / 255;
  const green = ((packed >> 8) & 255) / 255;
  const blue = (packed & 255) / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const range = max - min;
  if (!range) return 210;
  let sector;
  if (max === red) sector = ((green - blue) / range) % 6;
  else if (max === green) sector = (blue - red) / range + 2;
  else sector = (red - green) / range + 4;
  return (sector * 60 + 360) % 360;
}

export function toneDownColor(color, saturationScale = 0.45, lightnessTarget = 58, lightnessBlend = 0.35) {
  const packed = parseInt(color.slice(1), 16);
  const red = (packed >> 16) / 255;
  const green = ((packed >> 8) & 255) / 255;
  const blue = (packed & 255) / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  const range = max - min;
  const saturation = range ? range / (1 - Math.abs(2 * lightness - 1)) : 0;
  const hue = hueOfColor(color);
  const newSaturation = Math.round(saturation * saturationScale * 100);
  const newLightness = Math.round(lerp(lightness * 100, lightnessTarget, lightnessBlend));
  return `hsl(${Math.round(hue)},${newSaturation}%,${newLightness}%)`;
}

function hexToRgb(hex) {
  const packed = parseInt(hex.slice(1), 16);
  return [packed >> 16, (packed >> 8) & 255, packed & 255];
}

export function colorOnScale(stops, position) {
  const scaled = clamp(position) * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(scaled));
  const from = hexToRgb(stops[index]);
  const to = hexToRgb(stops[index + 1]);
  const mix = scaled - index;
  const channels = from.map((channel, channelIndex) => Math.round(lerp(channel, to[channelIndex], mix)));
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

export function scaleGradient(stops) {
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}
