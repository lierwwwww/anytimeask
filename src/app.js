ObjC.import('AppKit');
ObjC.import('WebKit');
ObjC.import('stdlib');
var panel, web, timer, controller, statusItem, pinButton, pinMenuItem, pinOffImage, pinOnImage;
var authBar, backButton, authBarVisible=false, resettingAccount=false;
var sessionAuthenticated=false, logoutIntentUntil=0, readyConversationURL='';
var prefs=$.NSUserDefaults.standardUserDefaults;
// Diagnostic hooks stay inert in distributed builds: never create files beside the app.
function recordRuntime(event,detail){}
var shown=false, fixed=false, autoHide=false, awaySince=0, lastSave='', activeScreen=null;
var cornerSince=0, cornerScreen=null, insideSince=0, openedByHover=false;
var entered=false, revealedAt=0, loadStartedAt=0, retryAt=0, retryCount=0;
function scheduleRetry(message){
 panel.title='随时问 · '+message;
 if(retryCount<3){retryCount++;retryAt=Date.now()+retryCount*4000;}
}
function retryPage(){if(resettingAccount)return;retryCount=0;retryAt=0;loadURL(currentURL() || pinnedURL() || 'https://chatgpt.com/');}
function updatePin(){
 if(pinButton){pinButton.title='';pinButton.image=fixed?pinOnImage:pinOffImage;pinButton.toolTip=fixed?'取消置顶':'保持置顶';pinButton.setAccessibilityLabel($(fixed?'取消置顶':'保持置顶'));}
 if(pinMenuItem)pinMenuItem.state=fixed?1:0;
 awaySince=0;
}
function str(v){return v?ObjC.unwrap(v):'';}
function pinnedURL(){return str(prefs.stringForKey('conversationURL'));}
function currentURL(){try{return str(web.URL.absoluteString);}catch(e){return '';}}
function conversationURL(url){var m=/^https:\/\/chatgpt\.com\/(?:g\/[^/]+\/)?c\/[a-z0-9-]+/i.exec(url);return m?m[0]:'';}
function isLoginURL(url){
 return /^https:\/\/(?:auth\.openai\.com|auth0\.openai\.com|appleid\.apple\.com|account\.apple\.com|accounts\.google\.com|login\.microsoftonline\.com|login\.live\.com)(?:[/:?#]|$)/i.test(url) || /^https:\/\/chatgpt\.com\/(?:auth|login)(?:[/?#]|$)/i.test(url);
}
function updateAuthNavigation(){
 if(!authBar || !web || !panel)return;
 var visible=isLoginURL(currentURL());
 if(authBarVisible!==visible){
  authBarVisible=visible;authBar.hidden=!visible;

 }
 backButton.enabled=true;
}
function loginBack(){if(resettingAccount || !web)return;if(web.canGoBack){web.stopLoading;web.goBack;}else{returnToLogin();}}
function returnToLogin(){retryAt=0;retryCount=0;web.stopLoading;loadURL('https://chatgpt.com/auth/login');}
function loadURL(url){readyConversationURL='';invalidateMotionContent();loadStartedAt=Date.now();panel.title='随时问 · 正在加载';web.loadRequest($.NSURLRequest.requestWithURL($.NSURL.URLWithString(url)));}
function rebuildWebView(config){
 var b=panel.contentView.bounds;
 web=$.AnytimeChatWebView.alloc.initWithFrameConfiguration($.NSMakeRect(0,0,b.size.width,b.size.height),config);
 web.autoresizingMask=2|16;web.UIDelegate=controller;web.navigationDelegate=controller;
 panel.contentView.addSubview(web);
 authBarVisible=false;authBar.hidden=true;
}
function resetAccountSession(){
 if(resettingAccount || !web)return;
 stopWindowMotion();invalidateMotionContent();
 resettingAccount=true;backButton.enabled=false;retryAt=0;retryCount=0;loadStartedAt=0;awaySince=0;
 var old=web,config=old.configuration,store=config.websiteDataStore;
 old.navigationDelegate=null;old.UIDelegate=null;old.stopLoading;old.removeFromSuperview;web=null;
 panel.title='随时问 · 正在退出登录';
 try{
  store.removeDataOfTypesModifiedSinceCompletionHandler($.WKWebsiteDataStore.allWebsiteDataTypes,$.NSDate.distantPast,function(){
   prefs.removeObjectForKey('conversationURL');prefs.synchronize;lastSave='';
   rebuildWebView(config);resettingAccount=false;returnToLogin();
  });
 }catch(error){
  rebuildWebView(config);resettingAccount=false;
  loadURL(pinnedURL() || 'https://chatgpt.com/');
  notify('登录状态清理未完成，请重新加载后重试。');
 }
}
// Only an explicit, trusted logout action followed by a confirmed empty session resets local data.
function receiveSessionEvent(message){
 if(resettingAccount)return;
 try{
  if(str(message.name)!=='anytimeSession')return;
  var frame=message.frameInfo,origin=frame.securityOrigin;
  if(!frame.isMainFrame || str(origin.protocol)!=='https' || str(origin.host)!=='chatgpt.com')return;
  var body=ObjC.deepUnwrap(message.body);
  if(!body || body.version!==1)return;
  if(body.event==='conversation-ready' || body.event==='conversation-unavailable'){
   var reported=conversationURL(body.url || ''),active=conversationURL(currentURL());
   if(!reported || reported!==active)return;
   if(body.event==='conversation-ready'){readyConversationURL=active;rememberLastConversation();}
   else recoverUnavailableConversation(active);
   return;
  }
  if(body.event==='logout-intent'){logoutIntentUntil=Date.now()+60000;return;}
  if(body.event==='logout-cancel'){logoutIntentUntil=0;return;}
  if(body.event==='authenticated'){sessionAuthenticated=true;return;}
  if(body.event==='anonymous' && sessionAuthenticated && logoutIntentUntil>Date.now()){
   sessionAuthenticated=false;logoutIntentUntil=0;resetAccountSession();
  }
 }catch(error){recordRuntime('session-event-error');}
}
function installLogoutObserver(){
 if(location.origin!=='https://chatgpt.com')return;
 var pendingUntil=0,checking=false;
 function send(event){window.webkit.messageHandlers.anytimeSession.postMessage({version:1,event:event});}
 async function check(){
  if(checking)return;
  checking=true;
  try{
   var response=await fetch('/api/auth/session',{credentials:'same-origin',cache:'no-store'});
   if(!response.ok)return;
   var data=await response.json();
   if(!data || typeof data!=='object' || Array.isArray(data))return;
   if(data.user && typeof data.user.id==='string' && data.user.id){send('authenticated');}
   else if(Object.keys(data).length===0 || (data.user===null && !data.accessToken)){send('anonymous');}
  }catch(error){}finally{checking=false;}
 }
 function checkAfterLogout(){
  check();
  if(Date.now()<pendingUntil)setTimeout(checkAfterLogout,1000);
 }
 document.addEventListener('click',function(event){
  if(!event.isTrusted || !event.target || !event.target.closest)return;
  var item=event.target.closest('button,a,[role="menuitem"],[role="button"]');
  if(!item)return;
  var label=(item.getAttribute('aria-label') || item.textContent || '').replace(/\s+/g,' ').trim();
  if(/^(?:退出登录|退出登入|登出|注销|登出帳號|登出帳戶|Log out|Sign out)(?:[.…]+)?$/i.test(label) || item.getAttribute('data-testid')==='log-out-menu-item'){
   send('logout-intent');pendingUntil=Date.now()+60000;checkAfterLogout();
  }else if(pendingUntil && /^(?:取消|Cancel)$/i.test(label)){
   pendingUntil=0;send('logout-cancel');
  }
 },true);
 // A new document after the logout redirect also reports its session state.
 check();
}
function rememberLastConversation(){
 var url=conversationURL(currentURL());
 if(url && url===readyConversationURL && !logoutIntentUntil && url!==pinnedURL())saveCurrent();
}
function recoverUnavailableConversation(url){
 readyConversationURL='';
 if(pinnedURL()===url){prefs.removeObjectForKey('conversationURL');prefs.synchronize;lastSave='';}
 retryAt=0;retryCount=0;loadURL('https://chatgpt.com/');
}
function installConversationUI(){
 if(location.origin!=='https://chatgpt.com')return;
 var scheduled=false,lastReport='';
 // Keep the login sheet inside the actual WebView viewport on compact windows.
 function fitLoginSheet(){
  document.querySelectorAll('[role="dialog"],[data-vaul-drawer],dialog[open]').forEach(function(sheet){
   if(!/登录或注册|登入或註冊|log in or sign up/i.test(sheet.textContent))return;
   var style=sheet.style;
   style.setProperty('max-height','calc(100dvh - 8px)','important');
   style.setProperty('box-sizing','border-box','important');
   style.setProperty('overflow-y','auto','important');
   if(sheet.matches('[data-vaul-drawer-direction="bottom"],[data-vaul-drawer]') || getComputedStyle(sheet).position==='fixed' && getComputedStyle(sheet).bottom!=='auto'){
    style.setProperty('bottom','0','important');
    style.setProperty('top','auto','important');
    if(sheet.getAttribute('data-state')!=='closed'){
     style.setProperty('transform','none','important');
     style.setProperty('translate','none','important');
     style.setProperty('animation','none','important');
    }
   }
  });
 }
 window.addEventListener('resize',fitLoginSheet);
 var headerSelector='header,#page-header,#conversation-header,[data-testid="conversation-header"]';
 function hideTitle(){
  var title=document.title.replace(/\s*[-–|]\s*ChatGPT\s*$/i,'').replace(/^ChatGPT\s*[-–|]\s*/i,'').trim();
  document.querySelectorAll(headerSelector).forEach(function(header){
   var walker=document.createTreeWalker(header,NodeFilter.SHOW_TEXT),nodes=[];
   while(walker.nextNode()){
    var value=walker.currentNode.nodeValue.trim();
    if(value==='随时问对话' || (title && title!=='ChatGPT' && value===title))nodes.push(walker.currentNode);
   }
   nodes.forEach(function(node){node.nodeValue='';});
   header.querySelectorAll('[data-testid="conversation-title"],#conversation-header-title').forEach(function(node){node.style.visibility='hidden';});
  });
 }
 function inspect(){
  scheduled=false;fitLoginSheet();hideTitle();
  var url=location.origin+location.pathname;
  if(!/^https:\/\/chatgpt\.com\/(?:g\/[^/]+\/)?c\/[a-z0-9-]+\/?$/i.test(url)){lastReport='';return;}
  var composer=document.querySelector('#prompt-textarea,[contenteditable="true"][role="textbox"]');
  var main=document.querySelector('main'),event='';
  if(composer && composer.getClientRects().length)event='conversation-ready';
  else if(main && !main.querySelector('[data-message-author-role],[data-testid^="conversation-turn-"]')){
   var leaves=Array.from(main.querySelectorAll('h1,h2,h3,p,div,span')).filter(function(n){return n.children.length===0;});
   var error=leaves.some(function(n){return /^(?:无法加载(?:此|这个)?\s*(?:ChatGPT\s*)?对话|無法載入(?:此|這個)?\s*(?:ChatGPT\s*)?對話|Unable to load (?:this )?(?:ChatGPT )?conversation)(?:[：: ].*)?$/i.test(n.textContent.trim());});
   if(error && /再试一次|重试|再試一次|重試|try again|retry/i.test(main.innerText))event='conversation-unavailable';
  }
  if(!event){lastReport='';return;}
  var key=event+':'+url;if(key===lastReport)return;lastReport=key;
  window.webkit.messageHandlers.anytimeSession.postMessage({version:1,event:event,url:url});
 }
 function queue(){if(!scheduled){scheduled=true;setTimeout(inspect,120);}}
 new MutationObserver(queue).observe(document.documentElement,{childList:true,subtree:true,characterData:true});
 window.addEventListener('popstate',queue);inspect();
}
function screenList(){var s=$.NSScreen.screens,result=[];for(var i=0;i<Number(s.count);i++)result.push(s.objectAtIndex(i));return result;}
function hotScreen(mouse){var list=screenList();for(var i=0;i<list.length;i++){var r=list[i].frame;if(mouse.x>=r.origin.x+r.size.width-28 && mouse.x<=r.origin.x+r.size.width && mouse.y>=r.origin.y+r.size.height-36 && mouse.y<=r.origin.y+r.size.height)return list[i];}return null;}
function place(screen){var r=screen.visibleFrame,edge=screen.frame;var w=Math.min(prefs.doubleForKey("panelWidth")||380,r.size.width-16),h=Math.min(prefs.doubleForKey("panelHeight")||680,r.size.height-16);panel.setFrameDisplay($.NSMakeRect(edge.origin.x+edge.size.width-w,r.origin.y+r.size.height-h,w,h),true);}
function reveal(screen,arm,fromHover){
 if(!panel)return;
 activeScreen=screen || $.NSScreen.mainScreen;
 place(activeScreen);
 // Reopening only reveals the existing page. Restore a saved URL at app startup, never on hover.
 panel.level=3;
 if(panel.miniaturized)panel.deminiaturize(null);
 $.NSApplication.sharedApplication.activateIgnoringOtherApps(true);
 shown=true;awaySince=0;entered=false;insideSince=0;openedByHover=!!fromHover;revealedAt=Date.now();
 if(arm)autoHide=true;
 startWindowMotion(true);
}
function conceal(){if(!panel)return;shown=false;awaySince=0;cornerSince=0;cornerScreen=null;insideSince=0;startWindowMotion(false);}
function saveCurrent(){var url=conversationURL(currentURL());if(url){prefs.setObjectForKey($(url),'conversationURL');prefs.synchronize;lastSave=url;return true;}return false;}
function notify(message){var a=$.NSAlert.alloc.init;a.messageText='随时问';a.informativeText=message;a.addButtonWithTitle('好');a.runModal;}
function tick(){
 try{
  if(resettingAccount)return;
  if(retryAt && Date.now()>=retryAt){retryAt=0;loadURL(currentURL() || pinnedURL() || 'https://chatgpt.com/');}
  if(loadStartedAt && Date.now()-loadStartedAt>30000){loadStartedAt=0;web.stopLoading;scheduleRetry('加载超时，可在菜单重试');}
  if(logoutIntentUntil && Date.now()>=logoutIntentUntil)logoutIntentUntil=0;
  updateAuthNavigation();
  rememberLastConversation();
  trackPointer($.NSEvent.mouseLocation,Date.now());
 }catch(e){recordRuntime('poll-error',String(e));}
}
function trackPointer(mouse,now){
 if(motionPhase!=='idle')return;
 var screen=hotScreen(mouse);
 if(!shown){
  if(!screen){cornerSince=0;cornerScreen=null;return;}
  var screenKey=String(screen.frame.origin.x)+','+String(screen.frame.origin.y);
  if(cornerScreen!==screenKey){cornerScreen=screenKey;cornerSince=now;return;}
  if(now-cornerSince>=160)reveal(screen,true,true);
  return;
 }
 cornerSince=0;cornerScreen=null;
 if(!autoHide || fixed || resettingAccount || logoutIntentUntil>Date.now() || isLoginURL(currentURL())){awaySince=0;return;}
 var r=panel.frame;
 var inside=mouse.x>=r.origin.x && mouse.x<=r.origin.x+r.size.width && mouse.y>=r.origin.y && mouse.y<=r.origin.y+r.size.height;
 if(inside && !screen){
  if(!insideSince)insideSince=now;
  if(now-insideSince>=160 || Number($.NSEvent.pressedMouseButtons)>0)entered=true;
  awaySince=0;return;
 }
 insideSince=0;
 if(screen || Number($.NSEvent.pressedMouseButtons)>0){awaySince=0;return;}
 if(!openedByHover && now-revealedAt<2500){awaySince=0;return;}
 if(!awaySince)awaySince=now;
 var delay=openedByHover && !entered?200:1000;
 if(now-awaySince>=delay)conceal();
}
ObjC.registerSubclass({name:'AnytimeFloatingPanel',superclass:'NSPanel',methods:{
 canBecomeKeyWindow:{types:['bool',[]],implementation:function(){return true;}},
 canBecomeMainWindow:{types:['bool',[]],implementation:function(){return true;}}
}});
ObjC.registerSubclass({name:'AnytimeChatWebView',superclass:'WKWebView',methods:{
 'acceptsFirstMouse:':{types:['bool',['id']],implementation:function(event){return true;}}
}});
ObjC.registerSubclass({name:'AnytimeFloatingController',superclass:'NSObject',protocols:['NSWindowDelegate','WKUIDelegate','WKNavigationDelegate'],methods:{
 'webView:didStartProvisionalNavigation:':{types:['void',['id','id']],implementation:function(view,navigation){readyConversationURL='';invalidateMotionContent();}},
 'webView:didFinishNavigation:':{types:['void',['id','id']],implementation:function(view,navigation){loadStartedAt=0;retryAt=0;panel.title='随时问';captureMotionFrame();}},
 'webView:didFailProvisionalNavigation:withError:':{types:['void',['id','id','id']],implementation:function(view,navigation,error){if(Number(error.code)===-999)return;loadStartedAt=0;scheduleRetry('连接失败，可在菜单重试');}},
 'webView:didFailNavigation:withError:':{types:['void',['id','id','id']],implementation:function(view,navigation,error){if(Number(error.code)===-999)return;loadStartedAt=0;scheduleRetry('加载失败，可在菜单重试');}},
 'webViewWebContentProcessDidTerminate:':{types:['void',['id']],implementation:function(view){loadStartedAt=0;scheduleRetry('网页已停止，正在恢复');}},
 'loginBack:':{types:['void',['id']],implementation:function(sender){loginBack();}},
 // JXA lacks bridge metadata for WKScriptMessageHandler; WebKit dispatches this selector directly.
 'userContentController:didReceiveScriptMessage:':{types:['void',['id','id']],implementation:function(content,message){receiveSessionEvent(message);}},
 'motionComplete:':{types:['void',['id']],implementation:function(sender){completeWindowMotion(sender);}},
 'snapshotDeadline:':{types:['void',['id']],implementation:function(sender){closeSnapshotTimeout(sender);}},
 'retry:':{types:['void',['id']],implementation:function(sender){retryPage();}},
 'poll:':{types:['void',['id']],implementation:function(sender){tick();}},
 'show:':{types:['void',['id']],implementation:function(sender){reveal(null,true);}},
 'hide:':{types:['void',['id']],implementation:function(sender){conceal();}},
 'pin:':{types:['void',['id']],implementation:function(sender){fixed=!fixed;updatePin();}},
 'remember:':{types:['void',['id']],implementation:function(sender){var wasFixed=fixed;fixed=true;try{notify(saveCurrent()?'已记住当前对话。以后重启也会打开它。':'先登录并打开一个具体对话，再选择此项。');}finally{fixed=wasFixed;}}},
 'exit:':{types:['void',['id']],implementation:function(sender){recordRuntime('menu-exit');stopWindowMotion();if(timer)timer.invalidate;$.NSApplication.sharedApplication.terminate(null);}},
 'windowDidMove:':{types:['void',['id']],implementation:function(sender){alignMotionBackdrop();}},
 'windowDidResize:':{types:['void',['id']],implementation:function(sender){alignMotionBackdrop();}},
 'windowWillMiniaturize:':{types:['void',['id']],implementation:function(sender){alignMotionBackdrop();}},
 'windowDidEndLiveResize:':{types:['void',['id']],implementation:function(sender){var size=panel.frame.size;prefs.setDoubleForKey(size.width,'panelWidth');prefs.setDoubleForKey(size.height,'panelHeight');}},
 'windowWillStartLiveResize:':{types:['void',['id']],implementation:function(sender){alignMotionBackdrop();}},
 'windowWillEnterFullScreen:':{types:['void',['id']],implementation:function(sender){alignMotionBackdrop();}},
 'windowWillExitFullScreen:':{types:['void',['id']],implementation:function(sender){alignMotionBackdrop();}},
 'windowDidMiniaturize:':{types:['void',['id']],implementation:function(sender){stopWindowMotion();shown=false;awaySince=0;entered=false;}},
 'windowDidDeminiaturize:':{types:['void',['id']],implementation:function(sender){shown=true;awaySince=0;entered=false;}},
 'windowShouldClose:':{types:['bool',['id']],implementation:function(sender){conceal();return false;}},
 'webView:createWebViewWithConfiguration:forNavigationAction:windowFeatures:':{types:['id',['id','id','id','id']],implementation:function(view,config,action,features){if(!action.targetFrame)web.loadRequest(action.request);return null;}}
}});
function addItem(menu,title,selector){var item=$.NSMenuItem.alloc.initWithTitleActionKeyEquivalent(title,selector,'');item.target=controller;menu.addItem(item);return item;}
function setup(){
 recordRuntime('starting');
 controller=$.AnytimeFloatingController.alloc.init;
 panel=$.AnytimeFloatingPanel.alloc.initWithContentRectStyleMaskBackingDefer($.NSMakeRect(100,100,390,700),1|2|4|8,2,false);
 panel.title='随时问';panel.appearance=$.NSAppearance.appearanceNamed('NSAppearanceNameAqua');panel.level=3;panel.hidesOnDeactivate=false;panel.releasedWhenClosed=false;panel.collectionBehavior=1|256;panel.delegate=controller;
 panel.minSize=$.NSMakeSize(360,420);
 var config=$.WKWebViewConfiguration.alloc.init;
 config.websiteDataStore=$.WKWebsiteDataStore.defaultDataStore;
 config.userContentController.addScriptMessageHandlerName(controller,'anytimeSession');
 config.userContentController.addUserScript($.WKUserScript.alloc.initWithSourceInjectionTimeForMainFrameOnly($('('+installLogoutObserver.toString()+')();'),1,true));
 // Keep native header appearance; hide its redundant conversation title independently of naming.
 config.userContentController.addUserScript($.WKUserScript.alloc.initWithSourceInjectionTimeForMainFrameOnly($('('+installConversationUI.toString()+')();'),1,true));
 var bounds=panel.contentView.bounds;
 web=$.AnytimeChatWebView.alloc.initWithFrameConfiguration($.NSMakeRect(0,0,bounds.size.width,bounds.size.height),config);
 web.autoresizingMask=2|16;web.UIDelegate=controller;web.navigationDelegate=controller;panel.contentView.addSubview(web);
 // Native login recovery controls remain usable even when a provider page has no back link.
 authBar=$.NSView.alloc.initWithFrame($.NSMakeRect(0,0,30,22));
 authBar.autoresizingMask=2|8;authBar.hidden=true;
 backButton=$.NSButton.alloc.initWithFrame($.NSMakeRect(0,0,30,22));
 backButton.title='';backButton.bordered=false;backButton.imagePosition=1;
 var backImage=$.NSImage.alloc.initWithSize($.NSMakeSize(16,20));backImage.lockFocus;
 $.NSColor.colorWithCalibratedWhiteAlpha(0.4,1).set;
 var chevron=$.NSBezierPath.bezierPath;chevron.lineWidth=2.2;chevron.lineCapStyle=1;chevron.lineJoinStyle=1;
 chevron.moveToPoint($.NSMakePoint(11,3));chevron.lineToPoint($.NSMakePoint(4,10));chevron.lineToPoint($.NSMakePoint(11,17));chevron.stroke;
 backImage.unlockFocus;backImage.template=true;backButton.image=backImage;
 backButton.target=controller;backButton.action='loginBack:';
 backButton.toolTip='返回上一个登录页面；没有历史时返回登录入口';backButton.setAccessibilityLabel($('上一步'));
 authBar.addSubview(backButton);
 pinOffImage=$.NSImage.alloc.initWithContentsOfFile($.NSBundle.mainBundle.pathForResourceOfType('PinOff','png'));
 pinOnImage=$.NSImage.alloc.initWithContentsOfFile($.NSBundle.mainBundle.pathForResourceOfType('PinOn','png'));
 pinOffImage.size=$.NSMakeSize(18,18);pinOnImage.size=$.NSMakeSize(18,18);
 pinOffImage.template=false;pinOnImage.template=false;
 pinButton=$.NSButton.alloc.initWithFrame($.NSMakeRect(0,4,32,22));
 pinButton.bordered=false;pinButton.imagePosition=1;pinButton.target=controller;pinButton.action='pin:';
 updatePin();
 var pinAccessory=$.NSTitlebarAccessoryViewController.alloc.init;
 pinAccessory.view=$.NSView.alloc.initWithFrame($.NSMakeRect(0,0,43,22));
 authBar.autoresizingMask=0;pinAccessory.view.setFrameSize($.NSMakeSize(73,22));pinButton.setFrameOrigin($.NSMakePoint(30,4));pinAccessory.view.addSubview(authBar);pinAccessory.view.addSubview(pinButton);pinAccessory.layoutAttribute=2;
 panel.addTitlebarAccessoryViewController(pinAccessory);
 statusItem=$.NSStatusBar.systemStatusBar.statusItemWithLength(-1);
 var iconPath=$.NSBundle.mainBundle.pathForResourceOfType('MenuBarIcon','png');
 var menuIcon=$.NSImage.alloc.initWithContentsOfFile(iconPath);
 if(menuIcon){
  menuIcon.size=$.NSMakeSize(19.5,19.5);
  menuIcon.template=true;
  statusItem.button.image=menuIcon;
  statusItem.button.title='';
 }else{statusItem.button.title='随时问';}
 statusItem.button.toolTip='随时问';
 var menu=$.NSMenu.alloc.initWithTitle('随时问');
 addItem(menu,'显示窗口','show:');addItem(menu,'重新加载','retry:');
 menu.addItem($.NSMenuItem.separatorItem);addItem(menu,'退出','exit:');statusItem.menu=menu;
 place($.NSScreen.mainScreen);
 loadURL(pinnedURL() || 'https://chatgpt.com/');
 timer=$.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(0.08,controller,'poll:',null,true);
 $.NSRunLoop.mainRunLoop.addTimerForMode(timer,$.NSRunLoopCommonModes);
 if(!prefs.boolForKey('hasStarted')){prefs.setBoolForKey(true,'hasStarted');prefs.synchronize;reveal(null,true);}
}
function run(){setup();}
function reopen(){if(panel)reveal(null,true);}
function idle(){return 60;}
function quit(){recordRuntime('quit');stopWindowMotion();if(timer)timer.invalidate;$.exit(0);}
