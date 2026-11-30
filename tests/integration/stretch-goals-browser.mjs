import {chromium,expect} from '@playwright/test';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
if(!process.env.COCANVAS_TEST_FIXTURES){console.log('SKIP: set COCANVAS_TEST_FIXTURES to dedicated temporary accounts');process.exit(0);}
const accounts=JSON.parse(readFileSync(process.env.COCANVAS_TEST_FIXTURES,'utf8')),base=process.env.COCANVAS_STRETCH_TEST_URL||'http://127.0.0.1:3000';
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):[0-9]+$/);
for(const account of Object.values(accounts))assert.match(account.email,/^cocanvas-stretch-/);
const syncURL=process.env.COCANVAS_STRETCH_SYNC_URL||'ws://127.0.0.1:1235';
assert.match(syncURL,/^ws:\/\/(127\.0\.0\.1|localhost):[0-9]+$/);

const browser=await chromium.launch({headless:true});
let id,ownerContext;
try{
 const ac=await browser.newContext({viewport:{width:1500,height:1000}}),bc=await browser.newContext({viewport:{width:1500,height:1000}});
 ownerContext=ac;
 for(const [context,account] of [[ac,accounts.alice],[bc,accounts.bob]]){const r=await context.request.post(`${base}/api/auth/signin`,{headers:{Origin:base},data:{email:account.email,password:account.password}});assert.equal(r.status(),200);}
 const created=await ac.request.post(`${base}/api/boards`,{headers:{Origin:base},data:{title:`Disposable stretch goal verification ${Date.now()}`}});assert.equal(created.status(),200);id=(await created.json()).id;
 writeFileSync('/private/tmp/cocanvas-stretch-test-board.json',JSON.stringify({id}),{mode:0o600});
 const share=async(permission)=>{const r=await ac.request.post(`${base}/api/boards/${id}/collaborators`,{headers:{Origin:base},data:{email:accounts.bob.email,permission}});assert.equal(r.status(),200);};await share('editor');
 const a=await ac.newPage(),b=await bc.newPage();await Promise.all([a.goto(`${base}/boards/${id}`),b.goto(`${base}/boards/${id}`)]);
 for(const p of [a,b])await expect(p.getByRole('button',{name:'Shape',exact:true})).toBeEnabled({timeout:30000});
 const appearanceRevision=(await (await ac.request.get(`${base}/api/boards/${id}`)).json()).revision;
 await a.getByText('Appearance',{exact:true}).click();await a.getByLabel('Workspace theme',{exact:true}).selectOption('dark');await expect(a.getByRole('status').filter({hasText:'Appearance saved'})).toBeVisible();
 await b.getByText('Appearance',{exact:true}).click();await b.getByLabel('Workspace theme',{exact:true}).selectOption('light');await expect(b.getByRole('status').filter({hasText:'Appearance saved'})).toBeVisible();
 await Promise.all([a.reload(),b.reload()]);await expect(a.locator('.workspace')).toHaveAttribute('data-theme','dark');await expect(b.locator('.workspace')).toHaveAttribute('data-theme','light');
 assert.equal((await (await ac.request.get(`${base}/api/boards/${id}`)).json()).revision,appearanceRevision);
 const ids=[];
 for(const [i,type] of ['Circle','Triangle','Rhombus (diamond)','Pentagon'].entries()){
  await a.getByRole('button',{name:'Shape',exact:true}).click();await a.getByLabel('New shape type',{exact:true}).selectOption({label:type});await a.getByRole('button',{name:`Add ${type}`,exact:true}).click();
  const obj=a.locator('.canvas-object[aria-pressed="true"]');const objectId=await obj.getAttribute('data-object-id');ids.push(objectId);
  const text=a.getByRole('textbox',{name:'Object content',exact:true});await text.fill(`${type} label text`);await a.getByRole('spinbutton',{name:'x',exact:true}).fill(String(i*240));await a.getByRole('spinbutton',{name:'rotation',exact:true}).fill('20');
  await text.press('Home');for(let j=0;j<6;j++)await text.press('Shift+ArrowRight');await a.getByRole('button',{name:'Highlight yellow',exact:true}).click();
  await expect(b.locator(`[data-object-id="${objectId}"] .board-text mark`)).toHaveCount(1,{timeout:20000});
 }
 async function select(page,objectId){const obj=page.locator(`[data-object-id="${objectId}"]`);await obj.focus();await obj.press('Enter');return page.getByRole('textbox',{name:'Object content',exact:true});}
 let bt=await select(b,ids[0]);await bt.press('Home');for(let j=0;j<7;j++)await bt.press('ArrowRight');for(let j=0;j<5;j++)await bt.press('Shift+ArrowRight');await b.getByRole('button',{name:'Highlight blue',exact:true}).click();
 await expect(a.locator(`[data-object-id="${ids[0]}"] mark`)).toHaveCount(2,{timeout:20000});
 const at=await select(a,ids[0]);await at.press('End');for(let j=0;j<4;j++)await at.press('Shift+ArrowLeft');await a.getByRole('button',{name:'Highlight pink',exact:true}).click();await expect(b.locator(`[data-object-id="${ids[0]}"] mark`)).toHaveCount(3,{timeout:20000});
 await a.getByRole('button',{name:'Undo',exact:true}).click();await expect(b.locator(`[data-object-id="${ids[0]}"] mark`)).toHaveCount(2,{timeout:20000});
 await bc.setOffline(true);await at.fill('Circle label text with reconnect');await bc.setOffline(false);await expect(b.locator(`[data-object-id="${ids[0]}"] .board-text`)).toContainText('with reconnect',{timeout:30000});
 await a.reload();await expect(a.locator('.canvas-object.shape')).toHaveCount(4,{timeout:20000});await expect(a.locator(`[data-object-id="${ids[0]}"] mark`)).toHaveCount(2);
 const token=(await (await bc.request.post(`${base}/api/boards/${id}/sync-session`)).json()).token;
 // Bob's RLS-protected Data API cannot read or overwrite Alice's preferences.
 const env=readFileSync('.env.local','utf8');const config=Object.fromEntries(env.split('\n').filter(l=>l.includes('=')&&!l.startsWith('#')).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1).replace(/^['"]|['"]$/g,'')];}));
 const rest=`${config.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/user_appearance?user_id=eq.${accounts.alice.id}`;
 const headers={apikey:config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${token}`,'Content-Type':'application/json'};
 const own=await fetch(rest,{headers});assert.equal(own.status,200);assert.deepEqual(await own.json(),[]);
 const forbidden=await fetch(`${config.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/user_appearance`,{method:'POST',headers,body:JSON.stringify({user_id:accounts.alice.id,theme:'light',background:null})});assert.equal(forbidden.status,403);
 await share('viewer');await expect(b.getByRole('button',{name:'Shape',exact:true})).toBeDisabled({timeout:20000});
 const denied=await b.evaluate(async({token,id,objectId,syncURL})=>new Promise((resolve,reject)=>{const socket=new WebSocket(syncURL);const timer=setTimeout(()=>{socket.close();reject(Error('Viewer denial timed out'));},10000);socket.onopen=()=>socket.send(JSON.stringify({type:'join',token,boardId:id,sessionId:crypto.randomUUID()}));socket.onmessage=e=>{const frame=JSON.parse(e.data);if(frame.type==='state')socket.send(JSON.stringify({type:'edit',requestId:crypto.randomUUID(),changes:[{kind:'highlight',id:objectId,highlightId:'90000000-0000-4000-8000-000000000001',value:{id:'90000000-0000-4000-8000-000000000001',start:0,end:6,color:'#fff176',source:'Circle label text with reconnect'}}]}));if(frame.type==='error'){clearTimeout(timer);socket.close();resolve(frame.message);}};}),{token,id,objectId:ids[0],syncURL});assert.match(denied,/view|edit|permission|access/i);
 const navigationRevision=(await (await ac.request.get(`${base}/api/boards/${id}`)).json()).revision;
 await b.getByRole('button',{name:'Fit content',exact:true}).click();await a.screenshot({path:'/private/tmp/cocanvas-stretch-real-dark.png'});await b.screenshot({path:'/private/tmp/cocanvas-stretch-real-light.png'});
 const saved=await ac.request.get(`${base}/api/boards/${id}`);assert.equal(saved.status(),200);const finalState=await saved.json();assert.equal(finalState.document.objects.length,4);assert.equal(finalState.revision,navigationRevision);
 console.log('PASS: two real accounts; private persisted independent themes; all four labeled highlighted shapes; scoped undo preserving teammate highlights; binary save/reopen; reconnect; RLS privacy/forgery denial; viewer UI and server highlight denial; viewer minimap navigation');
 const removed=await ac.request.delete(`${base}/api/boards/${id}`,{headers:{Origin:base}});assert.equal(removed.status(),200);console.log('Temporary test board removed');
 await ac.close();await bc.close();
}finally{if(id&&ownerContext){try{await ownerContext.request.delete(`${base}/api/boards/${id}`,{headers:{Origin:base}});}catch{/* Context already disposed after successful cleanup. */}}await browser.close();}
