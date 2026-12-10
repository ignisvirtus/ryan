"""Recorte fiel das folhas de boneco: mede a grade de blocos da folha (período e fase) e lê UM bloco = UM pixel."""
import numpy as np
from PIL import Image
from compor import rosado
def grade(im, eixo):
    """período e fase da grade de blocos ao longo de um eixo, pelas posições onde a cor muda"""
    d=np.abs(np.diff(im.astype(int),axis=eixo)).sum(2); pos=np.where(d>90)[1-eixo if False else (1 if eixo==1 else 0)]
    pos=np.where(d>90)[eixo].astype(float)+1
    melhor=(0,6,0)
    for p in np.arange(4,10,.01):
        z=np.exp(2j*np.pi*pos/p).mean(); s=abs(z)
        if s>melhor[0]: melhor=(s,p,(np.angle(z)/(2*np.pi)*p)%p)
    return melhor[1],melhor[2],melhor[0]
def grade2(im):
    pos=[]
    for eixo in (1,0):
        d=np.abs(np.diff(im.astype(int),axis=eixo)).sum(2); pos.append(np.where(d>90)[eixo].astype(float)+1)
    m=(0,6,0,0)
    for p in np.arange(5,8,.01):
        zx=np.exp(2j*np.pi*pos[0]/p).mean(); zy=np.exp(2j*np.pi*pos[1]/p).mean()
        if abs(zx)+abs(zy)>m[0]: m=(abs(zx)+abs(zy),p,(np.angle(zx)/(2*np.pi)*p)%p,(np.angle(zy)/(2*np.pi)*p)%p)
    return m[1],m[2],m[0]/2,m[1],m[3],m[0]/2
def grade_pura(im,fundo):
    """tamanho do bloco pela PUREZA: testa períodos e fica com o que deixa o miolo de cada bloco com uma cor só"""
    I=im.astype(int); pos=[np.where(np.abs(np.diff(I,axis=e)).sum(2)>90)[e].astype(float)+1 for e in (1,0)]; H,W=fundo.shape; m=None
    for p in np.arange(5.6,8.01,.05):
        fx=(np.angle(np.exp(2j*np.pi*pos[0]/p).mean())/(2*np.pi)*p)%p; fy=(np.angle(np.exp(2j*np.pi*pos[1]/p).mean())/(2*np.pi)*p)%p
        tot=0;n=0
        for y in np.arange(fy+p/2,H-p,p)[::3]:
            for x in np.arange(fx+p/2,W-p,p)[::3]:
                y0,y1,x0,x1=int(round(y-p*.3)),int(round(y+p*.3))+1,int(round(x-p*.3)),int(round(x+p*.3))+1
                if fundo[y0:y1,x0:x1].mean()>.3: continue
                q=I[y0:y1,x0:x1].reshape(-1,3); tot+=np.abs(q-np.median(q,0)).sum(1).mean(); n+=1
        s=tot/max(n,1)
        if m is None or s<m[0]: m=(s,p,fx,fy)
    return m[1],m[2],m[1],m[3],m[0]
def folha3(n,cols=4,lins=2,esc=2,info=False):
    im=np.array(Image.open(n+'.png').convert('RGB')); r,g,b=im[...,0].astype(int),im[...,1].astype(int),im[...,2].astype(int)
    fundo=(r>170)&(b>170)&(g<110)&(abs(r-b)<70); H,W=fundo.shape
    px,fx,sx=grade(im,1); py,fy,sy=grade(im,0)
    if abs(px-py)>.6: px,fx,py,fy,sx=grade_pura(im,fundo); sy=sx   # medidas discordam (ex.: mago): decide pela pureza dos blocos
    if info: print(n,'bloco %.2f x %.2f  fase %.1f,%.1f  nitidez %.2f/%.2f'%(px,py,fx,fy,sx,sy))
    xs=np.arange(fx+px/2,W,px); ys=np.arange(fy+py/2,H,py)
    # cada bloco: mediana do miolo (ignora a borda do bloco, que é onde a IA borra)
    def bloco(y,x):
        y0,y1=int(round(y-py*.28)),int(round(y+py*.28))+1; x0,x1=int(round(x-px*.28)),int(round(x+px*.28))+1
        return np.median(im[y0:y1,x0:x1].reshape(-1,3),axis=0), fundo[y0:y1,x0:x1].mean()
    A=np.zeros((len(ys),len(xs),3),int); F=np.zeros((len(ys),len(xs)))
    for i,y in enumerate(ys):
        for j,x in enumerate(xs): A[i,j],F[i,j]=bloco(min(y,H-2),min(x,W-2))
    a=F<.5; ros=rosado(A)&a; viz=np.pad(a,1); borda=~(viz[:-2,1:-1]&viz[2:,1:-1]&viz[1:-1,:-2]&viz[1:-1,2:]); a=a&~(ros&borda); A[ros&~borda]=(34,26,30)
    out=[]
    for li in range(lins):
        for ci in range(cols):
            i0,i1=np.searchsorted(ys,H*li/lins),np.searchsorted(ys,H*(li+1)/lins); j0,j1=np.searchsorted(xs,W*ci/cols),np.searchsorted(xs,W*(ci+1)/cols)
            m=a[i0:i1,j0:j1]; yy=np.where(m.any(1))[0]; xx=np.where(m.any(0))[0]
            c=A[i0+yy.min():i0+yy.max()+1,j0+xx.min():j0+xx.max()+1]; mm=m[yy.min():yy.max()+1,xx.min():xx.max()+1]
            s=Image.fromarray(np.dstack([c.astype('uint8'),np.where(mm,255,0).astype('uint8')]),'RGBA'); out.append(s.resize((s.width*esc,s.height*esc),Image.NEAREST))
    return out

def folha_obj(n,qtd,esc=2,limpa=True,roxo=False):  # roxo=True: a folha tem roxo claro de verdade (vela de mago); só o magenta puro é fundo
#  # limpa=False: folha com objeto roxo de verdade (cristal), não apaga o roxo
    """objetos soltos numa folha: separa cada um pelo contorno (não pela grade de células), em ordem de leitura"""
    from scipy import ndimage
    im=np.array(Image.open(n+'.png').convert('RGB')); r,g,b=im[...,0].astype(int),im[...,1].astype(int),im[...,2].astype(int)
    fundo=((r>225)&(b>225)&(g<70)) if roxo else ((r>170)&(b>170)&(g<110)&(abs(r-b)<70)); H,W=fundo.shape
    px,fx,sx=grade(im,1); py,fy,sy=grade(im,0)
    if abs(px-py)>.6: px,fx,py,fy,sx=grade_pura(im,fundo)
    xs=np.arange(fx+px/2,W,px); ys=np.arange(fy+py/2,H,py); A=np.zeros((len(ys),len(xs),3),int); F=np.zeros((len(ys),len(xs)))
    for i,y in enumerate(ys):
        for j,x in enumerate(xs):
            y=min(y,H-2); x=min(x,W-2); y0,y1=int(round(y-py*.28)),int(round(y+py*.28))+1; x0,x1=int(round(x-px*.28)),int(round(x+px*.28))+1
            A[i,j]=np.median(im[y0:y1,x0:x1].reshape(-1,3),axis=0); F[i,j]=fundo[y0:y1,x0:x1].mean()
    a=F<.5; ros=rosado(A)&a&limpa
    if roxo: ros=(A[...,0]>205)&(A[...,2]>140)&(A[...,1]<135)&a   # sobra de magenta: mais vermelha que o roxo da vela
    viz=np.pad(a,1); borda=~(viz[:-2,1:-1]&viz[2:,1:-1]&viz[1:-1,:-2]&viz[1:-1,2:]); a=a&~(ros&borda); A[ros&~borda]=(34,26,30)
    lb,k=ndimage.label(ndimage.binary_dilation(a,iterations=2)); tam=ndimage.sum(a,lb,range(1,k+1)); ids=np.argsort(tam)[::-1][:qtd]+1
    objs=[]
    for i in ids:
        m=(lb==i)&a; yy=np.where(m.any(1))[0]; xx=np.where(m.any(0))[0]
        c=A[yy.min():yy.max()+1,xx.min():xx.max()+1]; mm=m[yy.min():yy.max()+1,xx.min():xx.max()+1]
        s=Image.fromarray(np.dstack([c.astype('uint8'),np.where(mm,255,0).astype('uint8')]),'RGBA')
        objs.append(((yy.min()+yy.max())/2,(xx.min()+xx.max())/2,s.resize((s.width*esc,s.height*esc),Image.NEAREST)))
    meio=len(ys)/2; objs.sort(key=lambda o:(o[0]>meio,o[1])); return [o[2] for o in objs]
