import test from "node:test";
import assert from "node:assert/strict";
import { askGemini } from "./gemini.js";
test("legacy planner cannot spend even with all old opt-in flags",async()=>{
 const env={BNM_LEGACY_GEMINI_ENABLED:"true",BNM_LEGACY_GEMINI_FREE_TIER_VERIFIED:"true",GEMINI_API_KEY:"fixture"};
 await assert.rejects(askGemini("test",{env,createClient:()=>assert.fail("provider client must not be created")}),/Zero-spend/);
});
