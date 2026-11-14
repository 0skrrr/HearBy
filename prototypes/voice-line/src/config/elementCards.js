export const ELEMENT_CARDS = [
  {
    key: "pitch", title: "1 · Pitch & melody", meterColor: "#9ad0ff",
    mapping: "Intonation.<br>→ line <b>height</b>; arrow = <b>rising / falling</b>; banner at phrase end.",
  },
  {
    key: "rhythm", title: "2 · Rhythm & tempo", meterColor: "#f7f7f7",
    mapping: "Speech rate, beat.<br>→ <b>pulses</b> + <b>beat marks</b> at the bottom; fast speech <b>scrolls faster</b>.",
  },
  {
    key: "dynamics", title: "3 · Dynamics", meterColor: "#c9b6ff",
    mapping: "Stress, loudness.<br>→ line <b>thickness</b>; getting louder/softer = <b>swell</b> of the tip.",
  },
  {
    key: "timbre", title: "4 · Timbre", meterColor: "#ffb36b", miniChart: "mfcc",
    mapping: "Voice brightness and tension.<br>→ <b>jagged edges</b> when bright/harsh; spectral flux = <b>shimmer</b>; tension sets the <b>line colour</b> (relaxed → tense).",
  },
  {
    key: "harmony", title: "5 · Harmony", meterColor: "#ffd84d", miniChart: "chroma",
    mapping: "Vocal tension / clarity.<br>→ clear voice = <b>glossy core</b>; noisy, breathy voice = <b>soft glow</b>.",
  },
  {
    key: "articulation", title: "6 · Articulation", meterColor: "#ff7ad1",
    mapping: "How crisply syllables start.<br>→ sharp attack = orange <b>spike</b> + orange <b>▲ mark</b>; soft attack = <b>● mark</b>.",
  },
  {
    key: "texture", title: "7 · Texture", meterColor: "#9aa3b5",
    mapping: "Acoustic environment.<br>→ background <b>grain</b>: noisier room = more grain.",
  },
  {
    key: "form", title: "8 · Form", meterColor: "#c9c2bd",
    mapping: "Phrasing, pauses, turns.<br>→ <b>pause length</b> labels in gaps; new section = <b>dashed divider</b>.",
  },
];
