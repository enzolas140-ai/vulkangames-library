(()=>{'use strict';
const $=id=>document.getElementById(id);
const get=(k,d)=>{try{return localStorage.getItem(k)||d}catch(e){return d}};
const put=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const themes={
volcano:{name:'Vulkan Clássico',desc:'Basalto e magma laranja',bg:'#0b0e15',glow:'#3b1b27',panel:'#17151c',line:'#482431',accent:'#f26a35',text:'#f5f7fb',muted:'#b6b0ba'},
neon:{name:'Magma Hacker',desc:'Fissuras verdes neon',bg:'#050b09',glow:'#064126',panel:'#101a14',line:'#1b7546',accent:'#28df78',text:'#effff5',muted:'#a4d6b7'},
ice:{name:'Gelo Ártico',desc:'Azul glacial e ciano',bg:'#07131c',glow:'#12364b',panel:'#101e2b',line:'#23516b',accent:'#53d8ff',text:'#effaff',muted:'#a7c7d8'},
cyber:{name:'Cyber Azul',desc:'Neon digital violeta',bg:'#080819',glow:'#25215a',panel:'#15152a',line:'#4641a1',accent:'#8c7cff',text:'#f4f2ff',muted:'#bdb7e8'},
purple:{name:'Abismo Roxo',desc:'Violeta profundo',bg:'#100916',glow:'#351c45',panel:'#1b1522',line:'#68417b',accent:'#d47cff',text:'#fff5ff',muted:'#c9b4d2'},
gold:{name:'Ouro Vulcânico',desc:'Obsidiana e ouro',bg:'#120f08',glow:'#493215',panel:'#201a10',line:'#765526',accent:'#ffbf47',text:'#fff8e8',muted:'#c7b892'},
crimson:{name:'Crimson',desc:'Vermelho e carvão',bg:'#12070b',glow:'#4a1522',panel:'#201016',line:'#7f263c',accent:'#ff456e',text:'#fff3f5',muted:'#d6aab6'},
crt:{name:'Retro CRT',desc:'Monitor verde clássico',bg:'#020906',glow:'#0b2d1c',panel:'#07140d',line:'#1c5538',accent:'#52ff9a',text:'#eafff1',muted:'#91c8a8'},
ocean:{name:'Oceano Profundo',desc:'Turquesa e azul petróleo',bg:'#061116',glow:'#0e3540',panel:'#0d2026',line:'#176071',accent:'#29d6bd',text:'#eaffff',muted:'#9cc8c8'}
};
const css=[
'body{background:radial-gradient(ellipse at 50% -15%,var(--vg-glow),var(--bg) 60%);color:var(--text)}',
'header{background:color-mix(in srgb,var(--bg) 88%,transparent);border-color:var(--line)}',
'.brand span{color:var(--accent)}',
'.hero{background:linear-gradient(120deg,color-mix(in srgb,var(--vg-glow) 78%,var(--panel)),var(--panel));border-color:var(--line)}',
'.game{background:linear-gradient(155deg,var(--panel),var(--bg));border-color:var(--line);transition:transform .18s,border-color .18s,box-shadow .18s}',
'.game:hover{transform:translateY(-4px);border-color:var(--accent);box-shadow:0 14px 30px #0009,0 0 18px color-mix(in srgb,var(--accent) 22%,transparent)}',
'.cover{border-bottom-color:var(--accent)}',
'.gamebody{display:flex;flex-direction:column;gap:6px}',
'.vg-card-meta{display:flex;justify-content:space-between;gap:8px;align-items:center;color:var(--muted);font-size:11px;margin:1px 0 5px}',
'.vg-rating{color:var(--accent);font-weight:900;white-space:nowrap}',
'.vg-card-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:auto}',
'.vg-card-actions button{flex:1 1 auto;min-width:88px;min-height:40px;padding:9px 10px;font-size:12px}',
'.vg-card-actions .vg-play{background:linear-gradient(145deg,var(--accent),color-mix(in srgb,var(--accent) 60%,#2b1018));color:#180b0c;border:1px solid var(--accent)}',
'.vg-card-actions .vg-secondary{background:var(--panel);border:1px solid var(--line);color:var(--text)}',
'.site-nav #vg-settings-open{margin-left:auto;border-color:var(--accent);color:var(--text);cursor:pointer}',
'#vg-settings-dialog,#vg-review-dialog{width:min(760px,calc(100vw - 24px));max-height:min(86vh,850px);overflow:auto;border:1px solid var(--line);border-radius:18px;background:linear-gradient(145deg,var(--panel),var(--bg));color:var(--text);padding:0;box-shadow:0 25px 90px #000c}',
'#vg-settings-dialog::backdrop,#vg-review-dialog::backdrop{background:#020308c9;backdrop-filter:blur(7px)}',
'.vg-dialog-head{position:sticky;top:0;z-index:2;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:17px 19px;background:var(--panel);border-bottom:1px solid var(--line)}',
'.vg-dialog-head h2{margin:0;font-size:20px}.vg-dialog-body{padding:18px}',
'.vg-settings-section{margin-bottom:21px}.vg-settings-section h3{margin:0 0 5px;font-size:14px;color:var(--accent);letter-spacing:.05em}.vg-settings-section>p{margin:0 0 12px;color:var(--muted);font-size:12px}',
'.vg-theme-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:9px}',
'.vg-theme-choice{display:flex;flex-direction:column;gap:7px;text-align:left;padding:10px;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--text);cursor:pointer}',
'.vg-theme-choice[aria-pressed=true]{outline:2px solid var(--accent);border-color:var(--accent)}',
'.vg-theme-strip{display:flex;gap:3px;height:28px;border-radius:7px;overflow:hidden}.vg-theme-strip i{flex:1}',
'.vg-theme-choice strong{font-size:12px}.vg-theme-choice small{font-size:10px;color:var(--muted);line-height:1.3}',
'.vg-layout-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:9px}',
'.vg-layout-choice{padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--text);text-align:left;cursor:pointer}',
'.vg-layout-choice[aria-pressed=true]{outline:2px solid var(--accent);border-color:var(--accent)}',
'.vg-layout-preview{height:42px;display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-bottom:8px}.vg-layout-preview i{display:block;border:1px solid var(--line);border-radius:4px;background:linear-gradient(145deg,var(--accent),var(--panel))}',
'.vg-layout-choice strong{font-size:12px}.vg-dialog-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:17px}',
'#vg-review-dialog{width:min(650px,calc(100vw - 24px))}.vg-review-desc{padding:13px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--muted);font-size:13px}',
'.vg-review-form{display:grid;gap:9px;margin:15px 0}.vg-review-form label{display:grid;gap:5px;font-size:12px;font-weight:800;color:var(--muted)}',
'.vg-review-form select,.vg-review-form textarea{background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:9px;padding:10px;font:inherit}.vg-review-form textarea{min-height:90px;resize:vertical}',
'.vg-review-list{display:grid;gap:9px;margin-top:12px}.vg-review-item{padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--bg)}',
'.vg-review-item header{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:0;border:0;background:none;font-size:11px;color:var(--muted)}.vg-review-item p{margin:8px 0 0;white-space:pre-wrap;font-size:13px}',
'.vg-layout-compact #games{grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}',
'.vg-layout-wide #games{grid-template-columns:repeat(auto-fill,minmax(275px,1fr));gap:18px}',
'.vg-layout-poster #games{grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px}.vg-layout-poster .cover{aspect-ratio:2/3}',
'.vg-layout-list #games{grid-template-columns:1fr;gap:9px}.vg-layout-list .game{display:grid;grid-template-columns:minmax(120px,190px) minmax(0,1fr)}',
'.vg-layout-list .cover{aspect-ratio:16/9;height:auto;border-right:1px solid var(--line);border-bottom:0}.vg-layout-list .gamebody{padding:13px;justify-content:center}.vg-layout-list .game p{min-height:0}',
'.vg-layout-cinema #games{grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:18px}.vg-layout-cinema .game{border-radius:17px}.vg-layout-cinema .cover{aspect-ratio:16/10}',
'@media(max-width:560px){.site-nav #vg-settings-open{margin-left:0}.vg-layout-list .game{grid-template-columns:110px minmax(0,1fr)}.vg-layout-list .gamebody{padding:9px}.vg-layout-list .game h3{font-size:14px}.vg-card-actions button{min-width:0;padding:8px 7px;font-size:11px}.vg-theme-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}'
].join('');
const style=document.createElement('style');style.textContent=css;document.head.append(style);
const layoutClasses=['vg-layout-compact','vg-layout-wide','vg-layout-poster','vg-layout-list','vg-layout-cinema'];
function applyTheme(key){
 const t=themes[key]||themes.volcano,r=document.documentElement;
 r.style.setProperty('--bg',t.bg);r.style.setProperty('--panel',t.panel);r.style.setProperty('--line',t.line);r.style.setProperty('--accent',t.accent);r.style.setProperty('--text',t.text);r.style.setProperty('--muted',t.muted);r.style.setProperty('--vg-glow',t.glow);
 put('vg-theme',key in themes?key:'volcano');
 document.querySelectorAll('.vg-theme-choice').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.theme===key)));
}
function applyLayout(key){
 document.body.classList.remove(...layoutClasses);
 if(layoutClasses.includes('vg-layout-'+key))document.body.classList.add('vg-layout-'+key);
 put('vg-layout',key);
 document.querySelectorAll('.vg-layout-choice').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.layout===key)));
}
const nav=document.querySelector('.site-nav');
if(nav&&!$('vg-settings-open')){const a=document.createElement('a');a.href='#configuracoes';a.id='vg-settings-open';a.textContent='⚙ CONFIGURAÇÕES';nav.append(a)}
const settings=document.createElement('dialog');settings.id='vg-settings-dialog';
settings.innerHTML='<div class="vg-dialog-head"><h2>Configurações da biblioteca</h2><button type="button" id="vg-settings-close" class="secondary">Fechar</button></div><div class="vg-dialog-body"><section class="vg-settings-section"><h3>APARÊNCIA E TEMAS</h3><p>Escolha uma paleta visual salva neste navegador.</p><div class="vg-theme-grid" id="vg-theme-grid"></div></section><section class="vg-settings-section"><h3>FORMATO DA BIBLIOTECA</h3><p>Altere a disposição e o formato dos cards.</p><div class="vg-layout-grid" id="vg-layout-grid"></div></section><div class="vg-dialog-actions"><button type="button" id="vg-settings-reset" class="secondary">Restaurar padrão</button><button type="button" id="vg-settings-done">Aplicar e fechar</button></div></div>';
document.body.append(settings);
Object.keys(themes).forEach(key=>{
 const t=themes[key],b=document.createElement('button');b.type='button';b.className='vg-theme-choice';b.dataset.theme=key;b.setAttribute('aria-pressed','false');
 const strip=document.createElement('span');strip.className='vg-theme-strip';
 [t.bg,t.glow,t.panel,t.line,t.accent].forEach(c=>{const i=document.createElement('i');i.style.background=c;strip.append(i)});
 const name=document.createElement('strong');name.textContent=t.name;const desc=document.createElement('small');desc.textContent=t.desc;b.append(strip,name,desc);b.onclick=()=>applyTheme(key);$('vg-theme-grid').append(b);
});
const layouts=[['grid','Grade clássica','Cards quadrados'],['compact','Compacto','Mais jogos na tela'],['wide','Cards largos','Mais espaço para descrição'],['poster','Pôster vertical','Capas em formato de cartaz'],['list','Lista horizontal','Capa ao lado dos detalhes'],['cinema','Cinema','Cards com capas panorâmicas']];
layouts.forEach(item=>{
 const b=document.createElement('button');b.type='button';b.className='vg-layout-choice';b.dataset.layout=item[0];b.setAttribute('aria-pressed','false');
 const preview=document.createElement('span');preview.className='vg-layout-preview';for(let i=0;i<(item[0]==='list'?2:3);i++)preview.append(document.createElement('i'));
 const n=document.createElement('strong');n.textContent=item[1];const d=document.createElement('small');d.textContent=' · '+item[2];b.append(preview,n,d);b.onclick=()=>applyLayout(item[0]);$('vg-layout-grid').append(b);
});
applyTheme(get('vg-theme','volcano'));applyLayout(get('vg-layout','grid'));
$('vg-settings-open')?.addEventListener('click',e=>{e.preventDefault();settings.showModal()});
$('vg-settings-close').onclick=()=>settings.close();$('vg-settings-done').onclick=()=>settings.close();
$('vg-settings-reset').onclick=()=>{applyTheme('volcano');applyLayout('grid')};
settings.addEventListener('click',e=>{if(e.target===settings)settings.close()});
/* Retire the broken generic training panel. The Subway Surfers card now opens a dedicated Unity training variant. */
$('vg-training-btn')?.remove();$('vg-training')?.remove();
const reviewKey='vg-game-reviews-v1';
const readReviews=()=>{try{return JSON.parse(localStorage.getItem(reviewKey)||'{}')}catch(e){return {}}};
const writeReviews=data=>{try{localStorage.setItem(reviewKey,JSON.stringify(data));return true}catch(e){return false}};
let activeReview={title:'',description:''};
const review=document.createElement('dialog');review.id='vg-review-dialog';
review.innerHTML='<div class="vg-dialog-head"><h2 id="vg-review-title">Resenha do jogo</h2><button type="button" id="vg-review-close" class="secondary">Fechar</button></div><div class="vg-dialog-body"><div class="vg-review-desc" id="vg-review-description"></div><p id="vg-review-summary" class="muted"></p><form class="vg-review-form" id="vg-review-form"><label>Sua nota<select id="vg-review-rating"><option value="5">★★★★★ · Excelente</option><option value="4">★★★★☆ · Muito bom</option><option value="3">★★★☆☆ · Bom</option><option value="2">★★☆☆☆ · Regular</option><option value="1">★☆☆☆☆ · Fraco</option></select></label><label>Sua resenha<textarea id="vg-review-text" maxlength="600" placeholder="Comente sobre controles, desempenho e diversão..."></textarea></label><button type="submit">Salvar avaliação neste navegador</button></form><h3>Resenhas salvas neste dispositivo</h3><div id="vg-review-list" class="vg-review-list"></div><p class="muted" style="font-size:11px">As avaliações são locais e não aparecem para outros visitantes.</p></div>';
document.body.append(review);
function updateStats(){
 const data=readReviews();
 document.querySelectorAll('#games .game').forEach(card=>{
  const title=card.querySelector('h3')?.textContent||'',list=data[title]||[],meta=card.querySelector('.vg-card-meta');
  if(meta){meta.querySelector('.vg-rating').textContent=list.length?'★ '+(list.reduce((n,x)=>n+Number(x.rating||0),0)/list.length).toFixed(1).replace('.',',')+'/5':'Sem nota';meta.querySelector('.vg-count').textContent=list.length+' resenha(s)'}
 });
}
function openReview(title,description){
 activeReview={title,description};$('vg-review-title').textContent='Resenha · '+title;$('vg-review-description').textContent=description||'Leia e registre uma avaliação deste jogo.';
 const list=readReviews()[title]||[],avg=list.length?list.reduce((n,x)=>n+Number(x.rating||0),0)/list.length:0;
 $('vg-review-summary').textContent=list.length?'Média local: '+avg.toFixed(1).replace('.',',')+'/5 · '+list.length+' avaliação(ões)':'Ainda não há avaliações locais. Seja o primeiro a escrever uma resenha.';
 const host=$('vg-review-list');host.replaceChildren();
 if(!list.length){const p=document.createElement('p');p.className='muted';p.textContent='Nenhuma resenha salva neste navegador.';host.append(p)}
 list.slice().reverse().forEach(item=>{const card=document.createElement('article');card.className='vg-review-item';const head=document.createElement('header'),stars=document.createElement('strong'),date=document.createElement('time'),text=document.createElement('p');stars.textContent='★'.repeat(Number(item.rating)||0)+'☆'.repeat(5-(Number(item.rating)||0));stars.style.color='var(--accent)';date.textContent=item.date||'Data não informada';head.append(stars,date);text.textContent=item.text||'';card.append(head,text);host.append(card)});
 $('vg-review-text').value='';$('vg-review-rating').value='5';if(review.showModal)review.showModal();else review.setAttribute('open','');
}
$('vg-review-close').onclick=()=>review.close();review.addEventListener('click',e=>{if(e.target===review)review.close()});
$('vg-review-form').addEventListener('submit',e=>{
 e.preventDefault();const text=$('vg-review-text').value.trim();if(!text){$('vg-review-text').focus();return}
 const all=readReviews();all[activeReview.title]=all[activeReview.title]||[];all[activeReview.title].push({rating:Number($('vg-review-rating').value)||5,text:text.slice(0,600),date:new Date().toLocaleDateString('pt-BR')});all[activeReview.title]=all[activeReview.title].slice(-50);
 if(!writeReviews(all)){alert('Não foi possível salvar a avaliação neste navegador.');return}
 openReview(activeReview.title,activeReview.description);updateStats();
});
function openTraining(){
 if(typeof window.openEmbeddedFrame==='function')window.openEmbeddedFrame('./html-games/subwaysurfers-training.html?v=20261129-nocoin3','Subway Surfers: San Francisco · Modo Treino','game-frame');
 const touch=$('touchControls');if(touch){touch.classList.remove('enabled');touch.setAttribute('aria-pressed','false')}
 const touchButton=$('toggleTouchControls');if(touchButton)touchButton.setAttribute('aria-pressed','false');
}
function enrich(card){
 if(card.dataset.vgEnriched==='1')return;
 const body=card.querySelector('.gamebody'),heading=body?.querySelector('h3');if(!body||!heading)return;
 card.dataset.vgEnriched='1';const title=heading.textContent.trim(),description=body.querySelector('p')?.textContent||'';
 const play=body.querySelector(':scope > button'),actions=document.createElement('div');actions.className='vg-card-actions';
 if(play){play.classList.add('vg-play');actions.append(play)}
 const reviewButton=document.createElement('button');reviewButton.type='button';reviewButton.className='vg-secondary';reviewButton.textContent='Resenhas';reviewButton.onclick=()=>openReview(title,description);actions.append(reviewButton);
 if(/subway surfers/i.test(title)){const train=document.createElement('button');train.type='button';train.className='vg-secondary';train.textContent='Treinar';train.title='Abrir a variante de treino do Subway Surfers';train.onclick=e=>{e.stopPropagation();openTraining()};actions.append(train)}
 const meta=document.createElement('div');meta.className='vg-card-meta';const rating=document.createElement('span'),count=document.createElement('span');rating.className='vg-rating';count.className='vg-count';meta.append(rating,count);
 body.append(actions);if(play)body.insertBefore(meta,actions);else body.append(meta);
}
const grid=$('games');
function decorate(){if(!grid)return;let added=false;grid.querySelectorAll('.game').forEach(card=>{if(card.dataset.vgEnriched!=='1'){enrich(card);added=true}});if(added)updateStats()}
if(grid){new MutationObserver(decorate).observe(grid,{childList:true,subtree:true});decorate()}
const playing=$('playing'),tools=document.querySelector('.player-tools');
if(playing&&tools&&!$('vg-open-training')){
 const b=document.createElement('button');b.type='button';b.id='vg-open-training';b.className='secondary';b.textContent='Treinar';b.style.display='none';b.onclick=openTraining;tools.insertBefore(b,$('close'));
 const sync=()=>{b.style.display=/subway surfers/i.test(playing.textContent)?'inline-flex':'none'};
 new MutationObserver(sync).observe(playing,{childList:true,subtree:true,characterData:true});sync();
}
window.addEventListener('storage',e=>{if(e.key==='vg-theme')applyTheme(get('vg-theme','volcano'));if(e.key==='vg-layout')applyLayout(get('vg-layout','grid'))});
})();