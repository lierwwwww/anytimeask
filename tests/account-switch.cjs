const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
let pending,clears=0,removed=[],requests=[],stopped=0,now=1000;
const prefs={removeObjectForKey(k){removed.push(k);},get synchronize(){return true;},stringForKey(){return 'https://chatgpt.com/c/old-account';}};
const store={removeDataOfTypesModifiedSinceCompletionHandler(types,date,done){assert.equal(types,'all-types');clears++;pending=done;}};
const config={websiteDataStore:store};
const replacement={loadRequest(v){requests.push(v);this.URL={absoluteString:v};}};

const $=v=>v;
Object.assign($,{NSUserDefaults:{standardUserDefaults:prefs},WKWebsiteDataStore:{allWebsiteDataTypes:'all-types'},NSDate:{distantPast:'past'},AnytimeChatWebView:{alloc:{initWithFrameConfiguration(frame,cfg){assert.equal(cfg,config);return replacement;}}},NSMakeRect:(x,y,w,h)=>({x,y,w,h}),NSURLRequest:{requestWithURL:v=>v},NSURL:{URLWithString:v=>v}});
const c={$,ObjC:{import(){},registerSubclass(){},unwrap:v=>v,deepUnwrap:v=>v},Date:{now:()=>now}};vm.createContext(c);vm.runInContext((fs.readFileSync(path.join(__dirname,'../src/motion.js'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'../src/app.js'),'utf8')),c);
c.web={configuration:config,get stopLoading(){stopped++;},get removeFromSuperview(){return true;}};
c.backButton={enabled:true};c.authBar={get removeFromSuperview(){return true;}};c.panel={contentView:{bounds:{size:{width:390,height:700}},addSubview(){}}};
function event(name,host='chatgpt.com',main=true,protocol='https',handler='anytimeSession'){
 c.receiveSessionEvent({name:handler,frameInfo:{isMainFrame:main,securityOrigin:{protocol,host}},body:{version:1,event:name}});
}
event('anonymous');assert.equal(clears,0,'anonymous page alone cannot reset data');
event('authenticated');event('anonymous');assert.equal(clears,0,'session expiry alone cannot reset data');
event('logout-intent');event('logout-cancel');event('anonymous');assert.equal(clears,0,'cancel keeps account data');
event('logout-intent');now+=60001;event('anonymous');assert.equal(clears,0,'expired intent cannot reset data');
event('logout-intent','example.org');event('anonymous');assert.equal(clears,0,'untrusted origin ignored');
event('logout-intent','chatgpt.com',false);event('anonymous');assert.equal(clears,0,'subframe ignored');
event('logout-intent','chatgpt.com',true,'http');event('anonymous');assert.equal(clears,0,'non-HTTPS ignored');
event('logout-intent','chatgpt.com',true,'https','other');event('anonymous');assert.equal(clears,0,'wrong handler ignored');
event('logout-intent');event('authenticated');assert.equal(clears,0,'logout click alone is not success');
event('anonymous');assert.equal(clears,1);assert.equal(stopped,1);assert.equal(c.resettingAccount,true);assert.equal(c.web,null);assert.equal(c.backButton.enabled,false);assert.deepEqual(removed,[],'preferences cleared after store completion');
c.loginBack();c.retryPage();c.resetAccountSession();assert.equal(clears,1,'no concurrent reset or navigation');
pending();assert.equal(c.resettingAccount,false);assert.deepEqual(removed,['conversationURL']);assert.equal(c.web,replacement);assert.equal(c.authBar.hidden,true);assert.equal(c.lastSave,'');assert.deepEqual(requests,['https://chatgpt.com/auth/login']);assert.equal(c.web.canGoBack,undefined,'fresh view has no old history');
console.log('Passed explicit logout + session confirmation, cancel/expiry preservation, origin checks, async clearing and fresh history.');
