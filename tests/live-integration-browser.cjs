const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../frontend/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let authenticated=false,paidRequests=0;
  await page.route('**/api/**',route=>{
   if(route.request().url().endsWith('/api/session')){
    if(route.request().method()==='DELETE') authenticated=false;
    return route.fulfill({json:{configured:false,authenticated,email:authenticated?'itsmelocsta@gmail.com':undefined}});
   }
   paidRequests++;return route.fulfill({status:403,json:{error:'Unexpected external provider call'}});
  });
  await page.goto(process.env.BASE_URL||'http://127.0.0.1:5173');
  await page.getByText('Google owner sign-in is awaiting configuration.',{exact:false}).waitFor();
  assert.equal(await page.getByLabel('Production brief').count(),0);
  authenticated=true;
  await page.getByRole('button',{name:'Retry access check'}).click();
  await page.getByLabel('Production brief').fill('A polished auto detailing commercial');
  await page.getByLabel('Production workflow').selectOption('commercial');
  await page.getByLabel('Target runtime').selectOption('30');
  await page.getByRole('button',{name:'Plan my shots · Free'}).click();
  await page.getByText('Planned runtime: 30 seconds').waitFor();
  await page.getByRole('button',{name:'Write creative treatment'}).click();
  await page.getByText('LOCAL CREATIVE TREATMENT',{exact:false}).waitFor();
  await page.getByLabel('Scene address').fill('Fort Worth, Texas');
  await page.getByRole('button',{name:'Use scene location'}).click();
  await page.getByLabel('Fort Worth, Texas (not automatically verified)').check();
  await page.getByLabel('This is the scene location I want.').check();
  await page.getByRole('button',{name:'Plan my shots · Free'}).click();
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download shot plan'}).click();
  assert.equal((await download).suggestedFilename(),'BrandNMotion-shot-plan.json');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.getByRole('button',{name:'Sign out'}).click();
  await page.getByText('Google owner sign-in is awaiting configuration.',{exact:false}).waitFor();
  assert.equal(paidRequests,0);
  assert.deepEqual(errors,[]);
  console.log('PASS: private studio gate, commercial planning, manual location, download, phone bounds, logout and zero provider calls');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
