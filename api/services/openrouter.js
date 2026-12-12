/**
 * OpenRouter AI helpers.
 *
 * OPENROUTER_API_URL should be https://openrouter.ai/api (or a full
 * chat/completions URL). Completions path and headers are resolved here
 * so callers do not hardcode either.
 */

const DEFAULT_MODEL = "openai/gpt-4o-mini";

function getAiBaseUrl() {
  return (process.env.OPENROUTER_API_URL || "").trim().replace(/\/+$/, "");
}

function getAiKey() {
  return process.env.OPENROUTER_API_KEY || "";
}

function getAiModel() {
  const fromEnv = (process.env.OPENROUTER_MODEL || "").trim();
  return fromEnv || DEFAULT_MODEL;
}

function getChatCompletionsUrl() {
  const raw = getAiBaseUrl();
  if (/openrouter\.ai/i.test(raw)) {
    if (raw.endsWith("/chat/completions")) return raw;
    if (raw.endsWith("/api/v1")) return `${raw}/chat/completions`;
    if (raw.endsWith("/api")) return `${raw}/v1/chat/completions`;
    return `${raw}/api/v1/chat/completions`;
  }
  return `${raw}/v1/chat/completions`;
}

function getAiHeaders() {
  return {
    Authorization: `Bearer ${getAiKey()}`,
    "Content-Type": "application/json",
    "HTTP-Referer": process.env.OPENROUTER_HTTP_REFERER || "http://localhost:3000",
    "X-Title": process.env.OPENROUTER_APP_TITLE || "NutriLens",
  };
}

module.exports = {
  DEFAULT_MODEL,
  getAiModel,
  getAiBaseUrl,
  getAiKey,
  getChatCompletionsUrl,
  getAiHeaders,
};
