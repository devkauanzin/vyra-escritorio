"""Vegetação: árvore, folhagens e capins."""
import math, random
from mathutils import Vector, Matrix
def folha(L, mat, p, d, comp, larg, n=4, queda=.5, dobra=.25):
    d=Vector(d).normalized(); up=Vector((0,0,1)); lado=d.cross(up)
    lado=lado.normalized() if lado.length>1e-3 else Vector((1,0,0)); V=[];F=[]; q=Vector(p); passo=comp/n
    for i in range(n+1):
        t=i/n; w=larg*math.sin(math.pi*min(1,t*.92+.08))**.8*(1 if i<n else 0); c=lado.cross(d)
        V+=[tuple(q-lado*w/2+c*w*dobra),tuple(q),tuple(q+lado*w/2+c*w*dobra)]
        q=q+d*passo; d=(d+Vector((0,0,-queda/n))).normalized()
    for i in range(n):
        a=i*3; F+=[(a,a+1,a+4,a+3),(a+1,a+2,a+5,a+4)]
    L.malha(mat,V,F,True)
def espada(L, x,y,z, s, h=.7, n=11):
    r=random.Random(s)
    for i in range(n):
        a=r.uniform(0,6.28); q=r.uniform(.01,.09); folha(L,'folha_escura',(x+q*math.cos(a),y+q*math.sin(a),z),(math.cos(a)*.16,math.sin(a)*.16,1),h*r.uniform(.55,1.05),.065,3,-.02,.2)
def larga(L, x,y,z, s, h=1.1, n=13, mat='folha', tam=.36):
    r=random.Random(s)
    for i in range(n):
        a=i*2.4+r.uniform(-.3,.3); k=.35+.65*i/n; hh=h*k; ab=(1-k*.6)*.42*h; b=Vector((x,y,z)); f=b+Vector((math.cos(a)*ab,math.sin(a)*ab,hh)); m=b.lerp(f,.5)+Vector((-math.cos(a)*ab*.25,-math.sin(a)*ab*.25,hh*.12))
        L.tubo('folha_escura',[b,m,f],[.010,.008,.006],5); c=tam*r.uniform(.75,1.15); folha(L,mat,f,(math.cos(a),math.sin(a),.35),c,c*.62,4,1.0,.16)
def capim(L, x,y,z, s, h=.55, n=34, mat='capim'):
    r=random.Random(s)
    for i in range(n):
        a=r.uniform(0,6.28); q=r.uniform(0,.07); folha(L,mat,(x+q*math.cos(a),y+q*math.sin(a),z),(math.cos(a)*.42,math.sin(a)*.42,1),h*r.uniform(.6,1.1),.016,3,.9,0)
def arbusto(L, x,y,z, s, raio=.35, n=150, mat='folha_escura'):
    r=random.Random(s)
    for i in range(n):
        v=Vector((r.gauss(0,1),r.gauss(0,1),abs(r.gauss(0,1))+.1)).normalized(); p=Vector((x,y,z))+Vector((v.x*raio,v.y*raio,v.z*raio*.95))*r.uniform(.72,1)
        folha(L,mat,p,v+Vector((r.uniform(-.6,.6),r.uniform(-.6,.6),r.uniform(-.2,.5))),raio*.34,raio*.17,2,.4,.2)
def arvore(L, x,y,z, s, h=3.4, mat='folha_oliva', dens=1.):
    r=random.Random(s); pontas=[]
    def ramo(p,d,comp,rad,nv):
        P=[p]; R=[rad]; q=p.copy(); d=d.normalized()
        for i in range(5):
            d=(d+Vector((r.uniform(-.2,.2),r.uniform(-.2,.2),r.uniform(-.02,.16)))).normalized(); q=q+d*comp/5; P.append(q.copy()); R.append(rad*(1-.09*(i+1)))
            if nv>=2: pontas.append((q.copy(),d.copy()))
        L.tubo('tronco',P,R,8 if nv==0 else 5)
        if nv<3:
            for k in range({0:4,1:4,2:3}[nv]):
                a=k*6.28/{0:4,1:4,2:3}[nv]+r.uniform(-.5,.5); o=d.orthogonal().normalized(); e=(o*math.cos(a)+d.cross(o)*math.sin(a)); st=P[-1] if k%2 or nv==0 else P[3]
                ramo(st,(d*.75+e*r.uniform(.6,.95)),comp*r.uniform(.5,.68),rad*.55,nv+1)
    ramo(Vector((x,y,z)),Vector((r.uniform(-.12,.12),r.uniform(-.12,.12),1)),h*.42,h*.017,0)
    for p,d in pontas:
        for k in range(int(4*dens)):
            v=Vector((r.gauss(0,1),r.gauss(0,1),r.gauss(.2,1))).normalized(); folha(L,mat,p+v*r.uniform(0,.12),v+d*.4,.115*r.uniform(.7,1.2),.042,1,.3,.2)
