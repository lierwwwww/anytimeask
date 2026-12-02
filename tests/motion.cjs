const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const $=value=>value,scheduled=[];let reduced=false,visible=true,invalidated=0,actionsDisabled=false,animationsAdded=0;
const layer={get removeAllAnimations(){},setValueForKeyPath(){},addAnimationForKey(){assert.equal(actionsDisabled,true,'layer setup does not introduce implicit animations');animationsAdded++;}};
const panel={frame:{size:{width:390,height:760}},alphaValue:1,get animator(){return this;},makeKeyAndOrderFront(){visible=true;},orderOut(){visible=false;}};
Object.assign($,{CATransaction:{get begin(){},setDisableActions(v){actionsDisabled=v;},get commit(){actionsDisabled=false;},get flush(){}},CAKeyframeAnimation:{animationWithKeyPath:key=>({key})},NSWorkspace:{sharedWorkspace:{get accessibilityDisplayShouldReduceMotion(){return reduced;}}},NSAnimationContext:{get beginGrouping(){},currentContext:{},get endGrouping(){}},NSTimer:{scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(delay,target,selector,epoch,repeats){const t={delay,selector,userInfo:epoch,get invalidate(){invalidated++;}};scheduled.push(t);return t;}},NSRunLoop:{mainRunLoop:{addTimerForMode(){}}},NSRunLoopCommonModes:'common',NSMakePoint:(x,y)=>({x,y}),CABasicAnimation:{animationWithKeyPath:key=>({key})},CAMediaTimingFunction:{functionWithControlPoints:(...args)=>args}});
const c={$,panel,web:{},controller:{},shown:true,ObjC:{import(){},unwrap:v=>v}};vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/motion.js'),'utf8'),c);
let proxyVisible=false;const proxy={get animator(){return this;},orderOut(){proxyVisible=false;},orderWindowRelativeTo(order){assert.equal(order,-1);proxyVisible=true;},get orderFrontRegardless(){assert.ok(animationsAdded>=3,'animations configured before proxy is visible');proxyVisible=true;}};
c.configureMotionAppearance=()=>{};c.recordMotionAlignment=()=>{};c.prepareMotionProxy=()=>{c.motionProxy=proxy;c.motionLayer=layer;return layer;};c.motionCache={};c.motionCacheWidth=390;c.motionCacheHeight=760;
c.startWindowMotion(true);assert.equal(c.motionPhase,'opening');assert.equal(proxyVisible,true);assert.equal(visible,false);assert.equal(scheduled.at(-1).delay,.24);
c.completeWindowMotion(scheduled.at(-1));assert.equal(visible,true);assert.equal(proxyVisible,false,'snapshot removed before normal window interaction');assert.equal(panel.hasShadow,true);assert.equal(c.motionPhase,'idle');
let finishSnapshot;c.captureMotionFrame=done=>{finishSnapshot=done;};c.shown=false;c.startWindowMotion(false);assert.equal(c.motionPhase,'snapshot');assert.equal(proxyVisible,false,'no stale snapshot while taking the closing snapshot');const oldEpoch=scheduled.at(-1);finishSnapshot({});assert.equal(c.motionPhase,'closing');const oldCloseTimer=scheduled.at(-1);assert.equal(oldCloseTimer.delay,.15);
c.shown=true;c.startWindowMotion(true);c.completeWindowMotion(oldCloseTimer);assert.equal(c.motionPhase,'opening','old close cannot hide reopened window');assert.equal(proxyVisible,true);c.completeWindowMotion(scheduled.at(-1));assert.equal(visible,true);
c.shown=false;c.startWindowMotion(false);const timeout=scheduled.at(-1);c.closeSnapshotTimeout(timeout);assert.equal(c.motionPhase,'closing','slow snapshots cannot stall hiding');
c.shown=true;c.startWindowMotion(true);finishSnapshot({});assert.equal(c.motionPhase,'opening','late snapshot cannot reverse a new reveal');c.completeWindowMotion(scheduled.at(-1));
reduced=true;c.startWindowMotion(true);assert.equal(scheduled.at(-1).delay,.12);assert.equal(proxyVisible,false,'reduced motion avoids scale');c.completeWindowMotion(scheduled.at(-1));
c.shown=false;c.startWindowMotion(false);assert.equal(scheduled.at(-1).delay,.1);c.completeWindowMotion(scheduled.at(-1));assert.equal(visible,false);assert.equal(panel.alphaValue,1);
console.log('Passed expand/collapse timing, interrupted reopen, stale callbacks, snapshot deadline and system reduced-motion fallback, transient snapshot cleanup and atomic layer preparation.');

$.NSMakeRect=(x,y,w,h)=>({origin:{x,y},size:{width:w,height:h}});
for(const offset of [0,-1600,1470]){
 const screen={frame:{origin:{x:offset,y:0},size:{width:1470,height:956}},visibleFrame:{origin:{x:offset,y:40},size:{width:1470,height:883}}};
 const f={origin:{x:offset+1080,y:163},size:{width:390,height:760}};
 const g=c.motionProxyGeometry(f,screen);
 assert.equal(g.outer.origin.y+g.outer.size.height,923,'shadow container does not enter menu bar');
 assert.equal(g.outer.origin.x+g.outer.size.width,offset+1470,'shadow container does not extend beyond right edge');
 assert.equal(g.outer.origin.y+g.imageOrigin.y+f.size.height,f.origin.y+f.size.height,'snapshot top exactly matches real window');
 assert.equal(g.outer.origin.x+g.imageOrigin.x+f.size.width,f.origin.x+f.size.width,'snapshot right exactly matches real window');
}
console.log('Passed fixed top/right anchoring on primary and offset displays.');

// Real geometry handler clears stale proxy and invalidates old async snapshots.
vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/motion.js'),'utf8').split('function alignMotionBackdrop(){')[1].split('function animateReducedMotion')[0].replace(/^/, 'function realGeometryChange(){'),c);
c.motionPhase='idle';c.motionProxy=proxy;c.motionUsesProxy=true;proxy.orderWindowRelativeTo(-1);const epoch=c.motionContentEpoch;c.realGeometryChange();assert.equal(proxyVisible,false);assert.equal(c.motionUsesProxy,false);assert.equal(c.motionContentEpoch,epoch+1);assert.equal(c.motionCache,null);assert.equal(panel.hasShadow,true);
console.log('Passed geometry cleanup and stale snapshot invalidation.');

assert.ok(!fs.readFileSync(path.join(__dirname,'../src/motion.js'),'utf8').includes("motionPhase='handoff'"),'no translucent snapshot/live-window overlap');
