const RISING_SEMITONES = 2.5;
const FALLING_SEMITONES = -2;

export function createPhraseEndingDetector(onPhraseEnded) {
  const detector = { wasVoiced: false, lastVoicedMs: 0, lastShownMs: 0 };

  detector.reset = () => {
    detector.wasVoiced = false;
  };

  detector.update = ({ features, memory, nowMs, enabled }) => {
    if (features.pitch.f0) {
      detector.wasVoiced = true;
      detector.lastVoicedMs = nowMs;
      return;
    }
    const pauseIsLongEnough = nowMs - detector.lastVoicedMs > 250;
    const notShownRecently = nowMs - detector.lastShownMs > 800;
    if (!detector.wasVoiced || features.form.isActive || !pauseIsLongEnough || !notShownRecently || !enabled) return;

    const tail = memory.frames.filter(
      (frame) => frame.semitones != null && detector.lastVoicedMs - frame.timeMs < 450 && frame.timeMs <= detector.lastVoicedMs + 1,
    );
    if (tail.length > 5 && features.source !== "music") {
      const change = tail[tail.length - 1].semitones - tail[0].semitones;
      if (change > RISING_SEMITONES) onPhraseEnded("↗ Ended rising: often a question");
      else if (change < FALLING_SEMITONES) onPhraseEnded("↘ Ended falling: sounds finished");
      else onPhraseEnded("→ Ended flat");
      detector.lastShownMs = nowMs;
    }
    detector.wasVoiced = false;
  };

  return detector;
}
