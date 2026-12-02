const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const $=v=>v; $.NSUserDefaults={standardUserDefaults:{}};
const c={$,ObjC:{import(){},registerSubclass(){}}};vm.createContext(c);vm.runInContext((fs.readFileSync(path.join(__dirname,'../src/motion.js'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'../src/app.js'),'utf8')),c);
const source='('+c.installLogoutObserver.toString()+')();';
async function page(origin='https://chatgpt.com'){
 const events=[],timers=[],requests=[];let click,session={user:{id:'test-id'}},ok=true,now=1000;
 const ctx={location:{origin},window:{webkit:{messageHandlers:{anytimeSession:{postMessage:v=>events.push(v.event)}}}},document:{addEventListener(type,fn,capture){assert.equal(type,'click');assert.equal(capture,true);click=fn;}},fetch:async(url,options)=>{requests.push({url,options});return {ok,json:async()=>session};},setTimeout:fn=>timers.push(fn),Date:{now:()=>now}};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 const flush=()=>new Promise(resolve=>setImmediate(resolve));await flush();
 return {events,timers,requests,setSession:v=>session=v,setOK:v=>ok=v,advance:v=>now+=v,flush,click(label,trusted=true,testid=null){click({isTrusted:trusted,target:{closest(){return {textContent:label,getAttribute:name=>name==='data-testid'?testid:null};}}});}};
}
(async()=>{
 const p=await page();assert.deepEqual(p.events,['authenticated']);
 assert.equal(p.requests[0].url,'/api/auth/session');assert.equal(p.requests[0].options.credentials,'same-origin');assert.equal(p.requests[0].options.cache,'no-store');
 p.click('Log out',false);assert.deepEqual(p.events,['authenticated'],'synthetic clicks ignored');
 p.click('Google 登录');assert.equal(p.events.length,1,'login is not logout');
 p.click('退出登录');await p.flush();assert.deepEqual(p.events.slice(-2),['logout-intent','authenticated']);
 p.click('取消');assert.equal(p.events.at(-1),'logout-cancel');
 p.click('Log out');await p.flush();p.setSession({});p.timers.shift()();await p.flush();assert.equal(p.events.at(-1),'anonymous');
 p.setOK(false);const before=p.events.length;p.timers.shift()();await p.flush();assert.equal(p.events.length,before,'HTTP errors are not logout');
 p.setOK(true);p.setSession({error:'unknown'});p.timers.shift()();await p.flush();assert.equal(p.events.length,before,'unknown payload is not logout');
 p.setSession({user:null});p.timers.shift()();await p.flush();assert.equal(p.events.at(-1),'anonymous');
 p.advance(60001);while(p.timers.length){p.timers.shift()();await p.flush();}assert.equal(p.timers.length,0,'polling is bounded');
 const foreign=await page('https://accounts.google.com');assert.equal(foreign.requests.length,0,'provider pages are not inspected');
 const reloaded=await page();assert.equal(reloaded.events[0],'authenticated','redirected documents report session');
 console.log('Passed trusted logout clicks, cancel, bounded session checks, error handling and provider isolation.');
})().catch(error=>{console.error(error);process.exit(1);});
