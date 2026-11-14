import { byId } from "./dom.js";
import { EMOTIONS, findEmotion } from "../config/emotions.js";
import { VOICE_SCENARIOS } from "../config/demoVoices.js";
import { ELEMENT_CARDS } from "../config/elementCards.js";
import { SCENE_VIEWS } from "../render/sceneViews.js";

const QUESTION_DOT_COLOR = "#ff6200";
const MUSIC_DOT = "conic-gradient(red,yellow,lime,cyan,blue,magenta,red)";

export function buildDemoButtons() {
  const voiceButtons = Object.entries(VOICE_SCENARIOS).map(([key, voice]) => {
    const dotColor = voice.emotion ? findEmotion(voice.emotion).color : QUESTION_DOT_COLOR;
    return `<button data-demo="${key}"><span class="dot" style="background:${dotColor}"></span>${voice.name}</button>`;
  });
  const musicButton = `<button data-demo="music"><span class="dot" style="background:${MUSIC_DOT}"></span>Music</button>`;
  byId("demo-buttons").insertAdjacentHTML("beforeend", voiceButtons.join("") + musicButton);
}

export function buildElementCards() {
  byId("element-cards").innerHTML = ELEMENT_CARDS.map(
    (card) => `
    <div class="card" data-card="${card.key}">
      <div class="card-top"><h3>${card.title}</h3><button class="toggle on" data-mapping="${card.key}">on</button></div>
      <div class="card-value" id="value-${card.key}">—</div>
      <div class="meter"><i id="meter-${card.key}" style="background:${card.meterColor}"></i></div>
      ${card.miniChart ? `<canvas class="mini-chart" id="mini-${card.miniChart}"></canvas>` : ""}
      <div class="card-numbers" id="numbers-${card.key}"></div>
      <div class="card-mapping">${card.mapping}</div>
    </div>`,
  ).join("");
}

export function buildEmotionBars() {
  byId("emotion-bars").innerHTML = EMOTIONS.map(
    (emotion) => `
    <div class="emotion-bar" id="emotion-bar-${emotion.key}" title="${emotion.sounds}">
      <span class="emotion-bar-name">${emotion.name}</span>
      <span class="emotion-bar-track"><i style="background:${emotion.color}"></i></span>
      <span class="emotion-bar-value">0%</span>
    </div>`,
  ).join("");
}

export function buildViewButtons() {
  const views = [{ id: "line", title: "Voice Line" }, ...SCENE_VIEWS];
  byId("view-buttons").insertAdjacentHTML("beforeend", views.map((view) => `<button data-view="${view.id}">${view.title}</button>`).join(""));
}

export function describeView(viewId) {
  const view = SCENE_VIEWS.find((candidate) => candidate.id === viewId);
  if (!view) {
    byId("view-description").innerHTML =
      "<b>Voice Line</b> — pitch is height, loudness is thickness, harsh voice makes jagged edges, breathy voice glows. The tone guess is only a small hint. Style options are under 🎨 Customize look.";
    return;
  }
  const mappingList = view.mappings.map(([element, effect]) => `<span><b>${element}:</b> ${effect}</span>`).join("");
  byId("view-description").innerHTML =
    `<b>${view.title}</b> — ${view.description} <i>Best for: ${view.bestFor}.</i>` +
    `<div class="view-mappings">${mappingList}</div>`;
}

let phraseBannerTimer = null;

export function showPhraseBanner(text) {
  const banner = byId("phrase-banner");
  banner.textContent = text;
  banner.classList.add("show");
  clearTimeout(phraseBannerTimer);
  phraseBannerTimer = setTimeout(() => banner.classList.remove("show"), 2200);
}
