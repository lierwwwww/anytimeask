const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
let saved='https://chatgpt.com/c/old-account',loads=[],removed=[];const classes={};
const $=v=>v;Object.assign($,{NSUserDefaults:{standardUserDefaults:{stringForKey:()=>saved,setObjectForKey(v,k){assert.equal(k,'conversationURL');saved=v;},removeObjectForKey(k){removed.push(k);saved='';},get synchronize(){}}},NSScreen:{mainScreen:{}},NSApplication:{sharedApplication:{activateIgnoringOtherApps(){}}},NSURLRequest:{requestWithURL:v=>v},NSURL:{URLWithString:v=>v}});
const c={$,ObjC:{import(){},unwrap:v=>v,deepUnwrap:v=>v,registerSubclass:v=>classes[v.name]=v},Date};vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/motion.js'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'../src/app.js'),'utf8'),c);
c.panel={};c.place=()=>{};c.startWindowMotion=()=>{};c.web={URL:{absoluteString:'https://chatgpt.com/c/new-chat'},loadRequest(url){loads.push(url);this.URL.absoluteString=url;}};
for(let i=0;i<20;i++){c.conceal();c.reveal(null,true,true);}assert.deepEqual(loads,[],'hide/reveal never navigates to an old conversation');
c.web.URL.absoluteString='https://chatgpt.com/';for(let i=0;i<3;i++){c.conceal();c.reveal(null,true);}assert.deepEqual(loads,[],'new chat/draft page remains unchanged');
c.web.URL.absoluteString='https://chatgpt.com/c/new-chat';c.rememberLastConversation();assert.equal(saved,'https://chatgpt.com/c/old-account','unconfirmed loading URL is not remembered');
function event(name,url,host='chatgpt.com'){c.receiveSessionEvent({name:'anytimeSession',frameInfo:{isMainFrame:true,securityOrigin:{protocol:'https',host}},body:{version:1,event:name,url}});}
event('conversation-ready','https://chatgpt.com/c/stale');assert.equal(saved,'https://chatgpt.com/c/old-account','stale page reports ignored');
event('conversation-ready','https://chatgpt.com/c/new-chat');assert.equal(saved,'https://chatgpt.com/c/new-chat');
event('conversation-unavailable','https://chatgpt.com/c/new-chat','example.org');assert.equal(loads.length,0);
event('conversation-unavailable','https://chatgpt.com/c/new-chat');assert.equal(saved,'');assert.deepEqual(removed,['conversationURL']);assert.deepEqual(loads,['https://chatgpt.com/']);assert.equal(c.readyConversationURL,'');
event('conversation-unavailable','https://chatgpt.com/c/new-chat');assert.equal(loads.length,1,'recovery cannot loop on the homepage');
assert.equal(classes.AnytimeChatWebView.methods['acceptsFirstMouse:'].implementation({}),true);
console.log('Passed repeated hide/reveal without navigation, draft preservation, last usable conversation, stale-event guard and safe unavailable-page recovery.');
