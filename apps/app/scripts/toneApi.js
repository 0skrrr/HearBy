const TONE_PATH = "/api/tone";
const GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = "openai/gpt-oss-20b";
const MAX_REQUEST_BYTES = 20000;
const MAX_LINE_CHARACTERS = 400;
const UPSTREAM_TIMEOUT_MS = 15000;
const EMOTION_KEYS = ["calm", "happy", "excited", "angry", "fear", "surprise", "sad", "bored", "tender"];

const INSTRUCTIONS = [
  "You help deaf and autistic people notice the tone behind spoken words.",
  "You get the last line someone said, the lines before it, and how their voice sounded.",
  `Pick the emotion the last line most likely carries, from exactly this list: ${EMOTION_KEYS.join(", ")}.`,
  "Use both the words and the voice. If the words and the voice disagree, say so through the sarcasm value.",
  "Only give a high sarcasm value when the words, the context or the voice clearly point to it.",
  'Answer with JSON only: {"emotion": one word from the list, "sarcasm": number from 0 to 1}.',
].join(" ");

const cleanLine = (value) => String(value ?? "").trim().slice(0, MAX_LINE_CHARACTERS);

function buildMessages(payload) {
  const context = (Array.isArray(payload.context) ? payload.context : []).map(cleanLine).filter(Boolean).slice(-3);
  const voice = (Array.isArray(payload.voice) ? payload.voice : []).map(cleanLine).filter(Boolean).slice(0, 8);
  const lines = [`Language: ${cleanLine(payload.language) || "unknown"}`];
  if (context.length) lines.push("Earlier lines:", ...context.map((line) => `- ${line}`));
  lines.push(`Last line: ${cleanLine(payload.text)}`);
  lines.push(`Voice on the last line: ${voice.length ? voice.join(", ") : "nothing unusual measured"}`);
  return [
    { role: "system", content: INSTRUCTIONS },
    { role: "user", content: lines.join("\n") },
  ];
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_REQUEST_BYTES) {
        reject(new Error("request too large"));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

function send(response, status, body) {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json");
  response.end(JSON.stringify(body));
}

async function askGroq(payload, { apiKey, model }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const upstream = await fetch(GROQ_CHAT_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: buildMessages(payload), temperature: 0.2, response_format: { type: "json_object" } }),
      signal: controller.signal,
    });
    if (!upstream.ok) throw new Error(`Groq answered ${upstream.status}`);
    const data = await upstream.json();
    const answer = JSON.parse(data.choices?.[0]?.message?.content || "{}");
    const emotion = String(answer.emotion || "").toLowerCase();
    if (!EMOTION_KEYS.includes(emotion)) throw new Error("Groq gave no known emotion");
    return { emotion, sarcasm: Math.min(1, Math.max(0, Number(answer.sarcasm) || 0)) };
  } finally {
    clearTimeout(timer);
  }
}

function toneMiddleware(getSettings) {
  return async (request, response, next) => {
    if (request.url !== TONE_PATH) return next();
    if (request.method !== "POST") return send(response, 405, { error: "use POST" });
    const settings = getSettings();
    if (!settings.apiKey) return send(response, 503, { error: "GROQ_API_KEY is not set" });
    try {
      const payload = JSON.parse((await readBody(request)) || "{}");
      if (!cleanLine(payload.text)) return send(response, 400, { error: "no text" });
      send(response, 200, await askGroq(payload, settings));
    } catch (error) {
      send(response, 502, { error: String(error?.message || error) });
    }
  };
}

export function toneApi(env) {
  const getSettings = () => ({ apiKey: env.GROQ_API_KEY || process.env.GROQ_API_KEY, model: env.GROQ_MODEL || process.env.GROQ_MODEL || DEFAULT_MODEL });
  return {
    name: "detrio-tone-api",
    configureServer(server) {
      server.middlewares.use(toneMiddleware(getSettings));
    },
    configurePreviewServer(server) {
      server.middlewares.use(toneMiddleware(getSettings));
    },
  };
}
