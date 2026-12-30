const{chromium}=require('playwright-core');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const art=(width,height)=>'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="pink"/><rect width="${width/3}" height="100%" fill="blue"/><circle cx="${width/2}" cy="${height/2}" r="${height/3}" fill="red"/></svg>`);
let settings;
const html=`<!doctype html><body><div data-spindle-drawer-tab="characters"><div>Native browser</div></div><script type="module">
import{setup}from'/frontend.js';const ctx={dom:{addStyle(css){const e=document.createElement('style');e.textContent=css;document.head.append(e);return()=>e.remove()},inject(t,h,p){const w=document.createElement('div');w.innerHTML=h;t.insertAdjacentElement(p,w);return w},uninject:w=>w.remove()},settings:{get:async()=>null,set:async()=>{}},host:{surfaces:{invoke(){}}},events:{on(){return()=>{}}}};window.remount=async()=>{window.destroy?.();window.destroy=await setup(ctx)};await window.remount();
</script>`;
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://local');let data='';for await(const chunk of req)data+=chunk;
 const json=v=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v))};
 if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html)}
 if(url.pathname==='/frontend.js'){res.setHeader('Content-Type','text/javascript');return res.end(fs.readFileSync(path.join(__dirname,'../dist/frontend.js')))}
 if(url.pathname==='/api/v1/characters')return json({data:['Square','Wide'].map(id=>({id,name:id,folder:id,tags:[]})),total:2});
 if(url.pathname==='/api/v1/chats')return json({data:[],total:0});
 if(url.pathname.startsWith('/api/v1/settings/nativeCharacterManager.')){const key=url.pathname.split('/').at(-1);if(req.method==='PUT')settings[key]=JSON.parse(data).value;if(!(key in settings)){res.statusCode=404;return json({error:'Not found'})}return json({value:settings[key]})}
 return json({value:[]});
});
(async()=>{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try{for(const width of[390,1100]){
 settings={'nativeCharacterManager.library.v1':{styles:{square:{image:art(600,600),opacity:1},wide:{image:art(1800,60),opacity:1}}}};
 const page=await browser.newPage({viewport:{width,height:900},hasTouch:width===390,isMobile:width===390});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 if(width===1100)await page.evaluate(()=>document.body.style.zoom='0.85');
 const row=name=>page.locator('.icm-frow').filter({has:page.locator('.icm-fname',{hasText:new RegExp('^'+name+'$')})});
 for(const name of ['Square','Wide']){
  await row(name).locator('button[title="Icon and colour"]').click();
  const crop=page.locator('.icm-crop'),image=page.locator('.icm-cropimg');await crop.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('.icm-cropimg')?.naturalWidth>0);
  const before=await crop.screenshot(),beforeTransform=await image.evaluate(e=>e.style.transform),box=await crop.boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2,dx=name==='Square'?35:0,dy=name==='Wide'?24:0;
  if(width===390){const cdp=await page.context().newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx,y:y+dy}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach()}
  else{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up()}
  const moved=await image.evaluate(e=>e.style.transform);assert.notEqual(moved,beforeTransform,name+' moves at 1x on its fitted axis');
  assert.notDeepEqual(await crop.screenshot(),before,name+' artwork visibly changes, not just a stored focus value');
  assert.equal(await page.locator('.icm-fpreview .icm-fface img').evaluate(e=>e.style.transform),moved,'live row preview uses the same movement');
  await page.locator('.icm-mfoot button',{hasText:/^Save$/}).click();
  await page.waitForFunction(()=>!document.querySelector('.ncm-save-status')?.textContent);
  const saved=settings['nativeCharacterManager.library.v1'].styles[name.toLowerCase()];assert.ok(name==='Square'?saved.panX>0:saved.panY>0);
  assert.equal(await row(name).locator('.icm-fface img').evaluate(e=>e.style.transform),moved);
  await page.evaluate(()=>window.remount());await row(name).waitFor();
  assert.equal(await row(name).locator('.icm-fface img').evaluate(e=>e.style.transform),moved,'saved movement survives remount');
  await row(name).locator('button[title="Icon and colour"]').click();
  assert.equal(await page.locator('.icm-cropimg').evaluate(e=>e.style.transform),moved,'editor reopens at saved position');
  await page.getByRole('button',{name:'Reset position',exact:true}).click();
  assert.equal(await page.locator('.icm-cropimg').evaluate(e=>e.style.transform),'scale(1)');
  await page.locator('.icm-mfoot button',{hasText:/^Cancel$/}).click();
 }
 assert.deepEqual(errors,[]);await page.evaluate(()=>window.destroy());await page.close();console.log(JSON.stringify({width,dragAtOneX:true,bothAxes:true,actualImageMoved:true,livePreview:true,persisted:true,reset:true,scaledDesktop:width===1100}));
}}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
