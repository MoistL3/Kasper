// Settings for the AI math assistant. Any OpenAI-compatible provider works (Groq, Gemini, OpenRouter...),
// so changing provider or model is a .env change, not a code change.
// Env is read on every call (lazily) because dotenv is loaded in server.js, after some modules are required.

const DEFAULT_MAX_TOKENS = 3000;
// Two providers can be tried in a row, so the frontend timeout must be larger than 2 x this value
const REQUEST_TIMEOUT_MS = 35 * 1000;

const to_provider = (prefix) => {
    const apiKey = process.env[`${prefix}_API_KEY`];
    const baseUrl = process.env[`${prefix}_BASE_URL`];
    const model = process.env[`${prefix}_MODEL`];
    if (!apiKey || !baseUrl || !model) return null;

    return {
        label: prefix,
        baseUrl: baseUrl.replace(/\/+$/, ''),
        apiKey,
        model,
        // Only sent when set: gpt-oss accepts low | medium | high, other models may not support it
        reasoningEffort: process.env[`${prefix}_REASONING_EFFORT`] || null,
        maxTokens: Number(process.env[`${prefix}_MAX_TOKENS`]) || DEFAULT_MAX_TOKENS,
    };
};

// Order matters: the primary is tried first, then the fallback (if configured)
const get_llm_providers = () => [to_provider('LLM'), to_provider('LLM_FALLBACK')].filter(Boolean);

// Used only when the student attaches an image: the primary text model cannot see images
const get_vision_provider = () => to_provider('LLM_VISION');

module.exports = { get_llm_providers, get_vision_provider, REQUEST_TIMEOUT_MS };