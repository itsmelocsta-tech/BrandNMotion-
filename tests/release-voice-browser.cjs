const { chromium } = require('../frontend/node_modules/playwright');
const assert = require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.BNM_CHROMIUM_PATH||undefined,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
 const base=process.env.BASE_URL||'http://127.0.0.1:5173';
 try{
  const context=await browser.newContext({permissions:['microphone'],viewport:{width:390,height:844}});
  const page=await context.newPage();let owner=false,external=0,spoken='',chosen='';
  await page.exposeFunction('captureVoice',(text,name)=>{spoken=text;chosen=name;});
  await page.addInitScript(()=>{
   // Deterministic local/remote voices. Tests selection/privacy; not natural voice acoustics.
   const local={name:'Device English',lang:'en-US',localService:true};
   const remote={name:'Remote Natural',lang:'en-US',localService:false};
   Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[remote,local],addEventListener(){},removeEventListener(){},cancel(){},speak(u){window.captureVoice(u.text,u.voice.name);setTimeout(()=>u.onend?.(),20);}}});
   Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(text){this.text=text;}}});
  });
  await page.route(/^https?:\/\//,r=>{const req=r.request(),url=req.url();if(url===base+'/api/session'){if(req.method()==='DELETE'){owner=false;}return r.fulfill({json:{configured:true,authenticated:owner,email:owner?'owner@example.test':undefined}});}if(url.startsWith(base+'/')&&!url.includes('/api/'))return r.continue();external++;return r.abort();});
  await page.goto(base);await page.getByText('Private owner studio · Zero-spend testing').waitFor();assert.equal(await page.getByLabel('Production brief').count(),0);
  owner=true;await page.getByRole('button',{name:'Retry access check'}).click();
  await page.getByLabel('Production brief').fill('N2 It: CJ discovers the hidden control room.');
  await page.getByRole('button',{name:'Read aloud'}).click();await page.waitForTimeout(150);
  assert.match(spoken,/N2 It/);assert.equal(chosen,'Device English');
  await page.getByRole('button',{name:'Record microphone'}).click();
  await page.getByRole('button',{name:'Stop recording'}).waitFor();
  await page.waitForTimeout(1400);await page.getByRole('button',{name:'Stop recording'}).click();
  await page.getByText('Add reference files (optional)',{exact:true}).click();
  await page.getByText(/voice-recording.* · /).waitFor({timeout:15000});
  await page.getByRole('button',{name:'Make my shot plan'}).click();
  await page.getByLabel('Edit the shot instructions').fill('Release regression: retain edited N2 It shot.');
  await page.reload();await page.getByLabel('Edit the shot instructions').waitFor();
  assert.equal(await page.getByLabel('Edit the shot instructions').inputValue(),'Release regression: retain edited N2 It shot.');
  await page.getByRole('button',{name:'Sign out'}).click();await page.getByText('Private owner studio · Zero-spend testing').waitFor();assert.equal(await page.getByLabel('Production brief').count(),0);
  assert.equal(external,0);console.log('PASS: owner gate and logout (mock session), actual browser microphone capture with synthetic input, local-voice selection (mock voices), draft reload, zero external requests.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
