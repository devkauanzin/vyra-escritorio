"""Grava a luz (Cycles) e exporta o escritório para a web.

Uso: python assar.py [lado do mapa] [amostras] [amostras por vértice]
Saída: public/modelos/escritorio.bin, escritorio.json, luz.webp, luz-m.webp, solo.webp
"""
import json, math, sys, time
from pathlib import Path
import bpy, numpy as np
from mathutils import Matrix, Vector
from PIL import Image
import cena, pecas, planta
A=sys.argv; LADO=int(A[1]) if len(A)>1 else 2048; AM=int(A[2]) if len(A)>2 else 64; AV=int(A[3]) if len(A)>3 else 96
OUT=Path(__file__).parent.parent/'public'/'modelos'; TMP=Path('/tmp/vyra-bake'); TMP.mkdir(exist_ok=True); ESC=4.0
t0=time.time(); diz=lambda *a: print(f'[{time.time()-t0:6.0f}s]',*a,flush=True)
cols=cena.cria(); sc=bpy.context.scene; vl=bpy.context.view_layer
sc.render.bake.margin=6; sc.cycles.use_adaptive_sampling=False
def ativa(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); vl.objects.active=o
# ---------- pessoas: aplica modificadores, reduz e cria cópia já na pose ----------
R_=dict(_pele=4600,_calca=1300,_blusa=1500,_camisa=700,_casaco=1700,_cabelo=900,_sapato=380)
gente=[]
for s in planta.PESSOAS:
    arm,ms=s['_arm'],s['_ms']; lst=[]
    for m in ms:
        ativa(m)
        for md in list(m.modifiers):
            if md.type!='ARMATURE': bpy.ops.object.modifier_apply(modifier=md.name)
        k=next((v for a,v in R_.items() if a in m.name),None); n=sum(len(p.vertices)-2 for p in m.data.polygons)
        if k and n>k: d=m.modifiers.new('dec','DECIMATE'); d.ratio=k/n; bpy.ops.object.modifier_move_to_index(modifier='dec',index=0); bpy.ops.object.modifier_apply(modifier='dec')
        lst.append(m)
    gente.append((s,arm,lst))
vl.update(); dg=bpy.context.evaluated_depsgraph_get()
def junta(nome,itens):
    """itens: (objeto, matriz, malha). Uma malha só, preservando a ordem dos vértices."""
    V=[];F=[];Mi=[];mats=[]; faixas=[]
    for o,M,me in itens:
        b=len(V); V+= [tuple(M@v.co) for v in me.vertices]; faixas.append((b,len(V))); mt=o.data.materials[0]
        if mt not in mats: mats.append(mt)
        F+=[[i+b for i in p.vertices] for p in me.polygons]; Mi+=[mats.index(mt)]*len(me.polygons)
    me=bpy.data.meshes.new(nome); me.from_pydata(V,[],F); [me.materials.append(m) for m in mats]; me.polygons.foreach_set('material_index',Mi); me.polygons.foreach_set('use_smooth',[True]*len(F))
    o=bpy.data.objects.new(nome,me); sc.collection.objects.link(o); return o,faixas
it=[]; POSES={}
for s,arm,ms in gente:
    # guarda a pose avaliada junto com a malha posada, para as duas virem do mesmo instante
    POSES[s['id']]=[(b.name,b.parent.name if b.parent else None,b.matrix.copy(),b.bone.matrix_local.copy(),b.tail.copy()) for b in arm.evaluated_get(dg).pose.bones]
    for m in ms: e=m.evaluated_get(dg); it.append((m,m.matrix_world.copy(),e.to_mesh()))
posada,faixas=junta('posada',it)
for o in cols['pessoas'].objects: o.hide_render=True
diz('pessoas',len(posada.data.vertices),'vértices')
def cores(o,am):
    c=o.data.color_attributes.new('luz','FLOAT_COLOR','POINT'); o.data.color_attributes.active_color=c; ativa(o); sc.cycles.samples=am
    bpy.ops.object.bake(type='COMBINED',pass_filter={'DIRECT','INDIRECT','DIFFUSE','TRANSMISSION','COLOR','EMIT'},target='VERTEX_COLORS')
    a=np.zeros(len(o.data.vertices)*4,np.float32); c.data.foreach_get('color',a); return a.reshape(-1,4)[:,:3]
folhas,_=junta('folhas_j',[(o,o.matrix_world,o.data) for o in cols['folhas'].objects])
for o in cols['folhas'].objects: o.hide_render=True
cg=cores(posada,AV)
def limpa(c,me):
    """Vértices engolidos por outra peça ficam pretos: copia a cor dos vizinhos."""
    viz=[[] for _ in me.vertices]
    for e in me.edges: a,b=e.vertices; viz[a].append(b); viz[b].append(a)
    for _ in range(4):
        n=c.copy()
        for i,v in enumerate(viz):
            if v:
                m=np.median(c[v],axis=0)
                if c[i].sum()<.55*m.sum(): n[i]=m
        c=n
    return c
cg=limpa(cg,posada.data); diz('luz das pessoas'); cf=cores(folhas,AV); diz('luz das plantas')
# ---------- estático ----------
brilho=[o for o in cols['estatico'].objects if o.name.split('.')[0] in('luz','logo')]
est=[o for o in cols['estatico'].objects if o not in brilho]
bpy.ops.object.select_all(action='DESELECT')
for o in est: o.select_set(True)
vl.objects.active=est[0]; bpy.ops.object.join(); E=vl.objects.active; me=E.data
uv=me.uv_layers.new(name='lm'); me.uv_layers.active=uv
ativa(E); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66),margin_method='FRACTION',island_margin=2.2/LADO,area_weight=0,scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT'); diz('uv')
def assa(o,lado,nome,am):
    im=bpy.data.images.new(nome,lado,lado,float_buffer=True,alpha=False); im.colorspace_settings.name='Non-Color'
    for m in o.data.materials:
        n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=im; n.select=True; m.node_tree.nodes.active=n
    ativa(o); sc.cycles.samples=am; bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'}); diz('assado',nome)
    return im
def ruido(im,lado):
    """Remove o ruído com o OpenImageDenoise, renderizando o mapa num plano emissor."""
    c=bpy.data.scenes.new('dn'); c.render.engine='CYCLES'; c.cycles.samples=1; c.cycles.use_denoising=True; c.cycles.denoising_input_passes='RGB'; c.cycles.pixel_filter_type='BOX'; c.cycles.filter_width=.01; c.render.resolution_x=c.render.resolution_y=lado; c.cycles.use_auto_tile=False
    c.render.image_settings.file_format='OPEN_EXR'; c.render.image_settings.color_depth='16'
    m=bpy.data.materials.new('dn'); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); t=nt.nodes.new('ShaderNodeTexImage'); t.image=im; t.interpolation='Closest'; e=nt.nodes.new('ShaderNodeEmission'); o=nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(t.outputs[0],e.inputs[0]); nt.links.new(e.outputs[0],o.inputs[0])
    q=bpy.data.meshes.new('dn'); q.from_pydata([(-1,-1,0),(1,-1,0),(1,1,0),(-1,1,0)],[],[(0,1,2,3)]); u=q.uv_layers.new()
    for i,k in enumerate(((0,0),(1,0),(1,1),(0,1))): u.data[i].uv=k
    q.materials.append(m); ob=bpy.data.objects.new('dn',q); c.collection.objects.link(ob); cd=bpy.data.cameras.new('dn'); cd.type='ORTHO'; cd.ortho_scale=2; co=bpy.data.objects.new('dn',cd); co.location=(0,0,1); c.collection.objects.link(co); c.camera=co
    c.render.filepath=str(TMP/(im.name+'.exr')); bpy.ops.render.render(write_still=True,scene=c.name); r=bpy.data.images.load(c.render.filepath); r.colorspace_settings.name='Non-Color'
    a=np.empty(lado*lado*4,np.float32); r.pixels.foreach_get(a); return a.reshape(lado,lado,4)[::-1,:,:3]
def grava(a,nome,q=90): Image.fromarray((np.clip(a/ESC,0,1)**(1/2.2)*255+.5).astype('u1')).save(OUT/nome,quality=q,method=6)
OUT.mkdir(parents=True,exist_ok=True)
solo=bpy.data.objects['solo']; u=solo.data.uv_layers.get('lm') or solo.data.uv_layers.new(name='lm'); solo.data.uv_layers.active=u
for l in solo.data.loops: v=solo.data.vertices[l.vertex_index].co; u.data[l.index].uv=(v.x/52+.5,v.y/52+.5)
g=ruido(assa(solo,1024,'solo',AM*2),1024); ref=np.median(g[20:60,500:524],axis=(0,1)); diz('solo ref',ref); 
Image.fromarray((np.clip(g/ref,0,1)**(1/2.2)*255+.5).astype('u1')).save(OUT/'solo.webp',quality=90)
L_=ruido(assa(E,LADO,'luz',AM),LADO); grava(L_,'luz.webp')
Image.open(OUT/'luz.webp').resize((2048,2048),Image.LANCZOS).save(OUT/'luz-m.webp',quality=90,method=6); diz('mapa de luz')
# ---------- exportação ----------
buf=bytearray(); hdr=dict(escala=ESC,malhas=[],pessoas=[],telas=[],janelas=[],texturas={},zonas={k:[a,-d,c,-b] for k,(a,b,c,d) in planta.ZONAS.items()},rotas={k:[[x,-y] for x,y in v] for k,v in planta.ROTAS.items()})
def poe(a):
    while len(buf)%4: buf.append(0)
    o=len(buf); buf.extend(np.ascontiguousarray(a).tobytes()); return o
eixo=lambda v: np.c_[v[:,0],v[:,2],-v[:,1]]
def quant(p):
    lo,hi=p.min(0),p.max(0); e=np.maximum(hi-lo,1e-6); q=np.zeros((len(p),4),np.uint16); q[:,:3]=np.round((p-lo)/e*65535); return q,lo.tolist(),e.tolist()
def n8(n): q=np.zeros((len(n),4),np.int8); q[:,:3]=np.round(n*127); return q
def indices(i,n): return poe(i.astype(np.uint32 if n>65535 else np.uint16)),len(i),int(n>65535)
def exp_malha(nome,o,mat_filtro=None,lm=False):
    me=o.data; me.calc_loop_triangles(); nT=len(me.loop_triangles); T=np.zeros(nT*3,np.int64); me.loop_triangles.foreach_get('loops',T); mi=np.zeros(nT,np.int32); me.loop_triangles.foreach_get('material_index',mi)
    P=np.zeros(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',P); P=P.reshape(-1,3); vi=np.zeros(len(me.loops),np.int64); me.loops.foreach_get('vertex_index',vi)
    N=np.zeros(len(me.loops)*3,np.float32); me.corner_normals.foreach_get('vector',N); N=N.reshape(-1,3); U0=np.zeros(len(me.loops)*2,np.float32); me.uv_layers['UVMap'].data.foreach_get('uv',U0); U0=U0.reshape(-1,2)
    U1=None
    if lm: U1=np.zeros(len(me.loops)*2,np.float32); me.uv_layers['lm'].data.foreach_get('uv',U1); U1=U1.reshape(-1,2)
    M=np.array(o.matrix_world); P=P@M[:3,:3].T+M[:3,3]
    for k,mt in enumerate(me.materials):
        L=T[np.repeat(mi==k,3)]
        if not len(L): continue
        d=np.c_[P[vi[L]],np.round(N[L],2),np.round(U0[L],4)]; d=np.c_[d,np.round(U1[L],6)] if lm else d
        u_,inv=np.unique(d.round(5),axis=0,return_inverse=True); inv=inv.ravel(); q,lo,e=quant(eixo(u_[:,:3])); io,ic,i32=indices(inv,len(u_)); h=dict(nome=mt.name.split('.')[0],n=len(u_),pos=poe(q),lo=lo,esc=e,nor=poe(n8(eixo(u_[:,3:6]))),uv=poe(u_[:,6:8].astype(np.float16)),idx=io,ni=ic,i32=i32)
        if lm: h['lm']=poe(np.round(np.clip(u_[:,8:10],0,1)*65535).astype(np.uint16))
        hdr['malhas'].append(h)
def tri(me): 
    me.calc_loop_triangles(); T=np.zeros(len(me.loop_triangles)*3,np.int64); me.loop_triangles.foreach_get('vertices',T); return T
def c16(c): q=np.zeros((len(c),4),np.uint16); q[:,:3]=np.round(np.clip(c/ESC,0,1)*65535); q[:,3]=65535; return q
exp_malha('estatico',E,lm=True)
for o in brilho+[o for o in cols['vidro'].objects if o.name.startswith('vidro')]: exp_malha(o.name,o)
v=np.array([x.co for x in folhas.data.vertices]); q,lo,e=quant(eixo(v)); io,ic,i32=indices(tri(folhas.data),len(v)); hdr['folhas']=dict(n=len(v),pos=poe(q),lo=lo,esc=e,cor=poe(c16(cf)),idx=io,ni=ic,i32=i32)
def quad(o,pref): 
    P=eixo(np.array([o.matrix_world@x.co for x in o.data.vertices])); return dict(nome=o.name.replace(pref,'').split('.')[0],p=P.round(4).tolist(),uv=[list(l.uv) for l in o.data.uv_layers[0].data])
hdr['telas']=[quad(o,'tela_') for o in cols['telas'].objects]; hdr['janelas']=[quad(o,'') for o in cols['vidro'].objects if o.name.startswith('janela')]
C4=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1))); lista=lambda m:[round(x,6) for col in m.transposed() for x in col]
k=0
for s,arm,ms in gente:
    ossos=[b.name for b in arm.data.bones]; V=[];I=[];Co=[];Ji=[];Jw=[]
    for m in ms:
        a,b=faixas[k]; k+=1; base=sum(len(x) for x in V); V.append(np.array([m.matrix_local@v.co for v in m.data.vertices])); Co.append(cg[a:b]); I.append(tri(m.data)+base); nomes=[g.name for g in m.vertex_groups]
        for v in m.data.vertices:
            w=sorted(((g.weight,ossos.index(nomes[g.group])) for g in v.groups if nomes[g.group] in ossos),reverse=True)[:4]; t=sum(x[0] for x in w) or 1; w+=[(0,0)]*(4-len(w)); Ji.append([x[1] for x in w]); Jw.append([round(x[0]/t*255) for x in w])
    V=np.concatenate(V); q,lo,e=quant(eixo(V)); io,ic,i32=indices(np.concatenate(I),len(V)); Mw=C4@arm.matrix_world@C4.inverted(); bs=[]
    MP={n:m for n,_,m,_,_ in POSES[s['id']]}
    for nb,pb,mb,rb,_ in POSES[s['id']]:
        pai=ossos.index(pb) if pb else -1; loc=MP[pb].inverted()@mb if pb else C4@mb
        bs.append(dict(nome=nb,pai=pai,local=lista(loc),inv=lista((C4@rb).inverted())))
    hd=arm.matrix_world@next(t for n,_,_,_,t in POSES[s['id']] if n=='head')
    hdr['pessoas'].append(dict(id=s['id'],sala=s['sala'],pose=s['pose'],mundo=lista(Mw),cabeca=[round(hd.x,3),round(hd.z,3),round(-hd.y,3)],n=len(V),pos=poe(q),lo=lo,esc=e,cor=poe(c16(np.concatenate(Co))),ji=poe(np.array(Ji,np.uint8)),jw=poe(np.array(Jw,np.uint8)),idx=io,ni=ic,i32=i32,ossos=bs))
for n,(cor,rug,met,tex,t) in pecas.MATS.items(): hdr['texturas'][n]=dict(cor=cor,rug=rug,met=met,tex=tex and tex.replace('.jpg','.webp'))
for f in pecas.DADOS.glob('*.jpg'): Image.open(f).save(OUT/f.name.replace('.jpg','.webp'),quality=84,method=6)
hdr['bytes']=len(buf)
(OUT/'escritorio.bin').write_bytes(buf); (OUT/'escritorio.json').write_text(json.dumps(hdr,separators=(',',':'))); diz('fim',len(buf)//1024,'KB', 'tri', sum(h['ni'] for h in hdr['malhas'])//3, sum(p['ni'] for p in hdr['pessoas'])//3)
