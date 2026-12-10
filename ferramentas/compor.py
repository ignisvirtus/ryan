"""Ferramentas de montagem dos conceitos: recorta folha 4x2 (ou CxL) em pixel nítido, limpa rosa e compõe."""
import numpy as np
from PIL import Image, ImageDraw
rosado=lambda c:(c[...,0]>55)&(c[...,2]>55)&(c[...,1]<np.minimum(c[...,0],c[...,2])-28)
def folha(n,alt=40,esc=2,cols=4,lins=2,alts=None):
    im=np.array(Image.open(n+'.png').convert('RGB')).astype(int); r,g,b=im[...,0],im[...,1],im[...,2]
    fundo=(r>170)&(b>170)&(g<110)&(abs(r-b)<70); H,W=fundo.shape; out=[]; fat=None
    for li in range(lins):
        for ci in range(cols):
            y0,y1,x0,x1=H*li//lins,H*(li+1)//lins,W*ci//cols,W*(ci+1)//cols; m=~fundo[y0:y1,x0:x1]
            ys=np.where(m.sum(1)>3)[0]; xs=np.where(m.sum(0)>3)[0]
            sub=im[y0+ys.min():y0+ys.max()+1,x0+xs.min():x0+xs.max()+1].astype('uint8'); mm=m[ys.min():ys.max()+1,xs.min():xs.max()+1]
            k=len(out)
            if alts: f=alts[k]/sub.shape[0]
            else:
                if fat is None: fat=alt/sub.shape[0]
                f=fat
            w,h=max(1,round(sub.shape[1]*f)),max(1,round(sub.shape[0]*f))
            c=np.array(Image.fromarray(sub,'RGB').resize((w,h),Image.NEAREST)).astype(int); a=np.array(Image.fromarray((mm*255).astype('uint8')).resize((w,h),Image.BOX))>128
            ros=rosado(c)&a; viz=np.pad(a,1); borda=~(viz[:-2,1:-1]&viz[2:,1:-1]&viz[1:-1,:-2]&viz[1:-1,2:])
            a=a&~(ros&borda); c[ros&~borda]=(34,26,30)
            out.append(Image.fromarray(np.dstack([c.astype('uint8'),np.where(a,255,0).astype('uint8')]),'RGBA').resize((w*esc,h*esc),Image.NEAREST))
    return out
def compor(fundo,itens,saida,sombra=True):
    """itens: (sprite, x, y_pe, flip[, sem_sombra]) — ordena por y"""
    bg=Image.open(fundo).convert('RGBA')
    for it in sorted(itens,key=lambda t:t[2]):
        s,x,y,flip=it[:4]
        if flip: s=s.transpose(Image.FLIP_LEFT_RIGHT)
        if sombra and not (len(it)>4 and it[4]):
            sh=Image.new('RGBA',bg.size,(0,0,0,0)); ImageDraw.Draw(sh).ellipse((x-s.width*.32,y-5,x+s.width*.32,y+5),fill=(0,0,0,60)); bg.alpha_composite(sh)
        bg.alpha_composite(s,(int(x-s.width//2),int(y-s.height)))
    out=bg.convert('RGB'); out.save(saida); c=np.array(out).astype(int); print(saida,'rosados:',int(rosado(c).sum())); return out
