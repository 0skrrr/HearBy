import { all } from "./dom.js";

export function createRouter(screens) {
  const sections = Object.fromEntries(all("[data-screen]").map((section) => [section.dataset.screen, section]));
  const router = { current: null, params: {} };

  const show = (name, params) => {
    if (!sections[name]) return;
    if (router.current && router.current !== name) screens[router.current]?.leave?.();
    for (const [key, section] of Object.entries(sections)) section.hidden = key !== name;
    router.current = name;
    router.params = params;
    screens[name]?.enter?.(params);
    router.onShow?.(name);
  };

  router.go = (name, params = {}) => {
    history.pushState({ name, params }, "", `#${name}`);
    show(name, params);
  };

  router.replace = (name, params = {}) => {
    history.replaceState({ name, params }, "", `#${name}`);
    show(name, params);
  };

  window.addEventListener("popstate", (event) => {
    const state = event.state || { name: location.hash.slice(1), params: {} };
    show(state.name, state.params || {});
  });

  document.addEventListener("click", (event) => {
    const target = event.target.closest("[data-go]");
    if (!target) return;
    const params = {};
    if (target.dataset.from) params.from = target.dataset.from;
    if (target.dataset.record) params.record = true;
    if (target.dataset.capture) params.capture = true;
    router.go(target.dataset.go, params);
  });

  return router;
}
