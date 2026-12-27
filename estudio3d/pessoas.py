"""Pessoas da VYRA: corpo MakeHuman (CC0) + roupas, cabelo e pose feitos por código.

Unidades em metros, Z para cima, a pessoa olha para -Y.
"""
import gzip, json, math, os, random
from pathlib import Path
import bpy, numpy as np
from mathutils import Matrix, Vector, Quaternion

DADOS = Path(os.environ.get('MPFB_DATA', '/tmp/mpfb2/src/mpfb/data'))
_cache = {}

def base():
    if 'b' in _cache: return _cache['b']
    V, F, g = [], {}, None
    for l in open(DADOS/'3dobjs/base.obj'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('g '): g = l.split()[1]; F.setdefault(g, [])
        elif l.startswith('f '): F[g].append([int(x.split('/')[0])-1 for x in l.split()[1:]])
    V = np.array(V)
    rig = json.load(open(DADOS/'rigs/standard/rig.game_engine.json'))
    w = json.load(open(DADOS/'rigs/standard/weights.game_engine.json'))['weights']
    ossos = list(rig); W = np.zeros((len(V), len(ossos)), np.float32)
    for i, o in enumerate(ossos):
        for v, p in w.get(o, []): W[v, i] = p
    W /= np.maximum(W.sum(1, keepdims=True), 1e-6)
    _cache['b'] = (V, F, rig, ossos, W); return _cache['b']

def alvo(V, nome, f):
    if f <= 0: return
    for l in gzip.open(DADOS/'targets'/(nome+'.target.gz'), 'rt'):
        if l[0] in '#\n': continue
        i, x, y, z = l.split(); V[int(i)] += np.array([float(x), float(y), float(z)])*f

SORRISO = [('mouth/mouth-angles-up', .55), ('expression/units/caucasian/mouth-corner-puller', .35), ('expression/units/caucasian/eyebrows-left-up', .35), ('expression/units/caucasian/eyebrows-right-up', .35)]
def corpo(sexo='male', etnia=None, velho=0., musculo=.0, peso=0., altura=1.74):
    V = base()[0].copy(); etnia = etnia or {'caucasian':.5,'african':.5}
    for idade, fi in (('young', 1-velho), ('old', velho)):
        for e, fe in etnia.items(): alvo(V, f'macrodetails/{e}-{sexo}-{idade}', fi*fe)
        m = 'maxmuscle' if musculo > 0 else 'minmuscle'; p = 'maxweight' if peso > 0 else 'minweight'
        a, b = abs(musculo), abs(peso)
        for mm, fm in (('averagemuscle', 1-a), (m, a)):
            for pp, fp in (('averageweight', 1-b), (p, b)):
                alvo(V, f'macrodetails/universal-{sexo}-{idade}-{mm}-{pp}', fi*fm*fp)
    for n_, f_ in SORRISO: alvo(V, n_, f_)
    V = np.c_[V[:,0], -V[:,2], V[:,1]]*.1
    b = V[:13380]; z0, z1 = b[:,2].min(), b[:,2].max()
    V[:,2] -= z0; V *= altura/(z1-z0); return V

def normais(V, faces):
    N = np.zeros_like(V)
    for f in faces:
        n = np.cross(V[f[2]]-V[f[0]], V[f[3 if len(f)>3 else 1]]-V[f[1]]) if len(f) > 3 else np.cross(V[f[1]]-V[f[0]], V[f[2]]-V[f[0]])
        for i in f: N[i] += n
    return N/np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)

def suaviza(V, faces, n, f=.5):
    viz = {}
    for q in faces:
        for a, b in zip(q, q[1:]+q[:1]): viz.setdefault(a,set()).add(b); viz.setdefault(b,set()).add(a)
    ks = list(viz); 
    for _ in range(n):
        M = {k: V[list(viz[k])].mean(0) for k in ks}
        for k in ks: V[k] = V[k]*(1-f)+M[k]*f

def mat(nome, cor, rug=.7, **k):
    m = bpy.data.materials.get(nome)
    if m: return m
    m = bpy.data.materials.new(nome); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*cor, 1); b.inputs['Roughness'].default_value = rug
    for a, v in k.items(): b.inputs[a].default_value = v
    return m

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in c)

def poli(nome, V, faces, material, W, ossos, arm, colecao, solid=0., sub=0):
    us = sorted({i for f in faces for i in f}); mp = {a:i for i,a in enumerate(us)}
    me = bpy.data.meshes.new(nome); me.from_pydata([tuple(V[i]) for i in us], [], [[mp[i] for i in f] for f in faces]); me.validate()
    o = bpy.data.objects.new(nome, me); colecao.objects.link(o); me.materials.append(material)
    for p in me.polygons: p.use_smooth = True
    Wu = W[us]
    for j, b in enumerate(ossos):
        ii = np.where(Wu[:, j] > .01)[0]
        if len(ii):
            vg = o.vertex_groups.new(name=b)
            for i in ii: vg.add([int(i)], float(Wu[i, j]), 'REPLACE')
    if solid: s = o.modifiers.new('s','SOLIDIFY'); s.thickness = solid; s.offset = 0
    if sub: s = o.modifiers.new('d','SUBSURF'); s.levels = s.render_levels = sub
    return o

def esqueleto(V, nome, colecao):
    _, F, rig, ossos, _ = base(); a = bpy.data.armatures.new(nome); o = bpy.data.objects.new(nome, a); colecao.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
    vg = json.load(open(DADOS/'mesh_metadata/basemesh_vertex_groups.json')) if 'vg' not in _cache else _cache['vg']; _cache['vg'] = vg
    def ponto(d):
        if d['strategy'] == 'CUBE':
            r = vg[d['cube_name']]; ids = [i for a_ in r for i in (range(a_[0], a_[1]+1) if isinstance(a_, list) else [a_])]; return V[ids].mean(0)
        if d['strategy'] == 'MEAN': return V[d['vertex_indices']].mean(0)
        if d['strategy'] == 'VERTEX': return V[d['vertex_index']]
        raise ValueError(d['strategy'])
    for k in ossos:
        b = a.edit_bones.new(k); b.head = ponto(rig[k]['head']); b.tail = ponto(rig[k]['tail']); b.roll = rig[k]['roll']
        if (b.tail-b.head).length < .005: b.tail = b.head+Vector((0,0,.03))
    for k in ossos:
        if rig[k]['parent']: a.edit_bones[k].parent = a.edit_bones[rig[k]['parent']]
    bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False); return o

# ---------- pose ----------
def _gira(arm, osso, q):
    bpy.context.view_layer.update(); pb = arm.pose.bones[osso]; h = pb.head.copy()
    pb.matrix = Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h) @ pb.matrix
    bpy.context.view_layer.update()
def gira(arm, osso, eixo, graus): _gira(arm, osso, Quaternion(Vector(eixo), math.radians(graus)))
def mira(arm, osso, direcao):
    bpy.context.view_layer.update(); pb = arm.pose.bones[osso]
    _gira(arm, osso, (pb.tail-pb.head).rotation_difference(Vector(direcao)))
def braco(arm, l, alvo_, cot=(0,.3,-1), palma=(0,0,-1), dedo=(0,-1,-.15), curva=22):
    """Leva o punho ao alvo (IK de dois ossos), orienta a palma e curva os dedos."""
    P = arm.pose.bones; bpy.context.view_layer.update()
    u, f, h = P['upperarm_'+l], P['lowerarm_'+l], P['hand_'+l]
    s = u.head.copy(); t = Vector(alvo_); a = (f.head-u.head).length; b = (h.head-f.head).length
    d = t-s; L = min(d.length, (a+b)*.995); dn = d.normalized(); x = (a*a-b*b+L*L)/(2*L); y = math.sqrt(max(a*a-x*x, 0))
    p = Vector(cot); p = (p-dn*p.dot(dn)).normalized(); e = s+dn*x+p*y
    mira(arm, 'upperarm_'+l, e-s); mira(arm, 'lowerarm_'+l, (s+dn*L)-e)
    def normal():
        i, m = P['index_01_'+l].head, P['pinky_01_'+l].head; w = h.head
        n = (i-w).cross(m-w); return (n if l == 'r' else -n).normalized()
    for k in ('lowerarm_', 'hand_'):   # torce o antebraço e depois acerta a mão
        ax = (P[k+l].tail-P[k+l].head).normalized(); n = normal(); q = Vector(palma)
        n = (n-ax*n.dot(ax)).normalized(); q = (q-ax*q.dot(ax)).normalized()
        g = math.atan2(ax.dot(n.cross(q)), n.dot(q))
        _gira(arm, k+l, Quaternion(ax, g*(.6 if k[0]=='l' else 1)))
        if k == 'hand_': pass
        else: mira(arm, 'hand_'+l, dedo)
    ei = (P['index_01_'+l].head-P['pinky_01_'+l].head).normalized()*(1 if l=='r' else -1)
    if curva:
        for d_ in ('index','middle','ring','pinky'):
            for n_ in ('01','02','03'): _gira(arm, f'{d_}_{n_}_{l}', Quaternion(ei, math.radians(-curva)))
def sentar(arm, V, assento=.47, abre=7, avanco=0):
    pel = arm.pose.bones['pelvis']; bpy.context.view_layer.update()
    q = arm.pose.bones['thigh_l'].head.z; dz = assento+.085-q
    pel.matrix = Matrix.Translation((0, 0, dz)) @ pel.matrix
    pe = {l: (arm.pose.bones['foot_'+l].tail-arm.pose.bones['foot_'+l].head).copy() for l in 'lr'}
    dedo = {l: (arm.pose.bones['ball_'+l].tail-arm.pose.bones['ball_'+l].head).copy() for l in 'lr'}
    for l, s in (('l',1),('r',-1)):
        a = math.radians(abre); mira(arm, 'thigh_'+l, (s*math.sin(a), -math.cos(a), -.06))
        bpy.context.view_layer.update(); j = arm.pose.bones['calf_'+l].head; c = arm.pose.bones['calf_'+l].length
        z = min(max(j.z-.085, .05), c*.999); mira(arm, 'calf_'+l, (0, -avanco-math.sqrt(max(c*c-z*z,0))*.8, -z))
        mira(arm, 'foot_'+l, pe[l]); mira(arm, 'ball_'+l, dedo[l])

# ---------- montagem ----------
def pessoa(nome, spec, colecao):
    """Cria corpo, roupas e cabelo presos ao esqueleto. Devolve (armadura, [malhas])."""
    V0, F, rig, ossos, W = base(); rnd = random.Random(nome)
    V = corpo(**spec.get('corpo', {})); H = V[:13380,2].max(); ix = {b:i for i,b in enumerate(ossos)}
    arm = esqueleto(V, nome, colecao); jun = {b: np.array(arm.data.bones[b].head_local) for b in ossos}
    dom = W.argmax(1); domn = np.array(ossos)[dom]
    grupo = lambda *p: np.array([any(d.startswith(x) for x in p) for d in domn])
    mao = grupo('hand','index','middle','ring','pinky','thumb'); ante = grupo('lowerarm'); peh = grupo('foot','ball')
    cab = grupo('head'); pesc = grupo('neck')
    corpoF = F['body']; tights = F['helper-tights']; cint = jun['spine_01'][2]+.015*H/1.74
    pele, malhas = srgb(spec['pele']), []
    manga = spec.get('manga', 'longa'); gola = jun['neck_01'][2]-.016
    # blusa
    def frac(i, a, b): # posição ao longo do osso
        p, q = jun[a], jun[b]; return float(np.dot(V[i]-p, q-p)/np.dot(q-p, q-p))
    def no_torso(f, folga=0):
        c = V[f].mean(0); l = domn[f[0]]
        if any(l.startswith(x) for x in ('calf','foot','ball')): return False
        if c[2] < cint-.125-folga and not (mao[f].any() or ante[f].any() or grupo_up[f].any()): return False
        if cab[f].all() or c[2] > gola+.03+.25*max(0, c[1]+.02): return False
        if mao[f].any() and (manga != 'longa' or mao[f].all()): return False
        lado = 'l' if c[0] > 0 else 'r'
        if manga == 'curta' and (ante[f].any() or (grupo_up[f].all() and frac(f[0], 'upperarm_'+lado, 'lowerarm_'+lado) > .62)): return False
        if manga == 'dobrada' and ante[f].any() and frac(f[0], 'lowerarm_'+lado, 'hand_'+lado) > .25: return False
        if manga == 'longa' and ante[f].any() and frac(f[0], 'lowerarm_'+lado, 'hand_'+lado) > .97: return False
        return True
    grupo_up = grupo('upperarm')
    tN = normais(V, tights)
    top = [f for f in tights if no_torso(f)]
    T = V.copy(); fo = spec.get('folga', .013); T += tN*fo
    quad = np.clip((cint+.06-V[:,2])/.14, 0, 1)[:,None]; T += tN*quad*.012*[1,1,0]
    suaviza(T, top, 3, .45)
    tr = ~(grupo_up|ante|mao); T[tr,2] = np.maximum(T[tr,2], cint-.12)
    casaco = spec.get('casaco')
    frente = lambda f, larg: (abs(T[f].mean(0)[0]) < larg*max(0, (T[f].mean(0)[2]-cint-.05)/(gola-cint)) and tN[f].mean(0)[1] < -.2)
    if casaco:
        dentro = [f for f in top if frente(f, .115)]; fora = [f for f in top if not frente(f, .10)]
        C = T+tN*.009; cont = {}
        for f in fora:
            for a_, b_ in zip(f, f[1:]+f[:1]): cont[frozenset((a_,b_))] = cont.get(frozenset((a_,b_)),0)+1
        for i in {i for e_, n_ in cont.items() if n_ == 1 for i in e_}:
            if tN[i][1] < -.1 and abs(C[i][0]) < .16 and C[i][2] > cint-.04: C[i][0] = math.copysign(max(.004, .108*(C[i][2]-cint+.03)/(gola-cint)), C[i][0])
        malhas.append(poli(nome+'_casaco', C, fora, mat('tec_'+casaco, srgb(casaco), .85), W, ossos, arm, colecao, 0, 1))
        malhas.append(poli(nome+'_camisa', T, [f for f in top if frente(f, .14)], mat('tec_'+spec['blusa'], srgb(spec['blusa']), .85), W, ossos, arm, colecao, 0, 1))
    else:
        malhas.append(poli(nome+'_blusa', T, top, mat('tec_'+spec['blusa'], srgb(spec['blusa']), .85), W, ossos, arm, colecao, 0, 1))
    # calça
    baixo = [f for f in tights if (V[f].mean(0)[2] < cint-.03 and not (grupo_up[f]|ante[f]|mao[f]).any() and V[f].mean(0)[2] > jun['foot_l'][2]*.95)]
    P = V+tN*.009; perna = np.clip((jun['calf_l'][2]+.1-V[:,2])/.4, 0, 1)[:,None]; P += tN*perna*.010
    suaviza(P, baixo, 2, .4)
    malhas.append(poli(nome+'_calca', P, baixo, mat('tec_'+spec['calca'], srgb(spec['calca']), .9), W, ossos, arm, colecao, 0, 1))
    # sapatos: malha do pé alisada e com sola
    import bmesh; bN = normais(V, corpoF)
    for l, sg in (('l',1),('r',-1)):
        ids = [i for i in range(13380) if peh[i] and V[i][0]*sg > 0 and V[i][2] < jun['foot_l'][2]+.012]
        bm = bmesh.new()
        for i in ids:
            p = V[i].copy(); c_ = V[ids].mean(0); p = c_+(p-c_)*[1.08,1.07,1.0]; p[2] = max(p[2]+.012, 0) if p[2] > .02 else 0; bm.verts.new(p)
        bmesh.ops.convex_hull(bm, input=bm.verts); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        me = bpy.data.meshes.new(nome+'_sapato_'+l); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(me.name, me); colecao.objects.link(o)
        rm = o.modifiers.new('r','REMESH'); rm.mode='VOXEL'; rm.voxel_size=.011; sm = o.modifiers.new('s','SMOOTH'); sm.iterations=4
        bpy.context.view_layer.objects.active = o
        for m_ in ('r','s'): bpy.ops.object.modifier_apply(modifier=m_)
        for p in o.data.polygons: p.use_smooth = True
        o.data.materials.append(mat('tec_'+spec['sapato'], srgb(spec['sapato']), .5)); yb = jun['ball_'+l][1]
        a_, b_ = o.vertex_groups.new(name='foot_'+l), o.vertex_groups.new(name='ball_'+l)
        for v in o.data.vertices: (b_ if v.co.y < yb else a_).add([v.index], 1, 'REPLACE')
        malhas.append(o)
    # pele visível
    vis = []
    for f in corpoF:
        c = V[f].mean(0)
        if cab[f].any() or pesc[f].any() or mao[f].any() or (c[2] > gola-.09 and abs(c[0]) < .10 and not grupo_up[f].any()): vis.append(f)
        elif (ante[f].any() or grupo_up[f].any()) and manga != 'longa': vis.append(f)
    B = V.copy(); oculto = (grupo_up & (manga != 'curta')) | (~grupo_up & ~ante & ~mao & ~cab & (V[:,2] < gola-.03)); B[oculto] -= bN[oculto]*.012
    if manga == 'curta': sob = np.array([grupo_up[i] and frac(i, 'upperarm_'+('l' if V[i][0] > 0 else 'r'), 'lowerarm_'+('l' if V[i][0] > 0 else 'r')) < .5 for i in range(len(V))]); B[sob] -= bN[sob]*.012
    # cabelo: calota a partir do couro cabeludo real
    olho = V[14598:14670].mean(0); topo = V[vis[0]].max() if 0 else V[:13380][cab[:13380]][:,2].max()
    cx = V[:13380][cab[:13380]]; tras, fr = cx[:,1].max(), cx[:,1].min(); alt = topo-olho[2]
    estilo = spec.get('cabelo_estilo', 'curto')
    def couro(p):
        y = (p[1]-fr)/(tras-fr)          # 0 rosto, 1 nuca
        limite = olho[2]+alt*np.interp(y, [0,.16,.30,.40,.46,.66,.72,.8,1], [.70,.66,.56,.36,.27,.27,-.35,-.6,-.6] if estilo in ('curto','crespo') else [.68,.62,.45,.16,.10,.10,-.35,-.6,-.6])
        return p[2] > limite
    cabF = [f for f in corpoF if cab[f].any() and all(couro(V[i]) for i in f)]
    if estilo != 'careca':
        vol = {'curto':.014,'medio':.022,'longo':.02,'coque':.012,'crespo':.036}[estilo]; Cb = V.copy()
        suaviza(Cb, cabF, 6, .5); borda = {}
        for f in cabF:
            for a, b in zip(f, f[1:]+f[:1]): borda[frozenset((a,b))] = borda.get(frozenset((a,b)),0)+1
        bd = {i for e, n in borda.items() if n == 1 for i in e}
        for i in {i for f in cabF for i in f}:
            t = np.clip((V[i][2]-olho[2])/alt, 0, 1); r = vol*(.55+.6*t)*(.12 if i in bd else 1)
            Cb[i] += bN[i]*(r+rnd.uniform(-.0035,.0035)*(2 if estilo=='crespo' else 1))
        mc = mat('cab_'+spec['cabelo'], srgb(spec['cabelo']), .55)
        malhas.append(poli(nome+'_cabelo', Cb, cabF, mc, W, ossos, arm, colecao, 0, 1))
        extra = None
        if estilo == 'coque': extra = [((0, tras+.012, olho[2]+alt*.62), (.042,.036,.040))]
        if estilo == 'longo': extra = [((0, tras-.018, olho[2]-.045), (.078,.040,.105)), ((0, tras-.008, olho[2]-.125), (.082,.032,.085)), ((.066,tras-.075,olho[2]-.05),(.017,.032,.10)), ((-.066,tras-.075,olho[2]-.05),(.017,.032,.10))]
        for k, (c, r) in enumerate(extra or []):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, location=c); e = bpy.context.object; e.scale = r
            bpy.ops.object.transform_apply(location=True, rotation=False, scale=True); e.name = f'{nome}_cabelo{k}'; e.data.materials.append(mc)
            for p in e.data.polygons: p.use_smooth = True
            for col in list(e.users_collection): col.objects.unlink(e)
            colecao.objects.link(e); e.vertex_groups.new(name='head').add(list(range(len(e.data.vertices))), 1, 'REPLACE'); malhas.append(e)
    rosto = poli(nome+'_pele', B, vis, mat('pele_'+spec['pele'], pele, .5), W, ossos, arm, colecao)
    malhas.append(rosto)
    # sobrancelhas, lábios e barba como faces próprias
    def faixa(nm, sel, cor, h=.0012):
        ff = [f for f in corpoF if cab[f].any() and sel(V[f].mean(0))]
        if ff: malhas.append(poli(nome+nm, V+bN*h, ff, mat('det_'+cor, srgb(cor), .8), W, ossos, arm, colecao))
    e = olho
    if spec.get('barba'):
        faixa('_barba', lambda p: p[2] < e[2]-.052 and p[2] > e[2]-.125 and p[1] > fr-.02 and p[1] < fr+.115 and not (abs(p[0])<.024 and e[2]-.078<p[2]<e[2]-.060) and p[2] < e[2]-.052-.0*abs(p[0]), spec['cabelo'], .003)
    faixa('_sobr', lambda p: e[2]+.0175 < p[2] < e[2]+.0235 and .012 < abs(p[0]) < .052 and p[1] < fr+.05, spec.get('sobr', '#3a2a20'), .0016)
    for l, nmg in ((1,'helper-l-eye'),(-1,'helper-r-eye')):
        ff = F[nmg]; c = V[[i for f in ff for i in f]].mean(0)
        iris = [f for f in ff if np.hypot(V[f].mean(0)[0]-c[0], V[f].mean(0)[2]-c[2]) < .0068 and V[f].mean(0)[1] < c[1]]
        malhas.append(poli(f'{nome}_olho{l}', V, [f for f in ff if f not in iris], mat('olho', (.75,.73,.70), .2), W, ossos, arm, colecao))
        if iris: malhas.append(poli(f'{nome}_iris{l}', V, iris, mat('iris', (.02,.012,.008), .15), W, ossos, arm, colecao))
    for m in malhas:
        for v in m.vertex_groups: pass
        md = m.modifiers.new('arm','ARMATURE'); md.object = arm; m.parent = arm
        if len(m.modifiers) > 1: bpy.context.view_layer.objects.active = m; bpy.ops.object.modifier_move_to_index(modifier='arm', index=0)
    return arm, malhas

if __name__ == '__main__':
    import sys
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; col = sc.collection
    a, _ = pessoa('A', dict(corpo=dict(sexo='male', etnia={'african':.6,'caucasian':.4}, altura=1.78), pele='#8a5a3c', cabelo='#15100d', cabelo_estilo='curto', blusa='#f1f1ef', casaco='#17181a', calca='#1d1e21', sapato='#0c0c0c', barba=True), col)
    sentar(a, None); gira(a,'spine_01',(1,0,0),4)
    for l, s in (('l',1),('r',-1)): braco(a, l, (s*.14, -.42, .775))
    gira(a,'head',(1,0,0),10); a.location=(-.9,0,0)
    b, _ = pessoa('B', dict(corpo=dict(sexo='female', etnia={'asian':.3,'caucasian':.7}, altura=1.66), pele='#d3a583', cabelo='#2a1a12', cabelo_estilo='longo', blusa='#d9d6cf', manga='dobrada', calca='#2b2d31', sapato='#efefef'), col)
    braco(b,'l',(.13,-.30,1.08),palma=(-.3,0,1),dedo=(-.5,-1,.1)); braco(b,'r',(-.20,-.02,.85),palma=(1,0,0),dedo=(0,-.2,-1),curva=8); b.location=(0,0,0)
    c, _ = pessoa('C', dict(corpo=dict(sexo='female', etnia={'african':1}, altura=1.7), pele='#5b3a28', cabelo='#120d0b', cabelo_estilo='crespo', blusa='#1b1b1d', manga='curta', calca='#cfcac0', sapato='#1b1b1b'), col)
    for l, s in (('l',1),('r',-1)): braco(c, l, (s*.26, -.02, .86),palma=(-s,0,0),dedo=(0,-.2,-1),curva=8)
    c.location=(.9,0,0)
    bpy.ops.mesh.primitive_plane_add(size=20); bpy.context.object.data.materials.append(mat('chao',(.6,.6,.6)))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value=(.8,.9,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.8
    s = bpy.data.lights.new('s','SUN'); s.energy=3; s.angle=.05; so = bpy.data.objects.new('s',s); so.rotation_euler=(.8,0,-.6); col.objects.link(so)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); col.objects.link(cam); sc.camera=cam
    sc.render.engine='CYCLES'; sc.cycles.samples=16; sc.cycles.use_denoising=True; sc.view_settings.view_transform='AgX'
    def olha(p,t,l): cam.location=p; cam.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler(); cam.data.lens=l
    out=sys.argv[-1]
    sc.render.resolution_x,sc.render.resolution_y=1100,700
    olha((2.2,-4.2,2.6),(0,0,.85),52); sc.render.filepath=out+'/p1.png'; bpy.ops.render.render(write_still=True)
    olha((.6,-3,1.6),(0,0,1.35),75); sc.render.filepath=out+'/p2.png'; bpy.ops.render.render(write_still=True)
