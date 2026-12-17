import test from "node:test";
import assert from "node:assert/strict";
import handler from "./api/generate.js";

function request(method, query = {}, body) {
  const result = {};
  return {
    req: { method, query, body },
    res: {
      status(code) { result.status = code; return this; },
      json(data) { result.data = data; return this; },
      setHeader() {},
    },
    result,
  };
}

test("standard metadata never makes a provider request; model check is GET-only", async t => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite");
    assert.equal(options.method, "GET");
    assert.equal(options.headers["x-goog-api-key"], "fixture");
    return { ok: true, json: async () => ({ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }) };
  });
  const prior = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "fixture";
  try {
    const metadata = request("GET");
    await handler(metadata.req, metadata.res);
    assert.equal(metadata.result.data.primaryModel, "gemini-3.5-flash-lite");
    assert.equal(globalThis.fetch.mock.callCount(), 0);
    const check = request("GET", { check: "model" });
    await handler(check.req, check.res);
    assert.equal(check.result.status, 200);
    assert.equal(check.result.data.available, true);
    assert.equal(globalThis.fetch.mock.callCount(), 1);
  } finally {
    if (prior === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prior;
  }
});
test("registry failure does not generate or imply availability", async t => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.method, "GET");
    return { ok: false, status: 404 };
  });
  const prior = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "fixture";
  try {
    const check = request("GET", { check: "model" });
    await handler(check.req, check.res);
    assert.equal(check.result.status, 503);
    assert.equal(check.result.data.available, false);
    assert.equal(check.result.data.providerStatus, 404);
    assert.equal(globalThis.fetch.mock.callCount(), 1);
  } finally {
    if (prior === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prior;
  }
});
test("existing web planner prefers supported Lite and reports the actual selected model", async t => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (options.method === "POST") {
      assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
      return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Fixture treatment" }] } }] }) };
    }
    return { ok: true, json: async () => ({ models: ["gemini-3.8-flash","gemini-3.5-flash-lite"].map(id => ({ name: "models/" + id, supportedGenerationMethods: ["generateContent"] })) }) };
  });
  const prior = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "fixture";
  try {
    const check = request("POST", {}, { prompt: "fixture" });
    await handler(check.req, check.res);
    assert.equal(check.result.status, 200);
    assert.equal(check.result.data.model, "gemini-3.5-flash-lite");
    assert.equal(globalThis.fetch.mock.callCount(), 2);
  } finally {
    if (prior === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prior;
  }
});
