const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_MODULE||'../frontend/node_modules/playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
(async()=>{
 const ios=process.env.BNM_IOS_WEBKIT==="1";
 const browser=ios?await webkit.launch({headless:true}):await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  const page=await browser.newPage({...(ios?devices['iPhone 17']:{viewport:{width:390,height:844}}),acceptDownloads:true});
  const base=process.env.BASE_URL||'http://127.0.0.1:5173';
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let authenticated=false,paidRequests=0;
  await page.route('**/*',route=>{
   const url=route.request().url();
   if(url.endsWith('/api/session')){
    if(route.request().method()==='DELETE') authenticated=false;
    return route.fulfill({json:{configured:false,authenticated,email:authenticated?'itsmelocsta@gmail.com':undefined}});
   }
   if(url.startsWith(base)&&!url.includes('/api/'))return route.continue();
   paidRequests++;return route.fulfill({status:403,json:{error:'Unexpected external provider call'}});
  });
  await page.goto(base);
  if(ios)console.log('WebKit iPhone 17 profile',await page.evaluate(()=>({userAgent:navigator.userAgent,width:innerWidth,layoutWidth:document.documentElement.clientWidth,touch:navigator.maxTouchPoints})));
  await page.getByText('Google owner sign-in is awaiting configuration.',{exact:false}).waitFor();
  assert.equal(await page.getByLabel('Production brief').count(),0);
  authenticated=true;
  await page.getByRole('button',{name:'Retry access check'}).click();
  await page.getByRole('radio',{name:/Music video/}).check();
  await page.getByRole('button',{name:/A confident hip-hop track/}).waitFor();
  await page.getByRole('radio',{name:/Commercial/}).check();
  await page.getByLabel('Production brief').fill('A polished auto detailing commercial');
  await page.getByLabel('Video length').selectOption('30');
  await page.getByText('Add a location (optional)',{exact:true}).click();
  await page.getByLabel('Where is it happening?').fill('Fort Worth, Texas');
  assert.match(await page.getByRole('link',{name:'View this location on Google Maps'}).getAttribute('href'),/Fort\+Worth%2C\+Texas/);
  await page.getByLabel('What should this place look like?').fill('Sunny morning');
  await page.getByRole('button',{name:'Make my shot plan'}).click();
  await page.getByRole('heading',{name:'30-second video'}).waitFor();
  assert.equal(await page.locator('.shot-card').count(),6);
  await page.getByLabel('Edit the shot instructions').fill('Keep the polished hood close-up');
  await page.getByText('Full creative treatment (optional)',{exact:true}).click();
  await page.getByRole('button',{name:'Write creative treatment'}).click();
  await page.getByText('LOCAL CREATIVE TREATMENT',{exact:false}).waitFor();
  const event=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download shot plan'}).click();
  const download=await event;assert.equal(download.suggestedFilename(),'BrandNMotion-shot-plan.json');
  const plan=JSON.parse(await fs.readFile(await download.path(),'utf8'));
  assert.match(plan.description,/Fort Worth, Texas/);
  assert.equal(plan.shots[0].prompt,'Keep the polished hood close-up');
  await page.getByRole('button',{name:'Edit idea',exact:true}).click();
  await page.getByLabel('Production brief').fill('Updated idea without deleting the old plan');
  await page.getByRole('button',{name:'Open my existing shot plan'}).click();
  await page.getByText('Your idea has changed.',{exact:true}).waitFor();
  await page.reload();
  await page.getByLabel('Edit the shot instructions').waitFor();
  assert.equal(await page.getByLabel('Edit the shot instructions').inputValue(),'Keep the polished hood close-up');
  for(const width of (ios?[402,390,320,768,1440]:[320,390,768,1440])){
    await page.setViewportSize({width,height:844});
    for(const stage of ['Your idea','Shot plan','Preview','Edit & export']){
      await page.getByRole('navigation',{name:'Production stages'}).getByRole('button',{name:new RegExp(stage.replace('&','&'))}).click();
      const view=await page.evaluate(()=>{
        const root=document.documentElement;
        const w=root.clientWidth;
        return {scroll:root.scrollWidth,layout:w,window:innerWidth,visual:visualViewport?.width,actual:screen.width,offenders:[...document.querySelectorAll('body *')].map(el=>({el:el.tagName,cls:el.className?.baseVal??el.className,id:el.id,left:Math.round(el.getBoundingClientRect().left),right:Math.round(el.getBoundingClientRect().right),scroll:el.scrollWidth,client:el.clientWidth})).filter(el=>el.right>w+1||el.left<-1).slice(0,15)};
      });
      if(ios)console.log('WebKit layout',width,stage,JSON.stringify(view));
      assert.ok(view.scroll<=view.layout+1,'Overflow at '+width+'px, '+stage+': '+JSON.stringify(view));
      assert.equal(view.offenders.length,0,'Elements outside the layout at '+width+'px, '+stage+': '+JSON.stringify(view.offenders));
    }
  }
  assert.equal(await page.getByRole('button',{name:'Export finished video'}).isDisabled(),true);
  await page.getByRole('button',{name:'Sign out'}).click();
  await page.getByText('Google owner sign-in is awaiting configuration.',{exact:false}).waitFor();
  assert.equal(await page.getByRole('navigation',{name:'Production stages'}).count(),0);
  assert.equal(paidRequests,0);
  assert.deepEqual(errors,[]);
  console.log('PASS: private studio gate, contextual workflow, shot editing, manual location, download, reload preservation, four viewport widths, empty editor state, logout and zero provider calls');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
