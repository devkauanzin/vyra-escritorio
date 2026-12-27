"""Texturas contínuas (sem emenda) geradas por ruído: carvalho, concreto e tecido."""
import numpy as np
from pathlib import Path
from PIL import Image
OUT = Path(__file__).parent/'dados'; rng = np.random.default_rng(7)
def ruido(n, bx, by, semente=0):
    r = np.random.default_rng(semente); fx = np.fft.fftfreq(n)[None]*n; fy = np.fft.fftfreq(n)[:,None]*n
    e = np.exp(-((fx/bx)**2+(fy/by)**2)); a = np.fft.ifft2(np.fft.fft2(r.normal(size=(n,n)))*e).real
    return (a-a.mean())/a.std()
def salva(nome, img): Image.fromarray((np.clip(img,0,1)*255).astype('u1')).save(OUT/nome, quality=88)
def carvalho(n, s, claro, escuro):
    v = ruido(n,3,150,s)*.45+ruido(n,2,420,s+1)*.5+ruido(n,2,60,s+2)*.35
    veio = np.sin((ruido(n,1.5,7,s+3)*2.2+np.linspace(0,2*np.pi*6,n,endpoint=False)[:,None]))*.35
    t = np.clip(.5+.17*(v+veio),0,1)[...,None]; return np.array(claro)*(1-t)+np.array(escuro)*t
def tabuas(n=2048, linhas=14):
    img = np.zeros((n,n,3)); fonte = [carvalho(n,20+9*i,(.80,.66,.49),(.60,.44,.29)) for i in range(3)]; h = n/linhas
    for l in range(linhas):
        y0, y1 = round(l*h), round((l+1)*h); x = int(rng.integers(0,n)); cortes = [x, (x+n*2//5+int(rng.integers(-150,150)))%n]
        for k in range(2):
            a, b = cortes[k], cortes[(k+1)%2]; b = b if b > a else b+n; xs = np.arange(a,b)%n
            f = fonte[int(rng.integers(3))]; dy, dx = rng.integers(0,n,2); tom = 1+rng.normal()*.055
            yy = (np.arange(y0,y1)+dy)%n; bl = f[yy][:, (np.arange(b-a)+dx)%n]*tom*(1+np.array([.01,0,-.012])*rng.normal())
            bl[:2] *= .55; bl[-1:] *= .8; bl[:, :2] *= .6; img[y0:y1][:, xs] = bl
    return img
def concreto(n=1024):
    v = ruido(n,4,4,1)*.35+ruido(n,14,14,2)*.35+ruido(n,60,60,3)*.25+ruido(n,300,300,4)*.18
    g = .70+.028*v; g -= .10*np.clip(ruido(n,170,170,5)-3.1,0,1); return np.stack([g*1.005,g,g*.985],-1)
def tecido(n=512):
    y, x = np.mgrid[:n,:n]; t = np.sin(x*2*np.pi*64/n)*np.sin(y*2*np.pi*64/n)*.05+ruido(n,200,200,8)*.035+ruido(n,8,8,9)*.02
    return np.repeat((.86+t)[...,None],3,-1)
OUT.mkdir(exist_ok=True)
salva('piso_carvalho.jpg', tabuas()); salva('carvalho.jpg', carvalho(1024,70,(.78,.62,.44),(.56,.39,.24)))
salva('nogueira.jpg', carvalho(1024,90,(.36,.25,.17),(.18,.115,.075))); salva('concreto.jpg', concreto()); salva('tecido.jpg', tecido())
w = Image.new('RGB',(1500,300))
for i,n in enumerate(('piso_carvalho','carvalho','nogueira','concreto','tecido')): w.paste(Image.open(OUT/(n+'.jpg')).resize((300,300)),(i*300,0))
import sys
if len(sys.argv)>1: w.save(sys.argv[1])
def cidade(w=2048,h=512):
    """Horizonte urbano claro e desfocado, visto pelas janelas."""
    from PIL import ImageDraw, ImageFilter
    r=np.random.default_rng(12); y=np.linspace(0,1,h)[:,None,None]
    im=Image.fromarray((np.broadcast_to(np.array([.90,.945,.985])*(1-y)+np.array([.985,.988,.99])*y,(h,w,3))*255).astype('u1')); 
    for cam,(tom,lo,hi,bl) in enumerate(((.89,.25,.72,3.5),(.81,.15,.60,2.2),(.71,.05,.42,1.6))):
        d=ImageDraw.Draw(im); x=-20
        while x<w:
            lw=int(r.integers(34,110)); a=int(h*(1-r.uniform(lo,hi))); t=tom+r.normal()*.02; c=tuple(int(255*min(1,k)) for k in(t*.965,t,t*1.045)); d.rectangle((x,a,x+lw,h),fill=c); j=tuple(int(v*.94) for v in c)
            for yy in range(a+6,h,9): d.line((x+3,yy,x+lw-3,yy),fill=j,width=3)
            x+=lw+int(r.integers(0,60))
        im=im.filter(ImageFilter.GaussianBlur(bl))
    n=np.asarray(im)/255.; salva('cidade.jpg', n*.86+.10)
cidade()
