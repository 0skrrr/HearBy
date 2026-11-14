import http.server
import json
import os
import pathlib
import re
import socket
import ssl
import subprocess
import urllib.error
import urllib.request

PORT = 8443
ROOT = pathlib.Path(__file__).resolve().parent
CERT_DIR = ROOT / ".certs"
CERT_FILE = CERT_DIR / "local.pem"
KEY_FILE = CERT_DIR / "local-key.pem"
TONE_PATH = "/api/tone"
GROQ_CHAT_URL = os.environ.get("GROQ_BASE_URL", "https://api.groq.com/openai/v1").rstrip("/") + "/chat/completions"
GROQ_MODEL = os.environ.get("GROQ_MODEL", "openai/gpt-oss-20b")
MAX_REQUEST_BYTES = 20000
MAX_LINE_CHARACTERS = 400
UPSTREAM_TIMEOUT_SECONDS = 15
TONE_INSTRUCTIONS = (
    "You help deaf and autistic people notice the tone behind spoken words. "
    "You get the last line someone said, the lines before it, and how their voice sounded compared with their usual voice. "
    "Judge how likely the last line was meant sarcastically, and which emotion it most likely carries. "
    "Sarcasm often means positive or polite words said slower, lower, flatter or with an exaggerated melody, or words that clash with the situation. "
    "Be careful: only give a high sarcasm value when the words, the context or the voice clearly point to it. "
    'Answer with JSON only: {"sarcasm": number from 0 to 1, "emotion": one plain word, "reason": at most 12 plain words, in the language of the line}.'
)


def ensure_self_signed_certificate():
    if CERT_FILE.exists() and KEY_FILE.exists():
        return
    CERT_DIR.mkdir(exist_ok=True)
    subprocess.run(
        [
            "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "30",
            "-subj", "/CN=detrio-voice-line",
            "-keyout", str(KEY_FILE), "-out", str(CERT_FILE),
        ],
        check=True,
        capture_output=True,
    )


def local_network_address():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        try:
            probe.connect(("10.255.255.255", 1))
            return probe.getsockname()[0]
        except OSError:
            return "127.0.0.1"


def clean_line(value):
    return str(value or "").strip()[:MAX_LINE_CHARACTERS]


def build_tone_messages(payload):
    context = [clean_line(line) for line in payload.get("context") or []][-3:]
    voice = [clean_line(word) for word in payload.get("voice") or []][:8]
    language = clean_line(payload.get("language")) or "unknown"
    lines = ["Language: " + language]
    if context:
        lines.append("Earlier lines:")
        lines.extend("- " + line for line in context if line)
    lines.append("Last line: " + clean_line(payload.get("text")))
    lines.append("Voice on the last line: " + (", ".join(voice) if voice else "nothing unusual measured"))
    return [{"role": "system", "content": TONE_INSTRUCTIONS}, {"role": "user", "content": "\n".join(lines)}]


def read_json_object(text):
    match = re.search(r"\{.*\}", text or "", re.DOTALL)
    if not match:
        raise ValueError("no JSON in the answer")
    return json.loads(match.group(0))


def normalize_tone_answer(answer):
    try:
        sarcasm = float(answer.get("sarcasm", 0))
    except (TypeError, ValueError):
        sarcasm = 0.0
    return {
        "sarcasm": max(0.0, min(1.0, sarcasm)),
        "emotion": clean_line(answer.get("emotion"))[:24],
        "reason": clean_line(answer.get("reason"))[:120],
    }


def ask_groq(payload, api_key):
    body = {
        "model": GROQ_MODEL,
        "messages": build_tone_messages(payload),
        "temperature": 0.2,
        "max_completion_tokens": 700,
        "response_format": {"type": "json_object"},
    }
    if GROQ_MODEL.startswith("openai/gpt-oss"):
        body["reasoning_effort"] = "low"
    request = urllib.request.Request(
        GROQ_CHAT_URL,
        data=json.dumps(body).encode("utf-8"),
        headers={"Authorization": "Bearer " + api_key, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=UPSTREAM_TIMEOUT_SECONDS) as response:
        answer = json.load(response)
    return normalize_tone_answer(read_json_object(answer["choices"][0]["message"]["content"]))


class VoiceLineHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def reply_json(self, status, payload):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        if self.path != TONE_PATH:
            self.send_error(404)
            return
        api_key = os.environ.get("GROQ_API_KEY", "").strip()
        if not api_key:
            self.reply_json(503, {"error": "GROQ_API_KEY is not set on the server"})
            return
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_REQUEST_BYTES:
            self.reply_json(413, {"error": "the request is empty or too large"})
            return
        try:
            payload = json.loads(self.rfile.read(length))
        except ValueError:
            self.reply_json(400, {"error": "the request is not JSON"})
            return
        if not clean_line(payload.get("text")):
            self.reply_json(400, {"error": "there is no line to check"})
            return
        try:
            self.reply_json(200, ask_groq(payload, api_key))
        except urllib.error.HTTPError as error:
            self.reply_json(502, {"error": "Groq answered " + str(error.code)})
        except (urllib.error.URLError, TimeoutError):
            self.reply_json(502, {"error": "Groq is not reachable"})
        except (KeyError, IndexError, ValueError):
            self.reply_json(502, {"error": "Groq sent an answer that could not be read"})


def main():
    ensure_self_signed_certificate()
    server = http.server.ThreadingHTTPServer(("0.0.0.0", PORT), VoiceLineHandler)
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.load_cert_chain(CERT_FILE, KEY_FILE)
    server.socket = tls.wrap_socket(server.socket, server_side=True)
    print(f"Mac:   https://localhost:{PORT}")
    print(f"Phone: https://{local_network_address()}:{PORT}")
    print("AI check: " + ("on, model " + GROQ_MODEL if os.environ.get("GROQ_API_KEY") else "off, set GROQ_API_KEY to turn it on"))
    server.serve_forever()


if __name__ == "__main__":
    main()
