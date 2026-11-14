import { ELEMENT_CARDS } from "@voice-line/config/elementCards.js";
import { tensionStops } from "@voice-line/config/look.js";
import { scaleGradient } from "@voice-line/math.js";
import { byId, all, setPressed } from "../dom.js";
import { t, onLanguageChange } from "../i18n/language.js";

const switchButton = (key, isOn) => `<button class="toggle" data-element="${key}" aria-label="${isOn ? t("common.on") : t("common.off")}"></button>`;

export function createLegendScreen({ look, settings, saveSettings }) {
  const grid = byId("legend-grid");

  const render = () => {
    const elementCards = ELEMENT_CARDS.map(
      (card) => `<article class="legend-card" data-card="${card.key}"><h3>${t(`card.${card.key}.title`)}${switchButton(card.key, settings.elementsOn[card.key])}</h3><p>${t(`card.${card.key}.mapping`)}</p></article>`,
    );
    const tensionCard = `<article class="legend-card" data-card="tension"><h3>${t("legend.tensionTitle")}<button class="toggle" data-tension aria-label="${settings.showTension ? t("common.on") : t("common.off")}"></button></h3>
      <p>${t("legend.tensionText")}</p>
      <div class="legend-scale"><span>${t("stage.relaxed")}</span><i style="background:${scaleGradient(tensionStops(look))}"></i><span>${t("stage.tense")}</span></div></article>`;
    const guessCard = `<article class="legend-card" data-card="emotion"><h3>${t("legend.guessTitle")}${switchButton("emotion", settings.elementsOn.emotion)}</h3>
      <p>${t("legend.guessText")}</p></article>`;
    grid.innerHTML = [...elementCards, tensionCard, guessCard].join("");
    for (const card of all("[data-card]", grid)) {
      const key = card.dataset.card;
      const isOn = key === "tension" ? settings.showTension : settings.elementsOn[key];
      card.classList.toggle("off", !isOn);
      setPressed(card.querySelector(".toggle"), isOn);
    }
  };

  grid.addEventListener("click", (event) => {
    const button = event.target.closest(".toggle");
    if (!button) return;
    if (button.dataset.tension !== undefined) settings.showTension = !settings.showTension;
    else settings.elementsOn[button.dataset.element] = !settings.elementsOn[button.dataset.element];
    saveSettings(settings);
    render();
  });

  let cameFromSettings = false;
  const renderActions = () => {
    byId("legend-actions").innerHTML = cameFromSettings
      ? `<button class="primary" data-go="settings">${t("common.back")}</button>`
      : `<button class="ghost" data-go="showcase">${t("common.back")}</button><button class="primary" data-go="customize">${t("common.next")}</button>`;
  };
  onLanguageChange(() => {
    renderActions();
    render();
  });

  return {
    enter: ({ from }) => {
      cameFromSettings = from === "settings";
      byId("legend-step").hidden = cameFromSettings;
      renderActions();
      render();
    },
  };
}
