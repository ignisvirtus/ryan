// ferramenta de equilíbrio: roda partidas só de bots e resume. No console: await import('./mede.js'); tenta(18)
window.mede=(N)=>{G.obs=true;const pv={},civ={};let erro=null,v10=0,v20=0,vF=0,mx=0;const K=G.civs.length;
  for(let j=0;j<N;j++){G.escolhe(j%K);G.pausa=false;G.civs[G.jogador].bot=true;let s10=null,s20=null;
    try{for(let i=0;i<21000&&!G.fim;i++){G.passo(.1);if(i===6000)s10=G.civs.map(c=>c.regioes);if(i===12000)s20=G.civs.map(c=>c.regioes)}}catch(e){erro=String(e.stack)}
    const fim=G.civs.map(c=>c.regioes);s10=s10||fim;s20=s20||fim;mx+=Math.max(...fim);
    for(const c of G.civs){const p=pv[c.tropa]=pv[c.tropa]||{n:0,r10:0,fim:0};p.n++;p.r10+=s10[c.i];p.fim+=fim[c.i];v10+=s10[c.i]>0;v20+=s20[c.i]>0;vF+=fim[c.i]>0;const q=civ[c.i]=civ[c.i]||[c.tropa,0,0];q[1]+=fim[c.i];q[2]+=s10[c.i]}}
  G.abreEscolha();const f=v=>v.toFixed(1),m=Object.values(civ).map(q=>q[1]/N),m10=Object.values(civ).map(q=>q[2]/N);
  return{erro,vivos:'10min '+f(v10/N)+' 20min '+f(v20/N)+' fim '+f(vF/N),maior:f(mx/N),povos:Object.entries(pv).map(([k,p])=>k+p.n/N+' '+f(p.r10/p.n)+'/'+f(p.fim/p.n)).join('  '),
    vagas:'aos10: min '+f(Math.min(...m10))+' max '+f(Math.max(...m10))+' | fim: min '+f(Math.min(...m))+' max '+f(Math.max(...m))+' abaixo de 1,5: '+m.filter(x=>x<1.5).length,
    civ:Object.entries(civ).map(([i,q])=>i+q[0]+f(q[2]/N)+'/'+f(q[1]/N)).join(' ')}};
window.tenta=(N=18)=>{const r=mede(N);return r.vivos+' maior '+r.maior+' | '+r.povos+'\n '+r.vagas+'\n '+r.civ+(r.erro?' ERRO '+r.erro:'')};
