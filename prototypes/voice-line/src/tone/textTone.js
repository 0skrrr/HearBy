import { readWordsTone } from "./lexiconTone.js";

const ANALYSE_TIMEOUT_MS = 20000;

export function createTextTone({ onStatus }) {
  const textTone = { state: "idle", progress: 0 };
  const pending = new Map();
  let worker = null;
  let nextId = 1;

  const setState = (state, detail = "") => {
    textTone.state = state;
    onStatus(state, detail);
  };

  const handleMessage = ({ data }) => {
    if (data.type === "status") {
      if (data.stage === "ready") setState("ready");
      else if (data.stage === "downloading") {
        textTone.progress = Math.round(data.progress || 0);
        setState("downloading", `${textTone.progress} %`);
      } else setState("loading");
      return;
    }
    const request = pending.get(data.id);
    if (data.type === "error") {
      setState("failed", data.message);
      if (request) request.reject(new Error(data.message));
    } else if (request) {
      request.resolve(data);
    }
    pending.delete(data.id);
  };

  const ensureWorker = () => {
    if (worker) return worker;
    worker = new Worker(new URL("./textToneWorker.js", import.meta.url), { type: "module" });
    worker.addEventListener("message", handleMessage);
    worker.addEventListener("error", () => setState("failed", "the model worker could not start"));
    return worker;
  };

  textTone.load = () => {
    if (textTone.state === "idle" || textTone.state === "failed") {
      setState("loading");
      ensureWorker().postMessage({ type: "load" });
    }
  };

  const askModels = (text) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ensureWorker().postMessage({ type: "analyse", id, text });
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          reject(new Error("the text models took too long"));
        }
      }, ANALYSE_TIMEOUT_MS);
    });

  textTone.analyse = async (text, { useModels }) => {
    const fromWords = readWordsTone(text);
    if (!useModels || textTone.state === "failed") return fromWords;
    try {
      const fromModels = await askModels(text);
      return {
        ...fromWords,
        source: "text models",
        positive: fromModels.positive,
        irony: Math.max(fromModels.irony, fromWords.hasIronyPhrase ? 0.6 : 0),
      };
    } catch (error) {
      return fromWords;
    }
  };

  return textTone;
}
