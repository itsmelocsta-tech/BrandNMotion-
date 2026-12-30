const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_MODULE||'../frontend/node_modules/playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
function wav(){
  const rate=8000,n=rate*4,b=Buffer.alloc(44+n*2);
  b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);
  for(let i=0;i<n;i++)b.writeInt16LE(Math.round(Math.sin(i/rate*440*2*Math.PI)*(i<n/2?800:10000)),44+i*2);
  return b;
}
(async()=>{
 const ios=process.env.BNM_IOS_WEBKIT==='1',browser=ios?await webkit.launch({headless:true}):await chromium.launch({headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bnm-director-'));let paid=0;
 try{
  const page=await browser.newPage({...(ios?devices['iPhone 17']:{viewport:{width:390,height:844}}),acceptDownloads:true});
  const base=process.env.BASE_URL||'http://127.0.0.1:5173';
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='warning'&&m.text().includes('Direct storyboard'))console.log(m.text());});
  await page.route(/^https?:\/\//,r=>{const url=r.request().url();if(url===base+'/api/session')return r.fulfill({json:{configured:true,authenticated:true,email:'itsmelocsta@gmail.com'}});if(url.startsWith(base+'/')&&!url.includes('/api/'))return r.continue();paid++;return r.abort();});
  await page.goto(base);
  await page.getByLabel('Production brief').fill('A short commercial for AIM; show an arrow and focus on reaching a goal.');
  await page.getByLabel('Video length').selectOption('15');
  await page.getByText('Add reference files (optional)',{exact:true}).click();
  const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=320;c.height=240;const x=c.getContext('2d');x.fillStyle='#6120a0';x.fillRect(0,0,320,240);return c.toDataURL('image/png').split(',')[1]});
  await page.getByLabel('Choose a photo').setInputFiles({name:'aim.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.getByLabel('Analyze an audio file').setInputFiles({name:'energy.wav',mimeType:'audio/wav',buffer:wav()});
  await page.getByText('energy.wav · 4s',{exact:true}).waitFor({timeout:20000});
  const energy=await page.locator('.energy-bars progress').evaluateAll(els=>els.map(e=>e.value));
  assert.ok(energy[0]<energy.at(-1));
  await page.getByText('Style, dialogue and brand details (optional)',{exact:true}).click();
  await page.getByLabel('Closing call to action').fill('Start aiming today');
  await page.getByRole('radio',{name:/Product hero/}).check();
  await page.getByRole('button',{name:'Make my shot plan'}).click();
  await page.getByRole('heading',{name:'15-second video'}).waitFor();
  assert.equal(await page.locator('.shot-card').count(),4);
  assert.match(await page.locator('.shot-card').last().innerText(),/12–15s/);
  await page.getByLabel('Edit the shot instructions').fill('CUSTOM EDIT: the purple AIM arrow, perfectly centered.');
  const event=page.waitForEvent('download');await page.getByRole('button',{name:'Download Kling-ready prompts'}).click();
  const promptFile=await event;const promptPath=path.join(dir,'prompts.txt');await promptFile.saveAs(promptPath);
  const content=await fs.readFile(promptPath,'utf8');assert.match(content,/CUSTOM EDIT: the purple AIM arrow/);assert.match(content,/Start aiming today/);assert.match(content,/aim.png/);assert.match(content,/External generation is disabled/);
  await page.getByRole('button',{name:'Approve storyboard & preview'}).click();
  await page.getByLabel('Preview scope').selectOption('selected');
  await page.getByRole('button',{name:'Render storyboard preview'}).click();
  const output=page.getByRole('link',{name:'Download preview'});try{await output.waitFor({timeout:65000})}catch(e){console.error('Selected shot feedback:',await page.locator('body').innerText());throw e;}
  const duration=async()=>page.getByLabel('Your motion preview').evaluate(v=>new Promise((resolve,reject)=>{if(v.readyState>=1)return resolve(v.duration);const timer=setTimeout(()=>reject(Error('Metadata timeout')),10000);v.addEventListener('loadedmetadata',()=>{clearTimeout(timer);resolve(v.duration)},{once:true});v.addEventListener('error',()=>reject(Error('Playback failed')),{once:true})}));
  const shotDuration=await duration();assert.ok(Math.abs(shotDuration-3)<=.1);
  await page.getByLabel('Preview scope').selectOption('storyboard');
  await page.getByRole('button',{name:'Render storyboard preview'}).click();
  try{await output.waitFor({timeout:80000})}catch(e){console.error('Storyboard render feedback:',await page.locator('body').innerText());throw e;}
  const fullDuration=await duration();assert.ok(Math.abs(fullDuration-15)<=.1);
  await page.getByRole('button',{name:'Add preview to editor'}).click();
  await page.getByRole('button',{name:'Use analyzed source audio as soundtrack'}).click();
  await page.getByText('Estimated finished runtime: 15.0 seconds including blends.').waitFor();
  await page.getByRole('button',{name:'Export finished video'}).click();
  const finished=page.getByRole('link',{name:/Download finished video/});
  try{await finished.waitFor({timeout:65000})}catch(e){console.error('Editor export feedback:',await page.locator('body').innerText());throw e;}
  const finalDuration=await page.getByLabel('Your finished video').evaluate(v=>new Promise((resolve,reject)=>{if(v.readyState>=1)return resolve(v.duration);v.addEventListener('loadedmetadata',()=>resolve(v.duration),{once:true});v.addEventListener('error',()=>reject(Error('Playback failed')),{once:true})}));
  assert.ok(Math.abs(finalDuration-15)<=.5);
  assert.equal(paid,0);assert.deepEqual(errors,[]);
  console.log('PASS: Director workflow; audio measurement, early photo, creative concept, CTA, selected shot, full approved storyboard and soundtrack sequence; lengths', {shotDuration,fullDuration,finalDuration,providerCalls:paid});
 }finally{await browser.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1)});
