// Run with npm run test:browser. Uses only a local fixture and disposable data.
const { chromium } = require('playwright-core');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
let settings, accountSettings, writes, favourites;
let gestureMode=false;
const cards = [
  {id:'a',name:'Alex',creator:'Creator A',creator_notes:'<b>Creator A full notes</b>',updated_at:100,folder:'Stories',tags:['Angst']},
  {id:'b',name:'Alex',creator:'Creator B',creator_notes:'<b>Creator B full notes</b>',updated_at:200,folder:'Stories',tags:['Drama']},
  {id:'c',name:'Unfiled',creator:'Creator C',folder:'',tags:[]},
];
// A two-card fixture missed the row-height bug in a real library.
for (let index=0;index<80;index++) cards.push({...cards[index%2],id:'extra-'+index,updated_at:0});
const themeCss = process.env.THEME_CSS ? fs.readFileSync(process.env.THEME_CSS,'utf8') : '';
const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>
:root{--lumiverse-bg:#fff8fb;--lumiverse-bg-elevated:white;--lumiverse-border:#e9b9d0;--lumiverse-text:#704055;--lumiverse-text-dim:#9a6c82;--lumiverse-primary:#b24674;--lumiverse-fill:#fff0f6;--lumiverse-radius:6px}*{box-sizing:border-box}body{margin:0;font:13px system-ui}#tab{height:100dvh}
</style><link rel="stylesheet" href="/theme.css"><div id="tab" data-spindle-drawer-tab="characters"><div id="original"><div class="_filterTabs_fixture"><button type="button"><svg class="lucide-layers"></svg></button><button type="button"><svg class="lucide-star"></svg></button><button type="button" id="native-groups"><svg class="lucide-users-round"></svg></button></div><button id="original-import">Native import</button><div id="native-group-panel" hidden>Native group chats and creation tools</div></div></div><script type="module">
import {setup} from '/frontend.js';
window.edits=[];window.events=new Map();window.groupClicks=0;window.attachOriginal=()=>{document.querySelector('#native-groups').onclick=()=>{window.groupClicks++;document.querySelector('#native-group-panel').hidden=false}};window.attachOriginal();
window.testCtx={dom:{addStyle(css){const e=document.createElement('style');e.textContent=css;document.head.append(e);return()=>e.remove()},inject(t,h,p){const w=document.createElement('div');w.dataset.spindleExt='native_character_manager';w.innerHTML=h;t.insertAdjacentElement(p,w);return w},uninject:w=>w.remove()},settings:{get:k=>{if(!/^[a-z][a-z0-9_]*:[A-Za-z0-9_-]+$/.test(k))throw Error('SETTING_KEY_INVALID:'+k);return fetch('/prefs/'+k).then(r=>r.json())},set:(k,v)=>{if(!/^[a-z][a-z0-9_]*:[A-Za-z0-9_-]+$/.test(k))throw Error('SETTING_KEY_INVALID:'+k);return fetch('/prefs/'+k,{method:'PUT',body:JSON.stringify(v)})}},host:{surfaces:{invoke(ref,params){window.edits.push({ref,params})}}},events:{on(k,fn){window.events.set(k,fn);return()=>window.events.delete(k)}}};window.remountManager=async()=>{window.destroy?.();window.destroy=await setup(window.testCtx)};await window.remountManager();
</script>`;
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://local');
    let data = ''; for await (const chunk of req) data += chunk;
    const json = value => { res.setHeader('Content-Type','application/json'); res.end(JSON.stringify(value)); };
    if (url.pathname === '/') {res.setHeader('Content-Type','text/html'); return res.end(html);}
    if (url.pathname === '/theme.css') {res.setHeader('Content-Type','text/css'); return res.end(themeCss);}
    if (url.pathname === '/frontend.js') {res.setHeader('Content-Type','text/javascript'); return res.end(fs.readFileSync(path.join(__dirname,'../dist/frontend.js'),'utf8'));}
    if (url.pathname.startsWith('/prefs/')) {const k=url.pathname.slice(7); if(req.method==='PUT') settings[k]=JSON.parse(data); return json(settings[k]??null);}
    if (url.pathname.startsWith('/api/v1/settings/nativeCharacterManager.')) {const key=decodeURIComponent(url.pathname.split('/').at(-1));if(req.method==='PUT')accountSettings[key]=JSON.parse(data).value;if(!Object.hasOwn(accountSettings,key)){res.statusCode=404;return json({error:'Not found'})}return json({key,value:accountSettings[key],updated_at:Date.now()})}
    if (url.pathname==='/fixture/gestures') {gestureMode=url.searchParams.get('on')==='true';return json({ok:true});}
    if (url.pathname==='/api/v1/chats'&&!url.searchParams.has('characterId')) return json({data:[{id:'chat-a',character_id:'a',name:'Latest A',updated_at:100},{id:'chat-b',character_id:'b',name:'Latest B',updated_at:200}],total:2});
    if (url.pathname==='/api/v1/chats'&&gestureMode) return json({data:[{id:'chat-'+url.searchParams.get('characterId'),name:'Latest',updated_at:100}],total:1});
    if (req.method !== 'GET') writes.push({path:url.pathname,body:data});
    if (url.pathname === '/api/v1/characters') return json({data:cards,total:cards.length});
    if (url.pathname==='/api/v1/settings/favorites'){if(req.method==='PUT')favourites=JSON.parse(data).value;return json({value:favourites})}if (url.pathname.startsWith('/api/v1/settings/')) return json({value:[]});
    if (url.pathname.startsWith('/api/v1/characters/')) {
      const card=cards.find(c=>c.id===url.pathname.split('/').at(-1));
      if(req.method==='PUT') Object.assign(card,JSON.parse(data));
      return json(card);
    }
    return json({data:[],total:0});
  } catch(error) { res.statusCode=500; res.end(JSON.stringify({error:String(error)})); }
});
(async () => {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  try {
    for (const width of [390,1100]) {
      settings={};accountSettings={};writes=[];favourites=['b'];
      cards.find(card=>card.id==='a').folder='Stories';
      const page=await browser.newPage({viewport:{width,height:860},hasTouch:width===390,isMobile:width===390});
      const errors=[];page.on('pageerror',error=>errors.push(error.message));
      await page.goto('http://127.0.0.1:'+server.address().port);
      await page.locator('.icm-fname',{hasText:'Stories'}).click();
      await page.waitForFunction(()=>document.querySelectorAll('.icm-card').length===48);

      if (width===390) {
        await page.evaluate(()=>fetch('/fixture/gestures?on=true'));
        const cdp=await page.context().newCDPSession(page);
        for(const view of ['Grid','Small tiles','List']) {
          await page.locator('button[title="'+view+'"]').click();
          const card=page.locator('[data-icm-id="a"]').first();await card.scrollIntoViewIfNeeded();
          // A theme/notes overlay must not consume the first touch as hover.
          await card.evaluate(card=>{const note=document.createElement('div');note.className='stp-card-notes';note.textContent='Creator A full notes';(card.querySelector('.icm-thumb')||card).append(note)});
          const box=await card.boundingBox(),x=box.x+box.width*.72,y=box.y+Math.min(box.height*.5,90);
          await page.touchscreen.tap(x,y);
          await page.waitForURL('**/chat/chat-a');
          assert.equal(await page.locator('.icm-mobile-notes[open]').count(),0,'tap opens chat, not notes in '+view);
          await page.waitForTimeout(1300); // Let the native route fallback settle before resetting the fixture URL.
          await page.evaluate(()=>history.replaceState({},'','/'));
          const holdCard=page.locator('[data-icm-id="a"]').first();await holdCard.scrollIntoViewIfNeeded();
          const holdBox=await holdCard.boundingBox(),hx=holdBox.x+holdBox.width*.72,hy=holdBox.y+Math.min(holdBox.height*.5,90);
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:hx,y:hy}]});
          await page.waitForTimeout(600);
          assert.equal(await holdCard.evaluate(e=>e.classList.contains('icm-notes-open')),true,'hold reveals inline notes');
          assert.equal(await page.locator('dialog.icm-mobile-notes').count(),0,'no notes modal created');
          await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          await page.waitForTimeout(100);
          assert.equal(new URL(page.url()).pathname,'/','hold does not open a chat in '+view);
          await page.locator('.icm-search').tap();
          assert.equal(await page.locator('.icm-notes-open').count(),0,'outside tap clears inline state');
          const scrollCard=page.locator('[data-icm-id="a"]').first();await scrollCard.scrollIntoViewIfNeeded();
          const sb=await scrollCard.boundingBox(),sx=sb.x+sb.width*.72,sy=sb.y+Math.min(sb.height*.5,90);
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sx,y:sy}]});
          await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:sx,y:sy-65}]});
          await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          await page.waitForTimeout(600);
          assert.equal(await page.locator('.icm-mobile-notes[open]').count(),0,'scroll cancels hold in '+view);
          assert.equal(new URL(page.url()).pathname,'/','scroll does not open a chat in '+view);
        }
        await cdp.detach();await page.evaluate(()=>fetch('/fixture/gestures?on=false'));
        await page.locator('button[title="Grid"]').click();await page.locator('.icm-grid').evaluate(grid=>grid.scrollTop=0);
      }

      assert.equal(await page.locator('.icm-tools button[title^="Smooth resize"]').count(),0,'tree-shaped resize shortcut is removed');
      const order=()=>page.locator('.icm-grid [data-icm-id],.icm-list [data-icm-id]').evaluateAll(cards=>cards.map(card=>card.dataset.icmId));
      const alphabetic=await order();
      await page.getByRole('combobox',{name:'Sort by',exact:true}).selectOption('random');
      const shuffled=await order();assert.notDeepEqual(shuffled,alphabetic,'Random changes the order');
      assert.equal(new Set(shuffled).size,shuffled.length,'Random does not duplicate visible cards');
      await page.locator('button[title="List"]').click();assert.deepEqual(await order(),shuffled,'switching layouts preserves shuffle');
      await page.locator('button[title="Grid"]').click();assert.deepEqual(await order(),shuffled);
      await page.waitForFunction(()=>!document.querySelector('.ncm-save-status')?.textContent);
      assert.equal(accountSettings['nativeCharacterManager.preferences.v1'].sort,'random','Random is saved to account preferences');
      await page.locator('button[title="Shuffle again"]').click();assert.notDeepEqual(await order(),shuffled,'Shuffle again generates a fresh order');
      await page.getByRole('combobox',{name:'Sort by',exact:true}).selectOption('name');
      const geometry = () => page.evaluate(()=>({
        heights:[...document.querySelectorAll('.icm-card')].map(card=>card.getBoundingClientRect().height),
        photoHeights:[...document.querySelectorAll('.icm-thumb')].map(photo=>photo.getBoundingClientRect().height),
        scrollHeight:document.querySelector('.icm-grid').scrollHeight,
        viewport:document.querySelector('.icm-grid').clientHeight,
      }));
      let measured=await geometry();
      assert.ok(measured.heights.every(height=>height>100),'large-folder cards must retain their full height');
      assert.ok(measured.photoHeights.every(height=>height>90),'portraits must remain visible');
      assert.ok(measured.scrollHeight>measured.viewport*2,'the grid scrolls instead of squeezing all rows into the viewport');
      const gridGap=await (await page.waitForFunction(()=>{
        const grid=document.querySelector('.icm-grid');if(!grid)return false;
        const boxes=[...grid.querySelectorAll('.icm-card')].map(card=>card.getBoundingClientRect());
        const first=boxes[0],next=boxes.find(box=>box.top>first.top+1);
        return next ? next.top-Math.max(...boxes.filter(box=>Math.abs(box.top-first.top)<1).map(box=>box.bottom)) : false;
      })).jsonValue();
      assert.ok(gridGap>=13,'grid rows keep a visible gap even with a native theme');
      await page.locator('.icm-grid').evaluate(grid=>grid.scrollTop=grid.scrollHeight);
      await page.locator('.icm-grid').evaluate(grid=>grid.scrollTop=0);
      // The width-lock optimization must not hide/shrink themed card contents.
      await page.mouse.move(width-2,500); await page.mouse.down();
      measured=await geometry();
      assert.ok(measured.heights.every(height=>height>100));
      assert.ok(measured.photoHeights.every(height=>height>90));
      await page.mouse.up();
      await page.locator('[data-icm-id="a"]').scrollIntoViewIfNeeded();
      if (!themeCss) {
        const stack=await page.locator('[data-icm-id="a"]').evaluate(card=>{
          const info=selector=>{const element=card.querySelector(selector),box=element.getBoundingClientRect(),svg=element.querySelector('svg');return{x:box.x,y:box.y,width:box.width,height:box.height,stroke:getComputedStyle(svg).stroke}};
          return{edit:info('.ncm-edit'),move:info('[title="Move to a folder"]')};
        });
        assert.equal(stack.edit.x,stack.move.x);assert.equal(stack.edit.width,30);assert.equal(stack.move.width,30);assert.equal(stack.edit.height,stack.move.height);assert.equal(stack.move.y-stack.edit.y-stack.edit.height,8);assert.equal(stack.edit.stroke,'rgb(255, 255, 255)');assert.equal(stack.move.stroke,stack.edit.stroke);
      }
      if (themeCss) {
        const controls=await page.locator('[data-icm-id="a"]').evaluate(card=>{
          const bounds=selector=>{const r=card.querySelector(selector).getBoundingClientRect();return {y:r.y,width:r.width,height:r.height}};
          return {edit:bounds('.ncm-edit'),favorite:bounds('.icm-star')};
        });
        assert.ok(Math.abs(controls.edit.y-controls.favorite.y)<1,'Edit and Favourite align in the titlebar');
        assert.equal(controls.edit.width,controls.favorite.width);
        assert.equal(controls.edit.height,controls.favorite.height);
      }
      await page.locator('[data-icm-id="a"] .ncm-edit').click();
      assert.deepEqual(await page.evaluate(()=>window.edits.at(-1)),{ref:{kind:'modal',id:'character_editor'},params:{id:'a'}});
      for(const view of ['List','Small tiles','Grid']) {
        await page.locator('button[title="'+view+'"]').click();
        if (view==='List') {
          const listGeometry=await page.evaluate(()=>({
            heights:[...document.querySelectorAll('.icm-lrow')].map(row=>row.getBoundingClientRect().height),
            portraitHeights:[...document.querySelectorAll('.icm-lthumb')].map(photo=>photo.getBoundingClientRect().height),
            height:document.querySelector('.icm-list').clientHeight,
            scrollHeight:document.querySelector('.icm-list').scrollHeight,
          }));
          assert.ok(listGeometry.heights.every(height=>height>(themeCss?100:40)),'list rows must not shrink to fit a large folder');
          assert.ok(listGeometry.portraitHeights.every(height=>height>(themeCss?90:40)),'list portraits stay visible');
          assert.ok(listGeometry.scrollHeight>listGeometry.height*2,'large lists scroll naturally');
          const listGap=await page.locator('.icm-list').evaluate(list=>{const rows=list.querySelectorAll('.icm-lrow');return rows[1].getBoundingClientRect().top-rows[0].getBoundingClientRect().bottom});
          assert.ok(listGap>=13,'list cards keep a visible gap even with a native theme');
          await page.locator('.icm-list').evaluate(list=>list.scrollTop=list.scrollHeight);
          await page.locator('.icm-list').evaluate(list=>list.scrollTop=0);
        }
        await page.locator('[data-icm-id="b"] .ncm-edit').click();
        assert.equal(await page.evaluate(()=>window.edits.at(-1).params.id),'b');
      }
      await page.locator('.ncm-original-toggle').click();
      assert.equal(await page.locator('#original-import').isVisible(),true);
      await page.locator('.ncm-original-toggle').click();
      await page.locator('[data-icm-id="a"] .ncm-edit').waitFor();
      await page.locator('button[title="List"]').click();
      await page.waitForFunction(()=>document.querySelector('.icm-lrow'));
      assert.equal(accountSettings['nativeCharacterManager.preferences.v1'].view,'list');
      // Compact collection tabs use real favourites and the native Groups UI.
      await page.locator('[data-ncm-collection="favorites"]').click();
      await page.waitForFunction(()=>document.querySelectorAll('.icm-lrow').length===1&&document.querySelector('[data-icm-id="b"]'));
      await page.locator('[data-ncm-collection="groups"]').click();
      assert.equal(await page.locator('#native-group-panel').isVisible(),true);
      assert.equal(await page.evaluate(()=>window.groupClicks),1);
      assert.equal(await page.locator('.ncm-content').isVisible(),false);
      await page.locator('[data-ncm-collection="all"]').click();
      await page.locator('.icm-fname',{hasText:'Stories'}).waitFor();
      const oldFolder=await page.locator('.icm-frow').first().evaluate(row=>({height:row.getBoundingClientRect().height,font:getComputedStyle(row.querySelector('.icm-fname')).fontSize,count:getComputedStyle(row.querySelector('.icm-count')).fontSize}));
      await page.locator('button[title="Panel settings"]').click();
      assert.equal(await page.locator('input[aria-label="Card width"]').count(),1);
      await page.locator('.icm-setrow').filter({hasText:'Columns'}).locator('select').selectOption('2');
      await page.locator('.icm-setrow').filter({hasText:'Per page'}).locator('select').selectOption('50');
      await page.locator('.icm-setrow').filter({hasText:'Names'}).locator('input[type="checkbox"]').uncheck();
      await page.getByRole('checkbox',{name:/^Tags /}).uncheck();

      const saveWidth=page.waitForResponse(response=>response.url().includes('/api/v1/settings/nativeCharacterManager.preferences.v1')&&response.request().method()==='PUT');
      await page.locator('input[aria-label="Card width"]').evaluate(input=>{input.value='140';input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}))});
      await saveWidth;assert.equal(accountSettings['nativeCharacterManager.preferences.v1'].cardSize,140);
      const saveHeight=page.waitForResponse(response=>response.url().includes('/api/v1/settings/nativeCharacterManager.preferences.v1')&&response.request().method()==='PUT');
      await page.locator('input[aria-label="Folder height"]').evaluate(input=>{input.value='200';input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}))});
      await saveHeight;
      await page.locator('.icm-settingshead button',{hasText:'Save settings'}).click();
      await page.locator('.icm-settingshead button',{hasText:/^Saved$/}).waitFor();
      await page.locator('button[title="Back"]').click();
      const newFolder=await page.locator('.icm-frow').first().evaluate(row=>({height:row.getBoundingClientRect().height,font:getComputedStyle(row.querySelector('.icm-fname')).fontSize,count:getComputedStyle(row.querySelector('.icm-count')).fontSize}));
      assert.equal(newFolder.count,oldFolder.count,'folder count font stays fixed');
      assert.ok(newFolder.height>oldFolder.height*1.5);assert.equal(newFolder.font,oldFolder.font,'folder height does not enlarge its font');
      await page.locator('.icm-fname',{hasText:'Stories'}).click();
      await page.locator('select[title="Sort by"]').selectOption('recent');
      await page.waitForFunction(()=>document.querySelector('.icm-lrow')?.dataset.icmId==='b');
      assert.equal(accountSettings['nativeCharacterManager.preferences.v1'].sort,'recent');assert.equal(accountSettings['nativeCharacterManager.preferences.v1'].direction,'desc');
      assert.equal(await page.locator('.icm-tools input[type="range"]').count(),0,'card-width slider is only in settings');
      assert.equal(await page.locator('button[title="Filter by tag"]').isVisible(),false,'duplicate tag icon stays hidden');
      assert.equal(await page.locator('.icm-tools').evaluate(tools=>getComputedStyle(tools).flexWrap),'nowrap');
      const savedPreferences=JSON.parse(JSON.stringify(accountSettings['nativeCharacterManager.preferences.v1']));
      accountSettings['nativeCharacterManager.library.v1']={emptyFolders:['Saved folder'],assignments:{'extra-79':'Saved branch'},styles:{'saved folder':{color:'#aa88cc'}},collapsed:[],current:'',favourites:[],showAvatars:true};
      const savedLibrary=JSON.parse(JSON.stringify(accountSettings['nativeCharacterManager.library.v1']));
      settings={}; // Simulate the extension's private context changing during update.
      await page.evaluate(()=>window.remountManager());
      await page.locator('.icm-fname',{hasText:'Saved folder'}).waitFor();
      await page.locator('button[title="Panel settings"]').click();
      assert.equal(await page.locator('input[aria-label="Card width"]').inputValue(),String(savedPreferences.cardSize));
      assert.equal(await page.locator('input[aria-label="Folder height"]').inputValue(),String(savedPreferences.folderScale*100));
      assert.equal(await page.locator('.icm-setrow').filter({hasText:'Columns'}).locator('select').inputValue(),'2');
      assert.equal(await page.locator('.icm-setrow').filter({hasText:'Per page'}).locator('select').inputValue(),'50');
      assert.equal(await page.locator('.icm-setrow').filter({hasText:'Names'}).locator('input[type="checkbox"]').isChecked(),false);
      assert.equal(await page.getByRole('checkbox',{name:/^Tags /}).isChecked(),false);

      await page.locator('button[title="Back"]').click();
      assert.deepEqual(accountSettings['nativeCharacterManager.preferences.v1'],savedPreferences,'extension reload keeps every preference');
      assert.deepEqual(accountSettings['nativeCharacterManager.library.v1'],savedLibrary,'extension reload keeps folder artwork and assignments');
      // Custom uploaded icons can shrink/grow while staying centered.
      const savedRow=()=>page.locator('.icm-frow').filter({has:page.locator('.icm-fname',{hasText:/^Saved folder$/})});
      await savedRow().locator('button[title="Icon and colour"]').click();
      await page.locator('.icm-modal input[type="file"]').first().setInputFiles({name:'banner.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="300"><rect width="300" height="300" fill="red"/><rect x="300" width="300" height="300" fill="blue"/><rect x="600" width="300" height="300" fill="green"/></svg>')});
      await page.locator('.icm-modal button',{hasText:/^Change image$/}).waitFor();
      await page.waitForFunction(()=>document.querySelector('.icm-cropimg')?.naturalWidth>0);
      await page.locator('.icm-modal input[type="range"]').nth(1).evaluate(input=>{input.value='2';input.dispatchEvent(new Event('input',{bubbles:true}))});
      const crop=page.locator('.icm-crop');
      const cropBox=await crop.boundingBox();
      assert.ok(cropBox.height>=130,'the crop area must not collapse in the scrolling dialog');
      const beforePan=await page.locator('.icm-cropimg').evaluate(img=>img.style.objectPosition);
      const beforeImage=await crop.screenshot();
      const x=cropBox.x+cropBox.width/2,y=cropBox.y+cropBox.height/2;
      if(width===390){
        const cdp=await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
        assert.equal(await page.locator('.icm-cropimg').evaluate(img=>img.style.objectPosition),beforePan,'touching does not jump the image');
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+35,y:y+20}]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await cdp.detach();
      }else{
        await page.mouse.move(x,y);await page.mouse.down();
        assert.equal(await page.locator('.icm-cropimg').evaluate(img=>img.style.objectPosition),beforePan,'pointer down does not jump the image');
        await page.mouse.move(x+35,y+20,{steps:5});await page.mouse.up();
      }
      const panPosition=await page.locator('.icm-cropimg').evaluate(img=>img.style.objectPosition.split(' ').map(Number.parseFloat));
      assert.ok(panPosition[0]<50&&panPosition[1]<50,'image follows right/down movement on both axes');
      assert.notDeepEqual(await crop.screenshot(),beforeImage,'drag visibly changes the image crop');
      await page.locator('.icm-modal input[type="file"]').nth(1).setInputFiles({name:'icon.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#7799cc"/></svg>')});
      await page.locator('.icm-modal button',{hasText:/^Change icon$/}).waitFor();
      for(const size of [12,96]) {
        await page.locator('input[aria-label="Folder icon size"]').evaluate((input,size)=>{input.value=String(size);input.dispatchEvent(new Event('input',{bubbles:true}))},size);
        const preview=await page.locator('.icm-fpreview').evaluate(row=>{const icon=row.querySelector('.icm-ficon'),r=row.getBoundingClientRect(),i=icon.getBoundingClientRect();return{size:i.width,delta:Math.abs((r.top+r.height/2)-(i.top+i.height/2))}});
        assert.equal(preview.size,size);assert.ok(preview.delta<=1,'preview icon remains vertically centered');
      }
      await page.locator('.icm-modal button',{hasText:/^Save$/}).click();
      await savedRow().locator('.icm-ficon').waitFor();
      const centered=await savedRow().evaluate(row=>{const r=row.getBoundingClientRect(),i=row.querySelector('.icm-ficon').getBoundingClientRect();return{size:i.width,delta:Math.abs((r.top+r.height/2)-(i.top+i.height/2))}});
      assert.equal(centered.size,96);assert.ok(centered.delta<=1,'saved folder icon remains vertically centered');
      await page.waitForFunction(()=>!document.querySelector('.ncm-save-status')?.textContent);
      await page.evaluate(()=>window.remountManager());
      await savedRow().locator('.icm-ficon').waitFor();
      assert.equal(await savedRow().locator('.icm-ficon').evaluate(image=>image.getBoundingClientRect().width),96,'icon size survives reload');
      const persistedPan=await savedRow().locator('.icm-fface img').evaluate(img=>img.style.objectPosition.split(' ').map(Number.parseFloat));
      assert.deepEqual(persistedPan,panPosition,'dragged banner crop survives save and reload');
      if(width===390){
        assert.ok(await page.locator('.icm-toolbar').evaluate(e=>e.getBoundingClientRect().height)<=33,'compact mobile search row');
        assert.ok(await page.locator('.icm-tools').evaluate(e=>e.getBoundingClientRect().height)<=32,'compact mobile controls');
        assert.equal(await page.locator('.icm-fnewrow').count(),0,'new-folder row is replaced by a breadcrumb button');
      }



      // Each parent can independently include its entire subtree, without moving cards.
      const originalHosts=Object.fromEntries(['extra-79','extra-78','extra-77'].map(id=>[id,cards.find(c=>c.id===id).folder]));
      cards.find(c=>c.id==='extra-79').folder='Parent';
      cards.find(c=>c.id==='extra-78').folder='Parent';
      cards.find(c=>c.id==='extra-77').folder='Other';
      const originalLibrary=structuredClone(accountSettings['nativeCharacterManager.library.v1']);
      accountSettings['nativeCharacterManager.library.v1']={...originalLibrary,
        emptyFolders:[...originalLibrary.emptyFolders,'Parent/Sub/Deep','Other/Sub'],
        assignments:{...originalLibrary.assignments,'extra-79':'Sub/Deep','extra-78':'','extra-77':'Sub'}};
      await page.evaluate(()=>window.remountManager());
      await page.locator('.icm-fname',{hasText:/^Parent$/}).click();
      const subtreeToggle=()=>page.getByRole('button',{name:'Include subfolder cards',exact:true});
      assert.equal((await subtreeToggle().getAttribute('aria-pressed')==='true'),false);
      const breadcrumbAdd=page.getByRole('button',{name:'New folder inside this one',exact:true});
      const addGeometry=await breadcrumbAdd.evaluate(e=>{const b=e.getBoundingClientRect(),p=e.parentElement.getBoundingClientRect();return{right:p.right-b.right,width:b.width,text:e.textContent}});
      assert.ok(addGeometry.right<=12&&addGeometry.width<=30,'breadcrumb plus sits at the far right');
      assert.equal(addGeometry.text,'','new-folder breadcrumb button is icon-only');
      const toggleGeometry=await subtreeToggle().evaluate(e=>{const b=e.getBoundingClientRect();return {width:b.width,height:b.height,text:e.textContent,group:e.parentElement.className}});
      assert.ok(toggleGeometry.width<=24&&toggleGeometry.height<=24,'subtree toggle is compact');
      assert.equal(toggleGeometry.text,'','subtree toggle has no visible label');
      assert.equal(toggleGeometry.group,'icm-breadcrumb-actions','toggle lives with the breadcrumb plus');
      assert.equal(await page.locator('.icm-subfolder-choice').count(),0,'no separate checkbox row');
      await breadcrumbAdd.click();
      await page.locator('.icm-modal').waitFor();
      await page.locator('.icm-modal button',{hasText:/^Cancel$/}).click();

      assert.equal(await page.locator('[data-icm-id="extra-78"]').count(),1,'direct cards remain visible');
      assert.equal(await page.locator('[data-icm-id="extra-79"]').count(),0,'nested cards default to hidden in parent');
      await subtreeToggle().click();
      await page.locator('[data-icm-id="extra-79"]').waitFor();
      assert.equal(await page.locator('[data-icm-id="extra-78"]').count(),1,'enabling includes own cards too');
      assert.equal(await page.locator('[data-icm-id="extra-77"]').count(),0,'sibling branch stays excluded');
      await page.locator('.icm-crumb',{hasText:/^All$/}).click();
      await page.locator('.icm-fname',{hasText:/^Other$/}).click();
      assert.equal((await subtreeToggle().getAttribute('aria-pressed')==='true'),false,'each parent starts independently');
      await subtreeToggle().click();
      await page.locator('[data-icm-id="extra-77"]').waitFor();
      await page.waitForFunction(()=>!document.querySelector('.ncm-save-status')?.textContent);
      await page.evaluate(()=>window.remountManager());
      await page.locator('.icm-fname',{hasText:/^Parent$/}).click();
      assert.equal((await subtreeToggle().getAttribute('aria-pressed')==='true'),true,'parent choice survives reload');
      await page.locator('[data-icm-id="extra-79"]').waitFor();
      await subtreeToggle().click();
      assert.equal(await page.locator('[data-icm-id="extra-79"]').count(),0,'disabling immediately hides nested cards');
      assert.equal(await page.locator('[data-icm-id="extra-78"]').count(),1,'disabling leaves direct cards visible');
      await page.locator('.icm-fname',{hasText:/^Sub$/}).click();
      assert.equal((await subtreeToggle().getAttribute('aria-pressed')==='true'),false,'a nested parent has its own choice');
      await subtreeToggle().click();
      await page.locator('[data-icm-id="extra-79"]').waitFor();
      await page.locator('.icm-crumb',{hasText:/^All$/}).click();
      await page.locator('.icm-fname',{hasText:/^Other$/}).click();
      assert.equal((await subtreeToggle().getAttribute('aria-pressed')==='true'),true,'changing a different parent leaves this choice intact');
      await page.waitForFunction(()=>!document.querySelector('.ncm-save-status')?.textContent);
      for(const [id,folder] of Object.entries(originalHosts))cards.find(c=>c.id===id).folder=folder;
      accountSettings['nativeCharacterManager.library.v1']=originalLibrary;
      await page.evaluate(()=>window.remountManager());

      // Rename uses the dialog text, not its {value,checked} result object.
      for(const [from,to] of [['Saved folder','Renamed folder'],['Renamed folder','Saved folder']]){
        await page.locator('.icm-frow').filter({has:page.locator('.icm-fname',{hasText:new RegExp('^'+from+'$')})}).locator('button[title="Rename or move this branch"]').click();
        await page.locator('.icm-modal input[type="text"],.icm-modal input:not([type])').first().fill(to);
        await page.locator('.icm-modal button',{hasText:/^Rename$/}).click();
        await page.locator('.icm-crumb',{hasText:new RegExp('^'+to+'$')}).waitFor();
        await page.waitForFunction(()=>!document.querySelector('.ncm-save-status')?.textContent);
        assert.ok(accountSettings['nativeCharacterManager.library.v1'].emptyFolders.includes(to),'typed folder name is saved');
        assert.equal(accountSettings['nativeCharacterManager.library.v1'].styles[to.toLowerCase()].iconSize,96,'folder artwork follows rename');
        assert.ok(!JSON.stringify(accountSettings['nativeCharacterManager.library.v1']).includes('[object Object]'),'dialog object never becomes a path');
        await page.locator('.icm-crumb',{hasText:/^All$/}).click();
      }
      await page.evaluate(()=>window.remountManager());
      await savedRow().locator('.icm-ficon').waitFor();

      // The original root may be replaced by React when the tab remounts.
      await page.evaluate(()=>{const old=document.querySelector('#original');old.replaceWith(old.cloneNode(true));window.attachOriginal()});
      await page.waitForFunction(()=>document.querySelectorAll('.ncm-host').length===1);
      await page.waitForFunction(()=>document.querySelector('.icm-fname')?.textContent);
      assert.equal(await page.locator('.icm-lrow').count(),0);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.deepEqual(writes,[],'browsing must not clean up nested folders or move unfiled cards');
      // Move a real card out of a folder, then browse the virtual Unsorted view.
      await page.locator('.icm-fname',{hasText:'Stories'}).click();
      await page.locator('button[title="Grid"]').click();
      await page.locator('[data-icm-id="a"] button[title="Move to a folder"]').click();
      await page.locator('.icm-mitem',{hasText:'(no folder)'}).click();
      await page.waitForFunction(()=>document.querySelector('.icm-card')&&!document.querySelector('[data-icm-id="a"]'));
      assert.equal(cards.find(card=>card.id==='a').folder,'','no folder remains empty in storage');
      await page.locator('.icm-crumb',{hasText:/^All$/}).click();
      await page.locator('.icm-fname',{hasText:'Unsorted'}).click();
      await page.locator('[data-icm-id="a"]').waitFor();
      await page.locator('[data-icm-id="c"]').waitFor();
      assert.equal(await page.locator('.icm-card').count(),2,'existing and newly unfiled cards both appear');
      await page.locator('button[title="Reload the library"]').click();
      await page.locator('[data-icm-id="a"]').waitFor();
      await page.locator('[data-icm-id="a"] button[title="Move to a folder"]').click();
      await page.locator('.icm-mitem',{hasText:/^Stories$/}).click();
      await page.waitForFunction(()=>document.querySelector('[data-icm-id="c"]')&&!document.querySelector('[data-icm-id="a"]'));
      assert.equal(await page.locator('[data-icm-id="a"]').count(),0,'a filed card leaves Unsorted');
      assert.equal(await page.locator('[data-icm-id="c"]').count(),1,'other unfiled cards remain');
      const stableStore=JSON.parse(JSON.stringify(accountSettings));
      const failedRead=await page.evaluate(async()=>{
        const get=window.fetch;
        window.fetch=(url,opts)=>String(url).includes('/api/v1/settings/nativeCharacterManager.')?Promise.reject(Error('Fixture read failure')):get(url,opts);
        let message='';try{await window.remountManager()}catch(error){message=String(error)}
        window.fetch=get;return message;
      });
      assert.match(failedRead,/could not be loaded/);
      assert.equal(await page.locator('.ncm-host').count(),0);
      assert.equal(await page.locator('#original-import').isVisible(),true,'failed loads leave the native browser usable');
      assert.deepEqual(accountSettings,stableStore,'failed reads never replace saved values with defaults');
      await page.evaluate(()=>window.remountManager());
      await page.locator('.ncm-host').waitFor();
      await page.evaluate(()=>window.destroy());
      assert.equal(await page.locator('.ncm-host').count(),0);
      assert.equal(await page.locator('#original-import').isVisible(),true);
      assert.equal(await page.evaluate(()=>window.events.size),0);
      assert.deepEqual(errors,[]);
      console.log(JSON.stringify({width,nativeTab:true,largeFolderGrid:true,largeFolderList:true,portraitsDuringResize:true,themeButtonAlignment:!!themeCss,recentNewestFirst:true,compactToolbar:true,cardWidthInSettings:true,settingsSurviveExtensionReload:true,strictSettingsKeys:true,folderFontStable:true,countFontStable:true,folderRename:true,breadcrumbPlus:true,perFolderSubtreeVisibility:true,bannerDrag:true,mobileCompactRows:true,customIconSizing:true,iconVerticallyCentered:true,favouritesTab:true,nativeGroupsTab:true,editorInEveryView:true,originalTools:true,preferencesSaved:true,remount:true,noAutomaticWrites:true,moveToNoFolder:true,unsortedAfterReload:true,moveOutOfUnsorted:true,teardown:true}));
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error=>{console.error(error);server.close();process.exitCode=1});

