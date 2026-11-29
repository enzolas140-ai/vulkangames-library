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
  const bootstrap=[
   '(function(){',
   'var speed=1,realNow=performance.now.bind(performance),last=realNow(),virtual=last;',
   'function scaledNow(){var current=realNow();virtual+=(current-last)*speed;last=current;return virtual;}',
   'try{Object.defineProperty(performance,"now",{configurable:true,value:scaledNow});}catch(e){}',
   'try{var nativeRaf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=function(callback){return nativeRaf(function(){callback(scaledNow());});};}catch(e){}',
   'window.__VGTrainingClock={setScale:function(value){scaledNow();speed=Math.max(0,Math.min(1.5,Number(value)||0));last=realNow();},getScale:function(){return speed;}};',
   'try{window.parent.postMessage({type:"vg-training-clock-ready"},location.origin);}catch(e){}',
   '})();'
  ].join('');
  const injected='<script>'+bootstrap+'<'+'/script>';
  const patched=original.replace(/<html([^>]*)>/i,match=>match+injected);
  const headers=new Headers(response.headers);
  ['content-length','content-encoding','content-range','accept-ranges','etag','last-modified'].forEach(name=>headers.delete(name));
  headers.set('content-type','text/html; charset=utf-8');
  headers.set('cache-control','no-store');
  return new Response(patched,{status:response.status,statusText:response.statusText,headers:headers});
 })());
});