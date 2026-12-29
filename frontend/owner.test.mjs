import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { verifyOwner, OWNER_EMAIL } from './server/owner.js';
import session from './api/session.js';
import engines from './api/engines.js';
import generate from './api/generate.js';
import locations from './api/locations.js';
import cinematic from './api/cinematic.js';
import download from './api/cinematic-download.js';
const client='test-only.apps.googleusercontent.com';
process.env.GOOGLE_OAUTH_CLIENT_ID=client;
process.env.ENABLE_PAID_VIDEO_GENERATION='true';
process.env.GEMINI_API_KEY='must-not-use';
process.env.GOOGLE_MAPS_API_KEY='must-not-use';
process.env.KLING_API_KEY='must-not-use';
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...publicKey.export({format:'jwk'}),kid:'test-key',alg:'RS256'};
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
function token(overrides={},header={}) {
  const now=Math.floor(Date.now()/1000);
  const message=encode({alg:'RS256',kid:'test-key',...header})+'.'+encode({iss:'https://accounts.google.com',aud:client,sub:'test-sub',email:OWNER_EMAIL,email_verified:true,iat:now,exp:now+1800,nonce:'challenge',...overrides});
  return message+'.'+sign('RSA-SHA256',Buffer.from(message),privateKey).toString('base64url');
}
async function call(handler,req) {
  const res={headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(data){this.data=data;return this}};
  await handler({method:'GET',headers:{},...req},res);
  return res;
}
test('owner requires signed unexpired Google token with correct audience, verified email and nonce',async()=>{
  const key=async()=>jwk;
  assert.equal((await verifyOwner(token(),'challenge',key)).email,OWNER_EMAIL);
  for(const overrides of [{email:'another@gmail.com'},{email_verified:false},{aud:'other.apps.googleusercontent.com'},{iss:'https://attacker.invalid'},{exp:1},{nonce:'different'},{iat:Date.now()},{azp:'wrong'}]){
    assert.equal(await verifyOwner(token(overrides),'challenge',key),null);
  }
  const t=token();assert.equal(await verifyOwner(t.slice(0,-12)+'AAAAAAAAAAAA','challenge',key),null);
  assert.equal(await verifyOwner(token({}, {alg:'none'}),'challenge',key),null);
  assert.equal(await verifyOwner(token(),'',key),null);
});
test('session is fail-closed with no OAuth configuration',async()=>{
  delete process.env.GOOGLE_OAUTH_CLIENT_ID;
  assert.equal((await call(session,{})).data.configured,false);
  assert.equal((await call(generate,{method:'POST'})).code,503);
  process.env.GOOGLE_OAUTH_CLIENT_ID=client;
});
test('all paid routes reject unauthenticated requests, and even authenticated owner cannot spend',async()=>{
  const old=global.fetch;
  const network=[];
  global.fetch=async url=>{
    network.push(url);
    assert.equal(url,'https://www.googleapis.com/oauth2/v3/certs');
    return new Response(JSON.stringify({keys:[jwk]}),{headers:{'cache-control':'max-age=3600'}});
  };
  try{
    const list=[generate,locations,cinematic,download,engines];
    for(const handler of list) {
      const req={method:'POST',body:{prompt:'test',engine:'kling',address:'test'},query:{id:'job'}};
      assert.equal((await call(handler,req)).code,401);
      const owner={...req,headers:{cookie:'__Host-bnm-owner='+token()}};
      const result=await call(handler,owner);
      assert.equal(result.code,403);assert.equal(result.data.code,'ZERO_SPEND');
      assert.equal((await call(handler,{...owner,method:'GET'})).code,403);
    }
    const result=await call(engines,{headers:{cookie:'__Host-bnm-owner='+token()}});
    assert.equal(result.data.engines[0].id,'kling');assert.ok(result.data.engines.every(e=>!e.available));
    assert.deepEqual(network,['https://www.googleapis.com/oauth2/v3/certs']);
    const status=await call(session,{headers:{cookie:'__Host-bnm-owner='+token()}});
    assert.equal(status.data.authenticated,true);
    const challenge=await call(session,{});
    assert.equal(challenge.data.authenticated,false);
    assert.match(challenge.headers['Set-Cookie'],/Secure; HttpOnly; SameSite=Strict/);
    const login=await call(session,{method:'POST',headers:{origin:'https://brandnmotion-studio.vercel.app',cookie:'__Host-bnm-nonce=challenge'},body:{credential:token()}});
    assert.equal(login.code,200);assert.match(login.headers['Set-Cookie'][0],/HttpOnly/);
    assert.equal((await call(session,{method:'POST',body:{credential:token()}})).code,403);
    assert.equal((await call(session,{method:'POST',headers:{origin:'https://brandnmotion-studio.vercel.app',cookie:'__Host-bnm-nonce=challenge'},body:{credential:token({email:'other@gmail.com'})}})).code,403);
    assert.equal((await call(session,{method:'DELETE',headers:{origin:'https://brandnmotion-studio.vercel.app'}})).code,200);
  }finally{global.fetch=old;}
});
