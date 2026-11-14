import { byId } from "./dom.js";
import { createRouter } from "./router.js";
import { loadAppSettings, saveAppSettings, loadLook, saveLook } from "./storage.js";
import { createGraphHost } from "./graph/graphHost.js";
import { createSubtitles } from "./speech/subtitles.js";
import { createAiTone } from "./graph/aiTone.js";
import { createShowcaseScreen } from "./screens/showcase.js";
import { createLegendScreen } from "./screens/legend.js";
import { createCustomizeScreen } from "./screens/customize.js";
import { createOverlayScreen } from "./screens/overlay.js";
import { createGraphFileScreen } from "./screens/graphFile.js";
import { createLearnScreen } from "./screens/learn.js";
import { loadProgress } from "./learn/progress.js";
import { canRecordVideo } from "./graph/graphExport.js";
import { applyPageTranslations, connectLanguageButtons } from "./i18n/language.js";

const look = loadLook();
look.view = "line";
const settings = loadAppSettings();
const progress = loadProgress();
const graph = createGraphHost({ getLook: () => look, getSettings: () => settings });
const subtitles = createSubtitles({ graph });
graph.aiTone = createAiTone({ subtitles, graph });
const screens = {};
const router = createRouter(screens);

const finishOnboarding = () => {
  settings.hasFinishedOnboarding = true;
  saveAppSettings(settings);
  router.go("overlay");
};

Object.assign(screens, {
  showcase: createShowcaseScreen({ graph, settings, saveSettings: saveAppSettings }),
  legend: createLegendScreen({ look, settings, saveSettings: saveAppSettings }),
  customize: createCustomizeScreen({ graph, look, settings, saveLook, saveSettings: saveAppSettings, onFinishOnboarding: finishOnboarding }),
  overlay: createOverlayScreen({ graph, router, settings, saveSettings: saveAppSettings, subtitles, progress, getLook: () => look }),
  "graph-file": createGraphFileScreen({ graph, subtitles, getLook: () => look }),
  learn: createLearnScreen({ router, progress }),
});

byId("settings-replay-onboarding").addEventListener("click", () => router.go("onboarding"));
byId("settings-record").hidden = !canRecordVideo();

const SCREENS_WITH_GRAPH = new Set(["showcase", "customize", "overlay", "graph-file"]);
router.onShow = (name) => {
  if (!SCREENS_WITH_GRAPH.has(name) && graph.sourceMode === "demo") graph.stop();
};

applyPageTranslations();
connectLanguageButtons();
graph.applyTheme(look.theme);
router.replace(settings.hasFinishedOnboarding ? "overlay" : "onboarding");

window.detrioApp = { graph, look, settings, router, subtitles, progress };
