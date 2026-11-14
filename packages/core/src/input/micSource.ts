export type ChunkHandler = (channels: Float32Array[], sampleRate: number) => void;

export interface AudioInput {
  readonly context: AudioContext;
  readonly channelCount: number;
  stop(): Promise<void>;
}

export interface MicOptions {
  deviceIds?: readonly string[];
}

export interface MicDevice {
  deviceId: string;
  label: string;
}

const CHUNK_SIZE = 1024;

function constraintsFor(deviceId: string | undefined): MediaTrackConstraints {
  return {
    deviceId: deviceId ? { exact: deviceId } : undefined,
    channelCount: { ideal: 8 },
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  };
}

export async function listMicrophones(): Promise<MicDevice[]> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((device) => device.kind === "audioinput")
    .map((device) => ({ deviceId: device.deviceId, label: device.label }));
}

export function readChannels(buffer: AudioBuffer): Float32Array[] {
  return Array.from({ length: buffer.numberOfChannels }, (_, index) => new Float32Array(buffer.getChannelData(index)));
}

export async function startMic(onChunk: ChunkHandler, options: MicOptions = {}): Promise<AudioInput> {
  const ids = options.deviceIds && options.deviceIds.length > 0 ? [...options.deviceIds] : [undefined];
  const streams = await Promise.all(
    ids.map((deviceId) => navigator.mediaDevices.getUserMedia({ audio: constraintsFor(deviceId) })),
  );
  const context = new AudioContext();
  const counts = streams.map((stream) => stream.getAudioTracks()[0]?.getSettings().channelCount ?? 1);
  const channelCount = counts.reduce((total, count) => total + count, 0);
  const merger = context.createChannelMerger(channelCount);
  const nodes: AudioNode[] = [merger];
  let offset = 0;
  streams.forEach((stream, index) => {
    const count = counts[index]!;
    const source = context.createMediaStreamSource(stream);
    const splitter = context.createChannelSplitter(count);
    source.connect(splitter);
    for (let channel = 0; channel < count; channel += 1) {
      splitter.connect(merger, channel, offset + channel);
    }
    nodes.push(source, splitter);
    offset += count;
  });
  const processor = context.createScriptProcessor(CHUNK_SIZE, channelCount, 1);
  processor.onaudioprocess = (event) => {
    onChunk(readChannels(event.inputBuffer), context.sampleRate);
  };
  merger.connect(processor);
  processor.connect(context.destination);
  nodes.push(processor);
  return {
    context,
    channelCount,
    async stop() {
      for (const node of nodes) {
        node.disconnect();
      }
      for (const stream of streams) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
      }
      await context.close();
    },
  };
}
