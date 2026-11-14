import { MUSIC_CLIP } from "../config/demoVoices.js";

const START_DELAY_SECONDS = 0.08;
const midiToHz = (note) => 440 * Math.pow(2, (note - 69) / 12);

function scheduleChords(context, output, startTime, beatSeconds, nodes) {
  MUSIC_CLIP.chordMidiNotes.forEach((chord, chordIndex) => {
    const chordStart = startTime + chordIndex * beatSeconds * 4;
    for (const note of chord) {
      const oscillator = context.createOscillator();
      oscillator.type = "triangle";
      oscillator.frequency.value = midiToHz(note - 12);
      const envelope = context.createGain();
      envelope.gain.value = 0;
      oscillator.connect(envelope);
      envelope.connect(output);
      envelope.gain.setTargetAtTime(0.12, chordStart, 0.01);
      envelope.gain.setTargetAtTime(0, chordStart + beatSeconds * 4 - 0.05, 0.03);
      oscillator.start(chordStart);
      oscillator.stop(chordStart + beatSeconds * 4 + 0.2);
      nodes.push(oscillator);
    }
  });
}

function scheduleMelody(context, output, startTime, beatSeconds, nodes) {
  const noteSeconds = beatSeconds / 2;
  MUSIC_CLIP.melodyMidiNotes.forEach((note, noteIndex) => {
    const noteStart = startTime + noteIndex * noteSeconds;
    const oscillator = context.createOscillator();
    oscillator.type = "sawtooth";
    oscillator.frequency.value = midiToHz(note);
    const softener = context.createBiquadFilter();
    softener.type = "lowpass";
    softener.frequency.value = 2500;
    const envelope = context.createGain();
    envelope.gain.value = 0;
    oscillator.connect(softener);
    softener.connect(envelope);
    envelope.connect(output);
    envelope.gain.setTargetAtTime(0.35, noteStart, 0.005);
    envelope.gain.setTargetAtTime(0.15, noteStart + 0.05, 0.08);
    envelope.gain.setTargetAtTime(0, noteStart + noteSeconds - 0.02, 0.01);
    oscillator.start(noteStart);
    oscillator.stop(noteStart + noteSeconds + 0.1);
    nodes.push(oscillator);
  });
}

export function playMusicClip(engine, isStillPlaying) {
  const context = engine.context;
  const beatSeconds = 60 / MUSIC_CLIP.beatsPerMinute;

  const playLoop = () => {
    const startTime = context.currentTime + START_DELAY_SECONDS;
    const output = context.createGain();
    output.gain.value = 0.5;
    output.connect(engine.sourceBus);
    const nodes = [output];
    scheduleChords(context, output, startTime, beatSeconds, nodes);
    scheduleMelody(context, output, startTime, beatSeconds, nodes);
    engine.track(...nodes);
    const msUntilNextLoop = (startTime + 16 * beatSeconds - context.currentTime) * 1000;
    engine.loopTimer = setTimeout(() => {
      if (!isStillPlaying()) return;
      engine.activeNodes = [];
      playLoop();
    }, msUntilNextLoop);
  };

  playLoop();
}
