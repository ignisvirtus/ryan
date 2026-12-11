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
  custoNavio:3000, custoCerco:4000, cercoVida:70, maxNavios:4, navioVida:100, navioAlcance:200, velNavio:62,
  navioDanoTropa:.08, navioDanoMin:160, navioDanoNavio:9,   // por segundo: fração do transporte inimigo (com mínimo) e dano em outro navio
  botBombaApos:900,       // bots só pensam em silo depois de tantos segundos
  velTerra:46, velMar:70, tempoLuta:4,
  fracoes:[.1,.25,.5,.75],
  // equilíbrio: império grande rende menos tropa por terra, capital e quem está quase caindo defendem melhor
  expTeto:.85, capitalDef:2, redutoAte:1, reduto:1.4, botCapital:0, botFraco:.2,
};
let JOGADOR=0;
// ================= povos: cada um com sua vantagem, seus barcos e seu especial (todos equivalentes à bomba) =================
const POVOS={
  R:{nome:'CIDADE',lema:'FORTES',transp:['NAV',2],guerra:['NAV',2],predio:['OB',5],icone:['OB',4],esp:'bomba',nomeEsp:'BOMBA',forteDef:1.15,forteCusto:.8},
  N:{nome:'NÓRDICOS',lema:'MAR',portoCusto:.5,transp:['NV',0],guerra:['NV',4],predio:['PV',0],icone:['PV',1],esp:'martelo',nomeEsp:'MARTELO DE THOR',velMar:1.45,danoNoMar:.5,saque:700,ataque:1.1},
  D:{nome:'DESERTO',lema:'VELOZ',transp:['NV',1],guerra:['NV',5],predio:['PV',4],icone:['PV',5],esp:'tornado',nomeEsp:'TEMPESTADE DE AREIA',velTerra:1.35,cresce:1.15,ataque:1.2},
  M:{nome:'MAGIA',lema:'OURO',transp:['NV',2],guerra:['NV',6],predio:['OB',7],icone:['OB',0],esp:'dragao',nomeEsp:'DRAGÃO',sobra:.95,ouro:1.2,ataque:1.15,longe:true},
  S:{nome:'SELVA',lema:'EMBOSCADA',transp:['PV2',4],guerra:['PV2',5],predio:['PV2',0],icone:['PV2',1],esp:'serpente',nomeEsp:'SERPENTE GIGANTE',emboscada:.15,cresce:1.08,ataque:1.05},
  T:{nome:'MONTANHA',lema:'ARQUEIROS',transp:['PV2',6],guerra:['PV2',7],predio:['PV2',3],icone:['AR',5],esp:'avalanche',nomeEsp:'AVALANCHE',ataque:1.2,cresce:1.08,forteDef:1.1,longe:'#f0e6c8'}};
const pv=civ=>POVOS[(civs[civ]||{}).tropa]||POVOS.R;
const custoF=(civ,n)=>Math.round((CFG.custoForte[n]||0)*(pv(civ).forteCusto||1)/50)*50;
// o povo vem do lugar onde a civilização nasce (floresta fica com os nórdicos até existir o povo da selva)
const POVO_DO_BIOMA={neve:'N',tundra:'N',floresta:'N',deserto:'D',estepe:'T',roxo:'M',grama:'R',selva:'S',rocha:'T'};
let escolha=true,escSob=-1,obs=false;   // obs: partida só de bots, pra medir equilíbrio
// construções: forte (defesa), cidade (tropas), fábrica (ouro) e porto (mar). Cada uma sobe de nível; tudo só com ouro
const OBRAS={cidade:{custo:[2000,3500,6000],teto:1100,peca:1,max:3},fab:{custo:[2500,4000,6500],ouro:6,peca:0,max:3},porto:{custo:[1500,3000,5000],peca:2,max:3}};
const nv=(r,k)=>k==='forte'?r.nivel:k==='silo'?(r.silo?1:0):(r.niv[k]||0);
const maxDe=k=>k==='forte'?4:k==='silo'?1:OBRAS[k].max;
const custoDe=(civ,r,k)=>k==='forte'?custoF(civ,r.nivel):k==='silo'?CFG.custoSilo:Math.round(OBRAS[k].custo[nv(r,k)]*(k==='porto'?(pv(civ).portoCusto||1):1)/50)*50;
function podeObra(civ,r,k){if(!r||r.dono!==civ)return'NÃO É SUA';if(nv(r,k)>=maxDe(k))return'NO MÁXIMO';if(k==='porto'&&!r.mar.length)return'SEM MAR';if(civs[civ].ouro<custoDe(civ,r,k))return'FALTA OURO: '+fmt(custoDe(civ,r,k));return null}
function constroi(civ,id,k){const r=regs[id];if(podeObra(civ,r,k))return false;if(k==='forte')return evoluiForte(civ,id);if(k==='silo')return constroiSilo(civ,id);civs[civ].ouro-=custoDe(civ,r,k);r.niv[k]=nv(r,k)+1;r.obras[k]=0;return true}
const conta=(c,k)=>{let n=0;for(const r of regs)if(r.dono===c.i)n+=nv(r,k);return n};
// ================= estado =================
const cv=document.getElementById('tela'),g=cv.getContext('2d');
let M=null,atlas=null,terreno=null,regId=null,faixa=null,camadaDono=null,gDono=null,mini=null,gMini=null;
let flechas=[],mercantes=[],vazios=[],rotasM=new Map(),slotX={};let regs=[],civs=[],exercitos=[],lutas=[],avisos=[],bombas=[],explosoes=[],mirando=false,navios=[],tiros=[],naufragios=[],selNavio=null,intro=false,flutua=[],guia={p:0,ini:0,forte:false,t:0};
let tempo=0,vel=1,pausa=false,fim=null,fracI=1,selecionada=-1,sobre=-1;
const cam={x:0,y:0,z:1};const rato={x:-1,y:-1,baixo:false,arrastou:false,ox:0,oy:0,cx:0,cy:0};
let HUD=2;                                    // escala do HUD
const hex=c=>'#'+c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
const fmt=n=>n>=1e6?(n/1e6).toFixed(n>=1e7?0:1)+'M':n>=1e4?(n/1e3).toFixed(n>=1e5?0:1)+'K':String(Math.floor(n));
const NEUTRO=[150,140,125];
const SILABAS=['VAL','DOR','MIR','TAN','KOR','ESH','ULA','BRAN','TEL','OSS','GAR','LUN','PED','RIO','SAL','VEN','ZAR','NOR','AMB','CAL','FEN','HAL','ITA','JOR'];
const nomeRegiao=i=>SILABAS[(i*7+3)%SILABAS.length]+SILABAS[(i*13+5)%SILABAS.length].toLowerCase().toUpperCase();

// capitais espalhadas e justas: cada civilização fica com uma fatia parecida de terras próximas (terra vizinha vale 1 passo, por mar 2,5)
const JUSTO={exp:0,vari:4,comp:4,povo:.3,perto:1,ilha:1,iter:20000,val:null,cmp:null};
function sorteiaCapitais(){const R=M.regioes,n=R.length,K=M.civs.length,D=[],np=Object.keys(POVOS).length;
  for(let s=0;s<n;s++){const d=new Array(n).fill(99);d[s]=0;let mud=true;while(mud){mud=false;for(let i=0;i<n;i++){if(d[i]>90)continue;for(const v of R[i].terra)if(d[i]+1<d[v]){d[v]=d[i]+1;mud=true}for(const v of R[i].mar)if(d[i]+2.5<d[v]){d[v]=d[i]+2.5;mud=true}}}D.push(d)}
  let sem=20261;const rnd=()=>(sem=(sem*1103515245+12345)&0x7fffffff)/0x7fffffff;
  const nota=S=>{const val=new Array(K).fill(0),pov={};let perto=99,ilha=0;
    for(let i=0;i<n;i++){let m=99,c=[];for(let k=0;k<K;k++){const d=D[S[k]][i];if(d<m-.01){m=d;c=[k]}else if(d<m+.01)c.push(k)}for(const k of c)val[k]+=Math.pow(1+m,-JUSTO.exp)/c.length}
    for(let a=0;a<K;a++){for(let b=a+1;b<K;b++)perto=Math.min(perto,D[S[a]][S[b]]);const r=R[S[a]],p=POVO_DO_BIOMA[r.bioma]||'R';pov[p]=(pov[p]||0)+1;if(r.terra.length<2)ilha++;if(r.area<30000)ilha++}
    const med=val.reduce((a,b)=>a+b,0)/K;let vr=0,des=0;for(const v of val)vr+=(v-med)*(v-med);for(const p in POVOS)des+=Math.abs((pov[p]||0)-K/np);JUSTO.val=val;
    const cmp=S.map(a=>{let c=0;for(const b of S)if(b!==a)c+=1/(D[a][b]*D[a][b]);return c}),mc=cmp.reduce((a,b)=>a+b,0)/K;let vc=0;for(const v of cmp)vc+=(v-mc)*(v-mc);JUSTO.cmp=cmp;
    return -vr*JUSTO.vari-vc*JUSTO.comp-des*JUSTO.povo+Math.min(perto,2)*JUSTO.perto-ilha*JUSTO.ilha};
  let S=[0];while(S.length<K){let b=-1,bd=-1;for(let i=0;i<n;i++){if(S.includes(i))continue;const d=Math.min(...S.map(s=>D[s][i]));if(d>bd){bd=d;b=i}}S.push(b)}
  let a=nota(S);for(let it=0;it<JUSTO.iter;it++){const k=Math.floor(rnd()*K),v=Math.floor(rnd()*n);if(S.includes(v))continue;const ant=S[k];S[k]=v;const b=nota(S);if(b>a)a=b;else S[k]=ant}
  for(const r of R){r.capital=false;r.dono=-1}S.forEach((id,k)=>{R[id].capital=true;R[id].dono=k});nota(S)}

function refazCapitais(){sorteiaCapitais();for(const r of M.regioes)if(r.capital&&r.dono>=0){M.civs[r.dono].tropa=POVO_DO_BIOMA[r.bioma]||'R';M.civs[r.dono].nome=nomeRegiao(r.id)}}

// ================= carga =================
const carregaImg=u=>new Promise((ok,er)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=er;i.src=u});
async function inicia(){
  const [j,im1,im2,im3]=await Promise.all([fetch('dados/mundo.json?v=6').then(r=>r.json()),carregaImg('dados/mundo.png?v=6'),carregaImg('dados/regioes.png?v=6'),carregaImg('dados/atlas.png?v=6')]);
  M=j;terreno=im1;atlas=im3;
  // mapa de regiões -> vetores (id por ponto e distância à borda)
  const c=document.createElement('canvas');c.width=M.w;c.height=M.h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im2,0,0);
  const d=x.getImageData(0,0,M.w,M.h).data;regId=new Uint16Array(M.w*M.h);faixa=new Uint8Array(M.w*M.h);
  for(let i=0,p=0;i<regId.length;i++,p+=4){regId[i]=d[p]|(d[p+1]<<8);faixa[i]=d[p+2]}
  camadaDono=document.createElement('canvas');camadaDono.width=M.w;camadaDono.height=M.h;gDono=camadaDono.getContext('2d');
  mini=document.createElement('canvas');mini.width=132;mini.height=88;gMini=mini.getContext('2d');
  refazCapitais();
  preparaPecas();montaGrade();ajusta();novaPartida();
  addEventListener('resize',ajusta);ligaControles();requestAnimationFrame(laco)}
function novaPartida(direto){escolha=!direto;if(escolha&&M){cam.z=Math.max(cv.width/M.w,cv.height/M.h);cam.x=M.w/2-cv.width/cam.z/2;cam.y=M.h/2-cv.height/cam.z/2;prende()}
  civs=M.civs.map((c,i)=>({i,nome:c.nome,cor:c.cor,tropa:c.tropa,tropas:1200,ouro:300,cat:0,ari:0,vivo:true,recarga:0,bot:i!==JOGADOR,pensa:2+Math.random()*3,regioes:0}));
  regs=M.regioes.map(r=>({...r,dono:r.capital?r.dono:-1})).map(r=>({...r,nivel:r.capital?3:(r.area>90000?2:1),guarda:0,silo:false,nome:nomeRegiao(r.id),luta:false,obras:r.capital&&r.dono>=0&&r.mar.length?{porto:9}:{},niv:r.capital&&r.dono>=0&&r.mar.length?{porto:1}:{}}));
  for(const r of regs){if(r.dono<0)r.guarda=CFG.guardaNeutra[r.nivel]}
  mercantes=[];vazios=[];flechas=[];exercitos=[];lutas=[];avisos=[];bombas=[];explosoes=[];mirando=false;navios=[];tiros=[];naufragios=[];selNavio=null;pondo=null;tempo=0;fim=null;selecionada=-1;intro=false;flutua=[];contaRegioes();guia={p:0,ini:civs[JOGADOR].regioes,forte:false,t:0};
  for(const c of civs){c.vivo=c.regioes>0;c.tropas=teto(c)*.5}
  pintaTudo();const cap=regs.find(r=>r.dono===JOGADOR&&r.capital)||regs.find(r=>r.dono===JOGADOR);if(cap&&!escolha){cam.z=1;cam.x=cap.x-cv.width/2;cam.y=cap.y-cv.height/2;prende()}
}
function contaRegioes(){for(const c of civs)c.regioes=0;for(const r of regs)if(r.dono>=0)civs[r.dono].regioes++}
const teto=c=>{let t=0,n=0;for(const r of regs)if(r.dono===c.i){n++;t+=CFG.tropasPorRegiao+CFG.tropasPorNivel*r.nivel+OBRAS.cidade.teto*nv(r,'cidade')}return(CFG.tropasBase+t*Math.pow(Math.max(1,n),CFG.expTeto-1))*(pv(c.i).teto||1)};
const renda=c=>{let o=0;for(const r of regs)if(r.dono===c.i)o+=CFG.ouroPorRegiao+CFG.ouroPorNivel*r.nivel+OBRAS.fab.ouro*nv(r,'fab');return o*(pv(c.i).ouro||1)};

// ================= peças do atlas =================
const P={};let fortes={},casas={},casas2={},galeras={},barraMiolo=null;
function preparaPecas(){
  for(const k in M.atlas)P[k]=M.atlas[k].map(r=>({x:r[0],y:r[1],w:r[2],h:r[3]}));
  // fortes tingidos com a cor de cada dono (as bandeiras vermelhas viram a cor da civilização)
  const tinge=(cor,grupo)=>P[grupo||'FT'].map(f=>{const c=document.createElement('canvas');c.width=f.w;c.height=f.h;const x=c.getContext('2d');x.drawImage(atlas,f.x,f.y,f.w,f.h,0,0,f.w,f.h);
    const im=x.getImageData(0,0,f.w,f.h),d=im.data;for(let p=0;p<d.length;p+=4)if(d[p+3]&&d[p]>150&&d[p+1]<95&&d[p+2]<95){const k=d[p]/210;d[p]=Math.min(255,cor[0]*k);d[p+1]=Math.min(255,cor[1]*k);d[p+2]=Math.min(255,cor[2]*k)}
    x.putImageData(im,0,0);return c});
  casas[-1]=tinge(NEUTRO,'OC');casas2[-1]=tinge(NEUTRO,'AR');M.civs.forEach((c,i)=>{casas[i]=tinge(c.cor,'OC');casas2[i]=tinge(c.cor,'AR')});
  fortes[-1]=tinge(NEUTRO);M.civs.forEach((c,i)=>{fortes[i]=tinge(c.cor);const q=(POVOS[c.tropa]||POVOS.R).guerra;galeras[i]=tinge(c.cor,q[0])[q[1]]});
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
// máscara de cada região (feita na primeira vez) para lavar a terra com uma cor de leve
const mascaras={};let rascunho=null;
function lava(r,cor,alfa){const [x0,y0,x1,y1]=r.caixa,w=x1-x0,h=y1-y0;let m=mascaras[r.id];
  if(!m){m=mascaras[r.id]=document.createElement('canvas');m.width=w;m.height=h;const x=m.getContext('2d'),im=x.createImageData(w,h),d=im.data;for(let y=0;y<h;y++){let q=(y+y0)*M.w+x0;for(let px=0;px<w;px++,q++)if(regId[q]===r.id)d[(y*w+px)*4+3]=255}x.putImageData(im,0,0)}
  if(!rascunho)rascunho=document.createElement('canvas');if(rascunho.width<w||rascunho.height<h){rascunho.width=Math.max(rascunho.width,w);rascunho.height=Math.max(rascunho.height,h)}
  const x=rascunho.getContext('2d');x.globalCompositeOperation='source-over';x.clearRect(0,0,w,h);x.fillStyle=cor;x.fillRect(0,0,w,h);x.globalCompositeOperation='destination-in';x.drawImage(m,0,0);
  g.globalAlpha=alfa;g.drawImage(rascunho,0,0,w,h,x0,y0,w,h);g.globalAlpha=1}
function pintaTudo(){gDono.clearRect(0,0,M.w,M.h);for(const r of regs)pintaRegiao(r);pintaMini()}
function pintaMini(){const im=gMini.createImageData(mini.width,mini.height),d=im.data,kx=M.w/mini.width,ky=M.h/mini.height;
  for(let y=0;y<mini.height;y++)for(let x=0;x<mini.width;x++){const id=regId[Math.floor((y+.5)*ky)*M.w+Math.floor((x+.5)*kx)],p=(y*mini.width+x)*4;let c=[28,98,112];
    if(id!==65535){const r=regs[id];c=r.dono>=0?civs[r.dono].cor:[176,166,150]}d[p]=c[0];d[p+1]=c[1];d[p+2]=c[2];d[p+3]=255}
  gMini.putImageData(im,0,0)}

// ================= grade de caminhos (soldado anda na terra, barco na água) =================
const CEL=8;let GW=0,GH=0,gTipo=null,gReg=null,gG=null,gDe=null,gFech=null;   // gTipo: 0 mar aberto, 1 mar junto à costa, 2 beira da terra, 3 terra firme
function montaGrade(){GW=Math.ceil(M.w/CEL);GH=Math.ceil(M.h/CEL);const N=GW*GH,terra=new Uint8Array(N);gReg=new Uint16Array(N);gTipo=new Uint8Array(N);gG=new Float32Array(N);gDe=new Int32Array(N);gFech=new Uint8Array(N);
  for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){const id=regId[Math.min(M.h-1,y*CEL+4)*M.w+Math.min(M.w-1,x*CEL+4)];gReg[y*GW+x]=id;terra[y*GW+x]=id!==65535?1:0}
  for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){const i=y*GW+x;let igual=true;for(let dy=-1;dy<=1&&igual;dy++)for(let dx=-1;dx<=1;dx++){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=GW||ny>=GH)continue;if(terra[ny*GW+nx]!==terra[i]){igual=false;break}}
    gTipo[i]=terra[i]?(igual?3:2):(igual?0:1)}}
const tipoEm=(x,y)=>gTipo[Math.max(0,Math.min(GH-1,Math.floor(y/CEL)))*GW+Math.max(0,Math.min(GW-1,Math.floor(x/CEL)))];
// modo: 'terra' (só chão), 'mar' (exército que embarca: chão das duas regiões + água), 'navio' (só água)
function caminho(ax,ay,bx,by,modo,ra,rb){
  const custo=i=>{const tp=gTipo[i];if(modo==='navio')return tp>=2?-1:tp===1?2.5:1;if(tp<2)return modo==='terra'?-1:(tp===1?1.3:1);
    const meu=gReg[i]===ra||gReg[i]===rb;if(modo==='terra')return(tp===3?1:2.6)*(meu?1:1.7);return meu?(tp===3?1.2:2.2):9};
  const perto=(x,y)=>{const cx=Math.max(0,Math.min(GW-1,Math.floor(x/CEL))),cy=Math.max(0,Math.min(GH-1,Math.floor(y/CEL)));
    for(let r=0;r<45;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>=GW||ny>=GH)continue;if(custo(ny*GW+nx)>0)return ny*GW+nx}return -1};
  const s=perto(ax,ay),e=perto(bx,by);if(s<0||e<0)return null;gG.fill(Infinity);gDe.fill(-1);gFech.fill(0);
  const hi=[],hf=[],ex=e%GW,ey=(e/GW)|0,h=i=>{const dx=Math.abs(i%GW-ex),dy=Math.abs(((i/GW)|0)-ey);return Math.max(dx,dy)+.414*Math.min(dx,dy)};
  const poe=(i,f)=>{let k=hi.length;hi.push(i);hf.push(f);while(k>0){const pai=(k-1)>>1;if(hf[pai]<=f)break;hi[k]=hi[pai];hf[k]=hf[pai];k=pai}hi[k]=i;hf[k]=f};
  const tira=()=>{const topo=hi[0],li=hi.pop(),lf=hf.pop(),n=hi.length;if(n){let k=0;for(;;){let c=2*k+1;if(c>=n)break;if(c+1<n&&hf[c+1]<hf[c])c++;if(hf[c]>=lf)break;hi[k]=hi[c];hf[k]=hf[c];k=c}hi[k]=li;hf[k]=lf}return topo};
  gG[s]=0;poe(s,h(s));let achou=false;
  while(hi.length){const i=tira();if(gFech[i])continue;gFech[i]=1;if(i===e){achou=true;break}const x=i%GW,y=(i/GW)|0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=GW||ny>=GH)continue;const j=ny*GW+nx;if(gFech[j])continue;const c=custo(j);if(c<0)continue;
      if(dx&&dy&&(custo(y*GW+nx)<0||custo(ny*GW+x)<0))continue;const ng=gG[i]+c*(dx&&dy?1.414:1);if(ng<gG[j]){gG[j]=ng;gDe[j]=i;poe(j,ng+h(j))}}}
  if(!achou)return null;let pts=[];for(let i=e;i>=0;i=gDe[i])pts.push([(i%GW)*CEL+4,((i/GW)|0)*CEL+4]);pts.reverse();
  if(Math.hypot(pts[0][0]-ax,pts[0][1]-ay)<CEL*2)pts[0]=[ax,ay];else pts.unshift([ax,ay]);const u=pts.length-1;if(Math.hypot(pts[u][0]-bx,pts[u][1]-by)<CEL*2)pts[u]=[bx,by];
  for(let v=0;v<2;v++){const q=[pts[0]];for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1];q.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75])}q.push(pts[pts.length-1]);pts=q}
  return pts}
function poeRota(o,pts){o.cam=pts;o.acc=[0];for(let i=1;i<pts.length;i++)o.acc.push(o.acc[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));o.tot=o.acc[o.acc.length-1];o.d=0}
function posEm(o,d){const a=o.acc,p=o.cam;if(d<=0)return p[0];if(d>=o.tot)return p[p.length-1];let lo=0,hi=a.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(a[m]<=d)lo=m;else hi=m}const k=(d-a[lo])/Math.max(.001,a[hi]-a[lo]);return[p[lo][0]+(p[hi][0]-p[lo][0])*k,p[lo][1]+(p[hi][1]-p[lo][1])*k]}

// ================= regras =================
function aviso(s,cor){avisos.push({s,cor:cor||'#f5eedc',t:5})}
const alcanca=(civ,alvo,semPorto)=>{let melhor=null;for(const v of [...alvo.terra,...alvo.mar]){const r=regs[v];if(r.dono!==civ)continue;if(!semPorto&&r.obras.porto==null&&!alvo.terra.includes(v))continue;const d=Math.hypot(r.x-alvo.x,r.y-alvo.y);if(!melhor||d<melhor.d)melhor={r,d,mar:!alvo.terra.includes(v)}}return melhor};
function podeAtacar(civ,alvo){
  if(alvo.dono===civ)return'É SUA';if(!alcanca(civ,alvo))return alcanca(civ,alvo,true)?'FALTA PORTO':'LONGE DEMAIS';
  if(alvo.dono>=0&&tempo<CFG.protecao)return'PROTEGIDA';return null}
function ataca(civ,alvoId,frac){const c=civs[civ],alvo=regs[alvoId];if(!c.vivo||fim||podeAtacar(civ,alvo))return false;
  const n=Math.floor(c.tropas*frac);if(n<50)return false;const de=alcanca(civ,alvo);c.tropas-=n;
  const ox=de.r.x,oy=de.r.y+30,pts=(de.mar?null:caminho(ox,oy,alvo.x,alvo.y+30,'terra',de.r.id,alvoId))||caminho(ox,oy,alvo.x,alvo.y+30,'mar',de.r.id,alvoId)||[[ox,oy],[alvo.x,alvo.y+30]];
  let rota=pts;if(de.mar&&de.r.obras.porto!=null){const c=lugarObra(de.r,'porto'),a=caminho(ox,oy,c[0],c[1]-8,'terra',de.r.id,de.r.id),b=a&&caminho(c[0],c[1]-8,alvo.x,alvo.y+30,'mar',de.r.id,alvoId);if(a&&b)rota=a.concat(b.slice(1))}
  const e={civ,de:de.r.id,para:alvoId,n:Math.floor(n*(pv(civ).ataque||1)),x:ox,y:oy,mar:false,vx:alvo.x-ox,t:0,espera:0,fase:null,seg:null};poeRota(e,rota);trechosDe(e);exercitos.push(e);if(alvo.dono===JOGADOR&&civ!==JOGADOR)aviso(c.nome+' ATACA VOCÊ!','#ff6a5a');return true}
// trechos de água da rota: o exército embarca no começo de cada um e desembarca no fim
function trechosDe(e){e.trechos=[];let a=-1;for(let d=0;d<=e.tot;d+=4){const p=posEm(e,d),agua=tipoEm(p[0],p[1])<2;if(agua&&a<0)a=d;else if(!agua&&a>=0){if(d-a>=16)e.trechos.push({a,b:d,emb:false,des:false});a=-1}}}
const seco=(e,d,s)=>{let p=posEm(e,d);for(let k=0;k<14&&tipoEm(p[0],p[1])<2;k++)p=posEm(e,d+=s);return p};
const filaDe=e=>e.n>4000?5:e.n>1200?3:2;
// ---- porto e fábrica: cada porto manda navios mercantes para outro porto; a carga vale mais com fábrica na mesma terra ----
const ancora=r=>r.anc!==undefined?r.anc:(r.anc=ancoradouro(r)||null);
function rotaMerc(a,b){const k=a.id+'-'+b.id;if(rotasM.has(k))return rotasM.get(k);const pa=ancora(a),pb=ancora(b);let o=null;if(pa&&pb){const pts=caminho(pa[0],pa[1],pb[0],pb[1],'navio');if(pts){o={};poeRota(o,pts)}}rotasM.set(k,o);return o}
function passoMercantes(dt){
  for(const r of regs){if(r.dono<0||r.obras.porto==null)continue;r.merc=(r.merc==null?8+(r.id*7)%20:r.merc)-dt*nv(r,'porto');if(r.merc>0)continue;r.merc=50;
    const c=regs.filter(q=>q.id!==r.id&&q.dono>=0&&q.obras.porto!=null&&Math.hypot(q.x-r.x,q.y-r.y)<1500).sort((p,q)=>Math.hypot(p.x-r.x,p.y-r.y)-Math.hypot(q.x-r.x,q.y-r.y)).slice(0,3);if(!c.length)continue;
    const d=c[Math.floor(Math.random()*c.length)],o=rotaMerc(r,d);if(!o||o.tot<80)continue;
    mercantes.push({civ:r.dono,para:d.id,cam:o.cam,acc:o.acc,tot:o.tot,d:0,x:o.cam[0][0],y:o.cam[0][1],vx:1,vida:35,ouro:Math.round((70+o.tot*.16)*(1+nv(r,'fab')*.5)/10)*10})}
  for(const m of mercantes){m.d+=CFG.velNavio*.6*dt;const p=posEm(m,m.d);if(Math.abs(p[0]-m.x)>.01)m.vx=p[0]-m.x;m.x=p[0];m.y=p[1];
    if(m.vida<=0){m.fim=true;afunda(m.x,m.y)}
    else if(m.d>=m.tot){m.fim=true;const d=regs[m.para];if(civs[m.civ].vivo){civs[m.civ].ouro+=m.ouro;if(m.civ===JOGADOR)flutua.push({x:m.x,y:m.y-30,s:'+'+m.ouro,cor:'#ffde6e',t:0,moeda:true})}
      if(d.dono>=0&&d.dono!==m.civ){civs[d.dono].ouro+=m.ouro*.4;if(d.dono===JOGADOR)flutua.push({x:m.x,y:m.y-30,s:'+'+Math.round(m.ouro*.4),cor:'#ffde6e',t:0,moeda:true})}}}
  mercantes=mercantes.filter(m=>!m.fim&&civs[m.civ].vivo);
  for(const r of regs){if(r.dono!==JOGADOR||r.obras.fab==null||r.obras.fab<1.5)continue;if((r.moe=(r.moe||0)+dt)>=6){r.moe=0;const p=lugarObra(r,'fab');flutua.push({x:p[0],y:p[1]-50,s:'+'+OBRAS.fab.ouro*nv(r,'fab')*6,cor:'#ffde6e',t:2,moeda:true})}}
  for(const v of vazios)v.t+=dt;vazios=vazios.filter(v=>v.t<2.6)}
// ---- navios de guerra: ficam no mar, atiram em transportes e navios inimigos no alcance; o dono manda mover ----
function ancoradouro(r){const cx=Math.floor(r.x/CEL),cy=Math.floor(r.y/CEL);for(let rr=1;rr<34;rr++)for(let dy=-rr;dy<=rr;dy++)for(let dx=-rr;dx<=rr;dx++){if(Math.max(Math.abs(dx),Math.abs(dy))!==rr)continue;const nx=cx+dx,ny=cy+dy;if(nx<4||ny<4||nx>=GW-4||ny>=GH-4||gTipo[ny*GW+nx]!==0||gTipo[ny*GW+nx-3]>1||gTipo[ny*GW+nx+3]>1||gTipo[(ny-3)*GW+nx]>1||gTipo[(ny+2)*GW+nx]>1)continue;
    const x=nx*CEL+4,y=ny*CEL+4;if(!navios.some(n=>Math.hypot(n.x-x,n.y-y)<44))return[x,y]}return null}
const portoDe=(civ,r)=>r&&r.dono===civ&&r.obras.porto!=null&&ancoradouro(r)?r:regs.find(q=>q.dono===civ&&q.obras.porto!=null&&ancoradouro(q));
function podeNavio(civ,r){const c=civs[civ];r=portoDe(civ,r);if(!r)return'FALTA PORTO';if(navios.filter(n=>n.civ===civ).length>=Math.min(6,conta(c,'porto')))return'AUMENTE UM PORTO';if(c.ouro<CFG.custoNavio)return'FALTA OURO: '+fmt(CFG.custoNavio);return null}
function compraNavio(civ,id){let r=regs[id];if(podeNavio(civ,r))return null;r=portoDe(civ,r);const p=ancoradouro(r);civs[civ].ouro-=CFG.custoNavio;const n={civ,x:p[0],y:p[1],vida:CFG.navioVida,vx:1,tiro:0,cam:null};navios.push(n);return n}
function moveNavio(n,x,y){const pts=caminho(n.x,n.y,x,y,'navio');if(!pts)return false;poeRota(n,pts);return true}
function afunda(x,y){naufragios.push({x,y,t:0})}
function passoNavios(dt){const guerra=tempo>=CFG.protecao;
  for(const n of navios){if(n.cam){n.d+=CFG.velNavio*dt;const p=posEm(n,n.d);if(Math.abs(p[0]-n.x)>.01)n.vx=p[0]-n.x;n.x=p[0];n.y=p[1];if(n.d>=n.tot)n.cam=null}
    if(!guerra)continue;let alvo=null,dm=CFG.navioAlcance,ehNavio=false;
    for(const e of exercitos)if(e.civ!==n.civ&&e.mar&&!e.fim){const d=Math.hypot(e.x-n.x,e.y-n.y);if(d<dm){dm=d;alvo=e}}
    if(!alvo)for(const o of navios)if(o.civ!==n.civ&&o.vida>0){const d=Math.hypot(o.x-n.x,o.y-n.y);if(d<dm){dm=d;alvo=o;ehNavio=true}}
    if(!alvo)for(const o of mercantes)if(o.civ!==n.civ&&o.vida>0){const d=Math.hypot(o.x-n.x,o.y-n.y);if(d<dm*.7){dm=d;alvo=o;ehNavio=true}}
    if(!alvo)continue;if(!n.cam)n.vx=alvo.x-n.x;if((n.tiro-=dt)<=0){n.tiro=.55;tiros.push({x0:n.x,y0:n.y-18,x1:alvo.x,y1:alvo.y-12,t:0})}
    if(ehNavio)alvo.vida-=CFG.navioDanoNavio*dt;else{alvo.n-=Math.max(CFG.navioDanoMin,alvo.n*CFG.navioDanoTropa)*dt*(pv(alvo.civ).danoNoMar||1);
      if(alvo.n<60){alvo.fim=true;afunda(alvo.x,alvo.y+12);if(alvo.civ===JOGADOR)aviso('SEU TRANSPORTE FOI AFUNDADO!','#ff9a7a');else if(n.civ===JOGADOR)aviso('TRANSPORTE DE '+civs[alvo.civ].nome+' AFUNDADO','#b4f09a')}}}
  for(const n of navios)if(n.vida<=0){afunda(n.x,n.y);if(n.civ===JOGADOR)aviso('PERDEMOS UM NAVIO DE GUERRA','#ff9a7a');if(selNavio===n)selNavio=null}
  navios=navios.filter(n=>n.vida>0&&civs[n.civ].vivo);for(const x of tiros)x.t+=dt*(x.pedra?.4:1);tiros=tiros.filter(x=>x.t<.4);for(const x of flechas)x.t+=dt;flechas=flechas.filter(x=>x.t<.9);for(const x of naufragios)x.t+=dt;naufragios=naufragios.filter(x=>x.t<2.5)}
const defV=r=>defesaDe(r);
const cercada=r=>navios.some(n=>n.sitia===r.id&&n.civ!==r.dono);
function defesaDe(r){return r.dono<0?r.guarda:(CFG.bonusForte[r.nivel]*(pv(r.dono).forteDef||1)*(r.capital?CFG.capitalDef:1)+civs[r.dono].tropas*CFG.parteDefesa)*(civs[r.dono].regioes<=CFG.redutoAte?CFG.reduto:1)}
function chega(e){const alvo=regs[e.para];
  if(alvo.dono===e.civ){civs[e.civ].tropas+=e.n;return}                 // já era nossa quando chegou: reforço volta pra reserva
  const perde=alvo.dono>=0?(pv(alvo.dono).emboscada||0):0;if(perde){const m=Math.floor(e.n*perde);e.n-=m;flutua.push({x:alvo.x,y:alvo.y-58,s:'-'+fmt(m),cor:'#ff9a7a',t:0});flechas.push({x:alvo.x,y:alvo.y,t:0})}
  lutas.push({civ:e.civ,para:e.para,n:e.n,def:defesaDe(alvo),dono:alvo.dono,t:0});alvo.luta=true}
function resolve(l){const alvo=regs[l.para],at=civs[l.civ];alvo.luta=lutas.some(o=>o!==l&&o.para===l.para);
  if(alvo.dono===l.civ){at.tropas+=l.n;return}
  const def=alvo.dono===l.dono?l.def:defesaDe(alvo),venceu=l.n>def,placar=fmt(l.n)+' CONTRA '+fmt(def),diz=(s,cor)=>flutua.push({x:alvo.x,y:alvo.y-40,s,cor,t:0});
  if(alvo.dono>=0){const d=civs[alvo.dono],parte=d.tropas*CFG.parteDefesa;d.tropas=Math.max(0,d.tropas-parte*Math.min(1,l.n/Math.max(1,def)))}
  if(!venceu){if(alvo.dono<0)alvo.guarda=Math.max(60,alvo.guarda-l.n*.6);if(l.civ===JOGADOR){aviso('PERDEU: '+fmt(l.n)+' X '+fmt(def),'#ff9a7a');diz('PERDEU','#ff9a7a')}else if(alvo.dono===JOGADOR){aviso('DEFENDEU!','#b4f09a');diz('DEFENDEU!','#b4f09a')}return}
  const antigo=alvo.dono;alvo.dono=l.civ;alvo.nivel=Math.max(1,alvo.nivel-(antigo>=0?1:0));if(antigo>=0)for(const k in alvo.obras)if(--alvo.niv[k]<=0){delete alvo.obras[k];delete alvo.niv[k]}alvo.guarda=0;at.tropas+=Math.max(0,l.n-def)*(pv(l.civ).sobra||.85);at.ouro+=pv(l.civ).saque||0;
  contaRegioes();pintaRegiao(alvo);pintaMini();
  if(l.civ===JOGADOR){diz('VENCEU!','#b4f09a')}else if(antigo===JOGADOR){aviso(at.nome+' TOMOU '+alvo.nome,'#ff9a7a');diz('PERDEU A TERRA','#ff6a5a')}
  caiu(antigo);
  if(civs[l.civ].regioes/regs.length>=CFG.metaMundo)acaba(l.civ===JOGADOR,civs[l.civ].nome+' DOMINOU O MUNDO')}
// ---- guia: um objetivo de cada vez, até o jogador pegar o jeito ----
const GUIA=['CLIQUE NUMA PLACA VERDE','CONQUISTE MAIS TERRAS','FAÇA UMA FÁBRICA'];
function seta(x,by){x=Math.round(x);by=Math.round(by);g.fillStyle='#1a1410';for(let i=0;i<11;i++)g.fillRect(x-12+i,by-12+i,24-2*i,2);g.fillRect(x-5,by-30,10,18);g.fillStyle='#7af06a';for(let i=0;i<9;i++)g.fillRect(x-9+i,by-11+i,18-2*i,1);g.fillRect(x-3,by-28,6,17)}
function passoGuia(dt){const eu=civs[JOGADOR],q=guia;if(q.p===0&&(eu.regioes>q.ini||exercitos.some(e=>e.civ===JOGADOR)))q.p=1;else if(q.p===1&&eu.regioes>=q.ini+2)q.p=2;else if(q.p===2&&q.forte)q.p=3}
function caiu(i){if(i>=0&&civs[i].vivo&&civs[i].regioes===0){civs[i].vivo=false;aviso(civs[i].nome+' FOI ELIMINADA',i===JOGADOR?'#ff6a5a':'#f5eedc');if(i===JOGADOR&&!obs)acaba(false,'SEU IMPÉRIO CAIU')}}
function acaba(venceu,motivo){if(!fim)fim={venceu,motivo}}
// ---- silo e bomba: bomba comum (não é magia). Todo mundo é avisado e vê a contagem. ----
function constroiSilo(civ,id){const r=regs[id],c=civs[civ];if(!r||r.dono!==civ||r.silo||c.ouro<CFG.custoSilo)return false;c.ouro-=CFG.custoSilo;r.silo=true;return true}
function podeBomba(civ,alvo){const c=civs[civ];if(!regs.some(r=>r.dono===civ&&r.silo))return'CONSTRUA PRIMEIRO (S)';if(tempo<CFG.protecao)return'PROTEÇÃO ATIVA';if(c.recarga>0)return'RECARREGANDO '+Math.ceil(c.recarga)+'S';
  if(c.ouro<CFG.custoBomba)return'FALTA OURO: '+fmt(CFG.custoBomba);if(alvo&&alvo.dono===civ)return'É SUA';if(alvo&&bombas.some(b=>b.para===alvo.id))return'JÁ TEM BOMBA A CAMINHO';return null}
function lancaBomba(civ,alvoId){const c=civs[civ],alvo=regs[alvoId];if(!c.vivo||fim||!alvo||podeBomba(civ,alvo))return false;
  let de=null,dm=1e9;for(const r of regs)if(r.dono===civ&&r.silo){const d=Math.hypot(r.x-alvo.x,r.y-alvo.y);if(d<dm){dm=d;de=r}}
  c.ouro-=CFG.custoBomba;c.recarga=CFG.recargaBomba;bombas.push({civ,tipo:pv(civ).esp,para:alvoId,x0:de.x+40,y0:de.y+6,t:0});
  aviso(c.nome+': '+pv(civ).nomeEsp+(alvo.dono===JOGADOR?' EM VOCÊ!':' EM '+alvo.nome),alvo.dono===JOGADOR?'#ff6a5a':'#ffb030');return true}
function explode(b){const alvo=regs[b.para],antigo=alvo.dono;explosoes.push({x:alvo.x,y:alvo.y+20,t:0,tipo:b.tipo});
  for(const e of exercitos)if(Math.hypot(e.x-alvo.x,e.y-alvo.y)<70)e.n=Math.floor(e.n*.3);
  for(const l of lutas)if(l.para===b.para)l.n=Math.floor(l.n*.3);
  alvo.nivel=Math.max(1,alvo.nivel-1);alvo.silo=false;alvo.obras={};alvo.niv={};alvo.guarda=0;if(antigo<0||antigo===b.civ)return;
  civs[antigo].tropas*=1-CFG.danoBomba;alvo.dono=-1;contaRegioes();pintaRegiao(alvo);pintaMini();
  if(antigo===JOGADOR)aviso(alvo.nome+' FOI ARRASADA!','#ff6a5a');caiu(antigo)}
function evoluiForte(civ,id){const r=regs[id],c=civs[civ];if(!r||r.dono!==civ||r.nivel>=4)return false;const custo=custoF(civ,r.nivel);if(c.ouro<custo)return false;c.ouro-=custo;r.nivel++;r.obra=0;return true}
function compraTropa(civ){const c=civs[civ];if(c.ouro<CFG.custoTropa)return false;c.ouro-=CFG.custoTropa;c.tropas=Math.min(teto(c)*1.25,c.tropas+CFG.loteTropa);return true}
// ---- bots: juntam tropa, pegam o vizinho mais fraco, evoluem forte quando sobra ouro ----
function pensaBot(c){const meus=regs.filter(r=>r.dono===c.i),t=teto(c);
  if(c.ouro>CFG.custoTropa*3&&c.tropas<t*.5)compraTropa(c.i);
  const forte=meus.filter(r=>r.nivel<4&&c.ouro>=custoF(c.i,r.nivel)*1.2).sort((a,b)=>(b.capital-a.capital)||a.nivel-b.nivel)[0];if(forte&&Math.random()<.5)evoluiForte(c.i,forte.id);
  {const cais=meus.filter(r=>!nv(r,'porto')&&r.mar.some(v=>regs[v].dono!==c.i&&!alcanca(c.i,regs[v]))).sort((a,b)=>b.mar.length-a.mar.length)[0],semTerra=!meus.some(r=>r.terra.some(v=>regs[v].dono!==c.i));
    if(cais&&c.ouro>=custoDe(c.i,cais,'porto')&&(semTerra||Math.random()<.3))constroi(c.i,cais.id,'porto');
    else if(meus.length&&Math.random()<.5){const r=meus[Math.floor(Math.random()*meus.length)],k=Math.random()<.55?'fab':'cidade';if(nv(r,k)<3&&c.ouro>=custoDe(c.i,r,k)*1.3)constroi(c.i,r.id,k)}}
  if(tempo>240&&c.ouro>=CFG.custoNavio*2.2&&Math.random()<.25&&navios.filter(n=>n.civ===c.i).length<2){const r=meus[Math.floor(Math.random()*meus.length)];if(r)compraNavio(c.i,r.id)}
  if(tempo>CFG.botBombaApos){const silo=meus.some(r=>r.silo);
    if(!silo&&c.ouro>=CFG.custoSilo*1.3){const r=meus.find(r=>r.capital)||meus[0];if(r)constroiSilo(c.i,r.id)}
    else if(silo&&c.ouro>=CFG.custoBomba*1.6&&!podeBomba(c.i,null)&&Math.random()<.25){const rival=civs.filter(o=>o.vivo&&o.i!==c.i).sort((a,b)=>b.regioes-a.regioes)[0];
      if(rival){const alvo=regs.filter(r=>r.dono===rival.i&&!bombas.some(b=>b.para===r.id)).sort((a,b)=>b.nivel-a.nivel||Math.random()-.5)[0];if(alvo)lancaBomba(c.i,alvo.id)}}}
  if(c.tropas<t*CFG.botCheio||exercitos.some(e=>e.civ===c.i)||lutas.some(l=>l.civ===c.i))return;
  const alvos=new Map();for(const r of meus)for(const v of [...r.terra,...r.mar]){const a=regs[v];if(a.dono!==c.i&&!podeAtacar(c.i,a))alvos.set(v,a)}
  let melhor=null;for(const a of alvos.values()){const d=defesaDe(a),folga=c.tropas*.6-d*CFG.botFolga;if(folga<=0||(a.dono>=0&&c.tropas<t*CFG.botCheioGuerra))continue;const nota=folga/(d+200)+(a.dono<0?.4:0)+(a.capital?CFG.botCapital:0)+(a.dono>=0?CFG.botFraco*(civs[a.dono].regioes-c.regioes)/10:0)+Math.random()*.3;if(!melhor||nota>melhor.nota)melhor={a,nota,d}}
  if(melhor)ataca(c.i,melhor.a.id,Math.min(.75,Math.max(.25,melhor.d*CFG.botFolga*1.1/c.tropas)))}
function passo(dt){
  if(fim||pausa||intro||escolha)return;tempo+=dt;for(const f of flutua)f.t+=dt;flutua=flutua.filter(f=>f.t<4);passoGuia(dt);
  for(const c of civs){if(!c.vivo)continue;const t=teto(c);if(c.tropas<t)c.tropas=Math.min(t,c.tropas+((t-c.tropas)*CFG.cresce+t*.0025)*dt*(pv(c.i).cresce||1));c.ouro+=renda(c)*dt;if(c.recarga>0)c.recarga-=dt;
    if(c.bot&&(c.pensa-=dt)<=0){c.pensa=CFG.botPensa[0]+Math.random()*(CFG.botPensa[1]-CFG.botPensa[0]);pensaBot(c)}}
  for(const r of regs){if(r.obra!=null&&(r.obra+=dt)>1.5)r.obra=null;for(const k in r.obras)r.obras[k]+=dt}
  for(const r of regs)if(r.dono<0){const m=CFG.guardaNeutra[r.nivel];if(r.guarda<m)r.guarda=Math.min(m,r.guarda+m*.01*dt)}
  passoNavios(dt);passoMercantes(dt);
  for(const e of exercitos){if(e.fim)continue;e.t+=dt;
    if(e.espera>0){e.espera-=dt;if(e.espera>0)continue;if(e.fase==='des'){vazios.push({x:e.x,y:e.y,civ:e.civ,vx:-e.vx,t:0});e.d=Math.min(e.tot-5,e.d+(filaDe(e)-1)*17);e.seg=null}e.fase=null}
    {const s=e.seg&&e.seg.emb&&!e.seg.des?e.seg:null,k=s?Math.min(1,.3+(e.d-s.a)/60,.3+(s.b-e.d)/70):1;e.d+=(e.mar?CFG.velMar*(pv(e.civ).velMar||1):CFG.velTerra*(pv(e.civ).velTerra||1))*k*dt}
    if(e.trechos)for(const s of e.trechos){if(!s.emb){if(e.d>=s.a+8){s.emb=true;e.d=s.a+8;e.espera=1.3;e.fase='emb';e.seg=s}break}if(!s.des){if(e.d>=s.b){s.des=true;e.d=s.b;e.espera=1.1;e.fase='des'}break}}
    const p=posEm(e,e.d);if(Math.abs(p[0]-e.x)>.01)e.vx=p[0]-e.x;e.x=p[0];e.y=p[1];e.mar=tipoEm(e.x,e.y)<2;
    if(e.d>=e.tot-4){e.fim=true;chega(e)}}
  exercitos=exercitos.filter(e=>!e.fim);
  for(const l of lutas){l.t+=dt;if(l.t>=CFG.tempoLuta){l.fim=true;resolve(l)}}
  lutas=lutas.filter(l=>!l.fim);
  for(const b of bombas){b.t+=dt;if(b.t>=CFG.tempoBomba){b.fim=true;explode(b)}}
  bombas=bombas.filter(b=>!b.fim);for(const x of explosoes)x.t+=dt;explosoes=explosoes.filter(x=>x.t<3.2);
  for(const a of avisos)a.t-=dt;avisos=avisos.filter(a=>a.t>0);
  if(tempo>=CFG.duracao&&!fim){const ord=civs.filter(c=>c.vivo).sort((a,b)=>b.regioes-a.regioes);acaba(ord[0].i===JOGADOR,'TEMPO ESGOTADO: '+ord[0].nome+' TEM MAIS TERRAS')}
  if(tempo>=CFG.protecao&&tempo-dt<CFG.protecao)aviso('A PROTEÇÃO ACABOU: GUERRA LIBERADA!','#ffd25a')}

// ================= câmera e controles =================
function ajusta(){cv.width=Math.max(640,Math.floor(innerWidth));cv.height=Math.max(400,Math.floor(innerHeight));HUD=cv.width>=700&&cv.height>=560?2:1;g.imageSmoothingEnabled=false;prende()}
function prende(){const vw=cv.width/cam.z,vh=cv.height/cam.z;cam.x=Math.max(0,Math.min(M?M.w-vw:0,cam.x));cam.y=Math.max(0,Math.min(M?M.h-vh:0,cam.y));if(M&&vw>M.w)cam.x=(M.w-vw)/2;if(M&&vh>M.h)cam.y=(M.h-vh)/2}
const mundoDe=(sx,sy)=>[cam.x+sx/cam.z,cam.y+sy/cam.z];
function regiaoEm(sx,sy){const [x,y]=mundoDe(sx,sy);if(x<0||y<0||x>=M.w||y>=M.h)return -1;const id=regId[Math.floor(y)*M.w+Math.floor(x)];return id===65535?-1:id}
let botoes=[];                                   // áreas clicáveis do HUD (refeitas a cada quadro)
function ligaControles(){
  const pos=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]};
  cv.addEventListener('mousedown',e=>{[rato.x,rato.y]=pos(e);rato.baixo=true;rato.arrastou=false;rato.ox=rato.x;rato.oy=rato.y;rato.cx=cam.x;rato.cy=cam.y});
  addEventListener('mousemove',e=>{[rato.x,rato.y]=pos(e);if(rato.baixo&&(rato.arrastou||Math.hypot(rato.x-rato.ox,rato.y-rato.oy)>6)){rato.arrastou=true;cam.x=rato.cx-(rato.x-rato.ox)/cam.z;cam.y=rato.cy-(rato.y-rato.oy)/cam.z;prende()}});
  addEventListener('mouseup',e=>{if(!rato.baixo)return;rato.baixo=false;if(rato.arrastou)return;clique(rato.x,rato.y)});
  cv.addEventListener('wheel',e=>{e.preventDefault();const [mx,my]=mundoDe(rato.x,rato.y),min=Math.max(.25,Math.min(cv.width/M.w,cv.height/M.h)),niv=[min,.5,.75,1,2,3].filter(v=>v>=min).sort((a,b)=>a-b);let i=niv.findIndex(v=>Math.abs(v-cam.z)<.01);if(i<0)i=niv.indexOf(1);const z=niv[Math.max(0,Math.min(niv.length-1,i+(e.deltaY<0?1:-1)))];if(z===cam.z)return;cam.z=z;cam.x=mx-rato.x/z;cam.y=my-rato.y/z;prende()},{passive:false});
  cv.addEventListener('contextmenu',e=>{e.preventDefault();mirando=false;selNavio=null;pondo=null});
  addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(k>='1'&&k<='4')fracI=+k-1;else if(k==='f')acaoPoe('forte');else if(k==='t')acaoTropa();else if(k==='b'||k==='s')acaoEspecial();else if(k==='n')acaoPoe('navio');else if(k==='g')acaoPoe('fab');else if(k==='q')acaoPoe('cidade');else if(k==='o')acaoPoe('porto');else if(k==='h')intro=!intro;else if(k==='c')vaiCapital();else if(k==='escape'){mirando=false;selNavio=null;pondo=null}else if(k===' '){pausa=!pausa;e.preventDefault()}
    else if(k==='+'||k==='=')vel=Math.min(8,vel*2);else if(k==='-')vel=Math.max(1,vel/2);else if(k==='r'&&fim)novaPartida();else if(k==='p')novaPartida()})}
const capital=()=>regs.find(r=>r.dono===JOGADOR&&r.capital)||regs.find(r=>r.dono===JOGADOR);
function vaiCapital(){const c=capital();if(c){cam.x=c.x-cv.width/cam.z/2;cam.y=c.y-cv.height/cam.z/2;prende()}}
function escolhe(k){const i=typeof k==='number'?k:civs.findIndex(c=>c.tropa===k);if(i<0||!civs[i])return;JOGADOR=i;novaPartida(true)}
// estilo RoWorld: clica no ícone, depois clica na sua terra (ou no mar, para o navio). Clicar de novo na mesma construção sobe o nível
let pondo=null;
function acaoPoe(k){if(pondo===k){pondo=null;return}mirando=false;selNavio=null;
  if(k==='navio'){const m=podeNavio(JOGADOR,null);if(m){aviso(m,'#ff9a7a');return}pondo=k;return}
  const meus=regs.filter(r=>r.dono===JOGADOR);if(meus.some(r=>!podeObra(JOGADOR,r,k))){pondo=k;return}
  const m=meus.map(r=>podeObra(JOGADOR,r,k));aviso(m.find(s=>s[0]==='F')||m[0]||'SEM TERRA','#ff9a7a')}
function acaoEspecial(){pondo=null;if(regs.some(r=>r.dono===JOGADOR&&r.silo))acaoBomba();else acaoPoe('silo')}
function acaoBomba(){pondo=null;if(mirando){mirando=false;return}const m=podeBomba(JOGADOR,null);if(m){aviso(m,'#ff9a7a');return}mirando=true;aviso('ESCOLHA O ALVO DA BOMBA (ESC CANCELA)','#ffb030')}
function acaoTropa(){if(!compraTropa(JOGADOR))aviso('FALTA OURO: '+fmt(CFG.custoTropa),'#ff9a7a')}
function clique(x,y){
  if(escolha){for(const b of botoes)if(x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h){b.f();return}const id=regiaoEm(x,y);if(id>=0&&regs[id].dono>=0)escolhe(regs[id].dono);return}
  if(fim){novaPartida();return}if(intro){intro=false;return}
  for(const b of botoes)if(x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h){b.f();return}
  const [wx,wy]=mundoDe(x,y);
  if(pondo==='navio'){pondo=null;if(regiaoEm(x,y)>=0)return;let melhor=null,dm=1e9;for(const r of regs)if(r.dono===JOGADOR&&nv(r,'porto')){const a=ancoradouro(r);if(a){const d=Math.hypot(a[0]-wx,a[1]-wy);if(d<dm){dm=d;melhor=r}}}
    const n=melhor&&compraNavio(JOGADOR,melhor.id);if(n){selNavio=n;moveNavio(n,wx,wy)}return}
  if(pondo){const r=regs[regiaoEm(x,y)];if(!r||r.dono!==JOGADOR){pondo=null;return}const m=podeObra(JOGADOR,r,pondo);if(m){aviso(m,'#ff9a7a');return}constroi(JOGADOR,r.id,pondo);guia.forte=true;
    if(!regs.some(q=>q.dono===JOGADOR&&!podeObra(JOGADOR,q,pondo)))pondo=null;return}
  if(!mirando){const n=navios.find(n=>n.civ===JOGADOR&&Math.abs(wx-n.x)<28&&wy<n.y+10&&wy>n.y-46);if(n){selNavio=selNavio===n?null:n;return}}
  const id=regiaoEm(x,y);if(id<0){if(selNavio&&!mirando){if(!moveNavio(selNavio,wx,wy))aviso('O NAVIO NÃO CHEGA LÁ','#ffd25a')}else{selecionada=-1;mirando=false}return}const r=regs[id];selNavio=null;
  if(mirando){const m=podeBomba(JOGADOR,r);if(m)aviso(r.nome+': '+m,'#ffd25a');else{lancaBomba(JOGADOR,id);mirando=false}return}
  if(r.dono===JOGADOR)return;
  const motivo=podeAtacar(JOGADOR,r);if(motivo){if(motivo==='FALTA PORTO'&&!podeObra(JOGADOR,regs.find(q=>q.dono===JOGADOR&&!podeObra(JOGADOR,q,'porto'))||null,'porto'))acaoPoe('porto');aviso(motivo,'#ffd25a');return}
  if(!ataca(JOGADOR,id,CFG.fracoes[fracI]))aviso('TROPAS DE MENOS','#ff9a7a')}

// ================= desenho do mundo =================
const QUADROS={R:{anda:[1,2,3],bate:[4,5]},D:{anda:[1,2,3],bate:[4,5]},M:{anda:[1,2,3],bate:[4,5]},S:{anda:[1,2,3],bate:[4,5]},T:{anda:[1,2,3],bate:[4,5]},N:{anda:[0,1],bate:[2,3]}};
// lugar da luta: perto do forte, com os quatro lutadores em terra firme (nunca na água)
function campo(r){if(r.campo)return r.campo;const pes=[[-40,14],[-22,0],[22,1],[40,15]];let m=null,dm=1e9;
  for(let dy=-90;dy<=90;dy+=6)for(let dx=-90;dx<=90;dx+=6){const cx=r.x+dx,cy=r.y+dy;if(pes.some(([px,py])=>tipoEm(cx+px,cy+py)<2||tipoEm(cx+px,cy+py+5)<2||tipoEm(cx+px+(px<0?-10:10),cy+py)<2))continue;const d=Math.hypot(dx,dy-50)+(Math.abs(dx)<50&&dy<26&&dy>-40?200:0);if(d<dm){dm=d;m=[cx,cy]}}
  return r.campo=m||[r.x,r.y+20]}
function desenhaMundo(){
  const z=cam.z,vw=cv.width/z,vh=cv.height/z;g.fillStyle='#1c6270';g.fillRect(0,0,cv.width,cv.height);
  g.save();g.imageSmoothingEnabled=z<1;g.scale(z,z);g.translate(-Math.round(cam.x*z)/z,-Math.round(cam.y*z)/z);
  g.drawImage(terreno,0,0);g.drawImage(camadaDono,0,0);
  // cores de leve: verde = você vence, vermelho = perde, vermelho piscando = sua terra sob ataque, claro = sob o mouse
  {const eu=civs[JOGADOR],atq=Math.floor(eu.tropas*CFG.fracoes[fracI]*(pv(JOGADOR).ataque||1)),tt=performance.now()/1000,onda=.5+.5*Math.sin(tt*2.2),ve=r=>r.caixa[2]>cam.x&&r.caixa[0]<cam.x+vw&&r.caixa[3]>cam.y&&r.caixa[1]<cam.y+vh;
    if(!escolha)for(const r of regs)if(r.dono>=0&&ve(r))lava(r,hex(civs[r.dono].cor),r.dono===JOGADOR?.42:.34);
    if(escolha){g.fillStyle='rgba(12,20,28,.38)';g.fillRect(cam.x,cam.y,vw,vh);for(const r of regs)if(r.dono>=0&&ve(r))lava(r,hex(civs[r.dono].cor),r.dono===escSob?.62+.12*onda:.4);for(const r of regs)if(r.dono===escSob&&ve(r))lava(r,'#ffffff',.16)}
    else if(pondo&&pondo!=='navio'){for(const r of regs)if(r.dono===JOGADOR&&ve(r))lava(r,podeObra(JOGADOR,r,pondo)?'#101010':'#38e048',podeObra(JOGADOR,r,pondo)?.3:.3+.1*onda)}
    else if(eu.vivo&&!fim)for(const r of regs){if(!ve(r))continue;
      if(r.dono===JOGADOR){if(exercitos.some(e=>e.civ!==JOGADOR&&e.para===r.id)||lutas.some(l=>l.para===r.id&&l.civ!==JOGADOR))lava(r,'#ff3020',.18+.2*onda)}
      else if(mirando){if(r.id===sobre)lava(r,'#ff3020',.32)}
      else if(r.dono<0&&!r.luta&&!podeAtacar(JOGADOR,r)&&atq>defV(r))lava(r,'#ffffff',.1+.08*onda)}
    const s=regs[sobre];if(s&&!mirando&&!escolha&&ve(s))lava(s,'#ffffff',.14)}
  const x0=cam.x-80,x1=cam.x+vw+80,y0=cam.y-40,y1=cam.y+vh+130,t=performance.now()/1000,lista=[];
  // região sob o mouse e a selecionada: anel no chão
  for(const [id,cor] of [[sobre,mirando?'rgba(255,70,50,.95)':'rgba(255,255,255,.75)'],[selecionada,'rgba(255,220,90,.95)']]){const r=regs[id];if(!r)continue;g.strokeStyle=cor;g.lineWidth=2;g.beginPath();g.ellipse(r.x,r.y+16,46,15,0,0,7);g.stroke()}
  for(const e of exercitos)if(e.civ!==JOGADOR&&regs[e.para].dono===JOGADOR&&Math.floor(t*4)%2){const r=regs[e.para];g.strokeStyle='#ff4632';g.lineWidth=3;g.beginPath();g.ellipse(r.x,r.y+16,54,18,0,0,7);g.stroke()}
  // rotas pontilhadas dos exércitos
  for(const e of exercitos){const cor=hex(civs[e.civ].cor);for(let d=e.d+14;d<e.tot;d+=13){const [px,py]=posEm(e,d);if(px<x0||px>x1||py<y0||py>y1)continue;g.fillStyle='#1e1814';g.fillRect(px-3,py-3,6,6);g.fillStyle=cor;g.fillRect(px-2,py-2,4,4)}}
  if(selNavio){const n=selNavio;g.strokeStyle='rgba(255,220,90,.95)';g.lineWidth=2;g.beginPath();g.ellipse(n.x,n.y,34,11,0,0,7);g.stroke();g.strokeStyle='rgba(255,255,255,.35)';g.setLineDash([6,8]);g.beginPath();g.arc(n.x,n.y,CFG.navioAlcance,0,7);g.stroke();g.setLineDash([]);
    if(n.cam)for(let d=n.d+14;d<n.tot;d+=13){const [px,py]=posEm(n,d);g.fillStyle='#1e1814';g.fillRect(px-3,py-3,6,6);g.fillStyle='#ffe064';g.fillRect(px-2,py-2,4,4)}}
  const obrasV=[];for(const r of regs){if(r.x<x0-90||r.x>x1+90||r.y<y0-90||r.y>y1+90)continue;for(const k in r.obras)obrasV.push(lugarObra(r,k));if(r.silo)obrasV.push([r.x+fortes[r.dono][r.nivel-1].width/2+26,r.y+20])}
  for(const n of M.natureza)if(n[0]>x0&&n[0]<x1&&n[1]>y0&&n[1]<y1&&(n[0]*7+n[1]*13)%5<3&&!obrasV.some(o=>Math.abs(o[0]-n[0])<44&&n[1]>o[1]-50&&n[1]<o[1]+26))lista.push([n[1],()=>peca(g,'NAT',n[2],n[0],n[1],1,!!n[3])]);
  for(const r of regs)if(r.x>x0&&r.x<x1&&r.y>y0&&r.y<y1)lista.push([r.y+20,()=>desenhaForte(r)]);
  for(const r of regs)for(const k in r.obras){const [ox,oy]=lugarObra(r,k);if(ox<x0||ox>x1||oy<y0||oy>y1)continue;lista.push([oy,()=>desenhaObra(r,k,ox,oy,t)])}
  for(const e of exercitos){if(e.x<x0||e.x>x1||e.y<y0||e.y>y1)continue;const q=QUADROS[civs[e.civ].tropa],esp=e.vx>0;
    const qtd=filaDe(e),tr=e.trechos||[],seg=e.seg,bordo=seg&&seg.emb&&!seg.des&&!e.fase,prox=tr.find(s=>!s.emb),tp=civs[e.civ].tropa;
    const anda=(fx,fy,i,pulo)=>{if(!pulo&&tipoEm(fx,fy)<2){window.__agua=(window.__agua||0)+1;return}const fr=pulo?q.anda[1]:q.anda[Math.floor(t*6+i)%q.anda.length];lista.push([fy,()=>{if(!pulo)sombra(fx,fy,12);peca(g,tp,fr,fx,fy-(pulo||0),1,esp)}])};
    const B=e.fase==='emb'?posEm(e,seg.a+8):e.fase==='des'?posEm(e,seg.b-10):null;
    const nau=pv(e.civ).transp,casco=(bx,by,alfa,vira)=>lista.push([by+12,()=>peca(g,nau[0],nau[1],bx,by+12,1,vira==null?esp:vira,alfa)]);
    if(!bordo)for(let i=0;i<qtd;i++){let di=e.d-i*17;
      if(e.fase==='emb'){const u=Math.max(0,Math.min(1,(1-e.espera/1.3)*(qtd+.6)-i)),L=seco(e,Math.min(di,seg.a-6),-4);if(u>=1)continue;anda(L[0]+(B[0]-L[0])*u,L[1]+(B[1]+6-L[1])*u,i,u>0?Math.sin(Math.PI*u)*16:0);continue}
      if(e.fase==='des'){const u=Math.max(0,Math.min(1,(1-e.espera/1.1)*(qtd+.6)-i)),L=seco(e,seg.b+4+(qtd-1-i)*17,4);if(u<=0||tipoEm(L[0],L[1])<2)continue;anda(B[0]+(L[0]-B[0])*u,B[1]+6+(L[1]-B[1]-6)*u,i,u<1?Math.sin(Math.PI*u)*16:0);continue}
      for(const s of tr)if(s.des&&di>s.a&&di<s.b+4)di=s.b+4;const [fx,fy0]=di===e.d?[e.x,e.y]:posEm(e,di);if(tipoEm(fx,fy0)<2){if(!i&&!prox)casco(fx,fy0);continue}anda(fx,fy0+(i%2&&tipoEm(fx,fy0+3)>=2?3:0),i,0)}
    if(bordo){const vel=Math.min(1,.3+(e.d-seg.a)/60,.3+(seg.b-e.d)/70);  /* indo: vela cheia, balanço e rastro de espuma; perto da praia o rastro some e o barco freia */
      lista.push([e.y-2,()=>{for(let j=1;j<=5;j++){const w=posEm(e,e.d-12-j*12);if(e.d-12-j*12<seg.a)break;g.fillStyle='rgba(240,250,255,'+(.85-j*.13)*vel+')';const l=6+j*3;g.fillRect(Math.round(w[0]-l/2),Math.round(w[1]+8+Math.sin(t*5+j)*1.5),l,2);g.fillRect(Math.round(w[0]-l/2+2),Math.round(w[1]+12+Math.cos(t*5+j)*1.5),l-4,2)}}]);
      casco(e.x,e.y+Math.sin(t*5+e.n)*2.2*vel)}
    else if(e.fase==='emb')casco(B[0],B[1]+Math.sin(t*9)*(e.espera>.2?1:0));
    else if(e.fase==='des'){const k=1-e.espera/1.1,bate=k<.25?Math.sin(k*50)*2:0;casco(B[0]+bate,B[1]);  /* chegando: encalha, espirra água e a tropa pula para a praia */
      if(k<.5)lista.push([B[1]+14,()=>{g.fillStyle='rgba(240,250,255,'+(1-k*2)+')';for(let j=0;j<7;j++){const a=-Math.PI*(j+.5)/7,rr=10+k*46;g.fillRect(Math.round(B[0]+Math.cos(a)*rr*1.3),Math.round(B[1]+8+Math.sin(a)*rr*.8+k*k*40),3,3)}}])}
    else if(prox)casco(...(p=>[p[0],p[1]+Math.sin(t*2+e.n)*1])(posEm(e,prox.a+8)),.9)}
  for(const v of vazios){const k=v.t/2.6,q=pv(v.civ).transp;lista.push([v.y+12,()=>peca(g,q[0],q[1],v.x+(v.vx>0?1:-1)*k*46,v.y+12+Math.sin(t*3)*1.2,1,v.vx>0,1-k)])}
  for(const m of mercantes){if(m.x<x0||m.x>x1||m.y<y0||m.y>y1)continue;lista.push([m.y+8,()=>{const by=m.y+8+Math.sin(t*2.6+m.x*.1)*1.4;for(let j=1;j<=3;j++){const w=posEm(m,m.d-8-j*10);g.fillStyle='rgba(240,250,255,'+(.4-j*.1)+')';g.fillRect(Math.round(w[0]-4),Math.round(w[1]+6),8,2)}
    peca(g,'NAV',0,m.x,by,.6,m.vx>0);g.fillStyle='#1a1410';g.fillRect(m.x-5,by-30,10,8);g.fillStyle=hex(civs[m.civ].cor);g.fillRect(m.x-4,by-29,8,6);moedinha(Math.round(m.x-7),Math.round(by-46+Math.sin(t*4)*1.5),2)}])}
  for(const n of navios){if(n.x<x0||n.x>x1||n.y<y0||n.y>y1)continue;lista.push([n.y+10,()=>{const by=n.y+10+Math.sin(t*2.4+n.x)*1.5,c=n.cerco?casas2[n.civ][3]:galeras[n.civ];g.save();g.translate(Math.round(n.x),Math.round(by-c.height));if(n.cerco?!(n.vx>0):n.vx>0)g.scale(-1,1);g.drawImage(c,-Math.round(c.width/2),0);g.restore();g.fillStyle='#1a1410';g.fillRect(n.x-6,by-c.height-9,12,9);g.fillStyle=hex(civs[n.civ].cor);g.fillRect(n.x-5,by-c.height-8,10,7);
    if(n.vida<CFG.navioVida){g.fillStyle='#1e1814';g.fillRect(n.x-16,by+3,32,5);g.fillStyle=n.vida>40?'#6ad04a':'#e0482e';g.fillRect(n.x-15,by+4,30*Math.max(0,n.vida)/CFG.navioVida,3)}}])}
  for(const x of naufragios)lista.push([x.y,()=>peca(g,'NAV',3,x.x,x.y+x.t*4,1,false,Math.max(0,1-x.t/2.5))]);
  for(const l of lutas){const r=regs[l.para];if(r.x<x0||r.x>x1||r.y<y0||r.y>y1)continue;const qa=QUADROS[civs[l.civ].tropa],td=l.dono>=0?civs[l.dono].tropa:'D',qd=QUADROS[td],k=Math.floor(t*5)%2,[cx,by]=campo(r);
    for(const [dx,dy,i] of [[-22,0,0],[-40,14,1]])lista.push([by+dy,()=>{sombra(cx+dx,by+dy,12);peca(g,civs[l.civ].tropa,qa.bate[(k+i)%2],cx+dx,by+dy,1,true)}]);
    for(const [dx,dy,i] of [[22,1,1],[40,15,0]])lista.push([by+dy,()=>{sombra(cx+dx,by+dy,12);peca(g,td,qd.bate[(k+i)%2],cx+dx,by+dy,1,false)}]);
    for(const [civ,lado] of [[l.civ,-1],[l.dono,1]])if(civ>=0&&pv(civ).longe)lista.push([by+41,()=>{for(let i=0;i<3;i++){const q=(t*2.2+i/3)%1,px=cx+lado*(34-q*34),py=by-22-Math.sin(q*3.14)*14-i*3;g.fillStyle='#1a1410';g.fillRect(px-3,py-3,6,6);g.fillStyle=pv(civ).longe===true?'#7af0ff':pv(civ).longe;g.fillRect(px-2,py-2,4,4);g.fillStyle='#fff';g.fillRect(px-1,py-1,2,2)}}]);
    lista.push([by+40,()=>{if(k){g.fillStyle='#fff6c0';g.fillRect(cx-3,by-26,6,6);g.fillStyle='#ffb030';g.fillRect(cx-1,by-30,2,14);g.fillRect(cx-7,by-24,14,2)}}])}
  lista.sort((a,b)=>a[0]-b[0]);for(const o of lista)o[1]();
  for(const f of flechas){const k=f.t/.9;for(let i=0;i<5;i++){const px=f.x+50-i*4-k*40,py=f.y-60+k*85+i*7;if(k<.85){g.fillStyle='#1a1410';g.fillRect(px,py,3,7);g.fillStyle='#f0e6c8';g.fillRect(px+1,py,1,6)}}}
  for(const x of tiros){if(x.pedra){const k=x.t/.4,px=x.x0+(x.x1-x.x0)*k,py=x.y0+(x.y1-x.y0)*k-Math.sin(Math.PI*k)*70;if(k<.9)peca(g,'AR',5,px,py+8,.5);else peca(g,'AR',7,x.x1,x.y1+14,1,false,1-(k-.9)*6);continue}const k=x.t/.4,px=x.x0+(x.x1-x.x0)*k,py=x.y0+(x.y1-x.y0)*k-Math.sin(Math.PI*k)*22;g.fillStyle='#1a1410';g.fillRect(px-3,py-3,6,6);g.fillStyle='#5a5048';g.fillRect(px-2,py-3,3,2);if(k>.85){g.fillStyle='#fff6c0';g.fillRect(x.x1-5,x.y1-5,10,10)}}
  // placa em cada terra que você pode atacar agora: a defesa dela, verde se o ataque escolhido vence
  {const eu=civs[JOGADOR],atq=Math.floor(eu.tropas*CFG.fracoes[fracI]*(pv(JOGADOR).ataque||1)),es=P.UI[6];if(pondo&&pondo!=='navio')for(const r of regs){if(r.dono!==JOGADOR||r.x<x0||r.x>x1||r.y<y0||r.y>y1||nv(r,pondo)>=maxDe(pondo)||(pondo==='porto'&&!r.mar.length))continue;const s=fmt(custoDe(JOGADOR,r,pondo)),w=larguraTexto(s,2)+22,by=r.y+20-fortes[r.dono][r.nivel-1].height-26,bx=Math.round(r.x-w/2),ok=eu.ouro>=custoDe(JOGADOR,r,pondo);g.fillStyle='#1a1410';g.fillRect(bx-2,by-2,w+4,22);g.fillStyle=ok?'#2c7a34':'#6a5a4a';g.fillRect(bx,by,w,18);moedinha(bx+3,by+2,2);texto(g,s,bx+19,by+2,2,ok?'#ffde6e':'#c8b8a0',null)}
    if(eu.vivo&&!mirando&&!escolha&&!pondo)for(const r of regs){if(r.dono===JOGADOR||r.luta||r.x<x0||r.x>x1||r.y<y0||r.y>y1||podeAtacar(JOGADOR,r))continue;
    const s=fmt(defV(r)),w=larguraTexto(s,2)+28,by=r.y+20-fortes[r.dono][r.nivel-1].height-26,bx=Math.round(r.x-w/2),ok=atq>defV(r);g.fillStyle='#1a1410';g.fillRect(bx-2,by-2,w+4,22);g.fillStyle=ok?'#2c7a34':'#9c2c22';g.fillRect(bx,by,w,18);g.fillStyle='rgba(255,255,255,.22)';g.fillRect(bx,by,w,2);
    g.drawImage(atlas,es.x,es.y,es.w,es.h,bx+3,by+1,18,16);texto(g,s,bx+24,by+2,2,'#fff',null)}
    if(guia.p===0&&eu.vivo&&!escolha&&!pondo){const a=regs.filter(r=>r.dono!==JOGADOR&&!podeAtacar(JOGADOR,r)&&atq>defV(r)).sort((p,q)=>Math.hypot(p.x-cam.x-vw/2,p.y-cam.y-vh/2)-Math.hypot(q.x-cam.x-vw/2,q.y-cam.y-vh/2))[0];if(a)seta(a.x,a.y+20-fortes[a.dono][a.nivel-1].height-34-Math.abs(Math.sin(t*4))*10)}
    if(guia.p===2&&pondo==='fab'&&eu.vivo){const a=regs.filter(r=>r.dono===JOGADOR&&!podeObra(JOGADOR,r,'fab')).sort((p,q)=>(q.capital?1:0)-(p.capital?1:0))[0];if(a)seta(a.x,a.y+20-fortes[a.dono][a.nivel-1].height-34-Math.abs(Math.sin(t*4))*10)}
    {const s=regs[sobre];if(s&&eu.vivo&&!pondo&&!mirando&&!escolha&&!fim&&rato.x>=0&&s.dono!==JOGADOR&&!podeAtacar(JOGADOR,s)){const de=alcanca(JOGADOR,s).r,ok=atq>defV(s),dx=s.x-de.x,dy=s.y-de.y,L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,cor=ok?'#5cf04a':'#ff4a36',fim2=L-44;
      for(let d=34+(t*44)%18;d<fim2-8;d+=18){const px=Math.round(de.x+ux*d),py=Math.round(de.y+uy*d);g.fillStyle='#1a1410';g.fillRect(px-5,py-5,10,10);g.fillStyle=cor;g.fillRect(px-3,py-3,6,6)}
      const tx=de.x+ux*fim2,ty=de.y+uy*fim2;g.beginPath();g.moveTo(tx+ux*18,ty+uy*18);g.lineTo(tx-uy*13,ty+ux*13);g.lineTo(tx+uy*13,ty-ux*13);g.closePath();g.fillStyle=cor;g.fill();g.lineWidth=3;g.strokeStyle='#1a1410';g.stroke()}}
    const c=capital();if(c&&eu.vivo&&!escolha&&!pondo){const by=c.y+20-fortes[JOGADOR][c.nivel-1].height-12-Math.abs(Math.sin(t*3))*6;texto(g,'VOCÊ',c.x,by-22,2,'#ffe064','#1a1410',true);g.fillStyle='#1a1410';for(let i=0;i<6;i++)g.fillRect(c.x-7+i,by-3+i,14-2*i,1.5);g.fillStyle='#ffe064';for(let i=0;i<5;i++)g.fillRect(c.x-5+i,by-3+i,10-2*i,1)}}
  // etiquetas dos exércitos e barra das lutas
  for(const e of exercitos)if(e.x>x0&&e.x<x1&&e.y>y0&&e.y<y1)texto(g,fmt(e.n),e.x,e.y-(e.mar?70:54),1,'#fff',hex(civs[e.civ].cor.map(v=>v*.35)),true);
  for(const l of lutas){const r=regs[l.para];if(r.x<x0||r.x>x1)continue;const w=60,k=Math.min(1,l.t/CFG.tempoLuta),fa=l.n/(l.n+l.def);g.fillStyle='#1e1814';g.fillRect(r.x-w/2-1,r.y-54,w+2,7);g.fillStyle=hex(civs[l.civ].cor);g.fillRect(r.x-w/2,r.y-53,w*fa,5);g.fillStyle=l.dono>=0?hex(civs[l.dono].cor):'#b0a696';g.fillRect(r.x-w/2+w*fa,r.y-53,w*(1-fa),5);g.fillStyle='#fff';g.fillRect(r.x-w/2+w*k-1,r.y-55,2,9);texto(g,fmt(l.n)+' X '+fmt(l.def),r.x,r.y-66,1,l.n>l.def?'#b4f09a':'#ff9a7a','#1a1410',true)}
  for(const f of flutua){g.globalAlpha=Math.min(1,(4-f.t)/1.2);texto(g,f.s,f.x+(f.moeda?8:0),f.y-f.t*9,2,f.cor,'#1a1410',true);if(f.moeda)moedinha(Math.round(f.x-larguraTexto(f.s,2)/2-10),Math.round(f.y-f.t*9),2);g.globalAlpha=1}
  // especiais: alvo marcado e contagem; cada povo chega do seu jeito
  const solta=(grp,i,x,y,esc,vx,vy,alfa)=>{const f=P[grp][i];g.save();g.globalAlpha=alfa==null?1:alfa;g.translate(Math.round(x),Math.round(y));g.scale((vx?-1:1)*(esc||1),(vy?-1:1)*(esc||1));g.drawImage(atlas,f.x,f.y,f.w,f.h,-Math.round(f.w/2),-f.h,f.w,f.h);g.restore()};
  for(const b of bombas){const a=regs[b.para],k=b.t/CFG.tempoBomba,ax=a.x,ay=a.y+20,pisca=Math.floor(t*4)%2,dir=ax>b.x0;
    g.strokeStyle=pisca?'#ff4632':'#ffe064';g.lineWidth=3;g.beginPath();g.ellipse(ax,ay,52,17,0,0,7);g.stroke();g.beginPath();g.ellipse(ax,ay,30,10,0,0,7);g.stroke();
    texto(g,String(Math.ceil(CFG.tempoBomba-b.t)),ax,ay-(b.tipo==='martelo'?170:b.tipo==='dragao'?190:96),2,'#ffe064','#5a120a',true);
    if(b.tipo==='dragao'){const q=Math.min(1,k/.8),mx=b.x0+(ax-b.x0-(dir?-30:30))*q,my=b.y0+(ay-b.y0)*q,alt=70+Math.sin(t*5)*4;sombra(mx,my,30);
      if(k<.8)solta('OB',Math.floor(t*5)%2,mx,my-alt,2,dir);else{solta('OB',2,mx,my-alt+24,2,dir);for(let i=0;i<6;i++){const fx=ax+Math.sin(t*9+i*2)*(10+i*4),fy=ay-((t*40+i*13)%26);g.fillStyle=i%2?'#ffd040':'#ff6a20';g.fillRect(fx-3,fy-3,6,6)}}}
    else if(b.tipo==='martelo'){const al=Math.min(1,k*4);solta('PV',2,ax-18,ay-104,2,false,false,al);solta('PV',2,ax+22,ay-112,2,true,false,al);
      if(k>.45&&Math.floor(t*9)%3===0)solta('PV',3,ax+Math.sin(t*31)*40,ay-40,1,Math.floor(t*7)%2);
      if(k>.93){const q=(k-.93)/.07;solta('PV',1,ax,ay-150*(1-q*q),1,false)}}
    else if(b.tipo==='serpente'){const tr=Math.sin(t*30)*2*k;for(let i=0;i<6;i++){const q=(t*.9+i/6)%1;g.fillStyle=i%2?'#5a8a3a':'#3a2a1a';g.globalAlpha=(1-q)*k;g.fillRect(ax+Math.cos(i*2.1)*(10+q*38)-3+tr,ay-4-q*10,6,6);g.globalAlpha=1}
      if(k>.6){const q=Math.min(1,(k-.6)/.3);solta('PV2',1,ax+tr,ay+6,1+q,Math.floor(t*3)%2,false,q)}}
    else if(b.tipo==='avalanche'){for(let i=0;i<4;i++){const kk=Math.max(0,Math.min(1,k*1.15-i*.05)),mx=b.x0+(ax+(i-1.5)*18-b.x0)*kk,my=b.y0+(ay-b.y0)*kk,alt=Math.sin(Math.PI*kk)*(130+i*14);if(kk<1){sombra(mx,my,8);solta('AR',5,mx,my-alt,1,Math.floor(t*6+i)%2,Math.floor(t*3+i)%2)}}}
    else if(b.tipo==='tornado'){const mx=b.x0+(ax-b.x0)*k,my=b.y0+(ay-b.y0)*k+Math.sin(t*3)*4;sombra(mx,my,20);solta('PV',5+Math.floor(t*8)%2,mx+Math.sin(t*6)*4,my,1,false);
      for(let i=0;i<5;i++){const q=(t*1.5+i/5)%1;g.fillStyle=i%2?'#e0c890':'#b89a60';g.globalAlpha=1-q;g.fillRect(mx+Math.cos(t*7+i*1.3)*(14+q*26)-2,my-6-q*20,4,4);g.globalAlpha=1}}
    else{const mx=b.x0+(ax-b.x0)*k,my=b.y0-26+(ay-b.y0+26)*k,alt=Math.sin(Math.PI*k)*170;sombra(mx,my,10+6*(1-Math.sin(Math.PI*k)));
      const f=P.OB[4];g.save();g.translate(Math.round(mx),Math.round(my-alt-f.h/2));g.scale(dir?-1:1,k<.5?-1:1);g.drawImage(atlas,f.x,f.y,f.w,f.h,-f.w/2,-f.h/2,f.w,f.h);g.restore()}}
  for(const x of explosoes){const fade=x.t>2.4?Math.max(0,(3.2-x.t)/.8):1;
    if(x.tipo==='dragao'){for(let i=0;i<22;i++){const q=(x.t*1.3+i*.37)%1,fx=x.x+Math.sin(i*2.4)*(14+i*2.2),fy=x.y+Math.cos(i*1.7)*10-q*(26+i%5*6),s=q<.4?8:q<.75?6:4;g.globalAlpha=fade*(1-q*.7);g.fillStyle=q<.3?'#fff0a0':q<.65?'#ffb030':'#e0401c';g.fillRect(Math.round(fx-s/2),Math.round(fy-s/2),s,s)}g.globalAlpha=1}
    else if(x.tipo==='martelo'){if(x.t<1.1&&Math.floor(x.t*14)%2===0)solta('PV',3,x.x,x.y+4,2,Math.floor(x.t*7)%2);if(x.t<.9)solta('PV',1,x.x,x.y+2,1,false,false,1-x.t/.9);solta('PV',7,x.x,x.y+8,x.t<.4?1:2,false,false,fade*.9)}
    else if(x.tipo==='serpente'){if(x.t<1.6)solta('PV2',1,x.x+Math.sin(x.t*24)*5,x.y+6,2,Math.floor(x.t*5)%2,false,Math.min(1,(1.6-x.t)*2));solta('PV2',2,x.x,x.y+10,x.t<.4?1:2,Math.floor(x.t*4)%2,false,fade*.85)}
    else if(x.tipo==='avalanche'){for(let i=0;i<5;i++){const q=Math.min(1,x.t*1.4+i*.08);if(q<1)solta('AR',5,x.x+(i-2)*20+Math.sin(i*3)*8,x.y+10-Math.abs(Math.sin(q*6.3))*24*(1-q),1,i%2,false,1)}solta('AR',7,x.x,x.y+12,2,Math.floor(x.t*5)%2,false,fade*.9)}
    else if(x.tipo==='tornado'){if(x.t<2)solta('PV',5+Math.floor(x.t*10)%2,x.x+Math.sin(x.t*9)*8,x.y+4,2,false,false,Math.min(1,(2-x.t)*2));solta('PV',7,x.x,x.y+8,2,Math.floor(x.t*6)%2,false,fade*.85)}
    else{const e=x.t<.5?1+Math.floor(x.t*4):2;peca(g,'OB',6,x.x,x.y+6,e,false,fade)}}
  g.restore();g.imageSmoothingEnabled=false;
  for(const x of explosoes)if(x.t<.3&&x.x>x0&&x.x<x1&&x.y>y0&&x.y<y1){g.fillStyle='rgba(255,250,225,'+(.8*(1-x.t/.3))+')';g.fillRect(0,0,cv.width,cv.height)}}
// forte; ao subir de nível: o antigo treme com poeira de obra, o novo cai no lugar, quica, pisca branco e solta faíscas
let rascForte=null;
// onde cada construção fica: em volta do forte; o porto vai para a beira do mar mais próxima
const LUGAR={fab:[-1,36,14],cidade:[-1,22,66]};
function lugarObra(r,k){if(k!=='porto'){const L=LUGAR[k],m=fortes[r.dono][r.nivel-1].width/2;return[r.x+L[0]*(m+L[1]),r.y+L[2]]}if(r.cais)return r.cais;let m=null,dm=1e9;
  for(let y=1;y<GH-1;y++)for(let x=1;x<GW-1;x++){const i=y*GW+x;if(gReg[i]!==r.id||gTipo[i]!==2)continue;if(gTipo[i+GW]>1&&gTipo[i-1]>1&&gTipo[i+1]>1&&gTipo[i-GW]>1)continue;const d=Math.hypot(x*CEL-r.x,y*CEL-r.y);if(d<dm){dm=d;m=[x*CEL+4,y*CEL+10]}}
  r.costa=!!m;return r.cais=m||[r.x+58,r.y+50]}
function desenhaObra(r,k,x,y,t){const o=OBRAS[k],id=r.obras[k],cs=casas[r.dono]||casas[-1];
  if(id<1.2){const c=cs[4],tr=Math.round(Math.sin(t*40)*1.2);g.drawImage(c,Math.round(x-c.width/2)+tr,Math.round(y-c.height));for(let i=0;i<4;i++){const q=(id*1.6+i/4)%1;g.fillStyle='rgba(214,196,160,'+(.8*(1-q))+')';g.fillRect(x-26+i*16,y-6-q*22,5,5)}return}
  const c=cs[o.peca],cai=id<1.5?Math.round((1.5-id)/.3*-10*Math.abs(Math.cos((id-1.2)*10))):0;if(k!=='porto')sombra(x,y,c.width*.4);g.drawImage(c,Math.round(x-c.width/2),Math.round(y-c.height)+cai);
  {const n=nv(r,k);for(let i=0;i<n;i++){const px=Math.round(x-(n*7-1)/2+i*7);g.fillStyle='#1a1410';g.fillRect(px-1,y+1,7,7);g.fillStyle='#ffd040';g.fillRect(px,y+2,5,5)}}
  if(k==='fab')for(let i=0;i<2;i++){const q=(t*.35+i/2)%1;peca(g,'OC',7,x+10+q*10,y-c.height+2-q*26,1,false,.75*(1-q))}}
function desenhaForte(r){const base=r.y+20,o=r.obra,novo=fortes[r.dono][r.nivel-1];
  if(r.silo){const q=pv(r.dono).predio,sx=r.x+novo.width/2+26;sombra(sx,r.y+18,20);peca(g,q[0],q[1],sx,r.y+20)}
  if(o==null){sombra(r.x,base,novo.width*.42);g.drawImage(novo,Math.round(r.x-novo.width/2),Math.round(base-novo.height));return}
  const poeira=(k,larg,n)=>{for(let i=0;i<n;i++){const a=i/n*6.283+i,d=larg*(.35+.75*k),px=r.x+Math.cos(a)*d,py=base-3+Math.sin(a)*d*.3-k*10*(i%3),s=Math.max(2,Math.round((1-k)*8/2)*2);g.fillStyle=i%2?'#e8dcc0':'#b8a88a';g.globalAlpha=Math.max(0,1-k*k);g.fillRect(Math.round(px-s/2),Math.round(py-s/2),s,s)}g.globalAlpha=1};
  if(o<.4){const velho=fortes[r.dono][Math.max(0,r.nivel-2)],tr=Math.floor(o*30)%2?1:-1;sombra(r.x,base,velho.width*.42);g.drawImage(velho,Math.round(r.x-velho.width/2)+tr,Math.round(base-velho.height));poeira(o/.4,velho.width*.5,10);return}
  const k=(o-.4)/.5,q=Math.min(1,k),cai=q<.55?(1-q/.55)*(1-q/.55)*26:q<.8?Math.sin((q-.55)/.25*Math.PI)*5:0,x=Math.round(r.x-novo.width/2),y=Math.round(base-novo.height-cai);
  sombra(r.x,base,novo.width*.42*(1-cai/60));g.drawImage(novo,x,y);
  const br=Math.max(0,1-k/1.1);if(br>0){if(!rascForte)rascForte=document.createElement('canvas');const c=rascForte;if(c.width<novo.width||c.height<novo.height){c.width=Math.max(c.width,novo.width);c.height=Math.max(c.height,novo.height)}const cx=c.getContext('2d');cx.globalCompositeOperation='source-over';cx.clearRect(0,0,c.width,c.height);cx.drawImage(novo,0,0);cx.globalCompositeOperation='source-in';cx.fillStyle='#fff';cx.fillRect(0,0,novo.width,novo.height);g.globalAlpha=br*.85;g.drawImage(c,0,0,novo.width,novo.height,x,y,novo.width,novo.height);g.globalAlpha=1}
  if(q>=.55)poeira(Math.min(1,(o-.4-.275)/.5),novo.width*.55,12);
  const f=(o-.65)/.85;if(f>0&&f<1){const cor=r.dono>=0?hex(civs[r.dono].cor.map(v=>Math.min(255,v*1.2+60))):'#fff';for(let i=0;i<8;i++){const px=r.x+((i*37)%novo.width)-novo.width/2,py=base-novo.height*.3-f*(30+i*5)-((i*13)%20),s=f<.6?4:2;g.fillStyle=i%2?'#ffe064':cor;g.globalAlpha=1-f;g.fillRect(Math.round(px)-s/2,Math.round(py)-s/2,s,s);g.fillRect(Math.round(px)-s/2-s,Math.round(py)-1,s*3,2);g.fillRect(Math.round(px)-1,Math.round(py)-s/2-s,2,s*3)}g.globalAlpha=1}}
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
  if(escolha){const tt=performance.now()/1000,des=(grp,idx,px,py,s)=>{const f=P[grp]&&P[grp][idx];if(!f)return;g.drawImage(atlas,f.x,f.y,f.w,f.h,Math.round(px-f.w*s/2),Math.round(py-f.h*s),f.w*s,f.h*s)},
    marca=r=>{const f=P[civs[r.dono].tropa][0];return{pw:f.w*E+8*E,ph:f.h*E+10*E,sx:(r.x-cam.x)*cam.z,sy:(r.y-cam.y)*cam.z+6*E}};
    let sob=regs[sobre]?regs[sobre].dono:-1;for(const r of regs)if(r.capital&&r.dono>=0){const m=marca(r);if(rato.x>=m.sx-m.pw/2&&rato.x<m.sx+m.pw/2&&rato.y>=m.sy-m.ph&&rato.y<m.sy+4*E)sob=r.dono}escSob=sob;
    const caps=regs.filter(r=>r.capital&&r.dono>=0).sort((a,b)=>a.y-b.y);
    for(const r of caps){const c=civs[r.dono],{pw,ph,sx,sy}=marca(r),em=sob===r.dono,an=QUADROS[c.tropa].anda,fr=em?an[Math.floor(tt*7)%an.length]:0,pulo=em?Math.round(Math.abs(Math.sin(tt*5))*3)*E:0,rx=11*E,ry=4*E;
      g.fillStyle='#1a1410';g.beginPath();g.ellipse(sx,sy,rx+E,ry+E,0,0,7);g.fill();g.fillStyle=em?'#ffe064':hex(c.cor);g.beginPath();g.ellipse(sx,sy,rx,ry,0,0,7);g.fill();g.fillStyle='rgba(0,0,0,.3)';g.beginPath();g.ellipse(sx,sy,rx-3*E,ry-1.5*E,0,0,7);g.fill();
      des(c.tropa,fr,sx,sy-pulo,E);botoes.push({x:sx-pw/2,y:sy-ph,w:pw,h:ph+4*E,f:()=>escolhe(r.dono)})}
    {const s='ESCOLHA ONDE NASCER',w=s.length*6+26;nove(g,'UI2',2,Math.round(W/2-w*E/2),4*E,w,21,10,10,E)}
    texto(g,'ESCOLHA ONDE NASCER',W/2,11*E,E,'#ffde6e',ESC,true);
    if(sob>=0&&rato.x>=0){const c=civs[sob],q=POVOS[c.tropa],cw=92,chh=74,tx=Math.max(0,Math.min(W-cw*E,rato.x+14)),ty=Math.max(0,Math.min(H-chh*E,rato.y+16));nove(g,'UI2',2,tx,ty,cw,chh,10,10,E);g.fillStyle=hex(c.cor);g.fillRect(tx+8*E,ty+8*E,(cw-16)*E,3*E);
      texto(g,q.nome,tx+cw*E/2,ty+15*E,E,CLARO,ESC,true);texto(g,q.lema,tx+cw*E/2,ty+25*E,E,'#96e896',ESC,true);des(q.icone[0],q.icone[1],tx+26*E,ty+(chh-8)*E,1);des(q.guerra[0],q.guerra[1],tx+64*E,ty+(chh-8)*E,1)}
    return}
  // canto de cima: tropas e ouro
  nove(g,'UI2',2,4*E,4*E,bar.w+104,bar.h*2+13,10,10,E);const t=teto(eu);
  let xf=barra(10*E,9*E,eu.tropas/t,'#c4342c',5);texto(g,fmt(eu.tropas)+'/'+fmt(t),xf+5*E,(9+bar.h/2-3)*E,E,CLARO,ESC);
  const y2=(9+bar.h+3)*E;xf=barra(10*E,y2,Math.min(1,eu.ouro/Math.max(CFG.custoTropa,custoF(JOGADOR,Math.min(3,(regs[selecionada]||{nivel:1}).nivel))||1)),'#deb030',4);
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
  {const c=capital();if(c&&Math.floor(performance.now()/350)%2){g.fillStyle='#1a1410';g.fillRect(qx+6*E+c.x/M.w*mw-3*E,qy+6*E+c.y/M.h*mh-3*E,6*E,6*E);g.fillStyle='#fff';g.fillRect(qx+6*E+c.x/M.w*mw-2*E,qy+6*E+c.y/M.h*mh-2*E,4*E,4*E)}}
  let yg=(bar.h*2+13+8)*E;if(guia.p<GUIA.length&&!fim){const s=GUIA[guia.p],w=s.length*6+22;if((8+w)*E>W/2-70*E)yg=(sino.h+bar.h+20)*E;nove(g,'UI2',2,4*E,yg,w,21,10,10,E);texto(g,s,11*E,yg+7*E,E,'#ffde6e',ESC);yg+=25*E}
  const fx=P.UI2[3];let ya=Math.max((sino.h+60)*E,yg+4*E);const meus=[...exercitos.filter(e=>e.civ===JOGADOR).map(e=>[regs[e.para],e.n,false]),...lutas.filter(l=>l.civ===JOGADOR).map(l=>[regs[l.para],l.n,true])].slice(0,6);
  for(const [r,n,lut] of meus){const nome=r.nome+' '+fmt(n),w=24+nome.length*6+12;nove(g,'UI2',3,4*E,ya,w,fx.h,12,3,E);const my=ya+fx.h*E/2;g.fillStyle=TINTA;g.fillRect(18*E,my-3*E,6*E,6*E);g.fillStyle=r.dono>=0?hex(civs[r.dono].cor):'#968c7d';g.fillRect(19*E,my-2*E,4*E,4*E);
    texto(g,nome,28*E,my-3*E,E,lut?'#96281e':TINTA,null);ya+=(fx.h+4)*E}
  // base de baixo: uma barra só. Tamanho do ataque, tropa, as 4 construções, navio e especial
  const meu=pv(JOGADOR),minhas=regs.filter(r=>r.dono===JOGADOR),temSilo=minhas.some(r=>r.silo);let dicaB=null;
  const menor=k=>{let m=0;for(const r of minhas){if(nv(r,k)>=maxDe(k)||(k==='porto'&&!r.mar.length))continue;const c=custoDe(JOGADOR,r,k);if(!m||c<m)m=c}return m};
  const obra=(grp,i,k,dica)=>{const m=menor(k);return[grp,i,m,()=>acaoPoe(k),m>0&&eu.ouro>=m,dica,0,pondo===k]};
  const itens=[[eu.tropa,0,CFG.custoTropa,acaoTropa,eu.ouro>=CFG.custoTropa,'MAIS TROPAS AGORA'],obra('FT',1,'forte','DEFESA'),obra('OC',1,'cidade','MAIS TROPAS'),obra('OC',0,'fab','MAIS OURO'),obra('OC',2,'porto','ATAQUE POR MAR'),
    [meu.guerra[0],meu.guerra[1],CFG.custoNavio,()=>acaoPoe('navio'),!podeNavio(JOGADOR,null),'NAVIO DE GUERRA',0,pondo==='navio'],
    temSilo?[meu.icone[0],meu.icone[1],CFG.custoBomba,acaoEspecial,mirando||!podeBomba(JOGADOR,null),meu.nomeEsp,0,mirando]:[meu.predio[0],meu.predio[1],CFG.custoSilo,acaoEspecial,eu.ouro>=CFG.custoSilo,'LIBERA '+meu.nomeEsp,0,pondo==='silo']];
  const iw=2*(placa.w+3)+7+itens.length*(slot.w+4)-4,dw=iw+24,dh=slot.h+7+11+12,dx=Math.round(W/2-dw*E/2),dy=H-(dh+4)*E,dhp=0;
  const casa=(x,ys,grp,i,preco,tecla,f,pode,feito,dica,qt,ativo)=>{pecaXY(g,'UI',pode||feito?2:1,x,ys,E);if(ativo){g.fillStyle='#ffe064';g.fillRect(x-2*E,ys-2*E,(slot.w+4)*E,2*E);g.fillRect(x-2*E,ys+slot.h*E,(slot.w+4)*E,2*E);g.fillRect(x-2*E,ys,2*E,slot.h*E);g.fillRect(x+slot.w*E,ys,2*E,slot.h*E)}const q=P[grp][i],k=Math.min((slot.w-10)/q.w,(slot.h-10)/q.h)*E;if(!pode&&!feito)g.globalAlpha=.55;g.drawImage(atlas,q.x,q.y,q.w,q.h,Math.round(x+slot.w*E/2-q.w*k/2),Math.round(ys+slot.h*E/2-q.h*k/2),Math.round(q.w*k),Math.round(q.h*k));g.globalAlpha=1;
    if(feito){const cx=x+(slot.w-11)*E,cy=ys+(slot.h-10)*E;g.fillStyle='#1a1410';g.fillRect(cx-E,cy-E,10*E,9*E);g.fillStyle='#4ad04a';for(let j=0;j<3;j++)g.fillRect(cx+j*E,cy+(3+j)*E,2*E,2*E);for(let j=0;j<5;j++)g.fillRect(cx+(3+j)*E,cy+(5-j)*E,2*E,2*E)}
    else{const sp=preco?fmt(preco):'-',w=(9+sp.length*6)*E;moedinha(x+slot.w*E/2-w/2,ys+(slot.h+3)*E,E);texto(g,sp,x+slot.w*E/2-w/2+9*E,ys+(slot.h+3)*E,E,pode?'#ffde6e':'#c8a890',ESC)}
    if(qt){g.fillStyle='#1a1410';g.fillRect(x+(slot.w-11)*E,ys+(slot.h-12)*E,9*E,10*E);texto(g,String(qt),x+(slot.w-9)*E,ys+(slot.h-10)*E,E,'#ffde6e',null)}
    botoes.push({x,y:ys,w:slot.w*E,h:slot.h*E,f});if(dica&&rato.x>=x&&rato.x<x+slot.w*E&&rato.y>=ys&&rato.y<ys+slot.h*E)dicaB=[dica,x+slot.w*E/2,ys]};
  {nove(g,'UI2',0,dx,dy,dw,dh,14,10,E);let x=dx+12*E;const ys=dy+7*E;
    CFG.fracoes.forEach((f,i)=>{const px=x+(i%2)*(placa.w+3)*E,yy=ys+(2+(i>>1)*(placa.h+2))*E;pecaXY(g,'UI',3,px,yy,E);if(i===fracI){g.fillStyle='rgba(246,204,70,.85)';g.fillRect(px+3*E,yy+3*E,(placa.w-6)*E,(placa.h-6)*E)}
      texto(g,Math.round(f*100)+'%',px+(placa.w/2+1)*E,yy+(placa.h/2-3)*E,E,TINTA,null,true);botoes.push({x:px,y:yy,w:placa.w*E,h:placa.h*E,f:()=>fracI=i})});
    x+=(2*(placa.w+3)+7)*E;let ni=0;for(const [grp,i,preco,f,pode,dica,qt,ativo] of itens){slotX[ni++]=x+slot.w*E/2;casa(x,ys,grp,i,preco,'',f,pode,false,dica,qt,ativo);x+=(slot.w+4)*E}}
  if(dicaB){const [s,cx,cy]=dicaB,w=s.length*6+14,bx=Math.max(2*E,Math.min(W-(w+2)*E,Math.round(cx-w*E/2)));nove(g,'UI2',2,bx,cy-24*E,w,19,10,10,E);texto(g,s,bx+w*E/2,cy-18*E,E,'#96e896',ESC,true)}
  if(guia.p===2&&!pondo&&!fim&&eu.vivo&&eu.ouro>=menor('fab')&&menor('fab')>0)seta(slotX[3],dy-2*E-Math.abs(Math.sin(performance.now()/250))*10);
  // o que está sendo colocado segue o mouse
  if(pondo&&rato.x>=0&&rato.y<dy){const q=pondo==='navio'?meu.guerra:pondo==='silo'?meu.predio:pondo==='forte'?['FT',1]:['OC',OBRAS[pondo].peca],f=P[q[0]][q[1]];g.globalAlpha=.8;g.drawImage(atlas,f.x,f.y,f.w,f.h,Math.round(rato.x-f.w/2),Math.round(rato.y-f.h/2),f.w,f.h);g.globalAlpha=1}
  // avisos (meio, embaixo do relógio) e dica da região sob o mouse
  let yv=(sino.h+bar.h+34)*E;if(W<1250)yv=Math.max(yv,yg+4*E);for(const a of avisos.slice(-4)){g.globalAlpha=Math.min(1,a.t);texto(g,a.s,W/2,yv,E,a.cor,ESC,true);g.globalAlpha=1;yv+=11*E}
  const r=regs[sobre];if(r&&!pondo&&(r.dono!==JOGADOR||mirando)&&!intro&&rato.x>=0&&!rato.arrastou&&!botoes.some(b=>rato.x>=b.x&&rato.x<b.x+b.w&&rato.y>=b.y&&rato.y<b.y+b.h)){const dono=r.dono>=0?civs[r.dono].nome:'TRIBO LIVRE',meu=r.dono===JOGADOR,m=podeAtacar(JOGADOR,r),def=defV(r),atq=Math.floor(eu.tropas*CFG.fracoes[fracI]*(pv(JOGADOR).ataque||1)),l1=r.nome+' ('+(meu?'SUA':dono)+')';let l2,l3,c3;
    if(mirando){l2='FORTE '+r.nivel+'  DEFESA '+fmt(def);const pb=podeBomba(JOGADOR,r);l3=pb||'CLIQUE: LANÇAR A BOMBA';c3=pb?'#ff9a7a':'#ffde6e'}
    else if(meu){l2='DEFESA '+fmt(def)+'  +'+(CFG.ouroPorRegiao+CFG.ouroPorNivel*r.nivel)+' OURO/S';l3='FORTE '+r.nivel;c3='#96e896'}
    else if(m){l2='FORTE '+r.nivel+'  DEFESA '+fmt(def);l2='DEFESA '+fmt(def);l3=m==='PROTEGIDA'?'PROTEGIDA '+Math.ceil(CFG.protecao-tempo)+'S':m;c3='#ff9a7a'}
    else{l2=fmt(atq)+' X '+fmt(def);l3=atq>def?'VENCE':'PERDE';c3=atq>def?'#96e896':'#ff9a7a'}
    const w=Math.max(l1.length,l2.length,l3.length)*6+10,tx=Math.max(0,Math.min(W-(w+6)*E,rato.x+14)),ty=Math.min(H-(dh+dhp+50)*E,rato.y+16);nove(g,'UI2',2,tx,ty,w,40,10,10,E);texto(g,l1,tx+6*E,ty+6*E,E,r.dono>=0?hex(civs[r.dono].cor.map(v=>Math.min(255,v*1.25+40))):CLARO,ESC);texto(g,l2,tx+6*E,ty+17*E,E,CLARO,ESC);texto(g,l3,tx+6*E,ty+28*E,E,c3,ESC)}
  if(intro&&!fim){g.fillStyle='rgba(10,8,6,.62)';g.fillRect(0,0,W,H);const L=[['VOCÊ É '+eu.nome+', A COR DESTA FAIXA',hex(eu.cor.map(v=>Math.min(255,v*1.2+50)))],['',0],['ONDE ESTOU: SUAS TERRAS TÊM A BORDA DA SUA',CLARO],['COR. A SETA VOCÊ MARCA A SUA CAPITAL (TECLA C).',CLARO],['',0],['TROPAS: A RESERVA ENCHE SOZINHA. MAIS TERRAS',CLARO],['E FORTES MAIORES AUMENTAM O LIMITE.',CLARO],['',0],['OURO: CADA TERRA RENDE OURO POR SEGUNDO.',CLARO],['GASTE EMBAIXO: TROPA, FORTE, SILO, BOMBA, NAVIO.',CLARO],['',0],['ATACAR: ESCOLHA O % E CLIQUE NUMA TERRA VIZINHA.',CLARO],['SE O SEU ATAQUE FOR MAIOR QUE A DEFESA DELA,',CLARO],['VOCÊ VENCE. PLACA VERDE: VENCE. VERMELHA: PERDE.',CLARO],['',0],['DEFENDER: A DEFESA É O FORTE MAIS 30% DA SUA',CLARO],['RESERVA. NÃO GASTE TUDO ATACANDO.',CLARO],['',0],['VENCER: 60% DO MUNDO, OU MAIS TERRAS AOS 35 MIN.',CLARO]];
    const cw=50*6+24,ch=L.length*10+44,cx=Math.round(W/2-cw*E/2),cy=Math.round(H/2-ch*E/2);nove(g,'UI2',2,cx,cy,cw,ch,10,10,E);g.fillStyle=hex(eu.cor);g.fillRect(cx+10*E,cy+8*E,(cw-20)*E,13*E);g.fillStyle='rgba(255,255,255,.25)';g.fillRect(cx+10*E,cy+8*E,(cw-20)*E,E);
    L.forEach(([s,c],i)=>{if(s)texto(g,s,i?cx+12*E:W/2,cy+(i?16:11)*E+i*10*E,E,i?c:'#fff',ESC,!i)});texto(g,tempo>0?'CLIQUE PARA VOLTAR AO JOGO':'CLIQUE PARA COMEÇAR',W/2,cy+(ch-16)*E,E,Math.floor(performance.now()/400)%2?'#ffde6e':'#96e896',ESC,true)}
  if(fim){g.fillStyle='rgba(10,8,6,.6)';g.fillRect(0,0,W,H);texto(g,fim.venceu?'VITÓRIA!':'DERROTA',W/2,H/2-30*E,E*3,fim.venceu?'#ffde6e':'#ff6a5a',ESC,true);texto(g,fim.motivo,W/2,H/2+4*E,E,CLARO,ESC,true);texto(g,'VOCÊ FICOU COM '+eu.regioes+' DE '+regs.length+' TERRAS',W/2,H/2+16*E,E,CLARO,ESC,true);texto(g,'CLIQUE PARA JOGAR DE NOVO',W/2,H/2+32*E,E,'#96e896',ESC,true)}}

// ================= laço =================
let antes=0;
function laco(agora){const dt=Math.min(.1,(agora-antes)/1000||0);antes=agora;
  for(let i=0;i<vel;i++)passo(dt);
  // rolar a câmera encostando o mouse na borda não: só arrastar. Região sob o mouse:
  sobre=rato.arrastou?-1:regiaoEm(rato.x,rato.y);
  desenhaMundo();desenhaHUD();requestAnimationFrame(laco)}
window.G={desenhaMundo,campo,tipoEm2:tipoEm,escolhe,JUSTO,refaz:()=>{refazCapitais();preparaPecas();novaPartida()},set obs(v){obs=v},OBRAS,constroi,podeObra,acaoPoe,nv,custoDe,get pondo(){return pondo},set sel(v){selecionada=v},get escolha(){return escolha},abreEscolha:()=>novaPartida(),POVOS,get jogador(){return JOGADOR},get regs(){return regs},get civs(){return civs},get exercitos(){return exercitos},get lutas(){return lutas},get bombas(){return bombas},get navios(){return navios},get mercantes(){return mercantes},compraNavio,moveNavio,caminho,tipoEm,get explosoes(){return explosoes},constroiSilo,lancaBomba,podeBomba,get tempo(){return tempo},get fim(){return fim},cam,CFG,passo,ataca,evoluiForte,compraTropa,novaPartida:()=>novaPartida(true),teto,renda,defesaDe,podeAtacar,set vel(v){vel=v},set pausa(v){pausa=v},set intro(v){intro=v},get guia(){return guia}};
inicia().catch(e=>{console.error('[jogo]',e);g.fillStyle='#fff';g.font='16px monospace';g.fillText('Erro ao carregar: '+e,20,40)});
