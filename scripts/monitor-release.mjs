// Read-only checks. No credentials, retries of paid actions, or provider calls.
const expected='https://brandnmotion-studio.vercel.app';
const target=process.env.BNM_MONITOR_ORIGIN||expected;
if(target!==expected&&!(process.env.BNM_MONITOR_TEST==='1'&&/^http:\/\/127\.0\.0\.1:\d+$/.test(target)))throw Error('Unexpected monitoring origin');
async function check(path,status,validate){
 const r=await fetch(target+path,{redirect:'error',signal:AbortSignal.timeout(12000),cache:'no-store'});
 if(r.status!==status)throw Error(path+' expected '+status+', got '+r.status);
 const body=await r.text();if(body.length>1_000_000)throw Error(path+' response too large');
 validate(body,r.headers);console.log('PASS '+path+' '+status);
}
function json(body){return JSON.parse(body);}
await check('/',200,b=>{if(!b.includes('BrandNMotion'))throw Error('Wrong landing page');});
await check('/api/session',200,(b,h)=>{const v=json(b);if(v.authenticated!==false||v.configured!==true||v.email!==undefined||!h.get('cache-control')?.includes('no-store'))throw Error('Owner session not safely locked/configured');});
for(const endpoint of ['/api/engines','/api/locations','/api/generate','/api/cinematic','/api/cinematic-download']){
 await check(endpoint,401,(b,h)=>{if(typeof json(b).error!=='string'||!h.get('cache-control')?.includes('no-store'))throw Error('Owner protection missing');});
}
console.log('BrandNMotion read-only monitor passed; no external providers called.');
