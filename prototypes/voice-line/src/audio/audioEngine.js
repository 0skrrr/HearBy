export const SAMPLE_RATE = 48000;
export const FFT_SIZE = 2048;

const ROOM_NOISE_LEVEL = 0.035;

function createPinkNoiseBuffer(context, seconds) {
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let slow = 0;
  let medium = 0;
  let fast = 0;
  for (let index = 0; index < samples.length; index++) {
    const white = Math.random() * 2 - 1;
    slow = 0.99765 * slow + white * 0.099;
    medium = 0.963 * medium + white * 0.2965;
    fast = 0.57 * fast + white * 1.0526;
    samples[index] = (slow + medium + fast + white * 0.1848) * 0.12;
  }
  return buffer;
}

export function createWhiteNoiseBuffer(context, seconds) {
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
  return buffer;
}

function createAnalyser(context) {
  const analyser = context.createAnalyser();
  analyser.fftSize = FFT_SIZE;
  analyser.smoothingTimeConstant = 0;
  return analyser;
}

export function createAudioEngine() {
  const engine = {
    context: null,
    sourceBus: null,
    panner: null,
    master: null,
    analyser: null,
    leftAnalyser: null,
    rightAnalyser: null,
    speakerOutput: null,
    roomNoise: null,
    activeNodes: [],
    loopTimer: null,
    microphoneStream: null,
    subtitleOutput: null,
  };

  engine.ensureStarted = () => {
    if (engine.context) return engine.context;
    const context = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SAMPLE_RATE });

    const sourceBus = context.createGain();
    const panner = context.createStereoPanner();
    const master = context.createGain();
    master.channelCount = 2;
    master.channelCountMode = "explicit";
    sourceBus.connect(panner);
    panner.connect(master);

    const analyser = createAnalyser(context);
    const splitter = context.createChannelSplitter(2);
    const leftAnalyser = createAnalyser(context);
    const rightAnalyser = createAnalyser(context);
    master.connect(analyser);
    master.connect(splitter);
    splitter.connect(leftAnalyser, 0);
    splitter.connect(rightAnalyser, 1);

    const speakerOutput = context.createGain();
    master.connect(speakerOutput);
    speakerOutput.connect(context.destination);

    const noiseSource = context.createBufferSource();
    noiseSource.buffer = createPinkNoiseBuffer(context, 3);
    noiseSource.loop = true;
    const roomNoise = context.createGain();
    roomNoise.gain.value = 0;
    noiseSource.connect(roomNoise);
    roomNoise.connect(master);
    noiseSource.start();

    Object.assign(engine, { context, sourceBus, panner, master, analyser, leftAnalyser, rightAnalyser, speakerOutput, roomNoise });
    return context;
  };

  engine.track = (...nodes) => {
    engine.activeNodes.push(...nodes);
  };

  engine.stopSources = () => {
    clearTimeout(engine.loopTimer);
    for (const node of engine.activeNodes) {
      try {
        if (node.stop) node.stop();
      } catch (error) {
        node.stopped = true;
      }
      try {
        node.disconnect();
      } catch (error) {
        node.disconnected = true;
      }
    }
    engine.activeNodes = [];
    if (engine.microphoneStream) {
      engine.microphoneStream.getTracks().forEach((track) => track.stop());
      engine.microphoneStream = null;
    }
  };

  engine.subtitleTrack = () => {
    engine.ensureStarted();
    if (!engine.subtitleOutput) {
      engine.subtitleOutput = engine.context.createMediaStreamDestination();
      engine.master.connect(engine.subtitleOutput);
    }
    return engine.subtitleOutput.stream.getAudioTracks()[0];
  };

  engine.setSpeakerOutput = (enabled) => {
    if (engine.speakerOutput) engine.speakerOutput.gain.value = enabled ? 1 : 0;
  };

  engine.setRoomNoise = (enabled) => {
    engine.ensureStarted();
    engine.roomNoise.gain.setTargetAtTime(enabled ? ROOM_NOISE_LEVEL : 0, engine.context.currentTime, 0.1);
  };

  engine.setPan = (pan, smoothingSeconds) => {
    engine.ensureStarted();
    engine.panner.pan.setTargetAtTime(pan, engine.context.currentTime, smoothingSeconds);
  };

  return engine;
}
