(()=>{'use strict';const $=id=>document.getElementById(id);
const css='.vg-fav{position:absolute;top:8px;right:8px;z-index:4;padding:5px 9px!important;min-height:32px!important;background:#080a0dcc!important}.vg-fav[aria-pressed=true]{color:#ffe16b!important}#vg-library{margin:14px 0;padding:13px;border:1px solid var(--line);border-radius:12px;background:#11151d}#vg-library button{padding:7px 10px;font-size:12px}.player-tools button{width:42px;height:42px;min-width:42px;padding:8px!important;border:1px solid #66534a!important;background:linear-gradient(145deg,#292725,#101012)!important;color:#fff!important;border-radius:11px!important;box-shadow:inset 0 1px #ffffff18,0 4px 12px #0009}.player-tools button:hover{border-color:#ff762b!important;box-shadow:0 0 14px #ff762b55}.vg-icon{width:22px;height:22px;display:block;filter:drop-shadow(0 0 4px #ff762b99)}.vg-action{display:inline-flex!important;align-items:center;justify-content:center}#touchControls .touch-pad{width:var(--vg-touch-pad-size,150px);height:var(--vg-touch-pad-size,150px)}#touchControls .touch-actions{grid-template-columns:repeat(3,var(--vg-touch-action-size,54px));grid-auto-rows:var(--vg-touch-action-size,54px)}#vg-player-settings-dialog{width:min(460px,calc(100vw - 24px));max-height:88vh;overflow:auto;border:1px solid #66534a;border-radius:16px;background:linear-gradient(145deg,#211f1e,#101012);color:#f5f7fb;padding:0;box-shadow:0 25px 90px #000d}#vg-player-settings-dialog::backdrop{background:#05070bd9;backdrop-filter:blur(5px)}.vg-player-settings-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px;border-bottom:1px solid #514039;color:#ffc078;font-weight:900}.vg-player-settings-head button{width:34px;height:34px;border-radius:8px;background:#292725;color:white;border:1px solid #66534a;font-size:20px}.vg-player-settings-body{display:grid;gap:14px;padding:16px}.vg-player-setting{display:grid;gap:7px;color:#e8e1dc;font-size:14px;font-weight:700}.vg-player-setting select{width:100%;padding:10px;border:1px solid #66534a;border-radius:9px;background:#090a0c;color:#fff}.vg-player-setting-check{display:flex;gap:9px;align-items:center;color:#e8e1dc;font-size:14px}.vg-player-setting-note{font-size:12px;line-height:1.5;color:#b6b0ba}.vg-player-settings-actions{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}.vg-player-settings-actions button{padding:9px 13px;border:1px solid #66534a;border-radius:9px;background:#292725;color:#fff;font-weight:800}.vg-player-settings-actions button.primary{background:#9c3b23;border-color:#d36b3c}';
const st=document.createElement('style');st.textContent=css;document.head.append(st);
const tools=document.querySelector('.player-tools');
document.body.classList.remove('hacker-mode');
try{localStorage.removeItem('vg-hacker')}catch(e){}
['#vg-panels','#vg-hud','#vg-loading','#vg-training-btn','#vg-open-training','#vg-training'].forEach(sel=>document.querySelectorAll(sel).forEach(el=>el.remove()));
const fav=new Set(JSON.parse(localStorage.getItem('vg-favorites')||'[]'));let hist=JSON.parse(localStorage.getItem('vg-history')||'[]');const grid=$('games');if(grid)new MutationObserver(()=>grid.querySelectorAll('.game').forEach(c=>{if(c.querySelector('.vg-fav'))return;const t=c.querySelector('h3')?.textContent||'Jogo',id=t,b=document.createElement('button');b.className='vg-fav';b.textContent=fav.has(id)?'★':'☆';b.setAttribute('aria-pressed',String(fav.has(id)));b.onclick=e=>{e.stopPropagation();fav.has(id)?fav.delete(id):fav.add(id);localStorage.setItem('vg-favorites',JSON.stringify([...fav]));b.textContent=fav.has(id)?'★':'☆';b.setAttribute('aria-pressed',String(fav.has(id)))};c.append(b)})).observe(grid,{childList:true,subtree:true});
const lib=document.createElement('section');lib.id='vg-library';lib.innerHTML='<b>⭐ Minha biblioteca</b><div class="row"><button class="secondary" id="vg-favs">Favoritos</button><button class="secondary" id="vg-hist">Histórico recente</button><button class="secondary" id="vg-all">Todos</button></div><p id="vg-saved-list" class="muted">Favoritos e histórico ficam salvos neste navegador.</p>';grid?.before(lib);const show=k=>{const a=k==='fav'?[...fav]:hist;$('vg-saved-list').textContent=a.length?a.slice(0,15).join(' · '):'Ainda não há jogos nesta lista.'};$('vg-favs').onclick=()=>show('fav');$('vg-hist').onclick=()=>show('hist');$('vg-all').onclick=()=>$('vg-saved-list').textContent='Use a busca e os filtros por plataforma acima.';const playing=$('playing');if(playing)new MutationObserver(()=>{const t=playing.textContent;if(t&&t!=='Jogo'){hist=[t,...hist.filter(x=>x!==t)].slice(0,30);localStorage.setItem('vg-history',JSON.stringify(hist))}}).observe(playing,{childList:true,characterData:true,subtree:true});

/* Interface compacta do jogador e configurações globais de desempenho */
const vgSkin=document.createElement('style');
vgSkin.textContent=':root{--vg-magma:#ff762b;--vg-magma-soft:#ffc078;--vg-rock-edge:#66534a}#vg-profile,#vg-library{border:1px solid var(--vg-rock-edge);background:linear-gradient(145deg,#211f1e,#101012);box-shadow:inset 0 1px #ffffff12,0 8px 22px #0006}#vg-profile{margin:14px 0;padding:14px;border-radius:13px}#vg-profile>b,#vg-library>b{color:var(--vg-magma-soft)}#vg-profile input{background:#090a0c;color:#fff;border:1px solid var(--vg-rock-edge);border-radius:8px;padding:9px}#vg-profile .vg-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:9px}#vg-profile button{border:1px solid var(--vg-rock-edge);border-radius:9px;background:#292725;color:#fff;padding:9px 12px}';
document.head.append(vgSkin);
const vgSvg={
stop:'<circle class="lava" cx="12" cy="13" r="8"/><path class="rock" d="M9 2h6v3H9z"/><path class="lava" d="M12 5v2m5.7.3 1.4-1.4M12 13l3.5-2.5"/>',
full:'<path class="lava" d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
pad:'<path class="rock" d="M7 8h10l3 3 2 6q0 2-2 2l-4-3H8l-4 3q-2 0-2-2l2-6z"/><path class="lava" d="M7 12h4m-2-2v4m7-2h.1m3 2h.1"/>',
settings:'<circle class="lava" cx="12" cy="12" r="3"/><path class="lava" d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 2.9-.2-.1a1.7 1.7 0 0 0-1.9.3l-.1.1h-3.4l-.1-.2a1.7 1.7 0 0 0-1.7-1.1l-.2.1-2.9-1.7.1-.2a1.7 1.7 0 0 0-.3-1.9l-.1-.1v-3.4l.2-.1a1.7 1.7 0 0 0 1.1-1.7l-.1-.2 1.7-2.9.2.1a1.7 1.7 0 0 0 1.9-.3l.1-.1h3.4l.1.2a1.7 1.7 0 0 0 1.7 1.1l.2-.1 2.9 1.7-.1.2a1.7 1.7 0 0 0 .3 1.9l.1.1z"/>',
star:'<path class="lava" d="m12 2 3 6 7 1-5 5 1 8-6-3-6 3 1-8-5-5 7-1z"/>'
};
const vgIcon=kind=>'<svg class="vg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(vgSvg[kind]||vgSvg.star)+'</svg>';
const vgLabel=(el,kind,label)=>{if(!el)return;el.innerHTML=vgIcon(kind);el.classList.add('vg-action');el.title=label;el.setAttribute('aria-label',label)};
vgLabel($('vg-stopwatch'),'stop','Cronômetro silencioso');
vgLabel($('fullscreenGame'),'full','Tela cheia');
vgLabel($('toggleTouchControls'),'pad','Controles touch');
vgLabel($('vg-player-settings'),'settings','Configurações do jogo');

const settingsDialog=document.createElement('dialog');
settingsDialog.id='vg-player-settings-dialog';
settingsDialog.innerHTML='<div class="vg-player-settings-head"><strong>Configurações do jogo</strong><button type="button" id="vg-player-settings-close" aria-label="Fechar">×</button></div><div class="vg-player-settings-body"><label class="vg-player-setting">Resolução interna<select id="vg-render-scale"><option value="0.5">0,5× — mais leve</option><option value="0.75">0,75× — leve</option><option value="1">1× — padrão</option><option value="1.5">1,5× — alta</option><option value="2">2× — máxima qualidade</option></select></label><label class="vg-player-setting-check"><input type="checkbox" id="vg-reduce-effects"> Reduzir animações e efeitos</label><label class="vg-player-setting">Tamanho dos controles touch<select id="vg-touch-size"><option value="small">Compacto</option><option value="medium">Médio</option><option value="large">Grande</option></select></label><p class="vg-player-setting-note" id="vg-player-settings-note" role="status">As opções ficam salvas e são reaplicadas em todos os jogos compatíveis.</p><div class="vg-player-settings-actions"><button type="button" id="vg-settings-reset-player">Padrão</button><button type="button" class="primary" id="vg-settings-apply-player">Concluído</button></div></div>';
$('playerWrap')?.append(settingsDialog);
$('vg-player-settings')?.addEventListener('click',()=>{if(!settingsDialog.open)settingsDialog.showModal()});
$('vg-player-settings-close')?.addEventListener('click',()=>settingsDialog.close());
$('vg-settings-apply-player')?.addEventListener('click',()=>settingsDialog.close());
settingsDialog.addEventListener('click',e=>{if(e.target===settingsDialog)settingsDialog.close()});

const watchButton=$('vg-stopwatch');
let watchRunning=false,watchStarted=0,watchElapsed=0,watchGame='';
const updateWatchButton=()=>{if(!watchButton)return;watchButton.setAttribute('aria-pressed',watchRunning?'true':'false');watchButton.title=watchRunning?'Cronômetro ativo, sem mostrador — clique para pausar':'Cronômetro silencioso — clique para iniciar'};
const saveWatch=()=>{try{const rows=JSON.parse(localStorage.getItem('vg-stopwatch-history-v1')||'[]');rows.unshift({game:watchGame,milliseconds:Math.round(watchElapsed),date:new Date().toISOString()});localStorage.setItem('vg-stopwatch-history-v1',JSON.stringify(rows.slice(0,30)))}catch(e){}};
const startWatch=reset=>{if(reset)watchElapsed=0;if(!watchRunning){watchStarted=performance.now();watchRunning=true}updateWatchButton()};
const stopWatch=()=>{if(watchRunning){watchElapsed+=performance.now()-watchStarted;watchRunning=false;saveWatch()}updateWatchButton()};
watchButton?.addEventListener('click',()=>{if(watchRunning)stopWatch();else startWatch(false)});
const playerWrap=$('playerWrap'),playingTitle=$('playing');
const startForCurrentGame=()=>{const title=(playingTitle?.textContent||'').trim();if(!title||title==='Jogo')return;watchGame=title;startWatch(true)};
if(playerWrap){new MutationObserver(()=>{if(playerWrap.classList.contains('is-open'))startForCurrentGame();else stopWatch()}).observe(playerWrap,{attributes:true,attributeFilter:['class']})}
if(playingTitle)new MutationObserver(()=>{if(playerWrap?.classList.contains('is-open'))startForCurrentGame()}).observe(playingTitle,{childList:true,subtree:true,characterData:true});

const defaults={scale:1,reduceEffects:false,touchSize:'medium'};
let playerSettings={...defaults};
try{playerSettings={...defaults,...JSON.parse(localStorage.getItem('vg-player-settings-v1')||'{}')}}catch(e){}
const scaleSelect=$('vg-render-scale'),effectsCheck=$('vg-reduce-effects'),touchSizeSelect=$('vg-touch-size'),settingsNote=$('vg-player-settings-note');
if(scaleSelect)scaleSelect.value=String(playerSettings.scale);
if(effectsCheck)effectsCheck.checked=!!playerSettings.reduceEffects;
if(touchSizeSelect)touchSizeSelect.value=playerSettings.touchSize||'medium';

const canvasStates=new WeakMap(),knownCanvases=new Set(),observedDocuments=new Set([document]);
function scaleCanvas(canvas){
 if(!canvas||canvas.tagName!=='CANVAS')return;
 let state=canvasStates.get(canvas);
 if(!state)state={baseWidth:Math.max(1,canvas.width||canvas.clientWidth||1),baseHeight:Math.max(1,canvas.height||canvas.clientHeight||1),lastWidth:canvas.width,lastHeight:canvas.height};
 else if(canvas.width!==state.lastWidth||canvas.height!==state.lastHeight){state.baseWidth=Math.max(1,canvas.width||canvas.clientWidth||1);state.baseHeight=Math.max(1,canvas.height||canvas.clientHeight||1)}
 const factor=Number(playerSettings.scale)||1;
 const width=Math.max(1,Math.round(state.baseWidth*factor)),height=Math.max(1,Math.round(state.baseHeight*factor));
 if(canvas.width!==width)canvas.width=width;
 if(canvas.height!==height)canvas.height=height;
 state.lastWidth=width;state.lastHeight=height;
 canvasStates.set(canvas,state);knownCanvases.add(canvas);
}
function applyReducedEffects(doc){
 if(!doc?.documentElement)return;
 let style=doc.getElementById('vg-reduced-effects-style');
 if(!playerSettings.reduceEffects){style?.remove();return}
 if(!style){style=doc.createElement('style');style.id='vg-reduced-effects-style';(doc.head||doc.documentElement).append(style)}
 style.textContent='*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}';
}
function addCanvasNode(node){
 if(!node||node.nodeType!==1)return;
 if(node.tagName==='CANVAS')scaleCanvas(node);
 node.querySelectorAll?.('canvas').forEach(scaleCanvas);
}
function observeGameDocument(doc){
 if(!doc||observedDocuments.has(doc))return;
 observedDocuments.add(doc);
 doc.querySelectorAll('canvas').forEach(scaleCanvas);
 applyReducedEffects(doc);
 const Observer=doc.defaultView?.MutationObserver||MutationObserver;
 const observer=new Observer(records=>{
  for(const record of records){
   if(record.type==='attributes'&&record.target.tagName==='CANVAS')scaleCanvas(record.target);
   for(const node of record.addedNodes||[])addCanvasNode(node);
  }
 });
 observer.observe(doc.documentElement||doc,{childList:true,subtree:true,attributes:true,attributeFilter:['width','height']});
}
function attachGameFrame(frame){
 if(!frame||frame.dataset.vgSettingsHook==='1')return;
 frame.dataset.vgSettingsHook='1';
 const attach=()=>{try{const doc=frame.contentDocument;if(doc?.documentElement){observeGameDocument(doc);if(settingsNote)settingsNote.textContent='Escala aplicada ao canvas do jogo atual. As opções continuam salvas para os próximos jogos.'}else if(settingsNote)settingsNote.textContent='O navegador ainda está carregando o jogo. Abra as configurações novamente em instantes.'}catch(e){if(settingsNote)settingsNote.textContent='Este jogo bloqueia ajustes internos por estar em outro domínio. As opções serão aplicadas aos jogos compatíveis.'}};
 frame.addEventListener('load',attach);attach();
}
const gameRoot=$('game');
if(gameRoot){
 applyReducedEffects(document);
 const scanGameNode=node=>{
  if(!node||node.nodeType!==1)return;
  addCanvasNode(node);
  if(node.matches?.('iframe'))attachGameFrame(node);
  node.querySelectorAll?.('iframe').forEach(attachGameFrame);
 };
 gameRoot.querySelectorAll('iframe').forEach(attachGameFrame);
 gameRoot.querySelectorAll('canvas').forEach(scaleCanvas);
 const gameObserver=new MutationObserver(records=>{
  for(const record of records){
   if(record.type==='attributes'&&record.target.tagName==='CANVAS')scaleCanvas(record.target);
   for(const node of record.addedNodes||[])scanGameNode(node);
  }
 });
 gameObserver.observe(gameRoot,{childList:true,subtree:true,attributes:true,attributeFilter:['width','height']});
}
function applyPlayerSettings(){
 document.documentElement.style.setProperty('--vg-touch-pad-size',playerSettings.touchSize==='small'?'116px':playerSettings.touchSize==='large'?'174px':'150px');
 document.documentElement.style.setProperty('--vg-touch-action-size',playerSettings.touchSize==='small'?'42px':playerSettings.touchSize==='large'?'62px':'54px');
 for(const canvas of knownCanvases)scaleCanvas(canvas);
 for(const doc of observedDocuments)applyReducedEffects(doc);
 try{localStorage.setItem('vg-player-settings-v1',JSON.stringify(playerSettings))}catch(e){}
}
scaleSelect?.addEventListener('change',()=>{playerSettings.scale=Number(scaleSelect.value)||1;applyPlayerSettings()});
effectsCheck?.addEventListener('change',()=>{playerSettings.reduceEffects=effectsCheck.checked;applyPlayerSettings()});
touchSizeSelect?.addEventListener('change',()=>{playerSettings.touchSize=touchSizeSelect.value;applyPlayerSettings()});
$('vg-settings-reset-player')?.addEventListener('click',()=>{playerSettings={...defaults};scaleSelect.value='1';effectsCheck.checked=false;touchSizeSelect.value='medium';applyPlayerSettings()});
applyPlayerSettings();
const vgProfile=document.createElement('section');
vgProfile.id='vg-profile';
vgProfile.innerHTML='<b>◈ Perfil e progresso</b><p class="muted">Perfil opcional salvo somente neste navegador. Não exige conta nem senha.</p><div class="vg-row"><input id="vg-profile-name" maxlength="24" placeholder="Seu apelido (opcional)" autocomplete="nickname"><button type="button" id="vg-profile-save">Salvar perfil</button><button type="button" id="vg-profile-exit">Sair</button></div><div id="vg-profile-status" class="muted">Nenhum perfil ativo.</div><div class="vg-row"><input id="vg-progress-percent" type="number" min="0" max="100" placeholder="Progresso %"><input id="vg-progress-note" maxlength="160" placeholder="Anotação: fase, missão, recorde..."><button type="button" id="vg-progress-save">Salvar progresso do jogo</button></div><div id="vg-progress-status" class="muted">Abra um jogo para registrar seu progresso.</div>';
lib.before(vgProfile);
const vgName=$('vg-profile-name'),vgProfileStatus=$('vg-profile-status');
const vgSavedName=localStorage.getItem('vg-profile-name')||'';
if(vgSavedName){vgName.value=vgSavedName;vgProfileStatus.textContent='Perfil local ativo: '+vgSavedName}
$('vg-profile-save').onclick=()=>{const name=vgName.value.trim();if(!name){vgProfileStatus.textContent='Digite um apelido para ativar o perfil.';return}localStorage.setItem('vg-profile-name',name);vgProfileStatus.textContent='Perfil local ativo: '+name+'.'};
$('vg-profile-exit').onclick=()=>{localStorage.removeItem('vg-profile-name');vgName.value='';vgProfileStatus.textContent='Perfil desativado. Progresso local preservado.'};
const vgProgressKey='vg-game-progress-v1';
const vgReadProgress=()=>{try{return JSON.parse(localStorage.getItem(vgProgressKey)||'{}')}catch(e){return {}}};
const vgGameTitle=()=>($('playing')?.textContent||'').trim();
const vgRenderProgress=()=>{const title=vgGameTitle(),entry=vgReadProgress()[title];$('vg-progress-status').textContent=entry?'Salvo para '+title+': '+(entry.percent===''?'sem percentual':entry.percent+'%')+(entry.note?' · '+entry.note:''):'Nenhum progresso anotado para '+(title||'este jogo')+'.'};
$('vg-progress-save').onclick=()=>{const title=vgGameTitle();if(!title||title==='Jogo'){$('vg-progress-status').textContent='Abra primeiro um jogo.';return}const p=$('vg-progress-percent').value;const note=$('vg-progress-note').value.trim();if(p!==''&&(Number(p)<0||Number(p)>100)){$('vg-progress-status').textContent='O percentual deve ficar entre 0 e 100.';return}const all=vgReadProgress();all[title]={percent:p===''?'':Number(p),note:note,updated:new Date().toISOString()};localStorage.setItem(vgProgressKey,JSON.stringify(all));vgRenderProgress()};
if($('playing'))new MutationObserver(vgRenderProgress).observe($('playing'),{childList:true,subtree:true,characterData:true});
const vgUpdateProfileStats=()=>{let ss=[];try{ss=JSON.parse(localStorage.getItem('vg-training-sessions')||'[]')}catch(e){}const total=ss.reduce((n,x)=>n+x.seconds,0);const p=document.createElement('p');p.className='muted';p.id='vg-profile-stats';p.textContent='Sessões: '+ss.length+' · tempo de treino: '+Math.floor(total/60)+' min.';vgProfile.append(p)};
vgUpdateProfileStats();
const vgProfileHeading=vgProfile.querySelector('b');if(vgProfileHeading)vgProfileHeading.innerHTML=vgIcon('settings')+'<span>Perfil e progresso</span>';
const vgLibraryHeading=lib.querySelector('b');if(vgLibraryHeading)vgLibraryHeading.innerHTML=vgIcon('star')+'<span>Minha biblioteca</span>';
if(grid){const vgFavObserver=new MutationObserver(()=>grid.querySelectorAll('.vg-fav').forEach(btn=>{if(btn.textContent.trim()==='★'||btn.textContent.trim()==='☆')btn.innerHTML=vgIcon('star')}));vgFavObserver.observe(grid,{childList:true,subtree:true});grid.querySelectorAll('.vg-fav').forEach(btn=>{if(btn.textContent.trim()==='★'||btn.textContent.trim()==='☆')btn.innerHTML=vgIcon('star')})}

})();