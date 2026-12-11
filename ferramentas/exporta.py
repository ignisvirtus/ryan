"""Exporta para o jogo (pasta jogo/dados): terreno, mapa de regiões, dados do mundo e o atlas de peças.
Uso: python exporta.py PASTA_DE_SAIDA   (rodar na pasta onde estão as folhas .png)"""
import sys, json, os; sys.path.insert(0,'.')
from bonecos import *
from scipy import ndimage
from scipy.spatial import cKDTree
import mundo, terreno
OUT=sys.argv[1] if len(sys.argv)>1 else 'dados'; os.makedirs(OUT,exist_ok=True)
t,terra,bio,reg,seeds,dono,caps=mundo.gera(); H,W=terra.shape
t.save(os.path.join(OUT,'mundo.png'))
# mapa de regiões: R,G = id (65535 = mar); B = distância até a borda da região (0..255)
viz=np.zeros((H,W),bool)
viz[1:,:]|=reg[1:,:]!=reg[:-1,:]; viz[:-1,:]|=reg[:-1,:]!=reg[1:,:]; viz[:,1:]|=reg[:,1:]!=reg[:,:-1]; viz[:,:-1]|=reg[:,:-1]!=reg[:,1:]
d=ndimage.distance_transform_edt(~(viz&(reg>=0))); d[reg<0]=0
rid=np.where(reg>=0,reg,65535).astype(np.uint16); m=np.dstack([(rid&255).astype('uint8'),(rid>>8).astype('uint8'),np.clip(d,0,255).astype('uint8')])
Image.fromarray(m,'RGB').save(os.path.join(OUT,'regioes.png'))
# vizinhança por terra (regiões que se tocam) e por mar (costeiras próximas em outra massa de terra)
massa,_=ndimage.label(terra); n=len(seeds); vt=[set() for _ in range(n)]
for a,b in ((reg[1:,:],reg[:-1,:]),(reg[:,1:],reg[:,:-1])):
    mk=(a!=b)&(a>=0)&(b>=0); pares=np.unique(np.c_[a[mk],b[mk]],axis=0)
    for i,j in pares: vt[i].add(int(j)); vt[j].add(int(i))
dmar=ndimage.distance_transform_edt(terra); costa=[bool((dmar[reg==i]<=3).any()) for i in range(n)]
ms=[int(massa[tuple(s)]) for s in seeds]; vm=[set() for _ in range(n)]
for i in range(n):
    if not costa[i]: continue
    cand=sorted([(float(np.hypot(*(seeds[i]-seeds[j]))),j) for j in range(n) if costa[j] and ms[j]!=ms[i]])
    for dist,j in cand[:2]:
        if dist<620: vm[i].add(j); vm[j].add(i)
objs=ndimage.find_objects(reg+1)
regs=[dict(id=i,x=int(seeds[i][1]),y=int(seeds[i][0]),massa=ms[i],bioma=terreno.ORD[bio[tuple(seeds[i])]],terra=sorted(vt[i]),mar=sorted(vm[i]-vt[i]),area=int((reg==i).sum()),
           caixa=[int(objs[i][1].start),int(objs[i][0].start),int(objs[i][1].stop),int(objs[i][0].stop)],dono=int(dono[i]),capital=bool(i in caps)) for i in range(n)]
# natureza (mesma regra do conceito)
dter=dmar; rng=np.random.default_rng(5); regra={'floresta':([0,0,1],44),'grama':([1,1,5],86),'selva':([2,2,1],46),'rocha':([3,3,5],54),'neve':([4,4,5],64),'tundra':([0,5],80),'deserto':([6,5],92),'estepe':([5,1],96),'roxo':([7,7,5],66)}
cand=np.argwhere(dter>12); rng.shuffle(cand); grade={}; nat=[]
for y,x in cand[:260000]:
    quais,esp=regra[terreno.ORD[bio[y,x]]]; gy,gx=y//100,x//100
    if any((y-py)**2+(x-px)**2<esp**2 for a in (-1,0,1) for b in (-1,0,1) for py,px in grade.get((gy+a,gx+b),[])): continue
    if ((seeds[:,0]-y+10)**2+(seeds[:,1]-x)**2).min()<70**2: continue
    grade.setdefault((gy,gx),[]).append((y,x)); nat.append([int(x),int(y),int(rng.choice(quais)),int(rng.integers(2))])
# atlas: todas as peças num PNG, com a caixa de cada uma
grupos=dict(R=folha3('p_romano',esc=1),OF=folha3('p_oficial',esc=1),N=folha3('p_nordico2',esc=1),D=folha3('p_deserto',esc=1),M=folha3('p_mago',esc=1),FT=folha_obj('o_forte',4,esc=1),
            NAV=folha3('o_navios',cols=2,lins=2,esc=1),OB=folha_obj('o_fim',8,esc=1),NAT=folha_obj('o_natureza',8,esc=1,limpa=False),UI=folha_obj('o_hud',8,esc=1),UI2=folha_obj('o_hud2',4,esc=1),
            PV=folha_obj('o_povos',8,esc=1,limpa=False),NV=folha_obj('o_navios2',8,esc=1,limpa=False,roxo=True),OC=folha_obj('o_obras',8,esc=1),AR=folha_obj('o_armas',8,esc=1),S=folha3('p_selva',esc=1),T=folha3('p_montanha',esc=1),PV2=folha_obj('o_povos2',8,esc=1))
AW=1024; x=y=lin=0; pos={}
for g,fs in grupos.items():
    pos[g]=[]
    for s in fs:
        if x+s.width+2>AW: x=0; y+=lin+2; lin=0
        pos[g].append([x,y,s.width,s.height]); x+=s.width+2; lin=max(lin,s.height)
atlas=Image.new('RGBA',(AW,y+lin+2),(0,0,0,0))
for g,fs in grupos.items():
    for s,(px,py,w,h) in zip(fs,pos[g]): atlas.alpha_composite(s,(px,py))
atlas.save(os.path.join(OUT,'atlas.png'))
civs=[dict(nome=c[0],cor=list(c[1]),tropa=c[2]) for c in mundo.CIVS]
json.dump(dict(w=W,h=H,regioes=regs,natureza=nat,atlas=pos,civs=civs),open(os.path.join(OUT,'mundo.json'),'w'),separators=(',',':'))
print('regioes',n,'natureza',len(nat),'atlas',atlas.size,'vizinhos por terra (média) %.1f'%np.mean([len(v) for v in vt]),'por mar',sum(len(v) for v in vm)//2)
