"""Vetoriza o símbolo oficial (marca/simbolo-oficial.png) e gera os SVGs e o JSON usado no 3D."""
import json, re, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d
import contourpy
R = Path(__file__).parent; PUB = R.parent / 'public' / 'marca'
im = gaussian_filter(np.array(Image.open(R/'marca/simbolo-oficial.png').convert('L')).astype(float), .8)
c = contourpy.contour_generator(z=im).lines(135.0)
c = [a for a in c if len(a) > 200]
assert len(c) == 4, len(c)
cx, cy, esc = 620.0, 624.5, 1/404.0      # centro e altura do símbolo no arquivo oficial
partes = []
for a in c:
    a = a[:-1]
    d = np.r_[0, np.cumsum(np.hypot(*(np.roll(a,-1,0)-a).T))]
    t = np.linspace(0, d[-1], 401)[:-1]; b = np.r_[a, a[:1]]
    p = np.c_[np.interp(t, d, b[:,0]), np.interp(t, d, b[:,1])]
    p = gaussian_filter1d(p, 2.2, axis=0, mode='wrap')
    if np.ptp(p[:,0]) < 80:               # hastes: retângulos arredondados exatos
        x0,x1,y0,y1 = p[:,0].min(),p[:,0].max(),p[:,1].min(),p[:,1].max(); r=(x1-x0)/2*.97
        q=[]
        for ox,oy,a0 in((x1-r,y0+r,-90),(x1-r,y1-r,0),(x0+r,y1-r,90),(x0+r,y0+r,180)):
            for g in np.radians(np.linspace(a0,a0+90,10)): q.append((ox+r*np.cos(g),oy+r*np.sin(g)))
        p=np.array(q)
    else: p = p[::4]
    partes.append(((p-[cx,cy])*esc).round(5))
# simetria esquerda/direita das setas
def path(p,s,ox,oy): return 'M'+'L'.join(f'{x*s+ox:.2f} {y*s+oy:.2f}' for x,y in p)+'Z'
sim = lambda s,ox,oy: ''.join(path(p,s,ox,oy) for p in partes)
letras = re.findall(r' d="([^"]+)"', (R/'marca/lettering.svg').read_text())
PUB.mkdir(parents=True, exist_ok=True)
(PUB/'simbolo.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="currentColor" d="{sim(92,50,50)}"/></svg>')
(PUB/'favicon.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22"/><path fill="#fff" d="{sim(62,50,50)}"/></svg>')
(PUB/'vyra.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 204"><path fill="currentColor" d="{sim(200,86,102)}{"".join(letras)}"/></svg>')
pol = []
for d in letras:
    for sub in d.replace('Z','').split('M')[1:]:
        v=[float(n) for n in re.findall(r'-?[\d.]+',sub)]; q=[(v[i]-86,v[i+1]-102) for i in range(0,len(v),2)]
        u=[q[0]]
        for k in q[1:]:
            if abs(k[0]-u[-1][0])+abs(k[1]-u[-1][1])>.05: u.append(k)
        pol.append([(round(x/200,5),round(y/200,5)) for x,y in u])
json.dump({'simbolo':[p.tolist() for p in partes],'letras':pol}, open(R/'dados/marca.json','w'))
print('ok', len(partes), len(pol))
