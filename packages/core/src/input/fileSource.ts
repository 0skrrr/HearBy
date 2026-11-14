import { readChannels, type AudioInput, type ChunkHandler } from "./micSource";

const CHUNK_SIZE = 1024;

export async function playFile(file: Blob, onChunk: ChunkHandler): Promise<AudioInput> {
  const context = new AudioContext();
  const decoded = await context.decodeAudioData(await file.arrayBuffer());
  const source = context.createBufferSource();
  source.buffer = decoded;
  const processor = context.createScriptProcessor(CHUNK_SIZE, decoded.numberOfChannels, 1);
  processor.onaudioprocess = (event) => {
    onChunk(readChannels(event.inputBuffer), context.sampleRate);
  };
  source.connect(processor);
  processor.connect(context.destination);
  source.connect(context.destination);
  source.start();
  return {
    context,
    channelCount: decoded.numberOfChannels,
    async stop() {
      source.stop();
      processor.disconnect();
      source.disconnect();
      await context.close();
    },
  };
}
