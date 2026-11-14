export async function playAudioFile(engine, file) {
  const context = engine.context;
  const buffer = await context.decodeAudioData(await file.arrayBuffer());
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const isStereo = buffer.numberOfChannels >= 2;
  source.connect(isStereo ? engine.master : engine.sourceBus);
  source.start();
  engine.track(source);
  return { isStereo, buffer };
}

export async function startMicrophone(engine) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const source = engine.context.createMediaStreamSource(stream);
  source.connect(engine.sourceBus);
  engine.setSpeakerOutput(false);
  engine.track({ disconnect: () => source.disconnect() });
  engine.microphoneStream = stream;
}
