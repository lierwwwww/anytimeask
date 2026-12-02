// Snapshot window animation. Live WebKit dimensions never change during motion.
ObjC.import('QuartzCore');
ObjC.import('Quartz');
var MOTION_RADIUS=16,MOTION_SHADOW_PAD=28;
var motionProxy=null,motionImageView=null,motionLayer=null,motionTimer=null,snapshotDeadline=null;
var motionEpoch=0,motionPhase='idle',motionCache=null,motionSnapshotBusy=false,motionUsesProxy=false;
var motionCacheWidth=0,motionCacheHeight=0,motionContentEpoch=0;
function invalidateMotionContent(){motionContentEpoch++;motionCache=null;}
function reduceMotion(){try{return !!$.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion;}catch(error){return true;}}
function motionTransaction(action){$.CATransaction.begin;$.CATransaction.setDisableActions(true);try{return action();}finally{$.CATransaction.commit;}}
function configureMotionAppearance(){
 panel.animationBehavior=2;
 panel.opaque=false;panel.backgroundColor=$.NSColor.clearColor;
 var frameView=panel.contentView.superview;frameView.wantsLayer=true;
 motionTransaction(function(){frameView.layer.cornerRadius=MOTION_RADIUS;frameView.layer.masksToBounds=true;});
}
function stopWindowMotion(keepBackdrop){
 motionEpoch++;
 if(motionTimer){motionTimer.invalidate;motionTimer=null;}
 if(snapshotDeadline){snapshotDeadline.invalidate;snapshotDeadline=null;}
 // Hide before removing/resetting animations: never expose an old full-size model frame.
 if(motionProxy && !keepBackdrop)motionProxy.orderOut(null);
 if(motionLayer)motionTransaction(function(){motionLayer.removeAllAnimations;});
 if(panel)panel.alphaValue=1;
 motionPhase='idle';motionUsesProxy=false;
}
function scheduleMotionEnd(seconds){
 motionTimer=$.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(seconds,controller,'motionComplete:',$(motionEpoch),false);
 $.NSRunLoop.mainRunLoop.addTimerForMode(motionTimer,$.NSRunLoopCommonModes);
}
function completeWindowMotion(sender){
 if(Number(ObjC.unwrap(sender.userInfo))!==motionEpoch)return;
 motionTimer=null;
 if(motionPhase==='opening' && shown){
  panel.alphaValue=1;panel.hasShadow=true;panel.makeKeyAndOrderFront(null);
  if(motionProxy)motionProxy.orderOut(null);
  motionUsesProxy=false;
 }else if(motionPhase==='closing'){
  panel.orderOut(null);if(motionProxy)motionProxy.orderOut(null);panel.alphaValue=1;
 }
 motionPhase='idle';
}
function captureMotionFrame(done){
 if(!web || !panel || motionSnapshotBusy){if(done)done(null);return;}
 configureMotionAppearance();motionSnapshotBusy=true;
 var contentEpoch=motionContentEpoch,view=web,frame=panel.frame,rect=web.frame,width=Number(frame.size.width),height=Number(frame.size.height);
 var config=$.WKSnapshotConfiguration.alloc.init;config.afterScreenUpdates=false;
 try{
  view.takeSnapshotWithConfigurationCompletionHandler(config,function(image,error){
   motionSnapshotBusy=false;
   if(contentEpoch!==motionContentEpoch || ObjC.unwrap(error) || !ObjC.unwrap(image) || view!==web){if(done)done(null);return;}
   try{
    var frameView=panel.contentView.superview,bitmap=frameView.bitmapImageRepForCachingDisplayInRect(frameView.bounds);
    frameView.cacheDisplayInRectToBitmapImageRep(frameView.bounds,bitmap);
    var chrome=$.NSImage.alloc.initWithSize($.NSMakeSize(width,height));chrome.addRepresentation(bitmap);
    var pageRect=panel.contentView.convertRectToView(rect,frameView);
    var canvas=$.NSImage.alloc.initWithSize($.NSMakeSize(width,height));canvas.lockFocus;
    try{
     // Use the same radius as the real frame view, not an independently guessed snapshot radius.
     var outline=$.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius($.NSMakeRect(0,0,width,height),MOTION_RADIUS,MOTION_RADIUS);outline.addClip;
     chrome.drawInRectFromRectOperationFraction($.NSMakeRect(0,0,width,height),$.NSMakeRect(0,0,0,0),2,1);
     image.drawInRectFromRectOperationFraction(pageRect,$.NSMakeRect(0,0,0,0),2,1);
    }finally{canvas.unlockFocus;}
    motionCache=canvas;motionCacheWidth=width;motionCacheHeight=height;
    if(done)done(canvas);
   }catch(snapshotError){recordRuntime('motion-snapshot-fallback',String(snapshotError));if(done)done(null);}
  });
 }catch(error){motionSnapshotBusy=false;if(done)done(null);}
}
function motionCacheFits(){return !!motionCache && Number(panel.frame.size.width)===motionCacheWidth && Number(panel.frame.size.height)===motionCacheHeight;}
function motionProxyGeometry(frame,screen){
 var visible=screen.visibleFrame,edge=screen.frame;
 var left=Math.min(MOTION_SHADOW_PAD,Math.max(0,frame.origin.x-edge.origin.x));
 var bottom=Math.min(MOTION_SHADOW_PAD,Math.max(0,frame.origin.y-visible.origin.y));
 var right=Math.min(MOTION_SHADOW_PAD,Math.max(0,edge.origin.x+edge.size.width-frame.origin.x-frame.size.width));
 var top=Math.min(MOTION_SHADOW_PAD,Math.max(0,visible.origin.y+visible.size.height-frame.origin.y-frame.size.height));
 return {outer:$.NSMakeRect(frame.origin.x-left,frame.origin.y-bottom,frame.size.width+left+right,frame.size.height+bottom+top),imageOrigin:{x:left,y:bottom}};
}
function prepareMotionProxy(image){
 var f=panel.frame,width=Number(f.size.width),height=Number(f.size.height);
 var screen=ObjC.unwrap(panel.screen)?panel.screen:$.NSScreen.mainScreen;
 var geometry=motionProxyGeometry(f,screen),outer=geometry.outer,origin=geometry.imageOrigin;
 configureMotionAppearance();
 if(!motionProxy){
  motionProxy=$.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(outer,0,2,false);
  motionProxy.opaque=false;motionProxy.backgroundColor=$.NSColor.clearColor;motionProxy.hasShadow=false;
  motionProxy.animationBehavior=2;motionProxy.level=3;motionProxy.ignoresMouseEvents=true;motionProxy.releasedWhenClosed=false;motionProxy.collectionBehavior=1|256;
  // The animated layer belongs to us. AppKit must not reset its anchor point when ordering a view in.
  motionImageView=$.NSView.alloc.initWithFrame($.NSMakeRect(0,0,outer.size.width,outer.size.height));
  motionImageView.layer=$.CALayer.layer;motionImageView.wantsLayer=true;
  motionLayer=$.CALayer.layer;motionImageView.layer.addSublayer(motionLayer);
  motionProxy.contentView.addSubview(motionImageView);
 }
 motionProxy.setFrameDisplay(outer,false);
 motionImageView.setFrame($.NSMakeRect(0,0,outer.size.width,outer.size.height));
 motionTransaction(function(){
  motionImageView.layer.geometryFlipped=false;
  motionLayer.removeAllAnimations;
  motionLayer.bounds=$.NSMakeRect(0,0,width,height);
  motionLayer.anchorPoint=$.NSMakePoint(1,1);motionLayer.position=$.NSMakePoint(origin.x+width,origin.y+height);
  motionLayer.setValueForKeyPath($(1),'transform.scale.x');motionLayer.setValueForKeyPath($(1),'transform.scale.y');motionLayer.opacity=1;
  motionLayer.contents=image;motionLayer.contentsGravity='resize';
  motionLayer.masksToBounds=false;motionLayer.contentsScale=Number(panel.backingScaleFactor);
  motionLayer.shadowColor=$.CGColorCreateGenericRGB(0,0,0,1);motionLayer.shadowOpacity=0.19;motionLayer.shadowRadius=14;motionLayer.shadowOffset=$.NSMakeSize(0,-3);
  motionLayer.shadowPath=$.CGPathCreateWithRoundedRect($.NSMakeRect(0,0,width,height),MOTION_RADIUS,MOTION_RADIUS,null);
 });
 return motionLayer;
}
function recordMotionAlignment(){
 if(!motionProxy || !motionLayer)return;
 var a=panel.frame,b=motionProxy.frame,c=motionLayer.frame;
 recordRuntime('motion-alignment',JSON.stringify({topDelta:b.origin.y+c.origin.y+c.size.height-a.origin.y-a.size.height,rightDelta:b.origin.x+c.origin.x+c.size.width-a.origin.x-a.size.width}));
}
function animateMotionValue(layer,path,start,end,seconds,opening){
 var animation=$.CABasicAnimation.animationWithKeyPath(path);
 animation.fromValue=$(start);animation.toValue=$(end);animation.duration=seconds;
 animation.timingFunction=opening?$.CAMediaTimingFunction.functionWithControlPoints(0.16,0.84,0.22,1):$.CAMediaTimingFunction.functionWithControlPoints(0.5,0,0.8,0.35);
 layer.setValueForKeyPath($(end),path);layer.addAnimationForKey(animation,path);
}
function animateProxy(image,opening){
 var layer=prepareMotionProxy(image),duration=opening?0.24:0.15;
 motionPhase=opening?'opening':'closing';motionUsesProxy=true;
 // Configure the start/end values before displaying the proxy. Suppress implicit reset animations.
 motionTransaction(function(){
  animateMotionValue(layer,'transform.scale.x',opening?0.055:1,opening?1:0.055,duration,opening);
  animateMotionValue(layer,'transform.scale.y',opening?0.025:1,opening?1:0.025,duration,opening);
  if(opening)animateMotionValue(layer,'opacity',0,1,0.09,true);
  else{
   var fade=$.CAKeyframeAnimation.animationWithKeyPath('opacity');
   fade.values=$([1,1,0]);fade.keyTimes=$([0,0.9,1]);fade.duration=duration;
   layer.opacity=0;layer.addAnimationForKey(fade,'opacity');
  }
 });
 $.CATransaction.flush;
 motionProxy.alphaValue=1;motionProxy.orderFrontRegardless;panel.hasShadow=false;panel.orderOut(null);
 scheduleMotionEnd(duration);
}
function alignMotionBackdrop(){
 // Geometry changes invalidate snapshots even if an old async capture is still pending.
 invalidateMotionContent();
 if(motionPhase!=='idle')stopWindowMotion();
 if(motionProxy)motionProxy.orderOut(null);
 motionUsesProxy=false;panel.hasShadow=true;
}
function animateReducedMotion(opening){
 configureMotionAppearance();panel.hasShadow=true;motionUsesProxy=false;
 if(motionProxy)motionProxy.orderOut(null);
 motionPhase=opening?'opening':'closing';
 if(opening){panel.alphaValue=0;panel.makeKeyAndOrderFront(null);}
 $.NSAnimationContext.beginGrouping;$.NSAnimationContext.currentContext.duration=opening?0.12:0.1;
 panel.animator.alphaValue=opening?1:0;
 $.NSAnimationContext.endGrouping;scheduleMotionEnd(opening?0.12:0.1);
}
function closeSnapshotTimeout(sender){
 if(Number(ObjC.unwrap(sender.userInfo))!==motionEpoch || motionPhase!=='snapshot')return;
 snapshotDeadline=null;
 if(motionCacheFits() && !reduceMotion())animateProxy(motionCache,false);else animateReducedMotion(false);
}
function startWindowMotion(opening){
 var keepBackdrop=!opening && motionPhase==='idle';
 stopWindowMotion(keepBackdrop);var epoch=motionEpoch;
 if(reduceMotion()){animateReducedMotion(opening);return;}
 if(opening){
  if(motionCacheFits())animateProxy(motionCache,true);else animateReducedMotion(true);
  return;
 }
 motionPhase='snapshot';
 snapshotDeadline=$.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(0.08,controller,'snapshotDeadline:',$(epoch),false);
 $.NSRunLoop.mainRunLoop.addTimerForMode(snapshotDeadline,$.NSRunLoopCommonModes);
 captureMotionFrame(function(image){
  if(epoch!==motionEpoch || motionPhase!=='snapshot')return;
  if(snapshotDeadline){snapshotDeadline.invalidate;snapshotDeadline=null;}
  if(image)animateProxy(image,false);else if(motionCacheFits())animateProxy(motionCache,false);else animateReducedMotion(false);
 });
}
