import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

export const DETRIO_FORMAT = "detrio";
export const DETRIO_VERSION = 1;
export const DETRIO_EXTENSION = ".detrio";

const SOURCES = ["silence", "speech", "music", "noise"];
const EMOTION_NONE = 255;
const ATTACK_NONE = 255;
const BYTES = { uint32: 4, uint16: 2, uint8: 1 };
const ARRAYS = { uint32: Uint32Array, uint16: Uint16Array, uint8: Uint8Array };

const clampByte = (value) => Math.max(0, Math.min(255, Math.round(value)));
const clampWord = (value) => Math.max(0, Math.min(65535, Math.round(value)));

const CHANNELS = [
  { name: "timeMs", type: "uint32", encode: (frame) => Math.round(frame.timeMs), decode: (value) => value },
  { name: "f0", type: "uint16", encode: (frame) => (frame.f0 ? clampWord(frame.f0 * 10) : 0), decode: (value) => (value ? value / 10 : null) },
  { name: "centroid", type: "uint16", encode: (frame) => clampWord(frame.centroid), decode: (value) => value },
  { name: "db", type: "uint8", encode: (frame) => clampByte(frame.db + 100), decode: (value) => value - 100 },
  { name: "tension", type: "uint8", encode: (frame) => clampByte(frame.tension * 255), decode: (value) => value / 255 },
  {
    name: "flags",
    type: "uint8",
    encode: (frame) => (frame.isActive ? 1 : 0) | (frame.onset ? 2 : 0) | (frame.segmentBoundary ? 4 : 0) | (frame.isVoiced ? 8 : 0),
    decode: (value) => value,
  },
  { name: "syllableRate", type: "uint8", encode: (frame) => clampByte(frame.syllableRate * 10), decode: (value) => value / 10 },
  { name: "hnr", type: "uint8", encode: (frame) => clampByte(frame.hnr + 50), decode: (value) => value - 50 },
  { name: "flatness", type: "uint8", encode: (frame) => clampByte(frame.flatness * 255), decode: (value) => value / 255 },
  { name: "attackMs", type: "uint8", encode: (frame) => (frame.attackMs == null ? ATTACK_NONE : Math.min(254, clampByte(frame.attackMs))), decode: (value) => (value === ATTACK_NONE ? null : value) },
  { name: "source", type: "uint8", encode: (frame) => Math.max(0, SOURCES.indexOf(frame.source)), decode: (value) => SOURCES[value] ?? "silence" },
  { name: "emotion", type: "uint8", encode: (frame) => (frame.emotionIndex == null ? EMOTION_NONE : frame.emotionIndex), decode: (value) => (value === EMOTION_NONE ? null : value) },
];

function encodeFeatures(frames) {
  const layout = [];
  let size = 0;
  for (const channel of CHANNELS) {
    layout.push({ name: channel.name, type: channel.type, offset: size });
    size += frames.length * BYTES[channel.type];
  }
  const buffer = new ArrayBuffer(size);
  CHANNELS.forEach((channel, index) => {
    const values = new ARRAYS[channel.type](buffer, layout[index].offset, frames.length);
    frames.forEach((frame, frameIndex) => {
      values[frameIndex] = channel.encode(frame);
    });
  });
  return { bytes: new Uint8Array(buffer), layout };
}

function decodeFeatures(bytes, layout, count) {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const frames = Array.from({ length: count }, () => ({}));
  for (const entry of layout) {
    const channel = CHANNELS.find((candidate) => candidate.name === entry.name);
    if (!channel) continue;
    const values = new ARRAYS[entry.type](buffer, entry.offset, count);
    values.forEach((value, index) => {
      frames[index][entry.name] = channel.decode(value);
    });
  }
  for (const frame of frames) {
    frame.isActive = Boolean(frame.flags & 1);
    frame.onset = Boolean(frame.flags & 2);
    frame.segmentBoundary = Boolean(frame.flags & 4);
    frame.isVoiced = Boolean(frame.flags & 8);
  }
  return frames;
}

const extensionForMime = (mime) => (mime.includes("mp4") || mime.includes("aac") ? "m4a" : mime.includes("mpeg") ? "mp3" : mime.includes("wav") ? "wav" : "webm");

export async function buildDetrioFile({ audioBlob, frames, subtitles, look, source, sourceName, language, previewBlob }) {
  const audioMime = audioBlob.type || "audio/webm";
  const audioName = `audio.${extensionForMime(audioMime)}`;
  const { bytes: featureBytes, layout } = encodeFeatures(frames);
  const durationMs = frames.length ? frames[frames.length - 1].timeMs : 0;
  const meta = {
    format: DETRIO_FORMAT,
    version: DETRIO_VERSION,
    createdAt: new Date().toISOString(),
    source,
    sourceName,
    language,
    durationMs,
    look,
    audio: { file: audioName, mime: audioMime },
    features: { file: "features.bin", frameCount: frames.length, channels: layout, emotionOrder: "EMOTIONS in prototypes/voice-line/src/config/emotions.js" },
    subtitles: { file: "subtitles.json", count: subtitles.length },
    preview: previewBlob ? "preview.png" : null,
  };
  const entries = {
    "meta.json": strToU8(JSON.stringify(meta, null, 2)),
    [audioName]: [new Uint8Array(await audioBlob.arrayBuffer()), { level: 0 }],
    "features.bin": [featureBytes, { level: 9 }],
    "subtitles.json": strToU8(JSON.stringify(subtitles)),
  };
  if (previewBlob) entries["preview.png"] = [new Uint8Array(await previewBlob.arrayBuffer()), { level: 0 }];
  return new Blob([zipSync(entries, { level: 9 })], { type: "application/zip" });
}

export async function isDetrioFile(file) {
  if (file.name.toLowerCase().endsWith(DETRIO_EXTENSION)) return true;
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  return head[0] === 0x50 && head[1] === 0x4b;
}

export async function readDetrioFile(file) {
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
  if (!entries["meta.json"]) throw new Error("not a Detrio graph file");
  const meta = JSON.parse(strFromU8(entries["meta.json"]));
  if (meta.format !== DETRIO_FORMAT) throw new Error("not a Detrio graph file");
  const audioBytes = entries[meta.audio.file];
  const audioFile = new File([audioBytes], `${meta.sourceName || "graph"}.${meta.audio.file.split(".").pop()}`, { type: meta.audio.mime });
  const frames = decodeFeatures(entries[meta.features.file], meta.features.channels, meta.features.frameCount);
  const subtitles = entries[meta.subtitles?.file] ? JSON.parse(strFromU8(entries[meta.subtitles.file])) : [];
  return { meta, audioFile, frames, subtitles };
}

export function detrioFileName(label) {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
  const slug = String(label || "graph").replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-").slice(0, 40);
  return `detrio-${slug}-${stamp}${DETRIO_EXTENSION}`;
}
