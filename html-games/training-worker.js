'use strict';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin||!url.pathname.endsWith('/subwaysurferssanfrancisco.html')||url.searchParams.get('vgTraining')!=='1')return;
 event.respondWith((async()=>{
  const response=await fetch(event.request,{cache:'no-store'});
  if(!response.ok)return response;
  const original=await response.text();
  const bootstrap="(()=>{'use strict';\nconst send=(type,sourceName,detail)=>{try{window.parent.postMessage({source:'vg-nocoin',type,sourceName,detail:detail||null},location.origin)}catch(e){}};\nconst vgWASDMap={
 KeyW:{key:'ArrowUp',code:'ArrowUp',keyCode:38},
 KeyA:{key:'ArrowLeft',code:'ArrowLeft',keyCode:37},
 KeyS:{key:'ArrowDown',code:'ArrowDown',keyCode:40},
 KeyD:{key:'ArrowRight',code:'ArrowRight',keyCode:39}
};
const vgWASDHeld=new Map();
function vgWASDEnabled(){
 try{return JSON.parse(localStorage.getItem('vg-player-settings-v1')||'{}').subwayWASD!==false}catch(e){return true}
}
function vgWASDInfo(event){
 const code=event.code||({w:'KeyW',a:'KeyA',s:'KeyS',d:'KeyD'})[String(event.key||'').toLowerCase()];
 return vgWASDMap[code]||null;
}
function vgWASDEditable(target){
 return !!target&&(target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName||''));
}
function vgWASDDispatch(target,info,type,repeat){
 if(!target||typeof target.dispatchEvent!=='function')target=document.querySelector('canvas')||document;
 const mapped=new KeyboardEvent(type,{key:info.key,code:info.code,bubbles:true,cancelable:true,composed:true,repeat:!!repeat});
 for(const key of ['keyCode','which']){try{Object.defineProperty(mapped,key,{get:()=>info.keyCode})}catch(e){}}
 target.dispatchEvent(mapped);
}
function vgWASDReleaseAll(){
 for(const [code,entry] of vgWASDHeld){
  vgWASDDispatch(entry.target,entry.info,'keyup',false);
  vgWASDHeld.delete(code);
 }
}
window.addEventListener('keydown',event=>{
 const info=vgWASDInfo(event);
 if(!info||!vgWASDEnabled()||vgWASDEditable(event.target))return;
 event.preventDefault();event.stopImmediatePropagation();
 if(vgWASDHeld.has(info.code))return;
 vgWASDHeld.set(info.code,{info,target:event.target});
 vgWASDDispatch(event.target,info,'keydown',event.repeat);
},true);
window.addEventListener('keyup',event=>{
 const info=vgWASDInfo(event);
 if(!info||!vgWASDHeld.has(info.code))return;
 event.preventDefault();event.stopImmediatePropagation();
 const entry=vgWASDHeld.get(info.code);
 vgWASDHeld.delete(info.code);
 vgWASDDispatch(entry.target,info,'keyup',false);
},true);
window.addEventListener('blur',vgWASDReleaseAll);
window.addEventListener('storage',event=>{
 if(event.key==='vg-player-settings-v1'&&!vgWASDEnabled())vgWASDReleaseAll();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)vgWASDReleaseAll()});
let runActive=false,coinReported=false,lastRawCoins=null,statsObject=0,statsClass=0,statsNamePtr=-1,nextStatsScan=0;\nconst getModule=()=>window.unityGame&&window.unityGame.Module;\nfunction locateGameStats(){\n const m=getModule(),bytes=m&&m.HEAPU8,words=m&&m.HEAPU32;\n if(!bytes||!words)return 0;\n if(statsObject&&words[statsObject>>>2]===statsClass)return statsObject;\n const now=Date.now();if(now<nextStatsScan)return 0;nextStatsScan=now+2500;\n if(statsNamePtr<0){\n  const needle=[71,97,109,101,83,116,97,116,115,0];let pos=bytes.indexOf(71);\n  while(pos>=0&&pos<=bytes.length-needle.length){\n   let ok=true;for(let j=0;j<needle.length;j++){if(bytes[pos+j]!==needle[j]){ok=false;break}}\n   if(ok){statsNamePtr=pos;break}pos=bytes.indexOf(71,pos+1);\n  }\n }\n if(statsNamePtr<0)return 0;\n {\n  let ref=words.indexOf(statsNamePtr);\n  while(ref>=0){\n   const klass=(ref<<2)-8,staticField=klass+0x5c;\n   if(klass>0&&staticField+4<bytes.length){\n    const staticPtr=words[staticField>>>2],instance=staticPtr?words[staticPtr>>>2]:0;\n    if(instance>0&&instance+0x44<bytes.length&&words[instance>>>2]===klass){statsClass=klass;statsObject=instance;return instance}\n   }\n   ref=words.indexOf(statsNamePtr,ref+1);\n  }\n  return 0;\n }\n return 0;\n}\nfunction readRawCoins(){\n const m=getModule(),obj=locateGameStats();\n if(!m||!obj||!m.HEAP32)return null;\n return m.HEAP32[(obj+0x38)>>>2]|0;\n}\nfunction coinDetected(sourceName,detail){\n if(!runActive||coinReported)return;\n coinReported=true;runActive=false;send('vg-nocoin-coin',sourceName,detail);\n}\nfunction beginRun(sourceName){\n if(runActive)return;runActive=true;coinReported=false;const count=readRawCoins();if(count!==null)lastRawCoins=count;\n send('vg-nocoin-start',sourceName);\n}\nfunction endRun(sourceName){if(!runActive)return;runActive=false;send('vg-nocoin-end',sourceName)}\nconst coinPattern=/(?:^|[^a-z])coins?(?:[_ .-]*(?:collected|collect|pickup|pickedup))|(?:collect|collected|pickup|pickedup)[_ .-]*coins?(?:$|[^a-z])/i;\nconst isCoinEvent=args=>{\n let raw='';try{raw=args.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' ')}catch(e){raw=String(args)}\n if(/double[_ .-]?coins?|mystery[_ .-]?powerup/i.test(raw))return false;\n return coinPattern.test(raw);\n};\nfunction hookSdk(sdk){\n if(!sdk||typeof sdk!=='object')return;\n const wrap=(name,handler)=>{\n  const current=sdk[name];\n  if(typeof current!=='function'||current.__vgNoCoinWrapped)return;\n  const wrapped=function(){const args=Array.from(arguments);handler(args);return current.apply(this,args)};\n  try{Object.defineProperty(wrapped,'__vgNoCoinWrapped',{value:true});sdk[name]=wrapped}catch(e){}\n };\n wrap('gameplayStart',()=>beginRun('PokiSDK.gameplayStart'));\n wrap('roundStart',()=>beginRun('PokiSDK.roundStart'));\n wrap('gameplayStop',()=>endRun('PokiSDK.gameplayStop'));\n wrap('roundEnd',()=>endRun('PokiSDK.roundEnd'));\n wrap('customEvent',args=>{if(isCoinEvent(args))coinDetected('PokiSDK.customEvent',args.map(x=>String(x).slice(0,120)))});\n}\nlet sdk=window.PokiSDK;\ntry{Object.defineProperty(window,'PokiSDK',{configurable:true,enumerable:true,get(){return sdk},set(value){sdk=value;hookSdk(value)}})}catch(e){}\nhookSdk(sdk);\nlet polls=0;\nconst sdkPoll=setInterval(()=>{hookSdk(window.PokiSDK);if(++polls>240)clearInterval(sdkPoll)},250);\nsetInterval(()=>{\n const count=readRawCoins();\n if(count===null)return;\n if(lastRawCoins===null){lastRawCoins=count;return}\n if(count<lastRawCoins){lastRawCoins=count;return}\n if(count>lastRawCoins){lastRawCoins=count;coinDetected('GameStats.CoinsCollectedRawRun',{coinsCollected:count})}\n},100);\nwindow.__VGNoCoinCoinCollected=details=>coinDetected('Unity bridge',details);\nwindow.__VGNoCoinRunStarted=()=>beginRun('Unity bridge');\nwindow.__VGNoCoinRunEnded=()=>endRun('Unity bridge');\n})();";
  const injected='<script>'+bootstrap+'<'+'/script>';
  const patched=original.replace(/<html([^>]*)>/i,match=>match+injected);
  const headers=new Headers(response.headers);
  ['content-length','content-encoding','content-range','accept-ranges','etag','last-modified'].forEach(name=>headers.delete(name));
  headers.set('content-type','text/html; charset=utf-8');
  headers.set('cache-control','no-store');
  return new Response(patched,{status:response.status,statusText:response.statusText,headers:headers});
 })());
});