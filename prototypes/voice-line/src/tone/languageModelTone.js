const TONE_ENDPOINT = "/api/tone";
const REQUEST_TIMEOUT_MS = 12000;

export async function askLanguageModel({ text, context, voiceWords, language }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(TONE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, context, voice: voiceWords, language }),
      signal: controller.signal,
    });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) return { error: answer.error || `the AI check answered ${response.status}` };
    return answer;
  } catch (error) {
    return { error: controller.signal.aborted ? "the AI check took too long" : "the AI check is not reachable; start the page with serve_https.py" };
  } finally {
    clearTimeout(timer);
  }
}
