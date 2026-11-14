import { createEngine, listMicrophones, playFile, startMic, type AudioInput, type ChunkHandler, type FeatureEngine, type SoundFeatures } from "@detrio/core";
import { renderPanels } from "./panels";

const panels = document.querySelector<HTMLElement>("#panels")!;
const micButton = document.querySelector<HTMLButtonElement>("#mic")!;
const allMicsButton = document.querySelector<HTMLButtonElement>("#mics")!;
const fileInput = document.querySelector<HTMLInputElement>("#file")!;
const stopButton = document.querySelector<HTMLButtonElement>("#stop")!;

let input: AudioInput | null = null;
let latest: SoundFeatures | null = null;

function draw(): void {
  if (latest) {
    renderPanels(panels, latest);
    latest = null;
  }
  requestAnimationFrame(draw);
}

async function stop(): Promise<void> {
  await input?.stop();
  input = null;
}

async function run(start: (onChunk: ChunkHandler) => Promise<AudioInput>): Promise<void> {
  await stop();
  let engine: FeatureEngine | null = null;
  input = await start((chunk, sampleRate) => {
    if (!engine) {
      engine = createEngine({ sampleRate });
      engine.subscribe((features) => {
        latest = features;
      });
    }
    engine.push(chunk);
  });
}

micButton.addEventListener("click", () => {
  void run((onChunk) => startMic(onChunk));
});

allMicsButton.addEventListener("click", () => {
  void run(async (onChunk) => {
    const devices = await listMicrophones();
    return startMic(onChunk, { deviceIds: devices
        .map((device) => device.deviceId)
        .filter((deviceId) => deviceId !== "default" && deviceId !== "communications") });
  });
});

fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (file) {
    void run((onChunk) => playFile(file, onChunk));
  }
  fileInput.value = "";
});

stopButton.addEventListener("click", () => {
  void stop();
});

requestAnimationFrame(draw);
