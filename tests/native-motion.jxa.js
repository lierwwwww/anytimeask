ObjC.import('AppKit');ObjC.import('WebKit');
var panel,web,controller={},shown=true,authBarVisible=false,backButton={},fixed=false,pinOffImage=null,pinOnImage=null;
function recordRuntime(event,detail){console.log(event+": "+detail);}
var sourcePath=ObjC.unwrap($.NSFileManager.defaultManager.currentDirectoryPath)+'/src/motion.js';
eval(ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError($(sourcePath),$.NSUTF8StringEncoding,null)));
ObjC.registerSubclass({name:'MotionSnapshotCheck',superclass:'NSObject',protocols:['WKNavigationDelegate'],methods:{
 'webView:didFinishNavigation:':{types:['void',['id','id']],implementation:function(v,n){captureMotionFrame(function(image){snapshotDone=true;if(!image)failure='Snapshot image missing';});}}
}});
var snapshotDone=false,failure='';
panel=$.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer($.NSMakeRect(0,0,390,700),1|2|4|8,2,false);
var cfg=$.WKWebViewConfiguration.alloc.init;cfg.websiteDataStore=$.WKWebsiteDataStore.nonPersistentDataStore;
web=$.WKWebView.alloc.initWithFrameConfiguration(panel.contentView.bounds,cfg);panel.contentView.addSubview(web);
var delegate=$.MotionSnapshotCheck.alloc.init;web.navigationDelegate=delegate;
web.loadHTMLStringBaseURL($('<html><body style="background:white;font:20px sans-serif">Motion snapshot check</body></html>'),$.NSURL.URLWithString('about:blank'));
var until=Date.now()+10000;
while(!snapshotDone && Date.now()<until)$.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.05));
if(!snapshotDone)throw Error('Snapshot callback timed out');if(failure)throw Error(failure);
var layer=prepareMotionProxy(motionCache);
if(Number(panel.contentView.superview.layer.cornerRadius)!==16)throw Error('Live corner mask mismatch');
var g=motionProxyGeometry(panel.frame,panel.screen),actual=motionProxy.frame;
if(Math.abs(Number(actual.size.width)-Number(g.outer.size.width))>0.01)throw Error('Shadow geometry mismatch');
var lf=layer.frame,pf=panel.frame;
if(Math.abs(actual.origin.y+lf.origin.y+lf.size.height-pf.origin.y-pf.size.height)>0.01)throw Error('Snapshot top edge mismatch');
if(layer===motionImageView.layer)throw Error('Animation must not mutate an AppKit-managed backing layer');
if(!ObjC.unwrap(layer.contents))throw Error('Snapshot layer has no image');
if(Number(layer.shadowOpacity)<0.1 || !ObjC.unwrap(layer.shadowPath))throw Error('Animated shadow missing');
motionTransaction(function(){
animateMotionValue(layer,'transform.scale.x',0.055,1,0.24,true);
animateMotionValue(layer,'transform.scale.y',0.025,1,0.24,true);
animateMotionValue(layer,'opacity',0,1,0.11,true);
});
if(!ObjC.unwrap(layer.animationForKey('transform.scale.x')))throw Error('Native animation not attached');
'PASS: offscreen WebKit snapshot, native titlebar composition, matched corner masks, padded shadow and atomic Core Animation setup';
