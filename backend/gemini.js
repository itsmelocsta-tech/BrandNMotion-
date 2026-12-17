import { timingSafeEqual } from "node:crypto";

export const LEGACY_GEMINI_MODEL = "gemini-3.5-flash-lite";

export class LegacyGeminiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function requireLegacyAccess(authorization, env = process.env) {
  const token = env.BNM_LEGACY_GEMINI_ACCESS_TOKEN;
  if (typeof token !== "string" || token.length < 32) {
    throw new LegacyGeminiError(503, "Legacy planner access is not configured.");
  }
  const expected = Buffer.from("Bearer " + token);
  const provided = Buffer.from(typeof authorization === "string" ? authorization : "");
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
    throw new LegacyGeminiError(401, "Legacy planner access denied.");
  }
}

export async function askGemini(prompt, {
  env = process.env,
  createClient = async apiKey => {
    const { GoogleGenAI } = await import("@google/genai");
    return new GoogleGenAI({ apiKey });
  },
} = {}) {
  // A maintainer must verify that the exact key belongs to an unbilled
  // Google project before enabling this standalone legacy route.
  if (env.BNM_LEGACY_GEMINI_ENABLED !== "true" ||
      env.BNM_LEGACY_GEMINI_FREE_TIER_VERIFIED !== "true") {
    throw new LegacyGeminiError(503, "Legacy planner is disabled pending verified free-tier access.");
  }
  if (!env.GEMINI_API_KEY) {
    throw new LegacyGeminiError(503, "Gemini API key is not configured.");
  }
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 3000) {
    throw new LegacyGeminiError(400, "Enter a scene description under 3000 characters.");
  }
  try {
    const ai = await createClient(env.GEMINI_API_KEY);
    const response = await ai.models.generateContent({
      model: LEGACY_GEMINI_MODEL,
      contents: prompt.trim(),
      config: { maxOutputTokens: 1200 },
    });
    if (typeof response.text !== "string" || !response.text.trim()) {
      throw new LegacyGeminiError(502, "Gemini returned no text.");
    }
    return response.text;
  } catch (error) {
    if (error instanceof LegacyGeminiError) throw error;
    if (Number(error?.status) === 429) {
      throw new LegacyGeminiError(429, "Gemini quota exhausted; no paid fallback will be attempted.");
    }
    throw new LegacyGeminiError(502, "Gemini planner unavailable; no fallback model will be attempted.");
  }
}
