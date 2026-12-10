// jogo.js — protótipo: você (Roma) contra bots num mundo de regiões. Tropas e ouro crescem com o território;
// ataque por porcentagem: o exército marcha (ou navega), luta no forte e toma a região. Forte evolui com ouro.
// Dados em dados/ (gerados por ferramentas/exporta.py). Tudo num arquivo só por enquanto.
"use strict";
// ================= ajustes do jogo (fáceis de mexer) =================
const CFG={
  duracao:35*60,          // segundos de partida
  protecao:150,           // segundos sem ataque entre civilizações (só expansão em terra neutra)
  metaMundo:.6,           // fração das regiões pra vencer antes do tempo
  tropasBase:1500, tropasPorRegiao:1200, tropasPorNivel:600,   // teto da reserva
  cresce:.008,            // a reserva enche 0,8% do que falta por segundo (+ um mínimo)
  ouroPorRegiao:6, ouroPorNivel:4,                               // ouro por segundo
  guardaNeutra:[0,350,800,1600,3000],                            // defesa de região sem dono, por nível do forte
  bonusForte:[0,500,1200,2600,5200],                              // defesa extra que o forte dá ao dono
  parteDefesa:.3,         // fração da reserva do defensor que entra em cada batalha
  botPensa:[7,13],         // de quantos em quantos segundos cada bot decide
  botCheio:.55, botCheioGuerra:.82,   // quanto da reserva o bot junta antes de atacar terra neutra / outra civilização
  botFolga:1.5,           // o bot só ataca se tiver essa vantagem sobre a defesa
  custoForte:[0,1500,4500,12000],                                // ouro pra subir do nível 1, 2, 3
  custoTropa:1200, loteTropa:1500,
  custoSilo:8000, custoBomba:9000, tempoBomba:12, recargaBomba:90, danoBomba:.3,   // a bomba arrasa a região (vira terra livre) e mata 30% da reserva do dono
  botBombaApos:900,       // bots só pensam em silo depois de tantos segundos
  velTerra:46, velMar:70, tempoLuta:4,
  fracoes:[.1,.25,.5,.75],
};
const JOGADOR=0;
// ================= estado =================
const cv=document.getElementById('tela'),g=cv.getContext('2d');
let M=null,atlas=null,terreno=null,regId=null,faixa=null,camadaDono=null,gDono=null,mini=null,gMini=null;
let regs=[],civs=[],exercitos=[],lutas=[],avisos=[],bombas=[],explosoes=[],mirando=false;
let tempo=0,vel=1,pausa=false,fim=null,fracI=1,selecionada=-1,sobre=-1;
const cam={x:0,y:0,z:1};const rato={x:-1,y:-1,baixo:false,arrastou:false,ox:0,oy:0,cx:0,cy:0};
let HUD=2;                                    // escala do HUD
const hex=c=>'#'+c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
const fmt=n=>n>=1e6?(n/1e6).toFixed(n>=1e7?0:1)+'M':n>=1e4?(n/1e3).toFixed(n>=1e5?0:1)+'K':String(Math.floor(n));
const NEUTRO=[150,140,125];
const SILABAS=['VAL','DOR','MIR','TAN','KOR','ESH','ULA','BRAN','TEL','OSS','GAR','LUN','PED','RIO','SAL','VEN','ZAR','NOR','AMB','CAL','FEN','HAL','ITA','JOR'];
const nomeRegiao=i=>SILABAS[(i*7+3)%SILABAS.length]+SILABAS[(i*13+5)%SILABAS.length].toLowerCase().toUpperCase();

// ================= carga =================
const carregaImg=u=>new Promise((ok,er)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=er;i.src=u});
async function inicia(){
  const [j,im1,im2,im3]=await Promise.all([fetch('dados/mundo.json?v=1').then(r=>r.json()),carregaImg('dados/mundo.png?v=1'),carregaImg('dados/regioes.png?v=1'),carregaImg('dados/atlas.png?v=1')]);
  M=j;terreno=im1;atlas=im3;
  // mapa de regiões -> vetores (id por ponto e distância à borda)
  const c=document.createElement('canvas');c.width=M.w;c.height=M.h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im2,0,0);
  const d=x.getImageData(0,0,M.w,M.h).data;regId=new Uint16Array(M.w*M.h);faixa=new Uint8Array(M.w*M.h);
  for(let i=0,p=0;i<regId.length;i++,p+=4){regId[i]=d[p]|(d[p+1]<<8);faixa[i]=d[p+2]}
  camadaDono=document.createElement('canvas');camadaDono.width=M.w;camadaDono.height=M.h;gDono=camadaDono.getContext('2d');
  mini=document.createElement('canvas');mini.width=132;mini.height=88;gMini=mini.getContext('2d');
  preparaPecas();ajusta();novaPartida();
  addEventListener('resize',ajusta);ligaControles();requestAnimationFrame(laco)}
function novaPartida(){
  civs=M.civs.map((c,i)=>({i,nome:c.nome,cor:c.cor,tropa:c.tropa,tropas:1200,ouro:300,vivo:true,recarga:0,bot:i!==JOGADOR,pensa:2+Math.random()*3,regioes:0}));
  regs=M.regioes.map(r=>({...r,nivel:r.capital?3:(r.dono>=0?1:(r.area>90000?2:1)),guarda:0,silo:false,nome:nomeRegiao(r.id),luta:false}));
  for(const r of regs){if(r.dono<0)r.guarda=CFG.guardaNeutra[r.nivel]}
  exercitos=[];lutas=[];avisos=[];bombas=[];explosoes=[];mirando=false;tempo=0;fim=null;selecionada=-1;contaRegioes();
  for(const c of civs){c.vivo=c.regioes>0;c.tropas=teto(c)*.5}
  pintaTudo();const cap=regs.find(r=>r.dono===JOGADOR&&r.capital)||regs.find(r=>r.dono===JOGADOR);if(cap){cam.z=1;cam.x=cap.x-cv.width/2;cam.y=cap.y-cv.height/2;prende()}
  aviso('EXPANDA! PROTEÇÃO POR '+CFG.protecao+' S')}
function contaRegioes(){for(const c of civs)c.regioes=0;for(const r of regs)if(r.dono>=0)civs[r.dono].regioes++}
const teto=c=>{let t=CFG.tropasBase;for(const r of regs)if(r.dono===c.i)t+=CFG.tropasPorRegiao+CFG.tropasPorNivel*r.nivel;return t};
const renda=c=>{let o=0;for(const r of regs)if(r.dono===c.i)o+=CFG.ouroPorRegiao+CFG.ouroPorNivel*r.nivel;return o};

// ================= peças do atlas =================
const P={};let fortes={},barraMiolo=null;
function preparaPecas(){
  for(const k in M.atlas)P[k]=M.atlas[k].map(r=>({x:r[0],y:r[1],w:r[2],h:r[3]}));
  // fortes tingidos com a cor de cada dono (as bandeiras vermelhas viram a cor da civilização)
  const tinge=(cor)=>P.FT.map(f=>{const c=document.createElement('canvas');c.width=f.w;c.height=f.h;const x=c.getContext('2d');x.drawImage(atlas,f.x,f.y,f.w,f.h,0,0,f.w,f.h);
    const im=x.getImageData(0,0,f.w,f.h),d=im.data;for(let p=0;p<d.length;p+=4)if(d[p+3]&&d[p]>150&&d[p+1]<95&&d[p+2]<95){const k=d[p]/210;d[p]=Math.min(255,cor[0]*k);d[p+1]=Math.min(255,cor[1]*k);d[p+2]=Math.min(255,cor[2]*k)}
    x.putImageData(im,0,0);return c});
  fortes[-1]=tinge(NEUTRO);M.civs.forEach((c,i)=>fortes[i]=tinge(c.cor));
  // miolo da barra de recurso (onde o preenchimento entra)
  const b=P.UI[0],c=document.createElement('canvas');c.width=b.w;c.height=b.h;const x=c.getContext('2d');x.drawImage(atlas,b.x,b.y,b.w,b.h,0,0,b.w,b.h);const d=x.getImageData(0,0,b.w,b.h).data;
  const den=(px,py)=>{const p=(py*b.w+px)*4;return d[p+3]>0&&d[p]+d[p+1]+d[p+2]<190&&d[p]>d[p+2]+8};
  const col=Math.floor(b.w*.6);let melhor=[0,0],ini=-1;for(let y=0;y<=b.h;y++){const ok=y<b.h&&den(col,y);if(ok&&ini<0)ini=y;if(!ok&&ini>=0){if(y-ini>melhor[1]-melhor[0])melhor=[ini,y];ini=-1}}
  const my=Math.floor((melhor[0]+melhor[1])/2);let x0=b.w,x1=0;for(let px=Math.floor(b.w*.28);px<b.w;px++)if(den(px,my)){x0=Math.min(x0,px);x1=Math.max(x1,px)}
  barraMiolo={x0,x1,y0:melhor[0],y1:melhor[1]}}
function peca(ctx,grupo,i,x,y,esc=1,espelha=false,alfa=1){// (x,y) = pé (centro embaixo)
  const f=P[grupo][i];if(!f)return;const w=f.w*esc,h=f.h*esc;if(alfa!==1)ctx.globalAlpha=alfa;
  if(espelha){ctx.save();ctx.translate(Math.round(x),Math.round(y-h));ctx.scale(-1,1);ctx.drawImage(atlas,f.x,f.y,f.w,f.h,-w/2,0,w,h);ctx.restore()}
  else ctx.drawImage(atlas,f.x,f.y,f.w,f.h,Math.round(x-w/2),Math.round(y-h),w,h);
  if(alfa!==1)ctx.globalAlpha=1}
function pecaXY(ctx,grupo,i,x,y,esc=1){const f=P[grupo][i];ctx.drawImage(atlas,f.x,f.y,f.w,f.h,Math.round(x),Math.round(y),f.w*esc,f.h*esc)}
// estica o miolo de uma peça (9 fatias)
function nove(ctx,grupo,i,x,y,w,h,cx,cy,esc){const f=P[grupo][i],W=w*esc,H=h*esc,a=cx*esc,b=cy*esc;x=Math.round(x);y=Math.round(y);
  const fx=[f.x,f.x+cx,f.x+f.w-cx],fw=[cx,f.w-2*cx,cx],dx=[x,x+a,x+W-a],dw=[a,W-2*a,a],fy=[f.y,f.y+cy,f.y+f.h-cy],fh=[cy,f.h-2*cy,cy],dy=[y,y+b,y+H-b],dh=[b,H-2*b,b];
  for(let r=0;r<3;r++)for(let c=0;c<3;c++)ctx.drawImage(atlas,fx[c],fy[r],fw[c],fh[r],dx[c],dy[r],dw[c],dh[r])}

// ================= cor dos donos sobre o terreno =================
function pintaRegiao(r){const [x0,y0,x1,y1]=r.caixa,w=x1-x0,h=y1-y0,im=gDono.createImageData(w,h),d=im.data,cor=r.dono>=0?civs[r.dono].cor:[235,225,205],dono=r.dono>=0;
  for(let y=0;y<h;y++){let q=(y+y0)*M.w+x0;for(let x=0;x<w;x++,q++){if(regId[q]!==r.id)continue;const p=(y*w+x)*4,f=faixa[q];
    if(f<=1){d[p]=20;d[p+1]=16;d[p+2]=12;d[p+3]=150}
    else if(f<=(dono?5:3)){d[p]=cor[0];d[p+1]=cor[1];d[p+2]=cor[2];d[p+3]=dono?215:130}
    else if(dono){d[p]=cor[0];d[p+1]=cor[1];d[p+2]=cor[2];d[p+3]=38}}}
  // só os pontos desta região: desenha por cima apagando antes o que era dela
  const t=document.createElement('canvas');t.width=w;t.height=h;t.getContext('2d').putImageData(im,0,0);
  const masc=gDono.getImageData(x0,y0,w,h),md=masc.data;for(let y=0;y<h;y++){let q=(y+y0)*M.w+x0;for(let x=0;x<w;x++,q++)if(regId[q]===r.id){const p=(y*w+x)*4;md[p]=d[p];md[p+1]=d[p+1];md[p+2]=d[p+2];md[p+3]=d[p+3]}}
  gDono.putImageData(masc,x0,y0)}
function pintaTudo(){gDono.clearRect(0,0,M.w,M.h);for(const r of regs)pintaRegiao(r);pintaMini()}
function pintaMini(){const im=gMini.createImageData(mini.width,mini.height),d=im.data,kx=M.w/mini.width,ky=M.h/mini.height;
  for(let y=0;y<mini.height;y++)for(let x=0;x<mini.width;x++){const id=regId[Math.floor((y+.5)*ky)*M.w+Math.floor((x+.5)*kx)],p=(y*mini.width+x)*4;let c=[28,98,112];
    if(id!==65535){const r=regs[id];c=r.dono>=0?civs[r.dono].cor:[176,166,150]}d[p]=c[0];d[p+1]=c[1];d[p+2]=c[2];d[p+3]=255}
  gMini.putImageData(im,0,0)}

// ================= regras =================
function aviso(s,cor){avisos.push({s,cor:cor||'#f5eedc',t:5})}
const alcanca=(civ,alvo)=>{let melhor=null;for(const v of [...alvo.terra,...alvo.mar]){const r=regs[v];if(r.dono!==civ)continue;const d=Math.hypot(r.x-alvo.x,r.y-alvo.y);if(!melhor||d<melhor.d)melhor={r,d,mar:!alvo.terra.includes(v)}}return melhor};
function podeAtacar(civ,alvo){
  if(alvo.dono===civ)return'É SUA';if(!alcanca(civ,alvo))return'LONGE DEMAIS';
  if(alvo.dono>=0&&tempo<CFG.protecao)return'PROTEGIDA';return null}
function ataca(civ,alvoId,frac){const c=civs[civ],alvo=regs[alvoId];if(!c.vivo||fim||podeAtacar(civ,alvo))return false;
  const n=Math.floor(c.tropas*frac);if(n<50)return false;const de=alcanca(civ,alvo);c.tropas-=n;
  exercitos.push({civ,de:de.r.id,para:alvoId,n,x:de.r.x,y:de.r.y+8,mar:de.mar,t:0});return true}
function defesaDe(r){return r.dono<0?r.guarda:CFG.bonusForte[r.nivel]+civs[r.dono].tropas*CFG.parteDefesa}
function chega(e){const alvo=regs[e.para];
  if(alvo.dono===e.civ){civs[e.civ].tropas+=e.n;return}                 // já era nossa quando chegou: reforço volta pra reserva
  lutas.push({civ:e.civ,para:e.para,n:e.n,def:defesaDe(alvo),dono:alvo.dono,t:0});alvo.luta=true}
function resolve(l){const alvo=regs[l.para],at=civs[l.civ];alvo.luta=lutas.some(o=>o!==l&&o.para===l.para);
  if(alvo.dono===l.civ){at.tropas+=l.n;return}
  const def=defesaDe(alvo),venceu=l.n>def;
  if(alvo.dono>=0){const d=civs[alvo.dono],parte=d.tropas*CFG.parteDefesa;d.tropas=Math.max(0,d.tropas-parte*Math.min(1,l.n/Math.max(1,def)))}
  if(!venceu){if(alvo.dono<0)alvo.guarda=Math.max(60,alvo.guarda-l.n*.6);if(l.civ===JOGADOR)aviso('ATAQUE A '+alvo.nome+' FRACASSOU','#ff9a7a');return}
  const antigo=alvo.dono;alvo.dono=l.civ;alvo.nivel=Math.max(1,alvo.nivel-(antigo>=0?1:0));alvo.guarda=0;at.tropas+=Math.max(0,l.n-def)*.85;
  contaRegioes();pintaRegiao(alvo);pintaMini();
  if(l.civ===JOGADOR)aviso(alvo.nome+' CONQUISTADA!','#b4f09a');else if(antigo===JOGADOR)aviso(at.nome+' TOMOU '+alvo.nome+'!','#ff9a7a');
  caiu(antigo);
  if(civs[l.civ].regioes/regs.length>=CFG.metaMundo)acaba(l.civ===JOGADOR,civs[l.civ].nome+' DOMINOU O MUNDO')}
function caiu(i){if(i>=0&&civs[i].vivo&&civs[i].regioes===0){civs[i].vivo=false;aviso(civs[i].nome+' FOI ELIMINADA',i===JOGADOR?'#ff6a5a':'#f5eedc');if(i===JOGADOR)acaba(false,'SEU IMPÉRIO CAIU')}}
function acaba(venceu,motivo){if(!fim)fim={venceu,motivo}}
// ---- silo e bomba: bomba comum (não é magia). Todo mundo é avisado e vê a contagem. ----
function constroiSilo(civ,id){const r=regs[id],c=civs[civ];if(!r||r.dono!==civ||r.silo||c.ouro<CFG.custoSilo)return false;c.ouro-=CFG.custoSilo;r.silo=true;return true}
function podeBomba(civ,alvo){const c=civs[civ];if(!regs.some(r=>r.dono===civ&&r.silo))return'FALTA UM SILO';if(tempo<CFG.protecao)return'PROTEÇÃO ATIVA';if(c.recarga>0)return'RECARREGANDO '+Math.ceil(c.recarga)+'S';
  if(c.ouro<CFG.custoBomba)return'FALTA OURO: '+fmt(CFG.custoBomba);if(alvo&&alvo.dono===civ)return'É SUA';if(alvo&&bombas.some(b=>b.para===alvo.id))return'JÁ TEM BOMBA A CAMINHO';return null}
function lancaBomba(civ,alvoId){const c=civs[civ],alvo=regs[alvoId];if(!c.vivo||fim||!alvo||podeBomba(civ,alvo))return false;
  let de=null,dm=1e9;for(const r of regs)if(r.dono===civ&&r.silo){const d=Math.hypot(r.x-alvo.x,r.y-alvo.y);if(d<dm){dm=d;de=r}}
  c.ouro-=CFG.custoBomba;c.recarga=CFG.recargaBomba;bombas.push({civ,para:alvoId,x0:de.x+34,y0:de.y-20,t:0});
  aviso(c.nome+' LANÇOU UMA BOMBA EM '+alvo.nome+(alvo.dono>=0?' ('+civs[alvo.dono].nome+')':'')+'!',alvo.dono===JOGADOR?'#ff6a5a':'#ffb030');return true}
function explode(b){const alvo=regs[b.para],antigo=alvo.dono;explosoes.push({x:alvo.x,y:alvo.y+20,t:0});
  for(const e of exercitos)if(Math.hypot(e.x-alvo.x,e.y-alvo.y)<70)e.n=Math.floor(e.n*.3);
  for(const l of lutas)if(l.para===b.para)l.n=Math.floor(l.n*.3);
  alvo.nivel=Math.max(1,alvo.nivel-1);alvo.silo=false;alvo.guarda=0;if(antigo<0||antigo===b.civ)return;
  civs[antigo].tropas*=1-CFG.danoBomba;alvo.dono=-1;contaRegioes();pintaRegiao(alvo);pintaMini();
  if(antigo===JOGADOR)aviso(alvo.nome+' FOI ARRASADA!','#ff6a5a');caiu(antigo)}
function evoluiForte(civ,id){const r=regs[id],c=civs[civ];if(!r||r.dono!==civ||r.nivel>=4)return false;const custo=CFG.custoForte[r.nivel];if(c.ouro<custo)return false;c.ouro-=custo;r.nivel++;return true}
function compraTropa(civ){const c=civs[civ];if(c.ouro<CFG.custoTropa)return false;c.ouro-=CFG.custoTropa;c.tropas=Math.min(teto(c)*1.25,c.tropas+CFG.loteTropa);return true}
// ---- bots: juntam tropa, pegam o vizinho mais fraco, evoluem forte quando sobra ouro ----
function pensaBot(c){const meus=regs.filter(r=>r.dono===c.i),t=teto(c);
  if(c.ouro>CFG.custoTropa*3&&c.tropas<t*.5)compraTropa(c.i);
  const forte=meus.filter(r=>r.nivel<4&&c.ouro>=CFG.custoForte[r.nivel]*1.2).sort((a,b)=>(b.capital-a.capital)||a.nivel-b.nivel)[0];if(forte&&Math.random()<.5)evoluiForte(c.i,forte.id);
  if(tempo>CFG.botBombaApos){const silo=meus.some(r=>r.silo);
    if(!silo&&c.ouro>=CFG.custoSilo*1.3){const r=meus.find(r=>r.capital)||meus[0];if(r)constroiSilo(c.i,r.id)}
    else if(silo&&c.ouro>=CFG.custoBomba*1.6&&!podeBomba(c.i,null)&&Math.random()<.25){const rival=civs.filter(o=>o.vivo&&o.i!==c.i).sort((a,b)=>b.regioes-a.regioes)[0];
      if(rival){const alvo=regs.filter(r=>r.dono===rival.i&&!bombas.some(b=>b.para===r.id)).sort((a,b)=>b.nivel-a.nivel||Math.random()-.5)[0];if(alvo)lancaBomba(c.i,alvo.id)}}}
  if(c.tropas<t*CFG.botCheio||exercitos.some(e=>e.civ===c.i)||lutas.some(l=>l.civ===c.i))return;
  const alvos=new Map();for(const r of meus)for(const v of [...r.terra,...r.mar]){const a=regs[v];if(a.dono!==c.i&&!podeAtacar(c.i,a))alvos.set(v,a)}
  let melhor=null;for(const a of alvos.values()){const d=defesaDe(a),folga=c.tropas*.6-d*CFG.botFolga;if(folga<=0||(a.dono>=0&&c.tropas<t*CFG.botCheioGuerra))continue;const nota=folga/(d+200)+(a.dono<0?.4:0)+(a.capital?.3:0)+Math.random()*.3;if(!melhor||nota>melhor.nota)melhor={a,nota,d}}
  if(melhor)ataca(c.i,melhor.a.id,Math.min(.75,Math.max(.25,melhor.d*CFG.botFolga*1.1/c.tropas)))}
function passo(dt){
  if(fim||pausa)return;tempo+=dt;
  for(const c of civs){if(!c.vivo)continue;const t=teto(c);if(c.tropas<t)c.tropas=Math.min(t,c.tropas+((t-c.tropas)*CFG.cresce+t*.0025)*dt);c.ouro+=renda(c)*dt;if(c.recarga>0)c.recarga-=dt;
    if(c.bot&&(c.pensa-=dt)<=0){c.pensa=CFG.botPensa[0]+Math.random()*(CFG.botPensa[1]-CFG.botPensa[0]);pensaBot(c)}}
  for(const r of regs)if(r.dono<0){const m=CFG.guardaNeutra[r.nivel];if(r.guarda<m)r.guarda=Math.min(m,r.guarda+m*.01*dt)}
  for(const e of exercitos){const alvo=regs[e.para],dx=alvo.x-e.x,dy=alvo.y+8-e.y,d=Math.hypot(dx,dy),v=(e.mar?CFG.velMar:CFG.velTerra)*dt;e.t+=dt;e.vx=dx;
    if(d<=Math.max(v,26)){e.fim=true;chega(e)}else{e.x+=dx/d*v;e.y+=dy/d*v}}
  exercitos=exercitos.filter(e=>!e.fim);
  for(const l of lutas){l.t+=dt;if(l.t>=CFG.tempoLuta){l.fim=true;resolve(l)}}
  lutas=lutas.filter(l=>!l.fim);
  for(const b of bombas){b.t+=dt;if(b.t>=CFG.tempoBomba){b.fim=true;explode(b)}}
  bombas=bombas.filter(b=>!b.fim);for(const x of explosoes)x.t+=dt;explosoes=explosoes.filter(x=>x.t<3.2);
  for(const a of avisos)a.t-=dt;avisos=avisos.filter(a=>a.t>0);
  if(tempo>=CFG.duracao&&!fim){const ord=civs.filter(c=>c.vivo).sort((a,b)=>b.regioes-a.regioes);acaba(ord[0].i===JOGADOR,'TEMPO ESGOTADO: '+ord[0].nome+' TEM MAIS TERRAS')}
  if(tempo>=CFG.protecao&&tempo-dt<CFG.protecao)aviso('A PROTEÇÃO ACABOU: GUERRA LIBERADA!','#ffd25a')}

// ================= câmera e controles =================
function ajusta(){cv.width=Math.max(640,Math.floor(innerWidth));cv.height=Math.max(400,Math.floor(innerHeight));HUD=cv.width>=760&&cv.height>=560?2:1;g.imageSmoothingEnabled=false;prende()}
function prende(){const vw=cv.width/cam.z,vh=cv.height/cam.z;cam.x=Math.max(0,Math.min(M?M.w-vw:0,cam.x));cam.y=Math.max(0,Math.min(M?M.h-vh:0,cam.y));if(M&&vw>M.w)cam.x=(M.w-vw)/2;if(M&&vh>M.h)cam.y=(M.h-vh)/2}
const mundoDe=(sx,sy)=>[cam.x+sx/cam.z,cam.y+sy/cam.z];
function regiaoEm(sx,sy){const [x,y]=mundoDe(sx,sy);if(x<0||y<0||x>=M.w||y>=M.h)return -1;const id=regId[Math.floor(y)*M.w+Math.floor(x)];return id===65535?-1:id}
let botoes=[];                                   // áreas clicáveis do HUD (refeitas a cada quadro)
function ligaControles(){
  const pos=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]};
  cv.addEventListener('mousedown',e=>{[rato.x,rato.y]=pos(e);rato.baixo=true;rato.arrastou=false;rato.ox=rato.x;rato.oy=rato.y;rato.cx=cam.x;rato.cy=cam.y});
  addEventListener('mousemove',e=>{[rato.x,rato.y]=pos(e);if(rato.baixo&&(rato.arrastou||Math.hypot(rato.x-rato.ox,rato.y-rato.oy)>6)){rato.arrastou=true;cam.x=rato.cx-(rato.x-rato.ox)/cam.z;cam.y=rato.cy-(rato.y-rato.oy)/cam.z;prende()}});
  addEventListener('mouseup',e=>{if(!rato.baixo)return;rato.baixo=false;if(rato.arrastou)return;clique(rato.x,rato.y)});
  cv.addEventListener('wheel',e=>{e.preventDefault();const [mx,my]=mundoDe(rato.x,rato.y),min=Math.max(cv.width/M.w,cv.height/M.h),niv=[min,.5,.75,1,2,3].filter(v=>v>=min).sort((a,b)=>a-b);let i=niv.findIndex(v=>Math.abs(v-cam.z)<.01);if(i<0)i=niv.indexOf(1);const z=niv[Math.max(0,Math.min(niv.length-1,i+(e.deltaY<0?1:-1)))];if(z===cam.z)return;cam.z=z;cam.x=mx-rato.x/z;cam.y=my-rato.y/z;prende()},{passive:false});
  cv.addEventListener('contextmenu',e=>{e.preventDefault();mirando=false});
  addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(k>='1'&&k<='4')fracI=+k-1;else if(k==='f')acaoForte();else if(k==='t')acaoTropa();else if(k==='s')acaoSilo();else if(k==='b')acaoBomba();else if(k==='escape')mirando=false;else if(k===' '){pausa=!pausa;e.preventDefault()}
    else if(k==='+'||k==='=')vel=Math.min(8,vel*2);else if(k==='-')vel=Math.max(1,vel/2);else if(k==='r'&&fim)novaPartida()})}
function acaoForte(){const r=regs[selecionada];if(!r||r.dono!==JOGADOR){aviso('ESCOLHA UMA REGIÃO SUA','#ffd25a');return}if(r.nivel>=4){aviso('FORTE NO NÍVEL MÁXIMO');return}
  if(!evoluiForte(JOGADOR,r.id))aviso('FALTA OURO: '+fmt(CFG.custoForte[r.nivel]),'#ff9a7a');else aviso('FORTE DE '+r.nome+' NO NÍVEL '+r.nivel,'#b4f09a')}
function acaoSilo(){const r=regs[selecionada];if(!r||r.dono!==JOGADOR){aviso('ESCOLHA UMA REGIÃO SUA','#ffd25a');return}if(r.silo){aviso('ESSA REGIÃO JÁ TEM SILO');return}
  if(!constroiSilo(JOGADOR,r.id))aviso('FALTA OURO: '+fmt(CFG.custoSilo),'#ff9a7a');else aviso('SILO CONSTRUÍDO EM '+r.nome,'#b4f09a')}
function acaoBomba(){if(mirando){mirando=false;return}const m=podeBomba(JOGADOR,null);if(m){aviso(m,'#ff9a7a');return}mirando=true;aviso('ESCOLHA O ALVO DA BOMBA (ESC CANCELA)','#ffb030')}
function acaoTropa(){if(!compraTropa(JOGADOR))aviso('FALTA OURO: '+fmt(CFG.custoTropa),'#ff9a7a')}
function clique(x,y){
  if(fim){novaPartida();return}
  for(const b of botoes)if(x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h){b.f();return}
  const id=regiaoEm(x,y);if(id<0){selecionada=-1;mirando=false;return}const r=regs[id];
  if(mirando){const m=podeBomba(JOGADOR,r);if(m)aviso(r.nome+': '+m,'#ffd25a');else{lancaBomba(JOGADOR,id);mirando=false}return}
  if(r.dono===JOGADOR){selecionada=id;return}
  const motivo=podeAtacar(JOGADOR,r);if(motivo){aviso(r.nome+': '+motivo,'#ffd25a');return}
  if(!ataca(JOGADOR,id,CFG.fracoes[fracI]))aviso('TROPAS DE MENOS','#ff9a7a')}

// ================= desenho do mundo =================
const QUADROS={R:{anda:[1,2,3],bate:[4,5]},D:{anda:[1,2,3],bate:[4,5]},M:{anda:[1,2,3],bate:[4,5]},N:{anda:[0,1],bate:[2,3]}};
function desenhaMundo(){
  const z=cam.z,vw=cv.width/z,vh=cv.height/z;g.fillStyle='#1c6270';g.fillRect(0,0,cv.width,cv.height);
  g.save();g.imageSmoothingEnabled=z<1;g.scale(z,z);g.translate(-Math.round(cam.x*z)/z,-Math.round(cam.y*z)/z);
  g.drawImage(terreno,0,0);g.drawImage(camadaDono,0,0);
  const x0=cam.x-80,x1=cam.x+vw+80,y0=cam.y-40,y1=cam.y+vh+130,t=performance.now()/1000,lista=[];
  // região sob o mouse e a selecionada: anel no chão
  for(const [id,cor] of [[sobre,mirando?'rgba(255,70,50,.95)':'rgba(255,255,255,.75)'],[selecionada,'rgba(255,220,90,.95)']]){const r=regs[id];if(!r)continue;g.strokeStyle=cor;g.lineWidth=2;g.beginPath();g.ellipse(r.x,r.y+16,46,15,0,0,7);g.stroke()}
  // rotas pontilhadas dos exércitos
  for(const e of exercitos){const a=regs[e.para],cor=hex(civs[e.civ].cor),d=Math.hypot(a.x-e.x,a.y+8-e.y),n=Math.floor(d/12);for(let i=1;i<n;i++){const px=e.x+(a.x-e.x)*i/n,py=e.y+(a.y+8-e.y)*i/n;g.fillStyle='#1e1814';g.fillRect(px-3,py-3,6,6);g.fillStyle=cor;g.fillRect(px-2,py-2,4,4)}}
  for(const n of M.natureza)if(n[0]>x0&&n[0]<x1&&n[1]>y0&&n[1]<y1)lista.push([n[1],()=>peca(g,'NAT',n[2],n[0],n[1],1,!!n[3])]);
  for(const r of regs)if(r.x>x0&&r.x<x1&&r.y>y0&&r.y<y1)lista.push([r.y+20,()=>{const c=fortes[r.dono][r.nivel-1];sombra(r.x,r.y+20,c.width*.42);if(r.silo){sombra(r.x+40,r.y+26,20);peca(g,'OB',5,r.x+40,r.y+28)}g.drawImage(c,Math.round(r.x-c.width/2),Math.round(r.y+20-c.height))}]);
  for(const e of exercitos){if(e.x<x0||e.x>x1||e.y<y0||e.y>y1)continue;const q=QUADROS[civs[e.civ].tropa],esp=e.vx>0;
    if(e.mar)lista.push([e.y+12,()=>{peca(g,'NAV',0,e.x,e.y+12+Math.sin(t*3+e.n)*1.5,1,esp)}]);
    else{const qtd=e.n>4000?5:e.n>1200?3:2,off=[[0,0],[18,10],[-17,11],[30,-4],[-30,-3]];for(let i=0;i<qtd;i++){const fx=e.x+off[i][0],fy=e.y+off[i][1],fr=q.anda[Math.floor(t*6+i)%q.anda.length];lista.push([fy,()=>{sombra(fx,fy,12);peca(g,civs[e.civ].tropa,fr,fx,fy,1,esp)}])}}}
  for(const l of lutas){const r=regs[l.para];if(r.x<x0||r.x>x1||r.y<y0||r.y>y1)continue;const qa=QUADROS[civs[l.civ].tropa],td=l.dono>=0?civs[l.dono].tropa:'D',qd=QUADROS[td],k=Math.floor(t*5)%2,by=r.y+50;
    for(const [dx,dy,i] of [[-22,0,0],[-40,14,1]])lista.push([by+dy,()=>{sombra(r.x+dx,by+dy,12);peca(g,civs[l.civ].tropa,qa.bate[(k+i)%2],r.x+dx,by+dy,1,true)}]);
    for(const [dx,dy,i] of [[22,1,1],[40,15,0]])lista.push([by+dy,()=>{sombra(r.x+dx,by+dy,12);peca(g,td,qd.bate[(k+i)%2],r.x+dx,by+dy,1,false)}]);
    lista.push([by+40,()=>{if(k){g.fillStyle='#fff6c0';g.fillRect(r.x-3,by-26,6,6);g.fillStyle='#ffb030';g.fillRect(r.x-1,by-30,2,14);g.fillRect(r.x-7,by-24,14,2)}}])}
  lista.sort((a,b)=>a[0]-b[0]);for(const o of lista)o[1]();
  // etiquetas dos exércitos e barra das lutas
  for(const e of exercitos)if(e.x>x0&&e.x<x1&&e.y>y0&&e.y<y1)texto(g,fmt(e.n),e.x,e.y-(e.mar?70:54),1,'#fff',hex(civs[e.civ].cor.map(v=>v*.35)),true);
  for(const l of lutas){const r=regs[l.para];if(r.x<x0||r.x>x1)continue;const w=60,k=Math.min(1,l.t/CFG.tempoLuta),fa=l.n/(l.n+l.def);g.fillStyle='#1e1814';g.fillRect(r.x-w/2-1,r.y-54,w+2,7);g.fillStyle=hex(civs[l.civ].cor);g.fillRect(r.x-w/2,r.y-53,w*fa,5);g.fillStyle=l.dono>=0?hex(civs[l.dono].cor):'#b0a696';g.fillRect(r.x-w/2+w*fa,r.y-53,w*(1-fa),5);g.fillStyle='#fff';g.fillRect(r.x-w/2+w*k-1,r.y-55,2,9)}
  // bombas: alvo marcado, contagem, míssil em arco; depois o cogumelo
  for(const b of bombas){const a=regs[b.para],k=b.t/CFG.tempoBomba,ax=a.x,ay=a.y+20,pisca=Math.floor(t*4)%2;
    g.strokeStyle=pisca?'#ff4632':'#ffe064';g.lineWidth=3;g.beginPath();g.ellipse(ax,ay,52,17,0,0,7);g.stroke();g.beginPath();g.ellipse(ax,ay,30,10,0,0,7);g.stroke();
    texto(g,String(Math.ceil(CFG.tempoBomba-b.t)),ax,ay-74,2,'#ffe064','#5a120a',true);
    const mx=b.x0+(ax-b.x0)*k,my=b.y0+(ay-b.y0)*k,alt=Math.sin(Math.PI*k)*170;sombra(mx,my,10+6*(1-Math.sin(Math.PI*k)));
    const f=P.OB[4];g.save();g.translate(Math.round(mx),Math.round(my-alt-f.h/2));g.scale(ax>b.x0?-1:1,k<.5?-1:1);g.drawImage(atlas,f.x,f.y,f.w,f.h,-f.w/2,-f.h/2,f.w,f.h);g.restore()}
  for(const x of explosoes){const e=x.t<.5?1+Math.floor(x.t*4):2;peca(g,'OB',6,x.x,x.y+6,e,false,x.t>2.4?Math.max(0,(3.2-x.t)/.8):1)}
  g.restore();g.imageSmoothingEnabled=false;
  for(const x of explosoes)if(x.t<.3&&x.x>x0&&x.x<x1&&x.y>y0&&x.y<y1){g.fillStyle='rgba(255,250,225,'+(.8*(1-x.t/.3))+')';g.fillRect(0,0,cv.width,cv.height)}}
function sombra(x,y,rx){g.fillStyle='rgba(0,0,0,.28)';g.beginPath();g.ellipse(x,y,rx,rx*.3,0,0,7);g.fill()}

// ================= HUD =================
const CLARO='#f5eedc',TINTA='#3a281c',ESC='#1a1410';
function barra(x,y,frac,cor,icone,meta){const E=HUD,b=P.UI[0],m=barraMiolo;pecaXY(g,'UI',0,x,y,E);
  const w=(m.x1-m.x0+1)*Math.max(0,Math.min(1,frac));g.fillStyle=cor;g.fillRect(x+m.x0*E,y+m.y0*E,Math.round(w*E),(m.y1-m.y0)*E);
  g.fillStyle='rgba(255,255,255,.28)';g.fillRect(x+m.x0*E,y+m.y0*E,Math.round(w*E),E);g.fillStyle='rgba(0,0,0,.25)';g.fillRect(x+m.x0*E,y+(m.y1-1)*E,Math.round(w*E),E);
  if(meta!==undefined){g.fillStyle='#ffe064';g.fillRect(x+(m.x0+(m.x1-m.x0)*meta)*E,y+(m.y0-1)*E,E,(m.y1-m.y0+2)*E)}
  const f=P.UI[icone],k=Math.min(14/f.w,14/f.h)*E;g.drawImage(atlas,f.x,f.y,f.w,f.h,Math.round(x+b.h*E/2-f.w*k/2),Math.round(y+b.h*E/2-f.h*k/2),Math.round(f.w*k),Math.round(f.h*k));return x+b.w*E}
function moedinha(x,y,E){const L=["0011100","0122210","1233321","1232321","1233321","0122210","0011100"],C={1:'#3c240a',2:'#e2a01e',3:'#ffd65a'};for(let r=0;r<7;r++)for(let c=0;c<7;c++)if(L[r][c]!=='0'){g.fillStyle=C[L[r][c]];g.fillRect(x+c*E,y+r*E,E,E)}}
function desenhaHUD(){const E=HUD,eu=civs[JOGADOR],W=cv.width,H=cv.height,bar=P.UI[0],slot=P.UI[1],placa=P.UI[3];botoes=[];
  // canto de cima: tropas e ouro
  nove(g,'UI2',2,4*E,4*E,bar.w+104,bar.h*2+13,10,10,E);const t=teto(eu);
  let xf=barra(10*E,9*E,eu.tropas/t,'#c4342c',5);texto(g,fmt(eu.tropas)+'/'+fmt(t),xf+5*E,(9+bar.h/2-3)*E,E,CLARO,ESC);
  const y2=(9+bar.h+3)*E;xf=barra(10*E,y2,Math.min(1,eu.ouro/Math.max(CFG.custoTropa,CFG.custoForte[Math.min(3,(regs[selecionada]||{nivel:1}).nivel)]||1)),'#deb030',4);
  const so=fmt(eu.ouro);texto(g,so,xf+5*E,y2+(bar.h/2-3)*E,E,'#ffde6e',ESC);texto(g,'+'+fmt(renda(eu))+'/S',xf+(5+so.length*6+4)*E,y2+(bar.h/2-3)*E,E,'#96e896',ESC);
  // relógio e mundo
  const sino=P.UI2[1],sx=Math.round(W/2-sino.w*E/2);pecaXY(g,'UI2',1,sx,0,E);const falta=Math.max(0,CFG.duracao-tempo),mm=Math.floor(falta/60),ss=Math.floor(falta%60);
  texto(g,String(mm).padStart(2,'0')+':'+String(ss).padStart(2,'0'),W/2,(sino.h-sino.h*.3-3)*E,E,TINTA,null,true);
  const frac=eu.regioes/regs.length,bx=Math.round(W/2-(bar.w/2+8)*E);xf=barra(bx,(sino.h+3)*E,frac/1,hex(eu.cor),7,CFG.metaMundo);texto(g,Math.round(frac*100)+'%',xf+4*E,(sino.h+3+bar.h/2-3)*E,E,CLARO,ESC);
  if(tempo<CFG.protecao)texto(g,'PROTEÇÃO '+Math.ceil(CFG.protecao-tempo)+'S',W/2,(sino.h+bar.h+8)*E,E,'#96e896',ESC,true);
  if(vel>1||pausa)texto(g,pausa?'PAUSA':'X'+vel,W/2,(sino.h+bar.h+(tempo<CFG.protecao?20:8))*E,E,'#ffd25a',ESC,true);
  // minimapa
  const mw=mini.width*E,mh=mini.height*E,qx=W-mw-(12+8)*E,qy=8*E;nove(g,'UI2',2,qx,qy,mini.width+12,mini.height+12,10,10,E);g.drawImage(mini,qx+6*E,qy+6*E,mw,mh);
  g.strokeStyle='#fff';g.lineWidth=1;g.strokeRect(qx+6*E+cam.x/M.w*mw+.5,qy+6*E+cam.y/M.h*mh+.5,cv.width/cam.z/M.w*mw-1,cv.height/cam.z/M.h*mh-1);
  botoes.push({x:qx+6*E,y:qy+6*E,w:mw,h:mh,f:()=>{cam.x=(rato.x-qx-6*E)/mw*M.w-cv.width/cam.z/2;cam.y=(rato.y-qy-6*E)/mh*M.h-cv.height/cam.z/2;prende()}});
  // ataques em andamento (faixas)
  const fx=P.UI2[3];let ya=(sino.h+60)*E;const meus=[...exercitos.filter(e=>e.civ===JOGADOR).map(e=>[regs[e.para],e.n,false]),...lutas.filter(l=>l.civ===JOGADOR).map(l=>[regs[l.para],l.n,true])].slice(0,6);
  for(const [r,n,lut] of meus){const nome=r.nome+' '+fmt(n),w=24+nome.length*6+12;nove(g,'UI2',3,4*E,ya,w,fx.h,12,3,E);const my=ya+fx.h*E/2;g.fillStyle=TINTA;g.fillRect(18*E,my-3*E,6*E,6*E);g.fillStyle=r.dono>=0?hex(civs[r.dono].cor):'#968c7d';g.fillRect(19*E,my-2*E,4*E,4*E);
    texto(g,nome,28*E,my-3*E,E,lut?'#96281e':TINTA,null);ya+=(fx.h+4)*E}
  // base de baixo: tamanho do ataque e compras
  const sel=regs[selecionada],iw=4*(placa.w+3)+10+4*(slot.w+4)-4,dw=iw+24,dh=slot.h+7+11+12,dx=Math.round(W/2-dw*E/2),dy=H-(dh+4)*E;nove(g,'UI2',0,dx,dy,dw,dh,14,10,E);
  let x=dx+12*E;const ys=dy+7*E;
  CFG.fracoes.forEach((f,i)=>{const yy=ys+(slot.h/2-placa.h/2)*E;pecaXY(g,'UI',3,x,yy,E);if(i===fracI){g.fillStyle='rgba(246,204,70,.85)';g.fillRect(x+3*E,yy+3*E,(placa.w-6)*E,(placa.h-6)*E)}
    texto(g,Math.round(f*100)+'%',x+(placa.w/2+1)*E,yy+(placa.h/2-3)*E,E,TINTA,null,true);botoes.push({x,y:yy,w:placa.w*E,h:placa.h*E,f:()=>fracI=i});x+=(placa.w+3)*E});
  texto(g,'ATAQUE (1-4)',dx+(12+(4*(placa.w+3)-3)/2)*E,ys+(slot.h+3)*E,E,'#d6be8c',ESC,true);x+=10*E;
  const compras=[['R',0,CFG.custoTropa,'T',acaoTropa,eu.ouro>=CFG.custoTropa],['FT',sel&&sel.dono===JOGADOR?Math.min(3,sel.nivel):2,sel&&sel.dono===JOGADOR&&sel.nivel<4?CFG.custoForte[sel.nivel]:0,'F',acaoForte,sel&&sel.dono===JOGADOR&&sel.nivel<4&&eu.ouro>=CFG.custoForte[sel.nivel]],
    ['OB',5,CFG.custoSilo,'S',acaoSilo,sel&&sel.dono===JOGADOR&&!sel.silo&&eu.ouro>=CFG.custoSilo],['OB',4,CFG.custoBomba,'B',acaoBomba,mirando||!podeBomba(JOGADOR,null)]];
  for(const [grp,i,preco,tecla,f,pode] of compras){pecaXY(g,'UI',pode?2:1,x,ys,E);const q=P[grp][i],k=Math.min((slot.w-10)/q.w,(slot.h-10)/q.h)*E;if(!pode)g.globalAlpha=.55;g.drawImage(atlas,q.x,q.y,q.w,q.h,Math.round(x+slot.w*E/2-q.w*k/2),Math.round(ys+slot.h*E/2-q.h*k/2),Math.round(q.w*k),Math.round(q.h*k));g.globalAlpha=1;
    const sp=preco?fmt(preco):'-',w=(9+sp.length*6)*E;moedinha(x+slot.w*E/2-w/2,ys+(slot.h+3)*E,E);texto(g,sp,x+slot.w*E/2-w/2+9*E,ys+(slot.h+3)*E,E,'#ffde6e',ESC);texto(g,tecla,x+4*E,ys+3*E,E,CLARO,ESC);
    botoes.push({x,y:ys,w:slot.w*E,h:slot.h*E,f});x+=(slot.w+4)*E}
  // avisos (meio, embaixo do relógio) e dica da região sob o mouse
  let yv=(sino.h+bar.h+34)*E;for(const a of avisos.slice(-4)){g.globalAlpha=Math.min(1,a.t);texto(g,a.s,W/2,yv,E,a.cor,ESC,true);g.globalAlpha=1;yv+=11*E}
  const r=regs[sobre];if(r&&rato.x>=0&&!rato.arrastou&&!botoes.some(b=>rato.x>=b.x&&rato.x<b.x+b.w&&rato.y>=b.y&&rato.y<b.y+b.h)){const dono=r.dono>=0?civs[r.dono].nome:'TRIBO LIVRE',l1=r.nome+' ('+dono+')',l2='FORTE '+r.nivel+'  DEFESA '+fmt(defesaDe(r)),m=podeAtacar(JOGADOR,r),l3=mirando?(podeBomba(JOGADOR,r)||'CLIQUE: LANÇAR A BOMBA'):r.dono===JOGADOR?(r.nivel<4?'F: EVOLUIR FORTE ('+fmt(CFG.custoForte[r.nivel])+')':'FORTE NO MÁXIMO'):m?m:'CLIQUE: ATACAR COM '+fmt(eu.tropas*CFG.fracoes[fracI]);
    const w=Math.max(l1.length,l2.length,l3.length)*6+10,tx=Math.min(W-(w+6)*E,rato.x+14),ty=Math.min(H-(dh+50)*E,rato.y+16);nove(g,'UI2',2,tx,ty,w,40,10,10,E);texto(g,l1,tx+6*E,ty+6*E,E,r.dono>=0?hex(civs[r.dono].cor.map(v=>Math.min(255,v*1.25+40))):CLARO,ESC);texto(g,l2,tx+6*E,ty+17*E,E,CLARO,ESC);texto(g,l3,tx+6*E,ty+28*E,E,r.dono===JOGADOR?'#96e896':m?'#ff9a7a':'#ffde6e',ESC)}
  if(fim){g.fillStyle='rgba(10,8,6,.6)';g.fillRect(0,0,W,H);texto(g,fim.venceu?'VITÓRIA!':'DERROTA',W/2,H/2-30*E,E*3,fim.venceu?'#ffde6e':'#ff6a5a',ESC,true);texto(g,fim.motivo,W/2,H/2+4*E,E,CLARO,ESC,true);texto(g,'CLIQUE PARA JOGAR DE NOVO',W/2,H/2+20*E,E,'#96e896',ESC,true)}}

// ================= laço =================
let antes=0;
function laco(agora){const dt=Math.min(.1,(agora-antes)/1000||0);antes=agora;
  for(let i=0;i<vel;i++)passo(dt);
  // rolar a câmera encostando o mouse na borda não: só arrastar. Região sob o mouse:
  sobre=rato.arrastou?-1:regiaoEm(rato.x,rato.y);
  desenhaMundo();desenhaHUD();requestAnimationFrame(laco)}
window.G={get regs(){return regs},get civs(){return civs},get exercitos(){return exercitos},get lutas(){return lutas},get bombas(){return bombas},get explosoes(){return explosoes},constroiSilo,lancaBomba,podeBomba,get tempo(){return tempo},get fim(){return fim},cam,CFG,passo,ataca,evoluiForte,compraTropa,novaPartida,teto,renda,defesaDe,podeAtacar,set vel(v){vel=v},set pausa(v){pausa=v}};
inicia().catch(e=>{console.error('[jogo]',e);g.fillStyle='#fff';g.font='16px monospace';g.fillText('Erro ao carregar: '+e,20,40)});
