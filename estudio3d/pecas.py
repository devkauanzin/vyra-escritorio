"""Construtor de peças: acumula malha por material e aplica transformações locais."""
import json, math, random
from pathlib import Path
import bpy, bmesh
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon
DADOS = Path(__file__).parent/'dados'

MATS = {  # nome: (cor sRGB, rugosidade, metal, textura, tamanho da textura em metros)
 'piso_madeira': ('#ffffff',.42,0,'piso_carvalho.jpg',2.6), 'carvalho': ('#ffffff',.5,0,'carvalho.jpg',1.3),
 'nogueira': ('#ffffff',.5,0,'nogueira.jpg',1.3), 'concreto': ('#e9e8e4',.55,0,'concreto.jpg',3.2),
 'parede': ('#efeeea',.9,0,'concreto.jpg',4.5), 'preto': ('#0d0d0e',.45,0,None,1), 'preto_fosco': ('#141415',.85,0,None,1),
 'metal_preto': ('#101011',.35,.6,None,1), 'aco': ('#c9c9c9',.25,1,None,1), 'branco': ('#f2f2f0',.45,0,None,1),
 'couro_preto': ('#19191a',.5,0,None,1), 'tecido_claro': ('#e6e3dc',.95,0,'tecido.jpg',.8), 'tecido_cinza': ('#7e7e7d',.95,0,'tecido.jpg',.8),
 'tapete': ('#cfcbc2',1,0,'tecido.jpg',.6), 'tapete_escuro': ('#3a3a3b',1,0,'tecido.jpg',.6), 'terra': ('#2a211b',1,0,None,1),
 'pedra': ('#bdbab3',.8,0,'concreto.jpg',2.0), 'grama': ('#5f6f3c',1,0,'tecido.jpg',.7), 'tronco': ('#6b5847',.9,0,None,1),
 'luz': ('#ffffff',1,0,None,1), 'logo': ('#ffffff',1,0,None,1), 'folha': ('#4c6634',.6,0,None,1), 'folha_oliva': ('#76855a',.6,0,None,1),
 'folha_escura': ('#34502f',.55,0,None,1), 'capim': ('#8d9560',.8,0,None,1), 'vidro': ('#ffffff',.05,0,None,1), 'espelho': ('#d9dcdc',.08,1,None,1),
 'cidade': ('#ffffff',1,0,'cidade.jpg',1), 'malha_cinza': ('#6c6b69',.9,0,'tecido.jpg',.5), 'bege': ('#b9ada0',.95,0,'tecido.jpg',.7), 'bege_escuro': ('#8f8378',.95,0,'tecido.jpg',.7),
 'feltro': ('#66793a',.95,0,'tecido.jpg',.5),
 'solo': ('#e4e3e0',1,0,None,1),
}
def srgb(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]; return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)
def material(n):
    m = bpy.data.materials.get(n)
    if m: return m
    cor,rug,met,tex,_ = MATS[n]; m = bpy.data.materials.new(n); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*srgb(cor),1); b.inputs['Roughness'].default_value=rug; b.inputs['Metallic'].default_value=met
    if tex:
        t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(str(DADOS/tex), check_existing=True)
        x=nt.nodes.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=1
        x.inputs[7].default_value=(*srgb(cor),1); nt.links.new(t.outputs[0],x.inputs[6]); nt.links.new(x.outputs[2],b.inputs['Base Color'])
    if n=='cidade': nt.links.new(t.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=1.5; b.inputs['Base Color'].default_value=(0,0,0,1); nt.links.remove(b.inputs['Base Color'].links[0])
    if n in('luz','logo'): b.inputs['Emission Color'].default_value=(1,.96,.9,1) if n=='luz' else (1,1,1,1); b.inputs['Emission Strength'].default_value=5 if n=='luz' else 4
    if n.startswith('folha') or n=='capim':
        t=nt.nodes.new('ShaderNodeBsdfTranslucent'); t.inputs[0].default_value=(*[min(1,c*1.6) for c in srgb(cor)],1); x=nt.nodes.new('ShaderNodeMixShader'); x.inputs[0].default_value=.35
        o=nt.nodes['Material Output']; nt.links.new(b.outputs[0],x.inputs[1]); nt.links.new(t.outputs[0],x.inputs[2]); nt.links.new(x.outputs[0],o.inputs[0])
    return m

class Lote:
    def __init__(s): s.d={}; s.M=[Matrix.Identity(4)]
    def em(s, x=0,y=0,z=0,rot=0,esc=1): return _Ctx(s, Matrix.Translation((x,y,z))@Matrix.Rotation(math.radians(rot),4,'Z')@Matrix.Scale(esc,4))
    def matriz(s, m): return _Ctx(s, m)
    def malha(s, mat, V, F, liso=False):
        d=s.d.setdefault(mat,([],[],[])); o=len(d[0]); M=s.M[-1]
        d[0].extend(tuple(M@Vector(v)) for v in V); d[1].extend([tuple(i+o for i in f) for f in F]); d[2].extend([liso]*len(F))
    def bm(s, mat, bm, liso=False):
        bm.verts.index_update(); s.malha(mat,[v.co[:] for v in bm.verts],[[v.index for v in f.verts] for f in bm.faces],liso); bm.free()
    def caixa(s, mat, c, t, chanfro=.006, seg=2, rot=None):
        b=bmesh.new(); bmesh.ops.create_cube(b,size=1); bmesh.ops.scale(b,vec=t,verts=b.verts)
        ch=min(chanfro,min(t)*.49)
        if ch>.0005: bmesh.ops.bevel(b,geom=b.edges[:],offset=ch,segments=seg,profile=.5,affect='EDGES')
        if rot: bmesh.ops.rotate(b,verts=b.verts,matrix=rot)
        bmesh.ops.translate(b,vec=c,verts=b.verts); s.bm(mat,b,seg>2)
    def cil(s, mat, c, r, h, n=24, r2=None, chanfro=0, rot=None):
        b=bmesh.new(); bmesh.ops.create_cone(b,cap_ends=True,segments=n,radius1=r,radius2=r if r2 is None else r2,depth=h)
        if chanfro: bmesh.ops.bevel(b,geom=[e for e in b.edges if abs(e.verts[0].co.z-e.verts[1].co.z)<1e-6],offset=chanfro,segments=2,profile=.5,affect='EDGES')
        if rot: bmesh.ops.rotate(b,verts=b.verts,matrix=rot)
        bmesh.ops.translate(b,vec=c,verts=b.verts)
        b.verts.index_update(); L=[f for f in b.faces if len(f.verts)>4]; V=[v.co[:] for v in b.verts]
        s.malha(mat,V,[[v.index for v in f.verts] for f in b.faces if len(f.verts)<=4],True); s.malha(mat,V,[[v.index for v in f.verts] for f in L]); b.free()
    def esfera(s, mat, c, r, t=(1,1,1), n=16):
        b=bmesh.new(); bmesh.ops.create_uvsphere(b,u_segments=n,v_segments=n*2//3,radius=r); bmesh.ops.scale(b,vec=t,verts=b.verts); bmesh.ops.translate(b,vec=c,verts=b.verts); s.bm(mat,b,True)
    def torno(s, mat, perfil, c=(0,0,0), n=32):
        V=[];F=[]
        for r,z in perfil:
            for i in range(n): a=2*math.pi*i/n; V.append((c[0]+r*math.cos(a),c[1]+r*math.sin(a),c[2]+z))
        for k in range(len(perfil)-1):
            for i in range(n): j=(i+1)%n; F.append((k*n+i,k*n+j,(k+1)*n+j,(k+1)*n+i))
        s.malha(mat,V,F,True)
    def tubo(s, mat, P, r, n=8, fecha=False):
        P=[Vector(p) for p in P]; V=[];F=[]; R=r if isinstance(r,(list,tuple)) else [r]*len(P); up=None
        for i,p in enumerate(P):
            t=(P[min(i+1,len(P)-1)]-P[max(i-1,0)]).normalized()
            if up is None: up=t.orthogonal().normalized()
            up=(up-t*up.dot(t)).normalized(); q=t.cross(up)
            for k in range(n): a=2*math.pi*k/n; V.append(tuple(p+(up*math.cos(a)+q*math.sin(a))*R[i]))
        for i in range(len(P)-1):
            for k in range(n): j=(k+1)%n; F.append((i*n+k,i*n+j,(i+1)*n+j,(i+1)*n+k))
        F+= [tuple(range(n))[::-1], tuple(range((len(P)-1)*n,len(P)*n))]; s.malha(mat,V,F,True)
    def prisma(s, mat, pts, z0, z1, chanfro=0):
        """Polígono 2D (anti-horário) extrudado de z0 a z1."""
        if sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(pts,pts[1:]+pts[:1]))<0: pts=pts[::-1]
        n=len(pts); tri=tessellate_polygon([[Vector((x,y,0)) for x,y in pts]]); area=lambda t:(pts[t[1]][0]-pts[t[0]][0])*(pts[t[2]][1]-pts[t[0]][1])-(pts[t[2]][0]-pts[t[0]][0])*(pts[t[1]][1]-pts[t[0]][1])
        tri=[t if area(t)>0 else t[::-1] for t in tri]
        s.malha(mat,[(x,y,z1) for x,y in pts],tri); s.malha(mat,[(x,y,z0) for x,y in pts],[t[::-1] for t in tri])
        s.malha(mat,[(x,y,z0) for x,y in pts]+[(x,y,z1) for x,y in pts],[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)])
    def piso(s, mat, x0, y0, x1, y1, z=.02): s.malha(mat,[(x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z)],[(0,1,2,3)])
    def faixa(s, mat, P, larg, z0, z1):
        """Parede fina que segue um caminho aberto 2D."""
        E,D=desloca(P,larg/2),desloca(P,-larg/2); n=len(P); V=[(*p,z0) for p in E]+[(*p,z0) for p in D]+[(*p,z1) for p in E]+[(*p,z1) for p in D]; F=[]
        for i in range(n-1): F+=[(i+1,i,2*n+i,2*n+i+1),(n+i,n+i+1,3*n+i+1,3*n+i),(2*n+i,3*n+i,3*n+i+1,2*n+i+1),(i,i+1,n+i+1,n+i)]
        F+=[(0,n,3*n,2*n),(n-1,3*n-1,4*n-1,2*n-1)][:0]+[(0,n,3*n,2*n),(2*n-1,n-1,3*n-1,4*n-1)]; s.malha(mat,V,F)
    def objetos(s, col, junto=None):
        out=[]
        for mt,(V,F,L) in s.d.items():
            me=bpy.data.meshes.new(mt); me.from_pydata(V,[],F); me.validate(); me.polygons.foreach_set('use_smooth',L[:len(me.polygons)]); me.materials.append(material(mt))
            uv=me.uv_layers.new(name='UVMap'); T=MATS[mt][4]
            for p in me.polygons:
                n=p.normal; a=max(range(3),key=lambda k:abs(n[k]))
                for li in p.loop_indices:
                    v=me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv=((v.x if a!=0 else v.y)/T,(v.y if a==2 else v.z)/T)
            o=bpy.data.objects.new(mt,me); col.objects.link(o); out.append(o)
        return out
class _Ctx:
    def __init__(s,l,m): s.l=l; s.m=m
    def __enter__(s): s.l.M.append(s.l.M[-1]@s.m); return s.l
    def __exit__(s,*a): s.l.M.pop()

def desloca(P,d):
    out=[]
    for i,p in enumerate(P):
        a=Vector(P[max(i-1,0)]); b=Vector(P[min(i+1,len(P)-1)]); t=(b-a).normalized(); k=1.
        if 0<i<len(P)-1:
            u=(Vector(p)-a).normalized(); k=1/max(.5,abs(u.dot(t)))
        out.append((p[0]-t.y*d*k,p[1]+t.x*d*k))
    return out
def arco(cx,cy,r,a0,a1,n=16): return [(cx+r*math.cos(math.radians(a0+(a1-a0)*i/n)),cy+r*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)]
def comprimento(P): 
    d=[0]
    for a,b in zip(P,P[1:]): d.append(d[-1]+math.dist(a,b))
    return d
def ponto(P,d,s):
    s=max(0,min(d[-1],s))
    for i in range(len(P)-1):
        if s<=d[i+1]+1e-9:
            t=(s-d[i])/max(d[i+1]-d[i],1e-9); return (P[i][0]+(P[i+1][0]-P[i][0])*t,P[i][1]+(P[i+1][1]-P[i][1])*t)
    return P[-1]
def trecho(P,s0,s1):
    d=comprimento(P); return [ponto(P,d,s0)]+[p for p,x in zip(P,d) if s0+1e-3<x<s1-1e-3]+[ponto(P,d,s1)]
def organica(cx,cy,rx,ry,semente,n=48,amp=.10):
    r=random.Random(semente); f=[(r.uniform(-1,1)*amp/(k),r.uniform(0,6.28),k) for k in (2,3,4)]
    return [(cx+rx*math.cos(a)*(1+sum(m*math.cos(k*a+q) for m,q,k in f)),cy+ry*math.sin(a)*(1+sum(m*math.cos(k*a+q) for m,q,k in f))) for a in (2*math.pi*i/n for i in range(n))]
def marca(L, mat, altura, prof, com_letras=True, so_letras=False):
    """Logotipo oficial extrudado no plano XZ local, virado para -Y; centrado."""
    d=json.load(open(DADOS/'marca.json')); S=[] if so_letras else d['simbolo']; T=d['letras'] if com_letras else []
    todos=[p for q in S+T for p in q]; x0,x1=min(p[0] for p in todos),max(p[0] for p in todos); y0,y1=min(p[1] for p in todos),max(p[1] for p in todos)
    e=altura/(y1-y0); ox,oy=(x0+x1)/2,(y0+y1)/2; R=Matrix.Rotation(math.radians(90),4,'X')
    with L.matriz(R):
        for q in S+T: L.prisma(mat,[((x-ox)*e,-(y-oy)*e) for x,y in q],0,prof)
    return (x1-x0)*e
