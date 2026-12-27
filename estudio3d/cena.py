"""Monta a cena no Blender. Uso: python cena.py previa <saida.png> [larg] [amostras] [zoom x y]"""
import math, sys, json
from pathlib import Path
import bpy, bmesh
from mathutils import Matrix, Vector
import pecas, planta, pessoas as pe
def cria(com_pessoas=True):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
    cols={}
    for n in('estatico','folhas','vidro','telas','pessoas'): cols[n]=bpy.data.collections.new(n); sc.collection.children.link(cols[n])
    L,V=planta.monta(); obs=L.objetos(cols['estatico'])
    for o in obs:
        if o.name.split('.')[0] in('folha','folha_oliva','folha_escura','capim'): cols['estatico'].objects.unlink(o); cols['folhas'].objects.link(o)
    LV=pecas.Lote()
    for P,z0,z1 in V:
        n=len(P); LV.malha('vidro',[(*p,z0) for p in P]+[(*p,z1) for p in P],[(i,i+1,n+i+1,n+i) for i in range(n-1)],True)
    gm=pecas.material('vidro'); nt=gm.node_tree; o=nt.nodes['Material Output']; t=nt.nodes.new('ShaderNodeBsdfTransparent'); g=nt.nodes.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value=.02; x=nt.nodes.new('ShaderNodeMixShader'); fr=nt.nodes.new('ShaderNodeFresnel'); fr.inputs[0].default_value=1.35
    nt.links.new(fr.outputs[0],x.inputs[0]); nt.links.new(t.outputs[0],x.inputs[1]); nt.links.new(g.outputs[0],x.inputs[2]); nt.links.new(x.outputs[0],o.inputs[0])
    for ob in LV.objetos(cols['vidro']): ob.visible_shadow=False
    tm=bpy.data.materials.new('tela'); tm.use_nodes=True; b=tm.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(.02,.02,.02,1); b.inputs['Emission Color'].default_value=(.85,.92,1,1); b.inputs['Emission Strength'].default_value=.7
    for nome,M,w,h in planta.TELAS:
        me=bpy.data.meshes.new('tela_'+nome); me.from_pydata([(-w/2,0,-h/2),(w/2,0,-h/2),(w/2,0,h/2),(-w/2,0,h/2)],[],[(0,1,2,3)]); u=me.uv_layers.new(name='UVMap')
        for i,c in enumerate(((0,0),(1,0),(1,1),(0,1))): u.data[i].uv=c
        me.materials.append(tm); ob=bpy.data.objects.new('tela_'+nome,me); ob.matrix_world=M; cols['telas'].objects.link(ob)
    jm=pecas.material('cidade'); s0=0
    for M,w,h in planta.JAN:
        me=bpy.data.meshes.new('janela'); me.from_pydata([(-w/2,0,-h/2),(w/2,0,-h/2),(w/2,0,h/2),(-w/2,0,h/2)],[],[(0,1,2,3)]); u=me.uv_layers.new(name='UVMap'); e=w/13
        for i,q in enumerate(((s0,0),(s0+e,0),(s0+e,1),(s0,1))): u.data[i].uv=q
        s0+=e; me.materials.append(jm); ob=bpy.data.objects.new('janela',me); ob.matrix_world=M; cols['vidro'].objects.link(ob); ob.visible_shadow=False; ob.visible_diffuse=False
    if com_pessoas:
        for s in planta.PESSOAS: monta_pessoa(s,cols['pessoas'])
    bpy.ops.mesh.primitive_circle_add(vertices=96,radius=26,fill_type='NGON',location=(0,0,-.34)); s=bpy.context.object; s.name='solo'; s.data.materials.append(pecas.material('solo'))
    for c in list(s.users_collection): c.objects.unlink(s)
    sc.collection.objects.link(s)
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(.80,.89,1,1); bg.inputs[1].default_value=1.05
    l=bpy.data.lights.new('sol','SUN'); l.energy=3.4; l.angle=.06; l.color=(1,.93,.83); so=bpy.data.objects.new('sol',l); so.rotation_euler=Vector((.58,.30,-.74)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(so)
    sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.max_bounces=5; sc.cycles.diffuse_bounces=4; sc.cycles.transparent_max_bounces=16; sc.cycles.caustics_reflective=False; sc.cycles.caustics_refractive=False; sc.cycles.sample_clamp_indirect=6
    sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'
    return cols
def monta_pessoa(s,col):
    arm,ms=pe.pessoa(s['id'],s,col); H=s['corpo']['altura']
    if s['pose']=='sentado':
        pe.sentar(arm,None,.465,8); pe.gira(arm,'spine_01',(1,0,0),5); pe.gira(arm,'neck_01',(1,0,0),6); pe.gira(arm,'head',(1,0,0),6)
        for l,k in(('l',1),('r',-1)): pe.braco(arm,l,(k*.115,-.36,.795),cot=(k*.55,.5,-1),palma=(0,0,-1),dedo=(-k*.12,-1,-.12),curva=20)
    else:
        pe.gira(arm,'head',(1,0,0),14); pe.gira(arm,'neck_01',(1,0,0),6); z=.66*H
        for l,k in(('l',1),('r',-1)): pe.mira(arm,'thigh_'+l,(k*.09,-.02,-1)); pe.mira(arm,'calf_'+l,(k*.03,.04,-1))
        pe.braco(arm,'l',(.125,-.27,z-.03),cot=(.6,.5,-1),palma=(-.75,.35,.6),dedo=(-.35,-1,.25),curva=16)
        pe.braco(arm,'r',(-.09,-.30,z+.09),cot=(-.6,.5,-1),palma=(.25,.2,-1),dedo=(.25,-1,-.35),curva=22)
        L=pecas.Lote()
        with L.matriz(Matrix.Translation((.0,-.375,z+.015))@Matrix.Rotation(math.radians(28),4,'X')): L.caixa('preto',(0,0,0),(.25,.18,.009),.004); L.caixa('luz' if 0 else 'branco',(0,0,.0052),(.235,.165,.001),0)
        for o in L.objetos(col): prende(o,arm,'hand_l'); ms.append(o)
    if s.get('fone'):
        P=arm.pose.bones; bpy.context.view_layer.update(); L=pecas.Lote(); e=[m for m in ms if '_olho1' in m.name][0]; c=sum((v.co for v in e.data.vertices),Vector())/len(e.data.vertices); y=c.y+.085; z=c.z-.005
        L.tubo('preto',[(.088*math.cos(math.radians(a)),y+.01,z+.02+.128*math.sin(math.radians(a))) for a in range(0,181,15)],.008,6)
        for k in(1,-1): L.cil('preto',(k*.084,y+.01,z-.005),.030,.022,20,chanfro=.006,rot=Matrix.Rotation(math.radians(90),3,'Y'))
        L.tubo('preto',[(.088,y,z-.02),(.075,y-.06,z-.07),(.03,y-.115,z-.078)],.0035,5); L.esfera('preto',(.028,y-.117,z-.078),.008,n=8)
        for o in L.objetos(col): prende(o,arm,'head',False); ms.append(o)
    x,y,r=s['pos']; arm.location=(x,y,.02); arm.rotation_euler=(0,0,math.radians(r)); bpy.context.view_layer.update()
    s['_arm'],s['_ms']=arm,ms; return arm,ms
def prende(o,arm,osso,na_pose=True):
    """Prende um acessório a um osso; na_pose=True quando foi modelado já na pose."""
    if na_pose:
        pb=arm.pose.bones[osso]; bpy.context.view_layer.update(); M=pb.bone.matrix_local@pb.matrix.inverted()
        for v in o.data.vertices: v.co=M@v.co
    o.vertex_groups.new(name=osso).add(list(range(len(o.data.vertices))),1,'REPLACE'); m=o.modifiers.new('arm','ARMATURE'); m.object=arm; o.parent=arm
def previa(saida,larg=1400,am=24,zoom=None):
    cria(); sc=bpy.context.scene; c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); sc.collection.objects.link(o); sc.camera=o
    d=Vector((1,-1,1.0)).normalized(); alvo=Vector((0,0,.4)); c.ortho_scale=24.5
    if zoom: alvo=Vector((zoom[1],zoom[2],1)); c.ortho_scale=zoom[0]
    c.lens_unit='FOV'; c.angle=math.radians(24); o.location=alvo+d*(c.ortho_scale/2/math.tan(c.angle/2)); o.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler(); c.clip_end=200
    sc.render.resolution_x=larg; sc.render.resolution_y=int(larg*.72); sc.cycles.samples=am; sc.cycles.use_denoising=True; sc.render.filepath=saida; bpy.ops.render.render(write_still=True)
    print('TRI',{k:sum(len(p.vertices)-2 for o in v.objects if o.type=='MESH' for p in o.data.polygons) for k,v in((k,bpy.data.collections[k]) for k in('estatico','folhas','pessoas'))})
if __name__=='__main__':
    a=sys.argv; previa(a[2],int(a[3]) if len(a)>3 else 1400,int(a[4]) if len(a)>4 else 24,[float(x) for x in a[5:8]] if len(a)>7 else None)
