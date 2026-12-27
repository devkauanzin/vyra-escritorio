"""A planta do escritório: arquitetura, salas, móveis, telas e lugares das pessoas.

Eixos: X para a direita, Y para o fundo, Z para cima. A câmera olha de (+X, -Y).
O gerente-geral fica no centro; as quatro salas ficam nos cantos, com a porta voltada para ele.
"""
import math, random
from mathutils import Matrix
from pecas import Lote, arco, comprimento, trecho, desloca, organica, marca
import plantas as pl
W, H, RC = 8.9, 7.4, 2.4          # meia largura, meia profundidade e raio dos cantos
CX, CY, RI = 2.9, 1.9, 2.3       # recuo das salas e raio do canto interno
RG = 2.25                         # raio da Diretoria
ALT = 2.45
TELAS = []                        # (nome, matriz, largura, altura)

def tela(L,nome,x,z,y,w,h,moldura=.012,prof=.03):
    """Tela virada para -Y local, centro em (x,z)."""
    L.caixa('metal_preto',(x,y+prof/2+.001,z),(w+2*moldura,prof,h+2*moldura),.006); TELAS.append((nome,L.M[-1]@Matrix.Translation((x,y-.002,z)),w,h))
def vidro(L,V,P,porta=None,alt=ALT):
    d=comprimento(P); tot=d[-1]; seg=[(0,tot)] if not porta else [(0,porta[0]),(porta[1],tot)]
    L.faixa('metal_preto',P,.05,alt-.05,alt)
    for a,b in seg:
        Q=trecho(P,a,b); L.faixa('metal_preto',Q,.05,.0,.05); dq=comprimento(Q); n=max(1,round(dq[-1]/1.5))
        V.append((Q,.05,alt-.05))
        for i in range(n+1):
            s=trecho(Q,max(0,dq[-1]*i/n-.016),min(dq[-1],dq[-1]*i/n+.016)); L.faixa('metal_preto',s,.045,.04,alt-.03)
def parede(L,P,alt,esp=.2,janelas=(),mat='parede'):
    """Parede em caminho P com janelas (s0,s1,z0,z1)."""
    tot=comprimento(P)[-1]; c=sorted({0,tot,*[j[0] for j in janelas],*[j[1] for j in janelas]})
    for a,b in zip(c,c[1:]):
        Q=trecho(P,a,b); j=[k for k in janelas if k[0]<=a+1e-6 and k[1]>=b-1e-6]
        if j:
            _,_,z0,z1=j[0]; L.faixa(mat,Q,esp,0,z0); L.faixa(mat,Q,esp,z1,alt)
            L.faixa('metal_preto',Q,.06,z0,z0+.04); L.faixa('metal_preto',Q,.06,z1-.04,z1); n=max(1,round((b-a)/1.1))
            for i in range(n+1): s=(b-a)*i/n; L.faixa('metal_preto',trecho(Q,max(0,s-.02),min(b-a,s+.02)),.06,z0,z1)
        else: L.faixa(mat,Q,esp,0,alt)
# ---------- móveis (a pessoa senta na origem e olha para -Y) ----------
def cadeira(L,mat='malha_cinza'):
    for i in range(5):
        a=math.radians(72*i+90); L.tubo('metal_preto',[(0,.02,.09),(.27*math.cos(a),.02+.27*math.sin(a),.055)],[.022,.014],6); L.esfera('preto',(.27*math.cos(a),.02+.27*math.sin(a),.03),.03,n=8)
    L.cil('aco',(0,.02,.25),.025,.32,12); L.caixa(mat,(0,.02,.43),(.48,.47,.07),.03,4)
    L.caixa(mat,(0,.29,.76),(.44,.05,.50),.024,4,Matrix.Rotation(math.radians(-9),3,'X')); L.tubo('metal_preto',[(0,.2,.40),(0,.32,.46),(0,.33,.7)],.018,6)
    for s in(1,-1): L.tubo('metal_preto',[(s*.23,.1,.41),(s*.29,.1,.46),(s*.29,.08,.62)],.013,6); L.caixa('preto',(s*.29,.03,.635),(.05,.25,.025),.01,3)
def monitor(L,nome,x=0,y=-.78,w=.62,rot=0):
    h=w*9/16
    with L.em(x,y,0,180+rot):
        tela(L,nome,0,1.03,-.015,w,h); L.tubo('aco',[(0,.03,1.0),(0,.06,.92),(0,.06,.75)],.014,8); L.caixa('aco',(0,.05,.748),(.2,.16,.012),.004)
def laptop(L,nome,x=0,y=-.56,rot=0,z=.743):
    with L.em(x,y,z,rot):
        L.caixa('aco',(0,0,.009),(.32,.22,.014),.005); L.caixa('preto',(0,.02,.0165),(.28,.11,.002),.0005)
        with L.matriz(Matrix.Translation((0,-.11,.018))@Matrix.Rotation(math.radians(180),4,'Z')@Matrix.Rotation(math.radians(-16),4,'X')): tela(L,nome,0,.105,-.004,.30,.19,.008,.007)
def teclado(L,x=0,y=-.42): L.caixa('branco',(x,y,.751),(.36,.12,.012),.004); L.caixa('branco',(x+.27,y,.755),(.055,.095,.02),.009,3)
def caneca(L,x,y,z=.743,mat='branco'): L.torno(mat,[(0,.004),(.034,.0),(.038,.01),(.04,.09),(.036,.09),(.034,.02),(0,.018)],(x,y,z),16)
def livros(L,x,y,z,n,s,deit=False):
    r=random.Random(s); p=0
    for i in range(n):
        t=r.uniform(.02,.045); h=r.uniform(.2,.29); m=r.choice(['branco','preto_fosco','tecido_cinza','tecido_claro','preto','nogueira'])
        if deit: L.caixa(m,(x,y,z+p+t/2),(h,.2,t),.002,1)
        else: L.caixa(m,(x+p+t/2,y,z+h/2),(t,.19,h),.002,1)
        p+=t+.002
def vaso(L,x,y,z,r,h,mat='branco'):
    L.torno(mat,[(0,0),(r*.72,0),(r*.8,.02),(r,h*.75),(r*.97,h),(r*.88,h),(r*.86,h*.86),(0,h*.86)],(x,y,z),28); L.cil('terra',(x,y,z+h*.87),r*.85,.01,20); return z+h*.87
def poltrona(L,mat='tecido_claro'):
    L.caixa(mat,(0,0,.33),(.74,.72,.2),.07,4); L.caixa(mat,(0,.31,.58),(.74,.18,.46),.08,4,Matrix.Rotation(math.radians(-10),3,'X'))
    for s in(1,-1): L.caixa(mat,(s*.36,.02,.44),(.14,.70,.36),.06,4)
    for a in(1,-1):
        for b in(1,-1): L.cil('nogueira',(a*.28,b*.26,.12),.02,.24,10,.026)
def sofa(L,w=2.2,mat='tecido_cinza'):
    L.caixa(mat,(0,0,.26),(w,.86,.24),.06,4); n=2 if w<2 else 3
    for i in range(n): L.caixa(mat,(-w/2+.14+(w-.28)*(i+.5)/n,-.06,.42),((w-.28)/n-.012,.72,.17),.055,4); L.caixa(mat,(-w/2+.14+(w-.28)*(i+.5)/n,.30,.64),((w-.28)/n-.02,.2,.42),.075,4,Matrix.Rotation(math.radians(-10),3,'X'))
    for s in(1,-1): L.caixa(mat,(s*(w/2-.02),0,.40),(.16,.88,.46),.06,4)
    L.caixa('nogueira',(0,0,.09),(w-.2,.7,.05),.01)
def mesinha(L,r=.42,h=.36,mat='nogueira'): L.cil(mat,(0,0,h),r,.035,40,chanfro=.008); L.cil('metal_preto',(0,0,h/2),.03,h,12); L.cil('metal_preto',(0,0,.01),r*.55,.018,32)
def banqueta(L,h=.66,mat='carvalho'):
    L.cil(mat,(0,0,h),.17,.04,28,chanfro=.01)
    for i in range(4): a=math.radians(45+90*i); L.tubo('metal_preto',[(.11*math.cos(a),.11*math.sin(a),h),(.2*math.cos(a),.2*math.sin(a),0)],.011,6)
    L.tubo('metal_preto',[(.172*math.cos(math.radians(a)),.172*math.sin(math.radians(a)),.25) for a in range(0,361,24)],.008,5)
def tapete(L,cx,cy,rx,ry,s,mat='tapete',z=.032,amp=.07): L.prisma(mat,organica(cx,cy,rx,ry,s,56,amp),.02,z)

def pendente(L,x,y,z=1.95,topo=3.0,r=.2,mat='preto_fosco'):
    L.tubo('preto',[(x,y,z+.14),(x,y,topo)],.005,5); L.torno(mat,[(.0,.17),(.03,.165),(r*.6,.13),(r*.93,.06),(r,0),(r*.96,0),(r*.88,.06),(r*.55,.12),(0,.15)],(x,y,z),32); L.esfera('luz',(x,y,z+.05),.045,n=12)
def jardineira(L,x,y,w,d,h,s,n,mat='carvalho',tipos=('folha','capim','folha','arbusto')):
    L.caixa(mat,(x,y,h/2+.02),(w,d,h),.008); L.caixa('terra',(x,y,h+.022),(w-.06,d-.06,.006),0); q=random.Random(s)
    for i in range(n):
        px=x+(w-.22)*((i+.5)/n-.5 if w>d else q.uniform(-.5,.5)); py=y+(d-.22)*(q.uniform(-.5,.5) if w>d else (i+.5)/n-.5); t=tipos[i%len(tipos)]; k=q.randrange(10**6); z=h+.02
        if t=='folha': pl.larga(L,px,py,z,k,q.uniform(.45,.62),10,tam=.25)
        elif t=='capim': pl.capim(L,px,py,z,k,q.uniform(.38,.5),40,'folha')
        elif t=='espada': pl.espada(L,px,py,z,k,q.uniform(.45,.65))
        else: pl.arbusto(L,px,py,z,k,q.uniform(.2,.26),110,'folha')
def planta_vaso(L,x,y,s,h=1.3,mat='branco',tipo='larga',r=.24):
    z=vaso(L,x,y,.02,r,.42,mat)
    if tipo=='larga': pl.larga(L,x,y,z,s,h,17,tam=.42)
    elif tipo=='espada': pl.espada(L,x,y,z,s,h,14)
    else:                                                      # palmeira
        q=random.Random(s)
        for i in range(12):
            a=i*2.4+q.uniform(-.3,.3); el=q.uniform(.5,1.5); d=(math.cos(a),math.sin(a),el); n=math.sqrt(1+el*el); c=h*q.uniform(.75,1); P=[(x+d[0]/n*c*t,y+d[1]/n*c*t,z+d[2]/n*c*t-.55*t*t*c*(1.3-el*.6)) for t in(0,.25,.5,.75,1)]; L.tubo('folha_escura',P,[.010,.008,.006,.005,.003],5)
            for j in range(3,15):
                t=j/14; k=min(3,int(t*4)); f=t*4-k; p=[P[k][m]*(1-f)+P[k+1][m]*f for m in range(3)]
                for l in(1,-1): pl.folha(L,'folha',p,(d[0]/n*.7-l*d[1]*.9,d[1]/n*.7+l*d[0]*.9,.15),.27*math.sin(math.pi*(t*.8+.15)),.034,2,.7,.1)
DIV=2.95
JAN=[]
ZONAS={'desenvolvimento':(-8.8,-.75,-3.1,3.3),'comercial':(-3.0,1.0,-.65,3.3),'comercial-studio':(-3.0,-.75,-.65,1.0),'marketing':(-4.45,-4.35,-.75,-1.3),'prospeccao':(-8.8,-4.35,-4.75,-1.3),'barber':(-8.8,-7.3,-.75,-4.5),'diretoria':(1.05,2.35,8.8,7.2)}
ROTAS={'comercial':[(1.75,1.9),(-.7,1.9)],'comercial-studio':[(1.75,1.9),(.1,1.9),(.1,.1),(-.7,.1)],'desenvolvimento':[(1.75,1.9),(.1,1.9),(.1,-1.0),(-2.1,-1.0)],'marketing':[(1.75,1.9),(.2,1.9),(.2,-2.9),(-.6,-2.9)],'prospeccao':[(1.75,1.9),(.0,1.9),(.0,-1.12),(-7.3,-1.12)],'barber':[(1.75,1.9),(.3,1.9),(.3,-4.6),(-3.6,-4.6)]}
def bancada(L,pref,x,y,n,ocup,vira=0,plantas=True):
    """Mesa dupla no eixo X. Lugares do fundo olham para -Y; os da frente, para +Y. ocup: lugares com pessoa."""
    q=random.Random(pref); k=0
    for lado in(0,1):
        for i in range(n):
            k+=1; px=x+(i-(n-1)/2)*1.76
            with L.em(px,y+(.93 if lado==0 else -.93),0,0 if lado==0 else 180):
                L.caixa('carvalho',(0,-.555,.725),(1.75,.73,.036),.006); teclado(L); 
                if (i+lado)%2: monitor(L,f'{pref}_{k}',.0,-.76,.60,0)
                else: monitor(L,f'{pref}_{k}',-.30,-.76,.54,-8); monitor(L,f'{pref}_{k}b',.30,-.76,.54,8)
                L.caixa('branco',(.58,-.42,.746),(.21,.297,.004),0,1,Matrix.Rotation(q.uniform(-.2,.2),3,'Z'))
                if q.random()<.6: caneca(L,-.6,-.4,mat=q.choice(['branco','preto']))
                if (lado,i) in ocup: cadeira(L)
                else:
                    with L.em(q.uniform(-.08,.08),q.uniform(.05,.28),0,q.uniform(-50,50)): cadeira(L)
                L.caixa('carvalho',(.62,-.60,.36),(.40,.5,.62),.006)
    c=n*1.76
    for s in(1,-1):
        X=x+s*(c/2-.05); L.tubo('metal_preto',[(X,y-.70,.70),(X,y-.70,.02),(X,y+.70,.02),(X,y+.70,.70)],.018,6)
    for i in range(n):
        px=x+(i-(n-1)/2)*1.76
        L.caixa('feltro',(px+(.0),y,.93),(1.30,.035,.36),.008)
        if plantas: L.caixa('carvalho',(px+.76,y,.82),(.18,.18,.16),.006); pl.larga(L,px+.76,y,.89,q.randrange(9999),.34,9,tam=.17)
def cadeira_espera(L):
    for s in(1,-1): L.tubo('nogueira',[(s*.31,-.30,.0),(s*.30,-.28,.58),(s*.30,.24,.60),(s*.31,.34,0)],.02,8)
    L.caixa('malha_cinza',(0,-.02,.40),(.54,.56,.11),.035,4); L.caixa('malha_cinza',(0,.27,.68),(.54,.11,.52),.035,4,Matrix.Rotation(math.radians(-14),3,'X'))
def monta():
    L=Lote(); V=[]; TELAS.clear(); JAN.clear()
    ret=lambda x0,y0,x1,y1:[(x0,y0),(x1,y0),(x1,y1),(x0,y1)]
    L.prisma('concreto',ret(-W-.12,-H-.12,W+.12,H+.12),-.24,0); L.prisma('preto',ret(-W+.1,-H+.1,W-.1,H-.1),-.34,-.24)
    # piso: carvalho na circulação e no estar; concreto no resto
    for m_,r in(('piso_madeira',(-.6,-H,1.3,3.1)),('piso_madeira',(1.3,-4.9,W,2.3)),('concreto',(-W,-H,-.6,H)),('concreto',(-.6,3.1,1.0,H)),('piso_madeira',(1.0,2.3,1.3,3.1)),('concreto',(1.3,2.3,W,3.1)),('concreto',(1.0,3.1,W,H)),('concreto',(1.3,-H,W,-4.9))): L.piso(m_,*r)
    L.faixa('metal_preto',[(-W-.06,-H-.06),(W+.06,-H-.06)],.12,-.24,.12); L.faixa('metal_preto',[(W+.06,-H-.12),(W+.06,H+.2)],.12,-.24,.12)
    def fachada(M,x0,x1,solidos,pilares):
        with L.matriz(M):
            L.caixa('metal_preto',((x0+x1)/2,.04,DIV+.09),(x1-x0,.24,.18),.004); L.caixa('parede',((x0+x1)/2,.05,.05),(x1-x0,.2,.10),.003)
            c=sorted({x0,x1,*[k for s in solidos for k in s]})
            for a,b in zip(c,c[1:]):
                if any(s[0]<=a+1e-6 and s[1]>=b-1e-6 for s in solidos): L.caixa('parede',((a+b)/2,.05,DIV/2),(b-a,.2,DIV),.004); continue
                n=max(1,round((b-a)/1.32))
                for i in range(n+1): L.caixa('metal_preto',(a+(b-a)*i/n,.03,(DIV+.1)/2),(.055,.09,DIV-.1),.004)
                for z in(.12,DIV-.03): L.caixa('metal_preto',((a+b)/2,.03,z),(b-a,.09,.055),.004)
                L.caixa('branco',((a+b)/2,-.0,DIV-.17),(b-a-.05,.02,.24),.004)     # persiana recolhida
                JAN.append((L.M[-1]@Matrix.Translation(((a+b)/2,.10,DIV/2+.05)),b-a,DIV-.1))
            for x in pilares: L.caixa('parede',(x,-.02,DIV/2),(.42,.38,DIV),.008)
    fachada(Matrix.Translation((0,H,0)),-W-.1,W+.1,[(-3.5,1.05)],(-W+.05,))
    fachada(Matrix.Translation((-W,0,0))@Matrix.Rotation(math.radians(90),4,'Z'),-H,H,[],(-.75,))
    # ---- parede principal, com a marca VYRA ----
    y0=3.55; L.caixa('parede',(-6.2,y0+.09,DIV/2),(5.5,.18,DIV),.006); L.caixa('parede',(-3.53,(y0+H)/2,DIV/2),(.18,H-y0,DIV),.006)
    with L.em(-6.72,y0,0):
        L.caixa('preto_fosco',(0,-.02,DIV/2+.02),(4.3,.07,DIV+.04),.008); L.caixa('metal_preto',(0,.09,DIV+.03),(4.4,.24,.06),.004)
        with L.em(0,-.054,1.95): marca(L,'logo',.78,.035)
        L.caixa('luz',(0,-.062,.05),(4.2,.015,.02),0)
    with L.em(-4.05,y0,0): L.caixa('metal_preto',(0,-.01,1.12),(1.02,.05,2.24),.004); L.caixa('carvalho',(0,-.03,1.10),(.92,.04,2.16),.004); L.caixa('metal_preto',(.36,-.075,1.05),(.02,.03,.3),.004)
    with L.em(-7.6,5.6,0,20): poltrona(L,'bege')
    with L.em(-5.4,5.9,0,-15): poltrona(L,'bege')
    with L.em(-6.5,5.4,0): mesinha(L,.3,.42,'carvalho')
    planta_vaso(L,-8.4,6.8,101,1.5,'branco','larga')
    for P,r in(([(-8.6,6.6,2.72),(-2.0,6.6,2.72),(-1.6,6.4,2.72),(-1.6,4.0,2.72)],.13),([(-7.0,4.3,2.74),(-7.0,6.6,2.74)],.11),([(-4.6,4.3,2.74),(-4.6,6.6,2.74)],.11),([(-1.6,5.4,2.72),(.4,5.4,2.72),(.7,5.2,2.72),(.7,4.2,2.72)],.11)): L.tubo('aco',P,r,20)
    # ---- copa ----
    with L.em(-1.75,H-.42,0):
        L.caixa('malha_cinza',(-.0,0,.44),(2.9,.62,.86),.006); L.caixa('branco',(0,0,.89),(2.96,.66,.04),.006); L.caixa('branco',(0,.29,1.2),(2.9,.02,.6),.002); L.caixa('carvalho',(0,.13,1.95),(2.9,.36,.8),.006)
        for i in range(1,4): L.caixa('metal_preto',(-1.45+i*.725,-.055,1.95),(.008,.01,.8),0)
        L.caixa('preto',(-.9,.02,1.1),(.34,.4,.38),.02,3); L.caixa('aco',(.35,-.02,.905),(.5,.38,.02),.01); L.tubo('aco',[(.35,.2,.9),(.35,.2,1.18),(.35,.1,1.24),(.35,0,1.2)],.012,8); L.caixa('preto_fosco',(1.86,0,.95),(.74,.66,1.88),.012); L.caixa('aco',(1.58,-.345,1.05),(.02,.02,.7),.004)
        for i in range(3): caneca(L,-.4+i*.11,.08,.91)
    with L.em(-1.55,4.35,0): L.caixa('carvalho',(0,0,.46),(1.7,.6,.9),.006); L.caixa('branco',(0,0,.93),(1.78,.68,.04),.006); L.cil('nogueira',(.2,0,.96),.17,.025,28); [L.esfera('bege',(.2+.07*math.cos(k*2),.07*math.sin(k*2),.995),.033,n=8) for k in range(3)]
    for x in(-2.0,-1.2):
        with L.em(x,3.72,0): banqueta(L)
    # ---- Diretoria: sala de vidro ----
    L.caixa('parede',(1.0,(3.0+H)/2,DIV/2),(.16,H-3.0,DIV),.006); L.caixa('metal_preto',(1.0,(2.3+H)/2,DIV+.03),(.2,H-2.2,.08),.004)
    vidro(L,V,[(1.0,2.3),(W-.05,2.3)],(.35,1.5),2.9); vidro(L,V,[(W-.05,2.3),(W-.05,H-.1)],None,2.9); vidro(L,V,[(1.0,2.3),(1.0,3.0)],None,2.9)
    for x,y in((1.0,2.3),(W-.05,2.3)): L.caixa('metal_preto',(x,y,1.48),(.10,.10,2.96),.004)
    for x in(1.35,2.5): L.caixa('metal_preto',(x,2.3,1.45),(.05,.06,2.9),.004)
    with L.em(1.35,2.3,0,78): L.caixa('metal_preto',(.55,0,.06),(1.08,.035,.05),.003); L.caixa('metal_preto',(.55,0,2.3),(1.08,.035,.05),.003); L.caixa('metal_preto',(1.08,0,1.18),(.045,.035,2.28),.003); L.tubo('metal_preto',[(.95,-.05,.85),(.95,-.05,1.45)],.012,6)
    with L.em(1.09,4.35,0,90): tela(L,'gerente_tv',0,1.75,-.03,1.7,.96,.02,.04)
    with L.em(1.09,6.1,0,90): L.caixa('metal_preto',(0,-.01,1.65),(1.45,.02,1.05),.004); L.caixa('branco',(0,-.022,1.65),(1.40,.006,1.0),0)
    L.caixa('carvalho',(5.0,4.75,.735),(4.9,1.35,.045),.01); [L.caixa('metal_preto',(5.0+s*1.8,4.75,.36),(.08,.95,.70),.006) for s in(1,-1)]; L.caixa('metal_preto',(5.0,4.75,.69),(3.6,.08,.04),.004)
    q=random.Random(5)
    for i in range(5):
        x=5.0+(i-2)*.94
        for lado in(0,1):
            with L.em(x,4.75+(.98 if lado==0 else -1.0),0,0 if lado==0 else 180):
                if lado==0 and i==2: cadeira(L,'couro_preto')
                else:
                    with L.em(0,q.uniform(0,.12),0,q.uniform(-22,22)): cadeira(L)
                if (i+lado)%2==0 and not(lado==0 and i==2): L.caixa('branco',(.02,-.58,.762),(.21,.297,.004),0,1)
    with L.em(5.0,5.73,0): laptop(L,'gerente',0,-.55,0,.76); caneca(L,.34,-.5,.76); livros(L,-.42,-.55,.76,2,5,True)
    for x in(3.5,5.0,6.5): pendente(L,x,4.75,2.0,3.05,.23,'preto_fosco')
    planta_vaso(L,1.55,6.75,102,1.35,'branco','larga'); planta_vaso(L,8.35,6.75,103,1.35,'branco','palmeira'); planta_vaso(L,8.35,1.85,104,1.25,'branco','palmeira')
    # ---- mesas abertas ----
    bancada(L,'dev',-5.55,1.0,2,{(0,0),(0,1)}); bancada(L,'devx',-1.85,1.0,1,{(0,0),(1,0)}); jardineira(L,-3.35,1.0,.42,1.75,.95,12,5,tipos=('folha','capim','folha'))
    bancada(L,'mkt',-2.55,-2.85,2,{(0,0),(0,1),(1,0)})
    bancada(L,'pro',-7.45,-2.85,1,{(0,0)}); jardineira(L,-6.1,-2.85,.42,1.75,.95,24,5,tipos=('folha','capim','folha'))
    bancada(L,'bar',-6.0,-6.0,1,{(0,0)}); bancada(L,'barx',-2.35,-6.0,1,{(0,0)})
    for y,r in((-5.55,75),(-4.65,105)):
        with L.em(-8.35,y,0,r): poltrona(L,'bege')
    planta_vaso(L,-8.4,-6.75,41,1.5,'branco','larga'); planta_vaso(L,-8.35,-.1,42,1.45,'branco','palmeira'); planta_vaso(L,-4.2,-6.1,43,1.0,'branco','espada',.2)
    # ---- recepção, com o nome VYRA ----
    with L.em(2.45,-4.35,0):
        L.caixa('carvalho',(0,0,.54),(2.3,.62,1.04),.008); L.caixa('preto_fosco',(-.0,-.318,.55),(2.18,.02,.92),.004); L.caixa('carvalho',(0,-.05,1.075),(2.36,.5,.035),.006); L.caixa('luz',(0,-.333,.075),(2.1,.012,.012),0)
        with L.em(0,-.33,.57): marca(L,'branco',.30,.012)
        with L.em(.35,.75,0,-12): cadeira(L)
        L.caixa('carvalho',(0,.45,.72),(2.2,.5,.035),.006)
        with L.em(.35,1.0,0): monitor(L,'recepcao',0,-.72,.54)
        vaso(L,-.95,-.03,1.09,.07,.13); pl.larga(L,-.95,-.03,1.2,52,.3,9,tam=.15)
    planta_vaso(L,.15,-6.75,57,1.4,'branco','larga'); planta_vaso(L,3.95,-6.75,58,1.15,'branco','palmeira',.22)
    # porta de entrada
    for x in(.75,1.3,2.35,3.4): L.caixa('metal_preto',(x,-H+.02,1.2),(.06,.07,2.4),.004)
    L.caixa('metal_preto',(2.075,-H+.02,2.4),(2.71,.07,.07),.004); V.append(([(.75,-H+.02),(3.4,-H+.02)],.05,2.37))
    for x in(2.2,2.5): L.tubo('metal_preto',[(x,-H-.05,.8),(x,-H-.05,1.6)],.014,8)
    # ---- estar ----
    L.caixa('tapete',(6.15,-1.1,.027),(5.0,4.0,.014),.006)
    with L.em(6.45,.55,0): sofa(L,2.3,'bege'); L.caixa('tecido_claro',(-.7,-.02,.62),(.42,.14,.4),.06,4,Matrix.Rotation(math.radians(-20),3,'X')); L.caixa('bege_escuro',(.72,-.02,.62),(.42,.14,.4),.06,4,Matrix.Rotation(math.radians(-20),3,'X'))
    with L.em(8.2,-1.15,0,-90): sofa(L,2.2,'bege'); L.caixa('preto_fosco',(-.7,-.02,.62),(.42,.14,.4),.06,4,Matrix.Rotation(math.radians(-20),3,'X'))
    with L.em(5.95,-2.8,0,180): sofa(L,2.1,'bege'); L.caixa('tecido_claro',(-.6,-.02,.62),(.42,.14,.4),.06,4,Matrix.Rotation(math.radians(-20),3,'X'))
    for y,r in((-.3,80),(-1.75,100)):
        with L.em(4.0,y,0,r): poltrona(L,'bege_escuro')
    with L.em(3.95,-1.02,0): mesinha(L,.24,.48,'carvalho'); caneca(L,.05,.03,.5)
    with L.em(8.1,-2.85,0): mesinha(L,.26,.46,'carvalho'); livros(L,0,0,.48,2,8,True)
    L.caixa('carvalho',(6.2,-1.15,.36),(1.25,1.05,.045),.006); [L.tubo('metal_preto',[(6.2+s*.56,-1.15-.47,.34),(6.2+s*.56,-1.15-.47,.04),(6.2+s*.56,-1.15+.47,.04),(6.2+s*.56,-1.15+.47,.34)],.014,6) for s in(1,-1)]
    livros(L,6.45,-1.3,.385,2,3,True); vaso(L,6.1,-1.0,.385,.08,.10); pl.capim(L,6.1,-1.0,.47,56,.24,30,'folha')
    for x,y,z in((4.75,.2,2.05),(4.75,-.75,1.9)): pendente(L,x,y,z,3.1,.21,'branco')
    # ---- balcão de café ----
    with L.em(6.75,-5.35,0):
        L.caixa('carvalho',(0,0,.44),(2.5,.62,.86),.008); L.caixa('branco',(0,0,.89),(2.56,.68,.04),.006); L.caixa('branco',(0,.33,.78),(2.56,.05,.95),.006)
        for i in range(1,5): L.caixa('metal_preto',(-1.25+i*.5,-.312,.44),(.006,.006,.8),0)
        L.caixa('preto',(-.85,.0,1.11),(.40,.42,.40),.02,3); L.caixa('aco',(-.85,-.22,.96),(.3,.06,.02),.004); L.caixa('preto',(-.85,-.17,1.16),(.3,.1,.08),.01)
        for i in range(3): L.cil('nogueira',(-.45+i*.1,.12,.97),.035,.12+.02*i,14)
        L.caixa('aco',(.35,-.03,.905),(.5,.36,.02),.01); L.tubo('aco',[(.35,.2,.9),(.35,.2,1.2),(.35,.1,1.26),(.35,0,1.22)],.012,8); L.caixa('preto_fosco',(1.62,.0,.92),(.70,.68,1.82),.014); L.caixa('metal_preto',(1.62,-.345,1.25),(.66,.006,.01),0)
        for x in(-.8,-.1,.6):
            with L.em(x,.80,0): banqueta(L)
    for x in(4.95,5.85,7.55,8.35):
        with L.em(x,-6.75,0,180): cadeira_espera(L)
    with L.em(6.7,-6.75,0): mesinha(L,.26,.44,'carvalho'); vaso(L,0,0,.46,.06,.1); pl.larga(L,0,0,.54,59,.24,8,tam=.13)
    return L,V
PESSOAS=[
 dict(id='gerente-geral',sala='diretoria',pos=(5.0, 5.73, 0),pose='sentado',corpo=dict(sexo='male',etnia={'african':.55,'caucasian':.45},velho=.25,altura=1.80),pele='#80543a',cabelo='#1a1512',cabelo_estilo='curto',barba=True,blusa='#f2f1ee',casaco='#141416',calca='#18181a',sapato='#0c0c0c'),
 dict(id='dev-sites',sala='desenvolvimento',pos=(-6.43, 1.93, 0),pose='sentado',corpo=dict(sexo='male',etnia={'caucasian':.8,'asian':.2},altura=1.77),pele='#cfa183',cabelo='#2b1c13',cabelo_estilo='medio',blusa='#2a2b2e',calca='#4a4d52',sapato='#e9e9e7'),
 dict(id='com-vyra',sala='comercial',pos=(-1.85, 1.93, 0),pose='sentado',corpo=dict(sexo='female',etnia={'asian':.6,'caucasian':.4},altura=1.64),pele='#d2a886',cabelo='#17110e',cabelo_estilo='longo',blusa='#e7e5e0',calca='#26272a',sapato='#1a1a1a'),
 dict(id='mkt-motion',sala='marketing',pos=(-3.43, -1.92, 0),pose='sentado',corpo=dict(sexo='female',etnia={'african':.9,'caucasian':.1},altura=1.69),pele='#5d3c2a',cabelo='#120d0b',cabelo_estilo='crespo',blusa='#efeeea',calca='#1e1f22',sapato='#efefed',manga='dobrada'),
 dict(id='mkt-conteudo',sala='marketing',pos=(-1.67, -1.92, 0),pose='sentado',corpo=dict(sexo='male',etnia={'caucasian':.6,'african':.4},altura=1.76),pele='#a9765a',cabelo='#1d1512',cabelo_estilo='crespo',blusa='#1a1a1c',manga='curta',calca='#bdb7ab',sapato='#f0f0ee'),
 dict(id='pro-contato',sala='prospeccao',pos=(-7.45, -1.92, 0),pose='sentado',fone=True,corpo=dict(sexo='female',etnia={'caucasian':.9,'african':.1},altura=1.67),pele='#d6aa8c',cabelo='#4a2f1e',cabelo_estilo='coque',blusa='#1b1b1d',calca='#8d8a84',sapato='#141414'),
 dict(id='pro-propostas',sala='prospeccao',pos=(-5.25, -3.5, 32),pose='tablet',corpo=dict(sexo='male',etnia={'african':1},peso=.25,altura=1.79),pele='#4f3324',cabelo='#0f0b0a',cabelo_estilo='curto',blusa='#dcdad4',calca='#232427',sapato='#101010'),
 dict(id='bar-demonstracao',sala='barber',pos=(-2.35, -5.07, 0),pose='sentado',fone=True,corpo=dict(sexo='female',etnia={'african':.5,'caucasian':.5},altura=1.70),pele='#9a674a',cabelo='#1b120e',cabelo_estilo='coque',blusa='#f0efeb',casaco='#1a1a1c',calca='#1a1a1c',sapato='#0f0f0f'),
 dict(id='bar-contato',sala='barber',pos=(-6.0, -5.07, 0),pose='sentado',fone=True,corpo=dict(sexo='male',etnia={'caucasian':.7,'asian':.3},altura=1.75),pele='#c99a7b',cabelo='#33221a',cabelo_estilo='medio',barba=True,blusa='#8f8d88',calca='#1d1e20',sapato='#eeeeec'),
 dict(id='dev-landing',sala='desenvolvimento',pos=(-4.67,1.93,0),pose='sentado',corpo=dict(sexo='female',etnia={'caucasian':.7,'african':.3},altura=1.68),pele='#b98465',cabelo='#3a2418',cabelo_estilo='coque',blusa='#b9b6af',manga='dobrada',calca='#222326',sapato='#efefed'),
 dict(id='mkt-video',sala='marketing',pos=(-3.43,-3.78,180),pose='sentado',corpo=dict(sexo='male',etnia={'asian':.8,'caucasian':.2},altura=1.73),pele='#cfa27f',cabelo='#14100e',cabelo_estilo='medio',blusa='#f0efeb',calca='#3b3d41',sapato='#1a1a1a'),
 dict(id='com-studio',sala='comercial-studio',pos=(-1.85, .07, 180),pose='sentado',fone=True,corpo=dict(sexo='male',etnia={'african':.6,'caucasian':.4},altura=1.78),pele='#7d5239',cabelo='#15100d',cabelo_estilo='curto',barba=True,blusa='#c9c6bf',manga='dobrada',calca='#232427',sapato='#ecece9'),
]
