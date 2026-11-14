const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.2.0";
const SENTIMENT_MODEL = "Xenova/distilbert-base-uncased-finetuned-sst-2-english";
const IRONY_MODEL = "Xenova/twitter-roberta-base-irony";

let loading = null;

function report(message) {
  self.postMessage(message);
}

async function loadModels() {
  report({ type: "status", stage: "loading" });
  const { pipeline } = await import(TRANSFORMERS_URL);
  const options = {
    dtype: "q8",
    progress_callback: (progress) => {
      if (progress.status === "progress") report({ type: "status", stage: "downloading", file: progress.file, progress: progress.progress });
    },
  };
  const sentiment = await pipeline("text-classification", SENTIMENT_MODEL, options);
  const irony = await pipeline("text-classification", IRONY_MODEL, options);
  report({ type: "status", stage: "ready" });
  return { sentiment, irony };
}

function probabilityOf(results, isWantedLabel) {
  const best = Array.isArray(results) ? results[0] : results;
  return isWantedLabel(best.label) ? best.score : 1 - best.score;
}

const isPositiveLabel = (label) => /pos/i.test(label) || label === "LABEL_1";
const isIronyLabel = (label) => (/irony/i.test(label) && !/non/i.test(label)) || label === "LABEL_1";

async function ensureModels() {
  loading = loading || loadModels();
  try {
    return await loading;
  } catch (error) {
    loading = null;
    throw error;
  }
}

self.onmessage = async ({ data }) => {
  try {
    const models = await ensureModels();
    if (data.type !== "analyse") return;
    const sentiment = await models.sentiment(data.text);
    const irony = await models.irony(data.text);
    report({
      type: "result",
      id: data.id,
      positive: probabilityOf(sentiment, isPositiveLabel),
      irony: probabilityOf(irony, isIronyLabel),
    });
  } catch (error) {
    report({ type: "error", id: data.id, message: String(error && error.message ? error.message : error) });
  }
};
