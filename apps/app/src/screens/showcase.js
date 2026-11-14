import { byId, all, setPressed } from "../dom.js";
import { t, onLanguageChange } from "../i18n/language.js";

const SARCASM_DEMO = "sarcasm";
const SARCASM_VOICE = "bored";
const SARCASM_REFRESH_MS = 1500;

export function createShowcaseScreen({ graph, settings, saveSettings }) {
  let sarcasmTimer = 0;
  const stopSarcasm = () => {
    clearInterval(sarcasmTimer);
    sarcasmTimer = 0;
    const box = byId("stage-subtitles");
    if (box.dataset.demo) {
      box.hidden = true;
      delete box.dataset.demo;
    }
  };
  const playSarcasm = () => {
    graph.playDemo(SARCASM_VOICE);
    const box = byId("stage-subtitles");
    box.dataset.demo = "sarcasm";
    box.querySelector(".subtitle-final").textContent = t("showcase.sarcasmLine");
    box.querySelector(".subtitle-interim").textContent = "";
    box.querySelector(".subtitle-note").textContent = "";
    box.hidden = false;
    const refresh = () => {
      if (graph.sourceMode !== "demo" || graph.sourceName !== SARCASM_VOICE) return stopSarcasm();
      if (graph.aiTone) graph.aiTone.answer = { emotion: "happy", sarcasm: 0.85, at: performance.now() };
    };
    refresh();
    sarcasmTimer = setInterval(refresh, SARCASM_REFRESH_MS);
  };
  const voices = byId("showcase-voices");
  const extras = byId("showcase-extras");
  const microphoneButton = byId("showcase-microphone");
  const note = byId("showcase-note");

  const renderVoices = () => {
    const demos = graph.demoKeys().map((key) => `<button data-demo="${key}">${graph.demoName(key)}</button>`);
    demos.push(`<button data-demo="${SARCASM_DEMO}">${t("showcase.sarcasm")}</button>`);
    voices.innerHTML = demos.join("");
  };
  renderVoices();

  const extraState = {
    playSound: () => settings.playSound,
    roomNoise: () => graph.roomNoiseOn,
  };

  const refreshPressed = () => {
    for (const button of all("[data-demo]", voices)) {
      const name = button.dataset.demo === SARCASM_DEMO ? SARCASM_VOICE : button.dataset.demo;
      const isSarcasmPlaying = Boolean(sarcasmTimer);
      setPressed(button, graph.sourceMode === "demo" && graph.sourceName === name && (button.dataset.demo === SARCASM_DEMO) === isSarcasmPlaying);
    }
    setPressed(microphoneButton, graph.sourceMode === "microphone");
    for (const button of all("[data-extra]", extras)) setPressed(button, extraState[button.dataset.extra]());
    extras.querySelector('[data-extra="playSound"]').textContent = settings.playSound ? t("showcase.soundOn") : t("showcase.soundOff");
  };

  voices.addEventListener("click", (event) => {
    const button = event.target.closest("[data-demo]");
    if (!button) return;
    stopSarcasm();
    if (button.dataset.demo === SARCASM_DEMO) playSarcasm();
    else graph.playDemo(button.dataset.demo);
    note.textContent = button.dataset.demo === SARCASM_DEMO ? t("showcase.sarcasmNote") : "";
    refreshPressed();
  });
  microphoneButton.addEventListener("click", async () => {
    stopSarcasm();
    try {
      await graph.listen();
      note.textContent = t("showcase.talk");
    } catch (error) {
      note.textContent = t("showcase.micBlocked");
    }
    refreshPressed();
  });
  byId("showcase-stop").addEventListener("click", () => {
    stopSarcasm();
    graph.stop();
    refreshPressed();
  });
  extras.addEventListener("click", (event) => {
    const button = event.target.closest("[data-extra]");
    if (!button) return;
    const extra = button.dataset.extra;
    if (extra === "playSound") {
      settings.playSound = !settings.playSound;
      saveSettings(settings);
      graph.applySound();
    } else if (extra === "roomNoise") {
      graph.setRoomNoise(!graph.roomNoiseOn);
      note.textContent = graph.roomNoiseOn ? t("showcase.noiseNote") : "";
    }
    refreshPressed();
  });

  let cameFromSettings = false;
  const renderActions = () => {
    byId("showcase-step").hidden = cameFromSettings;
    byId("showcase-actions").innerHTML = cameFromSettings
      ? `<button class="primary" data-go="settings">${t("common.back")}</button>`
      : `<button class="ghost" data-go="onboarding">${t("common.back")}</button><button class="primary" data-go="legend">${t("common.next")}</button>`;
  };

  onLanguageChange(() => {
    renderActions();
    if (sarcasmTimer) byId("stage-subtitles").querySelector(".subtitle-final").textContent = t("showcase.sarcasmLine");
    renderVoices();
    note.textContent = "";
    refreshPressed();
  });

  return {
    enter: ({ from } = {}) => {
      cameFromSettings = from === "settings";
      renderActions();
      graph.mount(document.querySelector('[data-graph-slot="showcase"]'));
      refreshPressed();
    },
    leave: () => {
      stopSarcasm();
      if (graph.roomNoiseOn) graph.setRoomNoise(false);
    },
  };
}
