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
  const bootstrap="(()=>{'use strict';\nconst send=(type,sourceName,detail)=>{try{window.parent.postMessage({source:'vg-nocoin',type,sourceName,detail:detail||null},location.origin)}catch(e){}};\nconst coinPattern=/(?:^|[^a-z])coins?(?:[_ .-]*(?:collected|collect|pickup|pickedup))|(?:collect|collected|pickup|pickedup)[_ .-]*coins?(?:$|[^a-z])/i;\nconst isCoinEvent=args=>{\n let raw='';try{raw=args.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' ')}catch(e){raw=String(args)}\n if(/double[_ .-]?coins?|mystery[_ .-]?powerup/i.test(raw))return false;\n return coinPattern.test(raw);\n};\nconst wrapped=new WeakSet();\nfunction hookSdk(sdk){\n if(!sdk||typeof sdk!=='object'||wrapped.has(sdk))return;\n wrapped.add(sdk);\n const wrap=(name,handler)=>{\n  const original=sdk[name];if(typeof original!=='function')return;\n  try{sdk[name]=function(){handler(Array.from(arguments));return original.apply(this,arguments)}}catch(e){}\n };\n wrap('gameplayStart',()=>send('vg-nocoin-start','gameplayStart'));\n wrap('roundStart',()=>send('vg-nocoin-start','roundStart'));\n wrap('gameplayStop',()=>send('vg-nocoin-end','gameplayStop'));\n wrap('roundEnd',()=>send('vg-nocoin-end','roundEnd'));\n wrap('customEvent',args=>{if(isCoinEvent(args))send('vg-nocoin-coin','PokiSDK.customEvent',args.map(x=>String(x).slice(0,120)))});\n}\nlet sdk=window.PokiSDK;\ntry{Object.defineProperty(window,'PokiSDK',{configurable:true,enumerable:true,get(){return sdk},set(value){sdk=value;hookSdk(value)}})}catch(e){}\nhookSdk(sdk);\nlet polls=0;const poll=setInterval(()=>{hookSdk(window.PokiSDK);if(++polls>120)clearInterval(poll)},250);\nwindow.__VGNoCoinCoinCollected=details=>send('vg-nocoin-coin','Unity bridge',details);\nwindow.__VGNoCoinRunStarted=()=>send('vg-nocoin-start','Unity bridge');\nwindow.__VGNoCoinRunEnded=()=>send('vg-nocoin-end','Unity bridge');\n})();";
  const injected='<script>'+bootstrap+'<'+'/script>';
  const patched=original.replace(/<html([^>]*)>/i,match=>match+injected);
  const headers=new Headers(response.headers);
  ['content-length','content-encoding','content-range','accept-ranges','etag','last-modified'].forEach(name=>headers.delete(name));
  headers.set('content-type','text/html; charset=utf-8');
  headers.set('cache-control','no-store');
  return new Response(patched,{status:response.status,statusText:response.statusText,headers:headers});
 })());
});