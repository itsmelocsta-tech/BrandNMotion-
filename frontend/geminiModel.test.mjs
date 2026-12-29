import test from "node:test";
import assert from "node:assert/strict";
import handler from "./api/generate.js";
test("zero-spend deployment does not expose the model registry or generation",async t=>{
 process.env.GEMINI_API_KEY="fixture";process.env.GOOGLE_OAUTH_CLIENT_ID="fixture.apps.googleusercontent.com";
 t.mock.method(globalThis,"fetch",async()=>assert.fail("No Google provider request allowed"));
 for(const method of ["GET","POST"]) {
   let status;await handler({method,query:{check:"model"},body:{prompt:"test"},headers:{}},{setHeader(){},status(code){status=code;return this},json(){}});
   assert.equal(status,401);
 }
});
