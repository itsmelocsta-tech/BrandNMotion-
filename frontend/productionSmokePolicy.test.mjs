import test from "node:test";
import assert from "node:assert/strict";
import { runSmoke } from "../tests/production-ai-smoke.mjs";

const optedIn = {GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REF:"refs/heads/main",BNM_SMOKE_APPROVED:"true",BNM_ALLOW_LIVE_PROVIDER_SMOKE:"true"};
test("ordinary metadata smoke issues GET only and never generates", async () => {
  const calls = [];
  await runSmoke("safe",{env:{...optedIn,GITHUB_EVENT_NAME:"push"},fetchImpl:async(url,options)=>{
    calls.push(options.method);
    return {ok:true,json:async()=>({authenticated:false,configured:true})};
  }});
  assert.deepEqual(calls,["GET"]);
});
test("all four live safeguards are mandatory before any network call", async () => {
  for (const [key,value] of Object.entries({GITHUB_EVENT_NAME:"push",GITHUB_REF:"refs/heads/other",BNM_SMOKE_APPROVED:"false",BNM_ALLOW_LIVE_PROVIDER_SMOKE:"false"})) {
    await assert.rejects(runSmoke("live",{env:{...optedIn,[key]:value},fetchImpl:async()=>assert.fail("no provider or network call allowed")}),/Live generation blocked/);
  }
  for (const key of Object.keys(optedIn)) {
    const env={...optedIn};delete env[key];
    await assert.rejects(runSmoke("live",{env,fetchImpl:async()=>assert.fail("no network call allowed")}),/Live generation blocked/);
  }
});
test("even all previous consent flags cannot initiate a paid call in zero-spend mode",async()=>{
 await assert.rejects(runSmoke("live",{env:optedIn,fetchImpl:async()=>assert.fail("no provider call allowed")}),/Live generation blocked/);
});
test("production deployment check is bound to supplied commit and fails closed",async()=>{
  const env={GITHUB_REPOSITORY:"example/repo",GITHUB_SHA:"a".repeat(40),GH_TOKEN:"fixture"};
  let calls=0;
  const result=await runSmoke("wait",{env,fetchImpl:async(url)=>{
    calls++;
    assert.equal(url,"https://api.github.com/repos/example/repo/commits/"+"a".repeat(40)+"/status");
    return {ok:true,json:async()=>({statuses:[{context:"Vercel",state:"success"}]})};
  },pause:async()=>{}});
  assert.match(result,/successful/);
  assert.equal(calls,1);
  await assert.rejects(runSmoke("wait",{env,fetchImpl:async()=>({ok:true,json:async()=>({statuses:[{context:"Vercel",state:"failure"}]})}),pause:async()=>{}}),/deployment failed/);
});
