"""Mundo grande gerado por código (terreno.py), visto de longe: 1 ponto do mundo = 1 ponto de tela, peças no tamanho do desenho.
Gera mundo_inteiro.png e conceito_mundo_tela.png (um pedaço na tela, com HUD e minimapa)."""
import sys, math, random; sys.path.insert(0,'.')
from bonecos import *
from scipy import ndimage
from scipy.spatial import cKDTree
from PIL import ImageDraw
import mapa, hud, terreno
random.seed(11); np.random.seed(11)
CIVS=[('Roma',(206,52,44),'R'),('Nordicos',(60,110,210),'N'),('Deserto',(240,200,60),'D'),('Magos',(170,80,200),'M'),('Estepe',(235,130,30),'D'),('Selva',(60,170,70),'N'),
      ('Ferro',(90,96,110),'R'),('Coral',(240,120,150),'D'),('Gelo',(120,210,230),'N'),('Brasa',(150,40,30),'R'),('Musgo',(120,140,40),'M'),('Anil',(40,60,150),'M'),('Cobre',(180,110,70),'D'),('Jade',(40,150,130),'N'),
      ('Areia',(200,170,120),'D'),('Vinho',(120,30,70),'R'),('Ceu',(90,170,240),'N'),('Oliva',(90,110,50),'M')]
NEUTRO=(235,225,205)
ESP=175      # distância mínima entre fortes (pontos): quanto maior, mais espaço entre tudo
def gera(semente=3):
    t,terra,bio=terreno.gera(semente,f=2); H,W=terra.shape; massa,nmassa=ndimage.label(terra)
    dist=ndimage.distance_transform_edt(terra); cand=np.argwhere(dist>26); np.random.shuffle(cand); seeds=[]
    for y,x in cand[:400000]:
        if all((y-sy)**2+(x-sx)**2>ESP**2 for sy,sx in seeds): seeds.append((y,x))
    for m in range(1,nmassa+1):
        if not any(massa[y,x]==m for y,x in seeds):
            ys,xs=np.where(massa==m)
            if len(ys)>3000: i=np.argmax(dist[ys,xs]); seeds.append((ys[i],xs[i]))
    seeds=np.array(seeds); print('regioes:',len(seeds),'massas:',nmassa)
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32); py=yy+np.sin(yy/46+1)*14+np.cos(xx/60+2)*14; px=xx+np.sin(xx/42+yy/34)*16+np.cos(yy/22)*8
    reg=np.full((H,W),-1,np.int32)
    for m in range(1,nmassa+1):
        ids=[i for i,(y,x) in enumerate(seeds) if massa[y,x]==m]
        if not ids: continue
        mk=massa==m; _,q=cKDTree(seeds[ids]).query(np.c_[py[mk],px[mk]]); reg[mk]=np.array(ids)[q]
    dono=np.full(len(seeds),-1); caps=[]
    for i in np.argsort(-dist[seeds[:,0],seeds[:,1]]):
        if len(caps)>=len(CIVS): break
        if all(np.hypot(*(seeds[i]-seeds[c]))>ESP*2.3 for c in caps): caps.append(i)
    for k,c in enumerate(caps):
        dono[c]=k; mesma=[i for i in range(len(seeds)) if massa[tuple(seeds[i])]==massa[tuple(seeds[c])] and dono[i]<0]
        for i in sorted(mesma,key=lambda i:np.hypot(*(seeds[i]-seeds[c])))[:random.choice([2,3,3,4])]:
            if np.hypot(*(seeds[i]-seeds[c]))<ESP*1.9: dono[i]=k
    return t,terra,bio,reg,seeds,dono,caps
def desenha(t,terra,bio,reg,seeds,dono,caps,P):
    out=np.array(t).astype(np.float32); pol=np.zeros(out.shape,np.uint8); pol[...]=(28,98,112); objs=ndimage.find_objects(reg+1)
    for i in range(len(seeds)):
        sl=objs[i]
        if sl is None: continue
        sl=(slice(max(0,sl[0].start-2),sl[0].stop+2),slice(max(0,sl[1].start-2),sl[1].stop+2)); m=reg[sl]==i
        cor=np.array(CIVS[dono[i]][1] if dono[i]>=0 else NEUTRO,np.float32); eh=dono[i]>=0; o=out[sl]
        borda=m&~ndimage.binary_erosion(m,iterations=4 if eh else 2)
        if eh: o[m]=o[m]*.86+cor*.14
        o[borda]=o[borda]*(.15 if eh else .45)+cor*(.85 if eh else .55)
        lin=ndimage.binary_dilation(m,iterations=1)&~m&(reg[sl]>=0); o[lin]=o[lin]*.4
        pol[sl][m]=cor if eh else (176,166,150)
    bg=Image.fromarray(out.clip(0,255).astype('uint8')).convert('RGBA'); d=ImageDraw.Draw(bg)
    def put(s,x,y,flip=False,sombra=True):
        if flip: s=s.transpose(Image.FLIP_LEFT_RIGHT)
        if sombra:
            sh=Image.new('RGBA',(s.width+6,8),(0,0,0,0)); ImageDraw.Draw(sh).ellipse((3,0,s.width+3,7),fill=(0,0,0,70)); bg.alpha_composite(sh,(max(0,int(x-s.width//2-3)),max(0,int(y-4))))
        bg.alpha_composite(s,(max(0,int(x-s.width//2)),max(0,int(y-s.height))))
    def rota(p,q,cor):
        n=int(math.hypot(q[0]-p[0],q[1]-p[1])//12)
        for i in range(1,n):
            x,y=p[0]+(q[0]-p[0])*i/n,p[1]+(q[1]-p[1])*i/n; d.rectangle((x-3,y-3,x+2,y+2),fill=(30,24,20,255)); d.rectangle((x-2,y-2,x+1,y+1),fill=tuple(cor)+(255,))
    it=[]; sxy=seeds[:,::-1].astype(float)
    # natureza por bioma, longe da costa, dos fortes e umas das outras
    NAT=P['NAT']; dter=ndimage.distance_transform_edt(terra); rng=np.random.default_rng(5)
    regra={'floresta':([0,0,1],44),'grama':([1,1,5],86),'selva':([2,2,1],46),'rocha':([3,3,5],54),'neve':([4,4,5],64),'tundra':([0,5],80),'deserto':([6,5],92),'estepe':([5,1],96),'roxo':([7,7,5],66)}
    cand=np.argwhere(dter>12); rng.shuffle(cand); grade={}; postos=[]
    for y,x in cand[:260000]:
        quais,esp=regra[terreno.ORD[bio[y,x]]]; gy,gx=y//100,x//100
        perto=[p for a in (-1,0,1) for b in (-1,0,1) for p in grade.get((gy+a,gx+b),[])]
        if any((y-py)**2+(x-px)**2<esp**2 for py,px in perto): continue
        if ((seeds[:,0]-y+10)**2+(seeds[:,1]-x)**2).min()<70**2: continue
        grade.setdefault((gy,gx),[]).append((y,x)); postos.append((y,x,int(rng.choice(quais))))
    for y,x,k in postos: it.append((y,NAT[k],x,y,bool(rng.integers(2)),False))
    for i in range(len(seeds)):
        nv=(4 if i in caps[:6] else 3) if i in caps else (random.choice([1,2,2]) if dono[i]>=0 else random.choice([1,1,2]))
        cor=CIVS[dono[i]][1] if dono[i]>=0 else (150,140,125); it.append((sxy[i][1]+20,mapa.tinge(P['FT'][nv-1],cor),sxy[i][0],sxy[i][1]+20,False,True))
    pares=cKDTree(seeds).query_pairs(ESP*1.5); lutas=marchas=0
    for a,b in sorted(pares):
        ea,eb=dono[a]>=0,dono[b]>=0
        if ea and eb and dono[a]!=dono[b] and random.random()<.75:
            A,B=P[CIVS[dono[a]][2]],P[CIVS[dono[b]][2]]; mx,my=(sxy[a]+sxy[b])/2; L,Rr=(A,B) if sxy[a][0]<sxy[b][0] else (B,A)
            it+=[(my,L[5 if len(L)>5 else 3],mx-18,my,True,True),(my+1,Rr[5 if len(Rr)>5 else 3],mx+18,my+1,False,True),(my+18,L[4 if len(L)>5 else 2],mx-30,my+18,True,True),(my+19,Rr[4 if len(Rr)>5 else 2],mx+32,my+19,False,True)]; lutas+=1
        elif (ea!=eb) and marchas<40 and random.random()<.45:
            c,n_=(a,b) if ea else (b,a); A=P[CIVS[dono[c]][2]]; p,q=sxy[c]+np.array([0,8]),sxy[n_]+np.array([0,8]); rota(p,q,CIVS[dono[c]][1]); mx,my=p+(q-p)*.55; flip=q[0]>p[0]
            for j,(dx,dy) in enumerate([(0,0),(18,10),(-17,11)]): it.append((my+dy,A[1+j%3 if len(A)>5 else j%2],mx+dx,my+dy,flip,True))
            marchas+=1
    for q in sorted(it,key=lambda v:v[0]): put(*q[1:])
    longe=ndimage.distance_transform_edt(~terra); cand=np.argwhere((longe>40)&(longe<110)); np.random.shuffle(cand); nav=[]
    for y,x in cand[:200000]:
        if len(nav)>=46: break
        if all((y-py)**2+(x-px)**2>250**2 for py,px in nav): nav.append((y,x))
    for i,(y,x) in enumerate(nav): put(P['NAV'][random.choice([0,0,1,1,2])],x+random.randint(-20,20),y+20,random.random()<.5,False)
    print('natureza',len(postos),'lutas',lutas,'marchas',marchas,'navios',len(nav)); return bg,pol
if __name__=='__main__':
    P=mapa.pecas(); P['NAT']=folha_obj('o_natureza',8,esc=1,limpa=False)
    t,terra,bio,reg,seeds,dono,caps=gera(); bg,pol=desenha(t,terra,bio,reg,seeds,dono,caps,P); bg.convert('RGB').save('mundo_inteiro.png')
    bg.convert('RGB').resize((1536,1024),Image.LANCZOS).save('mundo_inteiro_reduzido.png')
    cx,cy=seeds[caps[0]][1],seeds[caps[0]][0]+20; x0=int(min(max(cx-768,0),bg.width-1536)); y0=int(min(max(cy-512,0),bg.height-1024)); tela=bg.crop((x0,y0,x0+1536,y0+1024))
    mm=Image.fromarray(pol).resize((264,176),Image.BOX); k=264/bg.width; ImageDraw.Draw(mm).rectangle((x0*k,y0*k,(x0+1536)*k-1,(y0+1024)*k-1),outline=(255,255,255))
    K=folha_obj('o_hud2',4,esc=1); S_=max(K[1:],key=lambda s:s.height); CH=max([s for s in K[1:] if s is not S_],key=lambda s:s.height)
    quadro=hud.nove(CH,132+12,88+12,10,10).resize(((132+12)*2,(88+12)*2),Image.NEAREST)
    o=hud.monta(mapa.pecas(),tela,'conceito_mundo_tela.png').convert('RGBA'); qx,qy=1536-quadro.width-8,8; o.alpha_composite(quadro,(qx,qy)); o.alpha_composite(mm.convert('RGBA'),(qx+12,qy+12)); o.convert('RGB').save('conceito_mundo_tela.png')
