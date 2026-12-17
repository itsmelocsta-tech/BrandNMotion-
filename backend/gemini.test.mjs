import test from "node:test";
import assert from "node:assert/strict";
import { askGemini, LEGACY_GEMINI_MODEL, requireLegacyAccess } from "./gemini.js";

const enabled = { BNM_LEGACY_GEMINI_ENABLED: "true", BNM_LEGACY_GEMINI_FREE_TIER_VERIFIED: "true", GEMINI_API_KEY: "fixture" };
const never = async () => assert.fail("provider must not be called");

test("legacy activation requires both independent flags and configured key", async () => {
  for (const key of Object.keys(enabled)) {
    const env = { ...enabled };
    delete env[key];
    await assert.rejects(askGemini("test", { env, createClient: never }), error => error.status === 503);
  }
});
test("legacy HTTP access fails closed and checks the private bearer credential", () => {
  const token = "example-token-with-at-least-32-characters";
  assert.throws(() => requireLegacyAccess("Bearer " + token, {}), error => error.status === 503);
  assert.throws(() => requireLegacyAccess("Bearer " + token, { BNM_LEGACY_GEMINI_ACCESS_TOKEN: "short" }), error => error.status === 503);
  assert.throws(() => requireLegacyAccess("Bearer wrong", { BNM_LEGACY_GEMINI_ACCESS_TOKEN: token }), error => error.status === 401);
  assert.doesNotThrow(() => requireLegacyAccess("Bearer " + token, { BNM_LEGACY_GEMINI_ACCESS_TOKEN: token }));
});
test("bad legacy input cannot call provider", async () => {
  for (const prompt of [null, " ", "a".repeat(3001)]) {
    await assert.rejects(askGemini(prompt, { env: enabled, createClient: never }), error => error.status === 400);
  }
});
test("activated legacy planner uses exactly the supported Lite model and capped output", async () => {
  let calls = 0;
  const result = await askGemini("  test shot  ", { env: enabled, createClient: async key => {
    assert.equal(key, "fixture");
    return { models: { generateContent: async request => {
      calls++;
      assert.deepEqual(request, { model: "gemini-3.5-flash-lite", contents: "test shot", config: { maxOutputTokens: 1200 } });
      return { text: "Render a wide shot." };
    } } };
  } });
  assert.equal(LEGACY_GEMINI_MODEL, "gemini-3.5-flash-lite");
  assert.equal(result, "Render a wide shot.");
  assert.equal(calls, 1);
});
test("quota failure and unavailable model fail without retry or paid fallback", async () => {
  for (const status of [429, 404]) {
    let calls = 0;
    await assert.rejects(askGemini("test", { env: enabled, createClient: async () => ({
      models: { generateContent: async () => { calls++; throw Object.assign(new Error("fixture"), { status }); } },
    }) }), error => error.status === (status === 429 ? 429 : 502));
    assert.equal(calls, 1);
  }
});
