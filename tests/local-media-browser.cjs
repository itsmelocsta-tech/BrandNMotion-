const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_MODULE||'../frontend/node_modules/playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
(async()=>{
 const ios=process.env.BNM_IOS_WEBKIT==="1";
 const browser=ios?await webkit.launch({headless:true}):await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bnm-media-'));
 try{
  const page=await browser.newPage({...(ios?devices['iPhone 17']:{viewport:{width:390,height:844}}),acceptDownloads:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='warning')console.log('Browser warning:',m.text())});
  let paid=0;
  const base=process.env.BASE_URL||'http://127.0.0.1:5173';
  // Intercept only actual HTTP(S) traffic. WebKit also routes blob: media reads with a wildcard.
  await page.route(/^https?:\/\//,r=>{
    const url=r.request().url();
    if(url===base+'/api/session')return r.fulfill({json:{authenticated:true,configured:true,email:'itsmelocsta@gmail.com'}});
    if(url.startsWith(base+'/')&&!url.includes('/api/'))return r.continue();
    console.log('Blocked external request:',new URL(url).origin);paid++;return r.abort();
  });
  await page.goto(base);
  if(ios)console.log('WebKit media support',await page.evaluate(()=>({userAgent:navigator.userAgent,width:innerWidth,recorder:typeof MediaRecorder,stream:typeof HTMLCanvasElement.prototype.captureStream,mp4:MediaRecorder.isTypeSupported('video/mp4'),videoEncoder:typeof VideoEncoder})));
  await page.getByLabel('Production brief').fill('AIM — Awareness, intention, motion');
  // Real locally-created photo; not fetched from a provider.
  const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=320;c.height=240;const x=c.getContext('2d');x.fillStyle='#6120a0';x.fillRect(0,0,320,240);x.fillStyle='#fff';x.fillRect(80,80,160,80);return c.toDataURL('image/png').split(',')[1]});
  await page.getByRole('navigation',{name:'Production stages'}).getByRole('button',{name:/Preview/}).click();
  await page.getByLabel('Choose a photo').setInputFiles({name:'photo.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.getByLabel('Video length').selectOption('5');
  await page.getByLabel('Video shape').selectOption('9:16');
  await page.getByRole('button',{name:'Create free motion preview'}).click();
  const link=page.getByRole('link',{name:'Download preview'});
  try{await link.waitFor({timeout:45000})}catch(error){console.error('Preview UI feedback:',await page.locator('body').innerText());throw error;}
  const inspect=async element=>{await new Promise((resolve,reject)=>{if(element.readyState>=1)return resolve();element.addEventListener('loadedmetadata',resolve,{once:true});element.addEventListener('error',()=>reject(new Error('Video playback failed: '+(element.error?.message||element.error?.code))),{once:true})});const b=await(await fetch(element.src)).blob();return {w:element.videoWidth,h:element.videoHeight,duration:element.duration,size:b.size,type:b.type}};
  const info=await page.locator('video').first().evaluate(inspect);
  assert.ok(info.size>5000);assert.equal(info.w,720);assert.equal(info.h,1280);assert.ok(Math.abs(info.duration-5)<=0.1,'5s preview exported '+info.duration+' seconds');assert.match(info.type,/video\/(mp4|webm)/);
  const event=page.waitForEvent('download');await link.click();const download=await event;const file=path.join(dir,download.suggestedFilename());await download.saveAs(file);
  await page.getByRole('button',{name:'Add preview to editor'}).click();
  await page.getByLabel('Video clips').setInputFiles([file]);
  await page.getByRole('button',{name:'Move clip 2 earlier'}).click();
  assert.equal(await page.locator('.clip-list li').count(),2);
  await page.getByLabel('Video shape').selectOption('1:1');
  await page.getByRole('button',{name:'Export finished video'}).click();
  const output=page.getByRole('link',{name:/Download finished video/});try{await output.waitFor({timeout:45000})}catch(error){console.error('Export UI feedback:',await page.locator('body').innerText());throw error;}
  const joined=await page.locator('section[aria-label="Video sequence editor"] video').evaluate(inspect);
  assert.equal(joined.w,720);assert.equal(joined.h,720);assert.ok(joined.size>5000);assert.ok(Math.abs(joined.duration-(info.duration*2-0.5))<=0.5,'Stitched export duration mismatch: '+joined.duration);
  console.log('PASS: 5s photo preview and duration-checked local sequence export',info,joined);
  await page.getByRole('navigation',{name:'Production stages'}).getByRole('button',{name:/Preview/}).click();
  await page.getByRole('button',{name:'Remove photo'}).click();
  await page.getByLabel('Video shape').selectOption('16:9');
  await page.getByLabel('Video length').selectOption('10');
  // Old output is intentionally hidden after editing the photo, length or shape.
  assert.equal(await link.count(),0);
  await page.getByRole('button',{name:'Create free motion preview'}).click();
  await link.waitFor({timeout:90000});
  const long=await page.locator('video').first().evaluate(inspect);
  assert.equal(long.w,1280);assert.equal(long.h,720);
  assert.ok(Math.abs(long.duration-10)<=0.1,'10s preview exported '+long.duration+' seconds');
  // Source-clip audio and startup delay regression: real H.264/AAC test media.
  await page.getByRole('button',{name:'Edit my clips'}).click();
  for(let i=await page.locator('.clip-list li').count();i>0;i--)await page.getByRole('button',{name:'Remove clip '+i}).click();
  await page.getByLabel('Video clips').setInputFiles([path.join(__dirname,'fixtures','sequence-purple.mp4'),path.join(__dirname,'fixtures','sequence-green.mp4')]);
  await page.getByText('Estimated finished runtime: 11.5 seconds including blends.').waitFor({timeout:20000});
  // Delayed HTML media startup must not move the encoded clip timeline.
  await page.evaluate(()=>{const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){return play.call(this).then(()=>new Promise(resolve=>setTimeout(resolve,2700)));};});
  await page.getByRole('button',{name:'Export finished video'}).click();
  try{await output.waitFor({timeout:90000})}catch(error){console.error('Real audio clip export feedback:',await page.locator('body').innerText());throw error;}
  const real=await page.getByLabel('Your finished video').evaluate(inspect);
  assert.ok(Math.abs(real.duration-11.5)<=.5,'Real clip export duration mismatch: '+real.duration);
  assert.equal(real.w,1280);assert.equal(real.h,720);
  console.log('PASS: two source MP4 clips with AAC audio, delayed playback startup and exact sequence output',real);
  assert.equal(paid,0);assert.deepEqual(errors,[]);
  console.log('PASS: 10s landscape preview exact runtime',long);
 }finally{await browser.close();await fs.rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
