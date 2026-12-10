"""Mundo gerado por código: continentes por ruído, biomas por latitude/umidade, chão liso em poucos tons, costa com praia e água rasa.
Devolve (imagem lógica, máscara de terra, mapa de biomas). 1 ponto lógico = 2 pontos de tela."""
import numpy as np
from PIL import Image
from scipy import ndimage
W,H=1536,1024
#            base           tom 2 (manchas)
BIO={'grama':((132,146,70),(120,136,64)),'floresta':((98,124,66),(88,114,60)),'neve':((226,230,232),(206,214,222)),'tundra':((150,156,128),(138,146,118)),
     'deserto':((214,188,116),(202,174,104)),'estepe':((188,160,92),(174,146,82)),'selva':((84,128,70),(74,116,62)),'roxo':((136,118,146),(122,104,134)),'rocha':((128,120,112),(114,106,100))}
ORD=list(BIO)
MAR=(72,128,146); MAR2=(64,118,138); RASO=(98,154,166); PRAIA=(220,200,140); BORDA=(52,44,36)
def ruido(rng,escala,oit=4):
    t=np.zeros((H,W)); amp=1; tot=0
    for o in range(oit):
        s=escala/(2**o); r=rng.random((int(H/s)+3,int(W/s)+3)); z=ndimage.zoom(r,(H/(r.shape[0]-2),W/(r.shape[1]-2)),order=3)[:H,:W]; t+=z*amp; tot+=amp; amp*=.5
    return t/tot
def gera(semente=7,f=1):
    """f = fator de tamanho do mundo (2 = o dobro em cada lado, mesmas formas)"""
    global W,H
    W,H=1536*f,1024*f; rng=np.random.default_rng(semente)
    alt=ruido(rng,210*f,5)*.8+ruido(rng,520*f,2)*.2; yy,xx=np.mgrid[0:H,0:W]
    borda=np.minimum.reduce([xx,W-1-xx,yy,H-1-yy])/(90.*f); alt=alt-np.clip(.25-borda*.25,0,.25)          # mar nas bordas do mundo
    lim=np.quantile(alt,.6); terra=alt>lim
    terra=ndimage.binary_opening(terra,iterations=3*f); lb,n=ndimage.label(terra); tam=ndimage.sum(terra,lb,range(1,n+1))
    for i,s in enumerate(tam):
        if s<260*f*f: terra[lb==i+1]=False                              # some com farelo de ilha
    terra=ndimage.binary_fill_holes(terra)|terra
    lat=yy/H+(ruido(rng,220*f,3)-.5)*.35; umi=ruido(rng,260*f,4); esp=ruido(rng,180*f,3); altn=(alt-lim)/(alt.max()-lim)
    b=np.full((H,W),ORD.index('grama'))
    def poe(m,nome): b[m]=ORD.index(nome)
    poe(umi>.56,'floresta'); poe((lat>.42)&(lat<.72)&(umi<.44),'deserto'); poe((lat>.36)&(lat<.8)&(umi>=.44)&(umi<.5),'estepe')
    poe((lat>.7)&(umi>.5),'selva'); poe(lat<.2,'tundra'); poe(lat<.12,'neve'); poe((esp>.66)&(lat>.25),'roxo'); poe(altn>.7,'rocha'); poe((altn>.7)&(lat<.3),'neve')
    # alisa as fronteiras dos biomas (voto da maioria numa janela) pra não ficar serrilhado miúdo
    for _ in range(2):
        votos=np.stack([ndimage.uniform_filter((b==k).astype(np.float32),9*f) for k in range(len(ORD))]); b=votos.argmax(0)
    img=np.zeros((H,W,3),np.float32); mancha=ruido(rng,26*f,2)>.56
    for k,nome in enumerate(ORD):
        m=(b==k); img[m&~mancha]=BIO[nome][0]; img[m&mancha]=BIO[nome][1]
    # mar: liso, com manchas largas de um segundo tom e poucas marolas
    marm=ruido(rng,120*f,2)>.55; img[~terra&~marm]=MAR; img[~terra&marm]=MAR2
    dmar=ndimage.distance_transform_edt(~terra); dter=ndimage.distance_transform_edt(terra)
    img[(~terra)&(dmar<=7*f)]=RASO
    for _ in range(420*f*f):
        x,y=rng.integers(8,W-8),rng.integers(8,H-8)
        if dmar[y,x]>14: img[y,x-2:x+3]=(120,170,180); img[y-1,x-1:x+1]=(120,170,180)
    img[terra&(dter<=5)]=PRAIA; img[terra&(dter<=2)]=BORDA
    img[b==ORD.index('neve')][...]=img[b==ORD.index('neve')]
    img[terra&(dter<=5)&(b==ORD.index('neve'))]=(206,214,222); img[terra&(dter<=2)]=BORDA
    return Image.fromarray(img.astype('uint8')),terra,b
if __name__=='__main__':
    im,terra,b=gera(); im.save('_terreno_teste.png'); print('terra %.0f%%'%(terra.mean()*100), [ (ORD[k],int((b[terra]==k).mean()*100)) for k in range(len(ORD))])
