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
 await row('Stories').waitFor();
 for(const size of [320,337,390]){
  await page.locator('.ncm-host').evaluate((node,size)=>{node.style.width=size+'px';node.style.maxWidth='none'},size);
  const fit=await page.locator('.icm-tools').evaluate(tools=>({width:tools.clientWidth,scroll:tools.scrollWidth,scope:tools.querySelector('.icm-scope').getBoundingClientRect().width}));
  assert.ok(fit.scope<=90,'search dropdown stays compact');
  assert.ok(fit.scroll<=fit.width+1,'toolbar fits without horizontal scrolling at '+size+'px: '+JSON.stringify(fit));
 }
 await page.locator('.ncm-host').evaluate(node=>{node.style.removeProperty('width');node.style.removeProperty('max-width')});
 for(const name of ['Stories','Parent','Unsorted','Empty']) assert.equal(await row(name).locator('.icm-fface').count(),0,name+' has no automatic banner');
 assert.equal(await banner('Custom').getAttribute('src'),image('cyan'));
 assert.equal(await banner('Custom').evaluate(e=>e.style.objectPosition),'20% 70%');
 assert.equal(await banner('Custom').evaluate(e=>e.style.transform),'scale(1.4)');
 assert.equal(await banner('Custom').evaluate(e=>getComputedStyle(e).objectFit),'cover');
 assert.equal(writes,0,'removing automatic banners does not write settings');
 await page.locator('select[title="Sort by"]').selectOption('recent');
 assert.equal(await page.locator('.icm-frow .icm-fface img').count(),1,'only the custom banner remains after a sort change');
 assert.equal(settings['nativeCharacterManager.library.v1'].styles.stories,undefined);
 await page.locator('select[title="Sort by"]').selectOption('name');
 if(await page.locator('button[title="Descending"]').count()) await page.locator('button[title="Descending"]').click();
 await row('Stories').locator('button[title="Icon and colour"]').click();
 await page.getByRole('combobox',{name:'Banner image source',exact:true}).selectOption('first');
 assert.equal(await page.locator('.icm-fpreview .icm-fface img').getAttribute('src'),cards.find(c=>c.id==='nested').avatar_url,'first includes nested characters in current list order');
 await page.getByRole('combobox',{name:'Banner image source',exact:true}).selectOption('character');
 const choices=page.getByRole('combobox',{name:'Banner character',exact:true});
 assert.ok((await choices.locator('option').allTextContents()).some(text=>text.includes('Stories/Nested')),'picker labels nested folder paths');
 assert.equal(await choices.locator('option[value="custom"]').count(),0,'picker excludes other folders');
 await choices.selectOption('a');
 await page.waitForFunction(()=>document.querySelector('.icm-cropimg')?.complete&&document.querySelector('.icm-cropimg')?.naturalWidth>0);
 await page.getByRole('slider',{name:'Horizontal banner position',exact:true}).evaluate(input=>{input.value='25';input.dispatchEvent(new Event('input',{bubbles:true}))});
 await page.getByRole('slider',{name:'Vertical banner position',exact:true}).evaluate(input=>{input.value='65';input.dispatchEvent(new Event('input',{bubbles:true}))});
 const savedTransform=await page.locator('.icm-cropimg').evaluate(e=>e.style.transform);
 await page.locator('.icm-mfoot button',{hasText:/^Save$/}).click();
 await page.waitForFunction(()=>!document.querySelector('.ncm-save-status')?.textContent);
 assert.equal(settings['nativeCharacterManager.library.v1'].styles.stories.bannerCharacterId,'a');
 await page.reload();await row('Stories').waitFor();
 assert.equal(await banner('Stories').getAttribute('src'),cards.find(c=>c.id==='a').avatar_url);
 assert.equal(await banner('Stories').evaluate(e=>e.style.transform),savedTransform,'position persists with chosen character');
 await row('Stories').locator('button[title="Icon and colour"]').click();
 assert.equal(await page.getByRole('combobox',{name:'Banner character',exact:true}).inputValue(),'a');
 await page.getByRole('combobox',{name:'Banner image source',exact:true}).selectOption('first');
 await page.locator('.icm-mfoot button',{hasText:/^Save$/}).click();
 await page.waitForFunction(()=>!document.querySelector('.ncm-save-status')?.textContent);
 await page.locator('select[title="Sort by"]').selectOption('recent');
 await page.waitForFunction(src=>[...document.querySelectorAll('.icm-frow')].find(e=>e.querySelector('.icm-fname')?.textContent==='Stories')?.querySelector('.icm-fface img')?.src===src,cards.find(c=>c.id==='b').avatar_url);
 await page.addStyleTag({content:'.icm-fname,.icm-fopen svg,.icm-count{color:#381719!important;-webkit-text-fill-color:#381719!important}svg path{stroke:#123456!important}'});
 await row('Stories').locator('button[title="Icon and colour"]').click();
 const reset=page.getByRole('button',{name:'Reset position',exact:true});await reset.scrollIntoViewIfNeeded();
 const resetBox=await reset.boundingBox(),verticalBox=await page.getByRole('slider',{name:'Vertical banner position',exact:true}).boundingBox();
 assert.ok(resetBox.y>=verticalBox.y+verticalBox.height,'Reset position is directly below the position sliders');
 await reset.click();
 assert.equal(await page.getByRole('slider',{name:'Horizontal banner position',exact:true}).inputValue(),'50');
 assert.equal(await page.getByRole('slider',{name:'Vertical banner position',exact:true}).inputValue(),'50');
 await page.getByRole('button',{name:'White',exact:true}).click();
 const previewColors=await page.locator('.icm-fpreview').evaluate(node=>['.icm-fpreviewname','.icm-count','.icm-default-folder-icon'].map(selector=>getComputedStyle(node.querySelector(selector)).color));
 assert.deepEqual(previewColors,['rgb(255, 255, 255)','rgb(255, 255, 255)','rgb(255, 255, 255)']);
 await page.locator('.icm-mfoot button',{hasText:/^Save$/}).click();
 await page.waitForFunction(()=>!document.querySelector('.ncm-save-status')?.textContent);
 const rowColors=await row('Stories').evaluate(node=>['.icm-fname','.icm-count','.icm-default-folder-icon'].map(selector=>getComputedStyle(node.querySelector(selector)).color));
 assert.deepEqual(rowColors,previewColors,'white reaches default SVG icon, name and count despite theme overrides');
 assert.equal(await row('Stories').locator('.icm-default-folder-icon path').first().evaluate(node=>getComputedStyle(node).stroke),'rgb(255, 255, 255)');
 assert.equal(settings['nativeCharacterManager.library.v1'].styles.stories.color,'#ffffff');
 await row('Stories').locator('button[title="Icon and colour"]').click();
 await page.getByRole('button',{name:'No colour',exact:true}).click();
 assert.equal(await page.locator('.icm-fpreviewname').evaluate(node=>node.style.color),'','No colour removes the explicit override');
 await page.getByRole('button',{name:'White',exact:true}).click();
 await page.locator('.icm-glyphgrid button').filter({hasText:'⭐'}).click();
 assert.equal(await page.locator('.icm-fpreviewicon').evaluate(node=>node.style.color),'','custom emoji is not recolored');
 assert.equal(await page.locator('.icm-fpreview .icm-default-folder-icon').count(),0);
 await page.locator('.icm-mfoot button',{hasText:/^Cancel$/}).click();
 await page.reload();await row('Stories').waitFor();
 assert.equal(await row('Stories').locator('.icm-fname').evaluate(node=>getComputedStyle(node).color),'rgb(255, 255, 255)','white persists after reload');
 assert.deepEqual(errors,[]);await page.evaluate(()=>window.destroy());
 console.log(JSON.stringify({width,optInCharacterBanners:true,nestedChoices:true,slidersPersist:true,visibleReset:true,whiteSwatch:true,defaultIconAndCountColour:true,themeOverrides:true,customEmojiUnchanged:true}));await page.close();
}}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
