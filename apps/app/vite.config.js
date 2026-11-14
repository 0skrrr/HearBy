import basicSsl from "@vitejs/plugin-basic-ssl";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import { toneApi } from "./scripts/toneApi.js";

const CROSS_ORIGIN_ISOLATION = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "credentialless",
};

export default defineConfig(({ mode }) => ({
  plugins: [...(process.env.DETRIO_PLAIN_HTTP ? [] : [basicSsl()]), toneApi(loadEnv(mode, fileURLToPath(new URL("../..", import.meta.url)), ""))],
  resolve: {
    alias: {
      "@voice-line": fileURLToPath(new URL("../../prototypes/voice-line/src", import.meta.url)),
    },
  },
  optimizeDeps: {
    exclude: ["@huggingface/transformers"],
  },
  worker: {
    format: "es",
  },
  server: {
    host: true,
    port: 5180,
    headers: CROSS_ORIGIN_ISOLATION,
  },
  preview: {
    headers: CROSS_ORIGIN_ISOLATION,
  },
}));
