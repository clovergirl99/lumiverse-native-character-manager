const{chromium}=require('playwright-core');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const image=color=>'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="160"><rect width="80" height="160" fill="${color}"/></svg>`);
const cards=[{id:'a',name:'Alpha',folder:'Stories',avatar_url:image('red')},{id:'b',name:'Beta',folder:'Stories',avatar_url:image('blue')},{id:'nested',name:'Aardvark',folder:'Stories/Nested',avatar_url:image('green')},{id:'custom',name:'Custom',folder:'Custom',avatar_url:image('yellow')},{id:'loose',name:'Loose',folder:'',avatar_url:image('purple')},{id:'child',name:'Child',folder:'Parent/Nested',avatar_url:image('orange')}].map(c=>({...c,tags:[]}));
let settings,writes;
const html=`<!doctype html><body><div data-spindle-drawer-tab="characters"><div>Native browser</div></div><script type="module">
import{setup}from'/frontend.js';window.destroy=await setup({dom:{addStyle(css){const e=document.createElement('style');e.textContent=css;document.head.append(e);return()=>e.remove()},inject(t,h,p){const w=document.createElement('div');w.innerHTML=h;t.insertAdjacentElement(p,w);return w},uninject:w=>w.remove()},settings:{get:async()=>null,set:async()=>{}},host:{surfaces:{invoke(){}}},events:{on(){return()=>{}}}});
</script>`;
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://local');let data='';for await(const chunk of req)data+=chunk;
 const json=v=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v))};
 if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html)}
 if(url.pathname==='/frontend.js'){res.setHeader('Content-Type','text/javascript');return res.end(fs.readFileSync(path.join(__dirname,'../dist/frontend.js')))}
 if(url.pathname==='/api/v1/characters')return json({data:cards,total:cards.length});
 if(url.pathname==='/api/v1/chats')return json({data:[{id:'ca',character_id:'a',updated_at:100},{id:'cb',character_id:'b',updated_at:200}],total:2});
 if(url.pathname.startsWith('/api/v1/settings/nativeCharacterManager.')){
 const key=url.pathname.split('/').at(-1);if(req.method==='PUT'){writes++;settings[key]=JSON.parse(data).value}
 if(!(key in settings)){res.statusCode=404;return json({error:'Not found'})}return json({value:settings[key]})}
 return json({value:[]});
});
(async()=>{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try{for(const width of[390,1100]){
 writes=0;settings={'nativeCharacterManager.library.v1':{emptyFolders:['Empty'],styles:{custom:{image:image('cyan'),focusX:0.2,focusY:0.7,zoom:1.4,opacity:0.6}}}};
 const page=await browser.newPage({viewport:{width,height:860},hasTouch:width===390,isMobile:width===390});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 const row=name=>page.locator('.icm-frow').filter({has:page.locator('.icm-fname',{hasText:new RegExp('^'+name+'$')})});
 const banner=name=>row(name).locator('.icm-fface img');
 await banner('Stories').waitFor();
 assert.equal(await banner('Stories').getAttribute('src'),cards[0].avatar_url);
 assert.equal(await banner('Stories').evaluate(e=>e.style.objectPosition),'center top');
 assert.equal(await banner('Stories').evaluate(e=>getComputedStyle(e).objectFit),'contain');
 assert.equal(await banner('Stories').evaluate(e=>e.style.transform),'scale(1)');
 await banner('Stories').evaluate(image=>image.decode());
 const crop=await banner('Stories').evaluate(image=>({height:image.getBoundingClientRect().height,row:image.parentElement.getBoundingClientRect().height,width:Math.min(image.clientWidth/image.naturalWidth,image.clientHeight/image.naturalHeight)*image.naturalWidth,rowWidth:image.parentElement.clientWidth}));
 assert.ok(Math.abs(crop.height-crop.row*3)<1,'medium crop scales with row height');
 assert.ok(crop.width>crop.row&&crop.width<crop.rowWidth*.75,'portrait is larger than a thumbnail without filling the banner');
 assert.equal(await banner('Parent').getAttribute('src'),cards.find(c=>c.id==='child').avatar_url);
 assert.equal(await banner('Unsorted').getAttribute('src'),cards.find(c=>c.id==='loose').avatar_url);
 assert.equal(await row('Empty').locator('.icm-fface').count(),0);
 assert.equal(await banner('Custom').getAttribute('src'),image('cyan'));
 assert.equal(await banner('Custom').evaluate(e=>e.style.objectPosition),'20% 70%');
 assert.equal(await banner('Custom').evaluate(e=>e.style.transform),'scale(1.4)');
 assert.equal(await banner('Custom').evaluate(e=>getComputedStyle(e).objectFit),'cover');
 assert.equal(writes,0,'fallback banners do not write settings');
 await page.locator('select[title="Sort by"]').selectOption('recent');
 await page.waitForFunction(src=>[...document.querySelectorAll('.icm-frow')].find(e=>e.querySelector('.icm-fname')?.textContent==='Stories')?.querySelector('.icm-fface img')?.src===src,cards[1].avatar_url);
 assert.equal(settings['nativeCharacterManager.library.v1'].styles.stories,undefined);
 assert.deepEqual(errors,[]);await page.evaluate(()=>window.destroy());
 console.log(JSON.stringify({width,automaticAvatar:true,topCenter:true,customBannerPreserved:true,emptyFolder:true,unsorted:true,parentFallback:true,followsCardOrder:true,noAutomaticWrites:true}));await page.close();
}}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
