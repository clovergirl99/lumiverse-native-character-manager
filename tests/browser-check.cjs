// Run with npm run test:browser. Uses only a local fixture and disposable data.
const { chromium } = require('playwright-core');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
let settings, writes;
const cards = [
  {id:'a',name:'Alex',creator:'Creator A',folder:'Stories',tags:['Angst']},
  {id:'b',name:'Alex',creator:'Creator B',folder:'Stories',tags:['Drama']},
  {id:'c',name:'Unfiled',creator:'Creator C',folder:'',tags:[]},
];
const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>
:root{--lumiverse-bg:#fff8fb;--lumiverse-bg-elevated:white;--lumiverse-border:#e9b9d0;--lumiverse-text:#704055;--lumiverse-text-dim:#9a6c82;--lumiverse-primary:#b24674;--lumiverse-fill:#fff0f6;--lumiverse-radius:6px}*{box-sizing:border-box}body{margin:0;font:13px system-ui}#tab{height:100dvh}
</style><div id="tab" data-spindle-drawer-tab="characters"><div id="original"><button>Native import</button></div></div><script type="module">
import {setup} from '/frontend.js';
window.edits=[];window.events=new Map();
window.destroy=await setup({dom:{addStyle(css){const e=document.createElement('style');e.textContent=css;document.head.append(e);return()=>e.remove()},inject(t,h,p){const w=document.createElement('div');w.dataset.spindleExt='native_character_manager';w.innerHTML=h;t.insertAdjacentElement(p,w);return w},uninject:w=>w.remove()},settings:{get:k=>fetch('/prefs/'+k).then(r=>r.json()),set:(k,v)=>fetch('/prefs/'+k,{method:'PUT',body:JSON.stringify(v)})},host:{surfaces:{invoke(ref,params){window.edits.push({ref,params})}}},events:{on(k,fn){window.events.set(k,fn);return()=>window.events.delete(k)}}});
</script>`;
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://local');
    let data = ''; for await (const chunk of req) data += chunk;
    const json = value => { res.setHeader('Content-Type','application/json'); res.end(JSON.stringify(value)); };
    if (url.pathname === '/') {res.setHeader('Content-Type','text/html'); return res.end(html);}
    if (url.pathname === '/frontend.js') {res.setHeader('Content-Type','text/javascript'); return res.end(fs.readFileSync(path.join(__dirname,'../dist/frontend.js'),'utf8'));}
    if (url.pathname.startsWith('/prefs/')) {const k=url.pathname.slice(7); if(req.method==='PUT') settings[k]=JSON.parse(data); return json(settings[k]??null);}
    if (req.method !== 'GET') writes.push({path:url.pathname,body:data});
    if (url.pathname === '/api/v1/characters') return json({data:cards,total:cards.length});
    if (url.pathname.startsWith('/api/v1/settings/')) return json({value:[]});
    if (url.pathname.startsWith('/api/v1/characters/')) return json(cards.find(c=>c.id===url.pathname.split('/').at(-1)));
    return json({data:[],total:0});
  } catch(error) { res.statusCode=500; res.end(JSON.stringify({error:String(error)})); }
});
(async () => {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  try {
    for (const width of [390,1100]) {
      settings={}; writes=[];
      const page=await browser.newPage({viewport:{width,height:860},hasTouch:width===390,isMobile:width===390});
      const errors=[];page.on('pageerror',error=>errors.push(error.message));
      await page.goto('http://127.0.0.1:'+server.address().port);
      await page.locator('.icm-fname',{hasText:'Stories'}).click();
      await page.locator('[data-icm-id="a"] .ncm-edit').click();
      assert.deepEqual(await page.evaluate(()=>window.edits.at(-1)),{ref:{kind:'modal',id:'character_editor'},params:{id:'a'}});
      for(const view of ['List','Small tiles','Grid']) {
        await page.locator('button[title="'+view+'"]').click();
        await page.locator('[data-icm-id="b"] .ncm-edit').click();
        assert.equal(await page.evaluate(()=>window.edits.at(-1).params.id),'b');
      }
      await page.locator('.ncm-bar button').click();
      assert.equal(await page.locator('#original button').isVisible(),true);
      await page.locator('.ncm-bar button').click();
      await page.locator('[data-icm-id="a"] .ncm-edit').waitFor();
      await page.locator('button[title="List"]').click();
      await page.waitForFunction(()=>document.querySelector('.icm-lrow'));
      assert.equal(settings.preferences.view,'list');
      // The original root may be replaced by React when the tab remounts.
      await page.evaluate(()=>document.querySelector('#original').outerHTML='<div id="original"><button>Remounted import</button></div>');
      await page.waitForFunction(()=>document.querySelectorAll('.ncm-host').length===1);
      await page.waitForFunction(()=>document.querySelector('.icm-fname')?.textContent);
      assert.equal(await page.locator('.icm-lrow').count(),0);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.deepEqual(writes,[],'browsing must not clean up nested folders or move unfiled cards');
      await page.evaluate(()=>window.destroy());
      assert.equal(await page.locator('.ncm-host').count(),0);
      assert.equal(await page.locator('#original button').isVisible(),true);
      assert.equal(await page.evaluate(()=>window.events.size),0);
      assert.deepEqual(errors,[]);
      console.log(JSON.stringify({width,nativeTab:true,editorInEveryView:true,originalTools:true,preferencesSaved:true,remount:true,noAutomaticWrites:true,teardown:true}));
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
