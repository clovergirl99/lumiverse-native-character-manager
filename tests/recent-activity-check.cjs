// Local disposable browser fixture: Recent follows live conversation activity.
const { chromium } = require('playwright-core');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const cards = ['a','b','c'].map((id,i)=>({id,name:id,folder:'Stories',tags:[],updated_at:999999*(i+1)}));
let activity, settings;
const html = `<!doctype html><body><div data-spindle-drawer-tab="characters"><div>Native browser</div></div><script type="module">
import {setup} from '/frontend.js';
window.events=new Map();
window.destroy=await setup({dom:{addStyle(css){const e=document.createElement('style');e.textContent=css;document.head.append(e);return()=>e.remove()},inject(t,h,p){const w=document.createElement('div');w.innerHTML=h;t.insertAdjacentElement(p,w);return w},uninject:w=>w.remove()},settings:{get:async()=>null,set:async()=>{}},host:{surfaces:{invoke(){}}},events:{on(k,fn){window.events.set(k,fn);return()=>window.events.delete(k)}}});
</script>`;
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://local');let data='';for await(const chunk of req)data+=chunk;
  const json=v=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v))};
  if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html)}
  if(url.pathname==='/frontend.js'){res.setHeader('Content-Type','text/javascript');return res.end(fs.readFileSync(path.join(__dirname,'../dist/frontend.js')))}
  if(url.pathname==='/api/v1/characters')return json({data:cards,total:3});
  if(url.pathname==='/api/v1/chats')return json({data:activity,total:activity.length});
  if(url.pathname.startsWith('/api/v1/settings/nativeCharacterManager.')){
    const key=url.pathname.split('/').at(-1);
    if(req.method==='PUT')settings[key]=JSON.parse(data).value;
    if(!(key in settings)){res.statusCode=404;return json({error:'Not found'})}
    return json({value:settings[key]});
  }
  return json({value:[]});
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  try{
    for(const width of [390,1100]){
      settings={};activity=[{id:'branch-a',character_id:'a',updated_at:100,metadata:{branch_parent_chat_id:'parent'}},{id:'parent-b',character_id:'b',updated_at:200}];
      const page=await browser.newPage({viewport:{width,height:860},hasTouch:width===390,isMobile:width===390});
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.goto('http://127.0.0.1:'+server.address().port);
      await page.locator('.icm-fname',{hasText:'Stories'}).click();
      await page.locator('select[title="Sort by"]').selectOption('recent');
      const order=()=>Array.from(document.querySelectorAll('.icm-card[data-icm-id]'),e=>e.dataset.icmId).join(',');
      await page.waitForFunction(orderStr=>eval('('+orderStr+')')()==='b,a,c',order.toString());
      activity[0].updated_at=300;
      await page.evaluate(()=>window.events.get('MESSAGE_SENT')({chatId:'branch-a'}));
      await page.waitForFunction(orderStr=>eval('('+orderStr+')')()==='a,b,c',order.toString());
      activity[1].updated_at=400;
      await page.evaluate(()=>window.events.get('GENERATION_ENDED')({chatId:'parent-b'}));
      await page.waitForFunction(orderStr=>eval('('+orderStr+')')()==='b,a,c',order.toString());
      await page.evaluate(()=>window.destroy());
      assert.equal(await page.evaluate(()=>window.events.size),0);
      assert.deepEqual(errors,[]);
      console.log(JSON.stringify({width,recentChatActivity:true,branchActivity:true,sentMessageRefresh:true,generatedReplyRefresh:true,cleanup:true}));
      await page.close();
    }
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
