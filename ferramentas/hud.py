"""HUD da tela do mapa: peças das folhas o_hud/o_hud2 + fonte em pixel. Uso: python hud.py -> conceito_mapa5.png"""
import sys; sys.path.insert(0,'.')
from mapa import *
from fonte import texto, largura
def nove(s,w,h,cx,cy):
    """estica o miolo (9 fatias): cantos intactos, bordas repetidas"""
    a=np.array(s); H_,W_=a.shape[:2]; ix=list(range(cx))+[cx+(i%max(1,W_-2*cx)) for i in range(w-2*cx)]+list(range(W_-cx,W_)); iy=list(range(cy))+[cy+(i%max(1,H_-2*cy)) for i in range(h-2*cy)]+list(range(H_-cy,H_))
    return Image.fromarray(a[np.ix_(iy,ix)],'RGBA')
def monta(P,bg,saida):
    U=folha_obj('o_hud',8,esc=1); BAR,SLOT,SLOTS,PLACA,MOEDA,ELMO,ESP,BAND=U
    K=folha_obj('o_hud2',4,esc=1); DOCK=K[0]; SINO=max(K[1:],key=lambda s:s.height); outros=[s for s in K[1:] if s is not SINO]; FAIXA=min(outros,key=lambda s:s.height); CHAPA=max(outros,key=lambda s:s.height)
    H=Image.new('RGBA',(768,512),(0,0,0,0)); hd=ImageDraw.Draw(H); CLARO=(245,238,220); TINTA=(58,40,28)
    def moedinha(x,y):
        for r,row in enumerate(["0011100","0122210","1233321","1232321","1233321","0122210","0011100"]):
            for c,v in enumerate(row):
                if v!='0': hd.point((x+c,y+r),fill={'1':(60,36,10,255),'2':(226,160,30,255),'3':(255,214,90,255)}[v])
    def barra(x,y,frac,cor,icone,meta=None):
        a=np.array(BAR).astype(int); H_,W_=a.shape[:2]; dentro=(a[...,3]>0)&(a[...,:3].sum(2)<190)&(a[...,0]>a[...,2]+8)
        ys=np.where(dentro[:,int(W_*.6)])[0]; g=max(np.split(ys,np.where(np.diff(ys)>1)[0]+1),key=len); y0,y1=g.min(),g.max(); xs=np.where(dentro[(y0+y1)//2])[0]; x0=xs[xs>W_*.28].min(); x1=xs.max(); lim=int(x0+(x1-x0)*frac)
        for i in range(3): a[y0:y1+1,x0:lim+1,i]=cor[i]; a[y0,x0:lim+1,i]=min(255,cor[i]+50); a[y1,x0:lim+1,i]=int(cor[i]*.72)
        if meta is not None:
            xm=int(x0+(x1-x0)*meta); a[y0-1:y1+2,xm:xm+1,:3]=(255,224,100)
        H.alpha_composite(Image.fromarray(a.astype('uint8'),'RGBA'),(x,y)); ic=icone.copy(); ic.thumbnail((14,14),Image.NEAREST); H.alpha_composite(ic,(x+BAR.height//2-ic.width//2,y+BAR.height//2-ic.height//2)); return x+BAR.width
    # canto de cima: chapa com as duas barras
    H.alpha_composite(nove(CHAPA,BAR.width+104,BAR.height*2+13,10,10),(4,4))
    xf=barra(10,9,41.2/107,(196,52,44),ELMO); texto(H,'41.2K/107K',xf+5,9+BAR.height//2-3,esc=1,cor=CLARO)
    y2=9+BAR.height+3; xf=barra(10,y2,.6,(222,176,48),MOEDA); texto(H,'78.4K',xf+5,y2+BAR.height//2-3,esc=1,cor=(255,222,110)); texto(H,'+1.9K/S',xf+5+largura('78.4K',1)+5,y2+BAR.height//2-3,esc=1,cor=(150,232,150))
    # relógio pendurado: a hora vai no centro do pergaminho (só as linhas largas de pergaminho, sem contar as correntes)
    sx=384-SINO.width//2; H.alpha_composite(SINO,(sx,0)); a=np.array(SINO).astype(int); perg=(a[...,3]>0)&(a[...,:3].sum(2)>590); py=np.where(perg.sum(1)>SINO.width*.4)[0]; cy=(py.min()+py.max())//2
    texto(H,'12:40',384,cy-3,esc=1,cor=TINTA,borda=None,centro=True)
    bx=384-BAR.width//2-8; xf=barra(bx,SINO.height+3,.14,COR['r'],BAND,meta=.7); texto(H,'14%',xf+4,SINO.height+3+BAR.height//2-3,esc=1,cor=CLARO)
    # ataques em andamento: faixas de pergaminho com a cor do alvo
    for i,(nome,q,c) in enumerate([('TRIBO','4.1K','n'),('DESERTO','9.8K','y')]):
        w=22+largura(nome+' '+q,1)+14; y=262+i*(FAIXA.height+4); H.alpha_composite(nove(FAIXA,w,FAIXA.height,12,3),(4,y)); my=y+FAIXA.height//2
        hd.rectangle((18,my-3,23,my+2),fill=TINTA+(255,)); hd.rectangle((19,my-2,22,my+1),fill=(COR[c] if c!='n' else (150,140,125))+(255,))
        texto(H,nome,28,my-3,esc=1,cor=TINTA,borda=None); texto(H,q,28+largura(nome+' ',1),my-3,esc=1,cor=(150,40,30),borda=None)
    # base de baixo: tamanho do ataque + compras
    lojas=[('R',0,'5K'),('NAV',1,'25K'),('FT',2,'40K'),('OB',3,'30K'),('OB',5,'500K'),('OB',7,'400K')]
    iw=4*(PLACA.width+3)+10+6*(SLOT.width+4)-4; dw=iw+24; dh=SLOT.height+7+11+12; dx=384-dw//2; dy=512-dh-4; H.alpha_composite(nove(DOCK,dw,dh,14,10),(dx,dy))
    x=dx+12; ys=dy+7
    for i,p in enumerate(['10%','25%','50%','75%']):
        pl=PLACA.copy()
        if i==1:
            a=np.array(pl).astype(int); m=(a[...,3]>0)&(a[...,:3].sum(2)>520); a[...,0][m]=246; a[...,1][m]=204; a[...,2][m]=70; pl=Image.fromarray(a.astype('uint8'),'RGBA')
        yy=ys+SLOT.height//2-pl.height//2; H.alpha_composite(pl,(x,yy)); texto(H,p,x+pl.width//2+1,yy+pl.height//2-3,esc=1,cor=TINTA,borda=None,centro=True); x+=PLACA.width+3
    texto(H,'ATAQUE',dx+12+(4*(PLACA.width+3)-3)//2,ys+SLOT.height+3,esc=1,cor=(214,190,140),centro=True)
    x+=10; icones=[]
    for k,j,pr in lojas:
        H.alpha_composite(SLOT,(x,ys)); icones.append((k,j,x,ys)); w=9+largura(pr,1); moedinha(x+SLOT.width//2-w//2,ys+SLOT.height+3); texto(H,pr,x+SLOT.width//2-w//2+9,ys+SLOT.height+3,esc=1,cor=(255,222,110)); x+=SLOT.width+4
    bg.alpha_composite(H.resize((1536,1024),Image.NEAREST))
    for k,j,x,y in icones:
        ic=P[k][j].copy(); ic.thumbnail((SLOT.width*2-22,SLOT.height*2-22),Image.NEAREST); bg.alpha_composite(ic,(x*2+SLOT.width-ic.width//2,y*2+SLOT.height-ic.height//2))
    o=bg.convert('RGB'); o.save(saida); return o
if __name__=='__main__':
    o=monta(pecas(),Image.open('_mapa_sem_hud.png').convert('RGBA'),'conceito_mapa5.png')
    W=Image.new('RGB',(1536,620)); W.paste(o.crop((0,0,768,140)).resize((1536,280),Image.NEAREST),(0,0)); W.paste(o.crop((560,0,980,130)).resize((1050,325),Image.NEAREST),(0,290)); W.save('_hud_zoom.png')
