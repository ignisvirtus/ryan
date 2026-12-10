"""Conceito da tela do mapa: terreno + contorno dos donos + fortes/exércitos/navios. HUD à parte (hud_min)."""
import sys, math; sys.path.insert(0,'.')
from bonecos import *
from scipy import ndimage
from PIL import ImageDraw, ImageFont
COR={'r':(206,52,44),'b':(60,110,210),'o':(235,130,30),'y':(240,200,60),'g':(60,170,70),'p':(170,80,200),'n':(235,225,205)}
def pecas():
    return dict(R=folha3('p_romano',esc=1),OF=folha3('p_oficial',esc=1),N=folha3('p_nordico2',esc=1),D=folha3('p_deserto',esc=1),M=folha3('p_mago',esc=1),
                FT=folha_obj('o_forte',4,esc=1),NAV=folha3('o_navios',cols=2,lins=2,esc=1),OB=folha_obj('o_fim',8,esc=1))
def tinge(s,cor):
    a=np.array(s).astype(int); r,g,b=a[...,0],a[...,1],a[...,2]; m=(r>150)&(g<95)&(b<95)&(a[...,3]>0); k=r[m]/210.
    for i in range(3): a[...,i][m]=np.clip(cor[i]*k,0,255)
    return Image.fromarray(a.astype('uint8'),'RGBA')
def mundo(P):
    R,OF,N,D,M,FT,NAV,OB=(P[k] for k in ('R','OF','N','D','M','FT','NAV','OB'))
    pol=np.array(Image.open('bg_mapa_limpo.png').convert('RGB')).astype(int); r,g,b=pol[...,0],pol[...,1],pol[...,2]
    mar=(abs(r-86)<28)&(abs(g-140)<28)&(abs(b-155)<30); terra=~mar&~(pol.sum(2)<200)
    lb,n=ndimage.label(ndimage.binary_erosion(terra,iterations=2)); out=np.array(Image.open('bg_mapa_terreno.png').convert('RGB')).astype(float)
    ref={'r':(225,90,80),'b':(95,140,195),'o':(245,150,60),'y':(250,205,95),'g':(140,175,95),'p':(180,110,190),'n':(190,170,150)}
    for k in range(1,n+1):
        m=lb==k
        if m.sum()<1500: continue
        c=pol[m].mean(0); t=min(ref,key=lambda q:sum((c[i]-ref[q][i])**2 for i in range(3))); cor=np.array(COR[t],float)
        cheio=ndimage.binary_dilation(m,iterations=3); borda=cheio&~ndimage.binary_erosion(cheio,iterations=5 if t!='n' else 3)
        if t!='n': out[cheio]=out[cheio]*.86+cor*.14
        out[borda]=out[borda]*(.15 if t!='n' else .4)+cor*(.85 if t!='n' else .6)
        lin=ndimage.binary_dilation(cheio,iterations=1)&~cheio; out[lin]=out[lin]*.35
    bg=Image.fromarray(out.clip(0,255).astype('uint8')).convert('RGBA'); d=ImageDraw.Draw(bg)
    def put(s,x,y,flip=False,sombra=True):
        if flip: s=s.transpose(Image.FLIP_LEFT_RIGHT)
        if sombra:
            sh=Image.new('RGBA',bg.size,(0,0,0,0)); ImageDraw.Draw(sh).ellipse((x-s.width*.4,y-4,x+s.width*.4,y+4),fill=(0,0,0,70)); bg.alpha_composite(sh)
        bg.alpha_composite(s,(int(x-s.width//2),int(y-s.height)))
    def rota(p,q,cor):
        n=int(math.hypot(q[0]-p[0],q[1]-p[1])//12)
        for i in range(n):
            t=i/n; x,y=p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t; d.rectangle((x-3,y-3,x+2,y+2),fill=(30,24,20,255)); d.rectangle((x-2,y-2,x+1,y+1),fill=cor+(255,))
    fortes=[('r',430,200,4),('r',390,310,2),('r',470,440,3),('n',590,180,1),('n',590,330,1),('n',360,500,1),('n',830,350,2),('n',1040,580,1),('n',960,700,1),('n',730,780,2),('n',680,900,1),
     ('b',740,240,2),('b',930,200,3),('b',1110,190,2),('b',990,340,1),('o',1180,340,3),('o',1020,460,1),('o',1200,490,2),('y',660,420,2),('y',730,540,4),('y',880,500,2),('y',640,660,1),('y',840,650,2),
     ('g',520,560,2),('g',310,640,3),('g',450,680,1),('g',560,780,2),('g',350,780,1),('p',1130,670,2),('p',870,820,1),('p',1010,840,3)]
    it=[]
    rota((450,330),(560,330),COR['r']); rota((500,440),(600,440),COR['r']); rota((760,540),(580,560),COR['y']); rota((960,230),(1130,300),COR['b'])
    for c,x,y,nv in fortes: it.append((y,tinge(FT[nv-1],COR[c] if c!='n' else (150,140,125)),x,y,False,True))
    for i,(x,y) in enumerate([(520,345),(545,330),(500,330)]): it.append((y,R[1+i],x,y,True,True))
    it+=[(455,OF[5],560,455,True,True),(455,D[5],610,457,False,True),(470,R[4],540,472,True,True),(472,D[4],628,474,False,True)]
    for i,(x,y) in enumerate([(640,560),(665,575),(615,575)]): it.append((y,D[1+i],x,y,False,True))
    for i,(x,y) in enumerate([(1060,760),(1085,775)]): it.append((y,M[4+i],x,y,False,True))
    for i,(x,y) in enumerate([(1060,290),(1085,300)]): it.append((y,N[i],x,y,True,True))
    it+=[(720,OB[5],400,720,False,True),(880,OB[7],1060,880,False,True)]
    for q in sorted(it,key=lambda t:t[0]): put(*q[1:])
    for s,x,y,f in [(NAV[0],1330,330,True),(NAV[0],1390,390,True),(NAV[1],190,440,False),(NAV[2],150,330,False),(NAV[1],1260,760,False)]: put(s,x,y,f,False)
    put(OB[2],930,640,False,False)
    return bg
