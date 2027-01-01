"""Draws the pictures for the salon example. pip install bpy scikit-image, then from this folder:
  python art.py chair 1074 726 72 chair.png          also: clock, shelf
  python art.py face 240 240 32 c1.png c1 "#cfcac3" 22000 .025 .02 118 0
The face job takes: person, background, number of hairs, detail, height of the aim, lens, sideways shift."""
import bpy, sys, math, random
from mathutils import Vector
job, W, H, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True
sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.render.resolution_x, sc.render.resolution_y = W, H
sc.cycles.max_bounces = 6; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .62
def rgb(h):
    c = [int(h[i:i+2], 16)/255 for i in (1, 3, 5)]; return tuple(x/12.92 if x < .04045 else ((x+.055)/1.055)**2.4 for x in c) + (1,)
def mat(name, col, rough=.6, metal=0, trans=0, emit=0, noise=0, coat=0, sheen=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgb(col); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Transmission Weight'].default_value = trans; b.inputs['Coat Weight'].default_value = coat; b.inputs['Sheen Weight'].default_value = sheen
    if emit: b.inputs['Emission Color'].default_value = rgb(col); b.inputs['Emission Strength'].default_value = emit
    if noise:
        n = m.node_tree.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = noise; n.inputs['Detail'].default_value = 8
        u = m.node_tree.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .35; u.inputs['Distance'].default_value = .02
        m.node_tree.links.new(n.outputs['Fac'], u.inputs['Height']); m.node_tree.links.new(u.outputs['Normal'], b.inputs['Normal'])
    return m
def add(op, m, smooth=False, bevel=0, **k):
    getattr(bpy.ops.mesh, op)(**k); o = bpy.context.object; o.data.materials.append(m)
    if smooth: bpy.ops.object.shade_smooth()
    if bevel: q = o.modifiers.new('b', 'BEVEL'); q.width = bevel; q.segments = 4
    return o
def box(m, x, y, z, sx, sy, sz, bevel=0, rot=0):
    o = add('primitive_cube_add', m, size=1, location=(x, y, z)); o.scale = (sx, sy, sz); o.rotation_euler[2] = rot
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel: q = o.modifiers.new('b', 'BEVEL'); q.width = bevel; q.segments = 4
    return o
def ball(m, x, y, z, r, s=(1, 1, 1)):
    o = add('primitive_uv_sphere_add', m, True, radius=r, location=(x, y, z), segments=64, ring_count=32); o.scale = s; return o
def cam(loc, at, lens, fstop=0, focus=None, ortho=0):
    bpy.ops.object.camera_add(location=loc); c = bpy.context.object; sc.camera = c; c.rotation_euler = (Vector(at)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = lens
    if ortho: c.data.type = 'ORTHO'; c.data.ortho_scale = ortho
    if fstop: c.data.dof.use_dof = True; c.data.dof.aperture_fstop = fstop; c.data.dof.focus_distance = (Vector(focus or at)-Vector(loc)).length
def sun(rx, rz, e, col, ang=.03):
    bpy.ops.object.light_add(type='SUN', rotation=(rx, 0, rz)); l = bpy.context.object.data; l.energy = e; l.color = rgb(col)[:3]; l.angle = ang
def world(col, s):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = rgb(col); b.inputs[1].default_value = s
def area(loc, at, size, e, col='#ffffff'):
    bpy.ops.object.light_add(type='AREA', location=loc); o = bpy.context.object; o.rotation_euler = (Vector(at)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.data.size = size; o.data.energy = e; o.data.color = rgb(col)[:3]


def tube(m, pts, r, cyclic=False, flat=0, res=12):
    """A bent metal tube or flat bar through the points, with soft corners."""
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_resolution = 8; cu.resolution_u = res
    cu.bevel_depth = r; sp = cu.splines.new('NURBS'); sp.points.add(len(pts)-1); sp.order_u = 3; sp.use_endpoint_u = True; sp.use_cyclic_u = cyclic
    for p, q in zip(sp.points, pts): p.co = (*q, 1)
    o = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(o); cu.materials.append(m); return o
def soft(m, x, y, z, sx, sy, sz, r, puff=.0, rot=(0, 0, 0)):
    """A cushion: a box with round edges and a swollen middle."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0)); o = bpy.context.object; o.scale = (sx, sy, sz); bpy.ops.object.transform_apply(scale=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = 8; bpy.ops.object.modifier_apply(modifier='b')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.subdivide(number_cuts=10); bpy.ops.object.mode_set(mode='OBJECT')
    for v in o.data.vertices:
        c = v.co; k = (1-(2*c.x/sx)**2)*(1-(2*c.y/sy)**2)*(1-(2*c.z/sz)**2 if puff < 0 else 1) ; a = (abs(c.x/sx), abs(c.y/sy), abs(c.z/sz))
        d = min((sx, 0), (sy, 1), (sz, 2))[1]
        u = [1-(2*c[i]/(sx, sy, sz)[i])**2 for i in range(3) if i != d]; c[d] += math.copysign(max(0, u[0]*u[1])*abs(puff), c[d])
    o.data.materials.append(m); bpy.ops.object.shade_smooth(); o.location = (x, y, z); o.rotation_euler = rot; return o
def leather(col):
    m = mat('leather', col, .38, coat=.25); t = m.node_tree; b = t.nodes['Principled BSDF']
    v = t.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 55; n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 5; n.inputs['Detail'].default_value = 6
    co = t.nodes.new('ShaderNodeTexCoord'); [t.links.new(co.outputs['Object'], q.inputs['Vector']) for q in (v, n)]
    u = t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .07; u.inputs['Distance'].default_value = .008; t.links.new(v.outputs['Distance'], u.inputs['Height'])
    u2 = t.nodes.new('ShaderNodeBump'); u2.inputs['Strength'].default_value = .12; u2.inputs['Distance'].default_value = .04; t.links.new(n.outputs['Fac'], u2.inputs['Height']); t.links.new(u.outputs['Normal'], u2.inputs['Normal']); t.links.new(u2.outputs['Normal'], b.inputs['Normal'])
    return m
def wood(a, b_):
    m = mat('wood', a, .42); t = m.node_tree; b = t.nodes['Principled BSDF']; co = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.35, 7, 1)
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 2.2; n.inputs['Detail'].default_value = 12; n.inputs['Distortion'].default_value = 1.1
    r = t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .32; r.color_ramp.elements[1].position = .7; r.color_ramp.elements[0].color = rgb(b_); r.color_ramp.elements[1].color = rgb(a)
    t.links.new(co.outputs['Object'], mp.inputs['Vector']); t.links.new(mp.outputs['Vector'], n.inputs['Vector']); t.links.new(n.outputs['Fac'], r.inputs['Fac']); t.links.new(r.outputs['Color'], b.inputs['Base Color'])
    return m
def chair(x, y, turn, col):
    bpy.ops.object.empty_add(); e = bpy.context.object; before = set(bpy.data.objects)
    l, ch = leather(col), mat('chrome', '#e9ebec', .09, 1)
    soft(l, 0, 0, 1.28, 1.16, 1.12, .2, .09, .05); soft(l, 0, .02, 1.1, 1.1, 1.06, .2, .07)
    soft(l, 0, .6, 1.98, 1.14, .2, 1.16, .09, .05, (-.16, 0, 0))
    pipe = mat('pipe', '#0a2e22', .5)
    for s in (-1, 1):
        X = s*.7
        tube(ch, [(X, .66, 1.05), (X, .66, 1.05), (X, .7, 1.78), (X, .7, 1.78), (X, -.52, 1.78), (X, -.52, 1.78), (X, -.5, 1.05), (X, -.5, 1.05), (X, .66, 1.05)], .035)
        pad = soft(l, X, .05, 1.83, .13, .9, .09, .04, .01)
        for yy in (-.3, .4): tube(ch, [(X, yy, 1.07), (s*.4, yy, 1.07)], .03)
    c = lambda r, d, z, m=ch, bv=.01: add('primitive_cylinder_add', m, True, bevel=bv, radius=r, depth=d, vertices=96, location=(0, 0, z))
    c(.34, .05, .97); c(.12, .5, .72); c(.165, .36, .36); c(.19, .05, .55)
    # the base: a shallow dome
    pr = [(0, .2), (.18, .195), (.24, .15), (.5, .1), (.68, .05), (.7, .02), (.7, 0)]; me = bpy.data.meshes.new('d'); V, F, N = [], [], 128
    for r, z in pr: V += [(r*math.cos(2*math.pi*i/N), r*math.sin(2*math.pi*i/N), z) for i in range(N)]
    for k in range(len(pr)-1): F += [(k*N+i, k*N+(i+1) % N, (k+1)*N+(i+1) % N, (k+1)*N+i)[::-1] for i in range(N)]
    me.from_pydata(V, [], F); o = bpy.data.objects.new('d', me); bpy.context.collection.objects.link(o); me.materials.append(ch); [setattr(p, 'use_smooth', True) for p in me.polygons]
    tube(ch, [(.1, 0, .78), (.45, -.1, .8), (.72, -.16, .72)], .028); ball(mat('knob', '#15181a', .4), .74, -.165, .715, .05, (1.5, 1, 1))
    for o in set(bpy.data.objects)-before: o.parent = e
    e.location = (x, y, 0); e.rotation_euler[2] = turn

# ---- people: a sculpted head (blended shapes turned into a mesh) and real strands of hair
import numpy as np
def ell(P, c, r):
    q = P-np.array(c); k0 = np.linalg.norm(q/np.array(r), axis=-1); k1 = np.linalg.norm(q/np.array(r)**2, axis=-1); return k0*(k0-1)/np.maximum(k1, 1e-6)
def cap_(P, a, b, r1, r2):
    a, b = np.array(a, float), np.array(b, float); ab = b-a; t = np.clip(((P-a)@ab)/(ab@ab), 0, 1); return np.linalg.norm(P-a-t[..., None]*ab, axis=-1)-(r1+(r2-r1)*t)
def su(a, b, k): h = np.clip(.5+.5*(b-a)/k, 0, 1); return b+(a-b)*h-k*h*(1-h)
def ss(a, b, k): return -su(-a, b, k)
EYE = (.285, -.615, .1)
def skull(P, w=1, jaw=1):
    d = ell(P, (0, .12, .38), (.76, .88, .8)); d = su(d, ell(P, (0, -.12, -.16), (.56*w, .68, .8)), .22)
    d = su(d, ell(P, (0, -.43, -.7*jaw), (.27*w, .25, .19)), .25)
    return su(d, cap_(P, (0, .12, -.7), (0, .26, -1.75), .32, .37), .16)
def head(P, w=1, jaw=1, nose=1, lips=1, smile=1):
    Q = P.copy(); Q[..., 0] = np.abs(Q[..., 0]); d = skull(P, w, jaw)
    d = su(d, ell(Q, (.36*w, -.5, -.2), (.25, .24, .24)), .18); d = su(d, cap_(Q, (0, -.67, .38), (.36, -.56, .36), .1, .08), .14)
    d = ss(d, ell(Q, (EYE[0], -.93, EYE[2]), (.2, .2, .15)), .14)
    lid = np.maximum(ell(Q, EYE, (.205, .205, .205)), -ell(Q, (EYE[0], -.86, EYE[2]-.016), (.175, .34, .08))); d = su(d, lid, .05)
    d = su(d, cap_(P, (0, -.72, .24), (0, -.9, -.12), .062, .088*nose), .1); d = su(d, ell(Q, (.088*nose, -.83, -.155), (.07*nose, .085, .06)), .05); d = ss(d, ell(Q, (.06, -.87, -.222), (.034, .055, .022)), .025)
    d = su(d, ell(Q, (.76, .1, .04), (.065, .16, .22)), .05); d = ss(d, ell(Q, (.83, .05, .06), (.04, .09, .14)), .05)
    L = Q.copy(); L[..., 2] -= smile*1.1*Q[..., 0]**2; L[..., 1] -= .8*Q[..., 0]**2
    up = su(ell(L, (.05, -.765, -.418), (.13, .06, .034*lips)), ell(L, (.15, -.75, -.43), (.12, .045, .022*lips)), .03); lo = ell(L, (0, -.765, -.492), (.2, .065, .042*lips)); lip = su(up, lo, .012)
    d = su(d, lip, .035); return d, np.where(np.abs(Q[..., 0]) < .31, lip, 9)
def grid(f, lo, hi, n):
    from skimage.measure import marching_cubes
    ax = [np.arange(lo[i], hi[i], n) for i in range(3)]; P = np.stack(np.meshgrid(*ax, indexing='ij'), -1); d = np.concatenate([f(P[i:i+24]) for i in range(0, len(P), 24)])
    v, t, _, _ = marching_cubes(d.astype(np.float32), 0); return v*n+np.array(lo), t
def mesh(name, v, t, m):
    me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], t[:, ::-1].tolist()); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(m)
    me.polygons.foreach_set('use_smooth', [True]*len(me.polygons)); return o
def skin_mat(col, lip):
    m = mat('skin', col, .42); t = m.node_tree; b = t.nodes['Principled BSDF']; a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; t.links.new(a.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Subsurface Weight'].default_value = .28; b.inputs['Subsurface Radius'].default_value = (.12, .045, .025); b.inputs['Subsurface Scale'].default_value = .6
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 42; n.inputs['Detail'].default_value = 5; u = t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .09; u.inputs['Distance'].default_value = .01
    t.links.new(n.outputs['Fac'], u.inputs['Height']); t.links.new(u.outputs['Normal'], b.inputs['Normal']); return m
def strands(name, pts, radius, melanin, red, rough=.28, grey=None):
    n, k = pts.shape[:2]; h = bpy.data.hair_curves.new(name); h.add_curves([k]*n); h.attributes['position'].data.foreach_set('vector', pts.reshape(-1).astype(np.float32))
    r = np.tile(radius*np.linspace(1, .35, k), n); (h.attributes.get('radius') or h.attributes.new('radius', 'FLOAT', 'POINT')).data.foreach_set('value', r.astype(np.float32))
    o = bpy.data.objects.new(name, h); bpy.context.collection.objects.link(o); m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); b = t.nodes.new('ShaderNodeBsdfHairPrincipled'); b.parametrization = 'MELANIN'
    b.inputs['Melanin'].default_value = melanin; b.inputs['Melanin Redness'].default_value = red; b.inputs['Roughness'].default_value = rough; b.inputs['Radial Roughness'].default_value = .4; b.inputs['Random Color'].default_value = .35
    q = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(b.outputs[0], q.inputs[0]); h.materials.append(m); return o
def norm(v): return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def body_sdf(P): return np.minimum(skull(P), ell(P, (0, .3, -2.4), (1.35, .6, .9)))
def grad(f, P, e=.01):
    return norm(np.stack([f(P+np.eye(3)[i]*e)-f(P-np.eye(3)[i]*e) for i in range(3)], -1))
def grow(style, seed, count):
    """Roots on the scalp, then each strand is combed, pulled down and kept outside the head."""
    R = np.random.default_rng(seed); S = STYLE[style]; d = norm(R.normal(size=(count*4, 3))); p = d*np.array((.77, .89, .81))+np.array((0, .12, .38)); x, y, z = p.T; f = np.clip((.15-y)/.95, 0, 1)
    line = -.42+1.22*f**.8-.12*np.abs(x)*f; side = (np.abs(x) > .5) & (y < -.18) & (z < .42); keep = (z > line+R.normal(0, .015, len(z))) & ~side & ~((np.abs(x) > .66+R.normal(0, .02, len(z))) & (z < .22+R.normal(0, .05, len(z))) & (y < .24) & (y > -.18)); p = p[keep][:count]; n = len(p)
    N = norm((p-np.array((0, .12, .38)))/np.array((.77, .89, .81))**2); part = S.get('part', .18); s = np.sign(p[:, 0]-part+R.normal(0, .015, n))
    k = S.get('k', 30); L = S['len']*(1+R.normal(0, S.get('vary', .07), n)); step = (L/k)[:, None]
    G = R.integers(0, n, S.get('clumps', 420)); from mathutils.kdtree import KDTree
    kd = KDTree(len(G)); [kd.insert(p[g], i) for i, g in enumerate(G)]; kd.balance(); own = np.array([kd.find(q)[1] for q in p]); ph = R.uniform(0, 6.28, len(G))[own]; amp = R.uniform(.7, 1.3, len(G))[own]
    comb = S['comb'](p, N, s, R); v = norm(N*S.get('lift', .5)+comb); q = p-N*.02; out = [q.copy()]
    for i in range(1, k):
        t = i/k; v = norm(v+comb*S.get('hold', .1)*(1-t)+np.array((0, 0, -1))*S.get('grav', .25)*(.3+t)+R.normal(0, S.get('mess', .03), (n, 3))); q = q+v*step
        for _ in range(2):
            dd = body_sdf(q); gap = S.get('gap', .05)*(.4+min(1, 3*t))*(.55+.9*((own*7919) % 97)/97); push = np.maximum(gap-dd, 0); g = grad(body_sdf, q); q = q+g*push[:, None]
        if S['len'] > 1.2:  # long hair frames the face, it does not cross it
            z_ = np.clip((.62-q[:, 2])/.5, 0, 1); m = (q[:, 1] < -.1) & (q[:, 2] < .62); lim = (.3+.27*z_)*np.where(q[:, 2] < -.9, .75, 1); q[:, 0] = np.where(m, s*np.maximum(np.abs(q[:, 0]), lim+.05*((own*31) % 89)/89), q[:, 0])
        v = norm(v-g*np.minimum((v*g).sum(-1), 0)[:, None]*(push > 0)[:, None]); out.append(q.copy())
    P = np.stack(out, 1); T = np.linspace(0, 1, k)[None, :, None]; guide = np.zeros((len(G), k, 3)); c = np.zeros(len(G)); np.add.at(guide, own, P); np.add.at(c, own, 1); guide /= np.maximum(c, 1)[:, None, None]
    P = P+(guide[own]-P)*S.get('clump', .5)*T**1.2
    w = S.get('wave', 0)
    if w:
        a = S.get('freq', 3)*6.28*T[..., 0]*L[:, None]/S['len']+ph[:, None]; e = np.minimum(1, T[..., 0]*2.2)*w*amp[:, None]; r = norm(P*np.array((1, 1, 0))+1e-6); side_ = np.cross(r, np.array((0, 0, 1)))
        P = P+r*(np.maximum(np.sin(a), -.25)*e)[..., None]+side_*(np.cos(a)*e*.8)[..., None]
    return P
def c_part(p, N, s, R):  # away from the parting, a little back
    return norm(np.stack([s*1.0, .25+.35*np.clip(-p[:, 1], 0, 1), .15*np.ones(len(p))], -1))
def c_down(p, N, s, R): f = np.clip(-p[:, 1]*3, 0, 1); return norm(np.stack([N[:, 0]*.8*(1-f)+s*1.2*f, N[:, 1]*.9*(1-f)+.45*f, -.45*(1-f)+.1*f], -1))
def c_bun(p, N, s, R): return norm(np.array((0, .55, 1.12))-p)
def c_back(p, N, s, R): return norm(np.stack([N[:, 0]*.25, .9+0*s, .25-.3*(p[:, 1] > .2)], -1))
def c_out(p, N, s, R): return N
def c_side(p, N, s, R): return norm(np.stack([np.clip(.55-p[:, 0], .05, .9), .2+0*s, .4*(p[:, 1] < -.1)-.7*(p[:, 0] > .3)], -1))
STYLE = {
 'long': dict(len=2.7, comb=c_part, lift=.3, hold=.05, grav=.62, gap=.09, wave=.07, freq=2.6, clump=.72, clumps=260, k=44, part=.16),
 'straight': dict(len=2.3, comb=c_part, lift=.25, hold=.05, grav=.62, gap=.07, wave=.02, freq=1.2, clump=.4, clumps=500, k=38, part=0),
 'bob': dict(part=0, len=1.3, comb=c_down, lift=.2, hold=.04, grav=.5, gap=.09, clump=.35, clumps=600, vary=.03, k=30),
 'pixie': dict(len=.5, comb=c_side, lift=.75, hold=.15, grav=.16, gap=.05, wave=.03, freq=1, clump=.6, clumps=420, mess=.07, k=18),
 'short': dict(len=.46, comb=c_back, lift=1.0, hold=.1, grav=.06, gap=.05, wave=.05, freq=1.1, clump=.65, clumps=380, mess=.08, k=18),
 'curly': dict(len=.62, comb=c_out, lift=1, hold=.05, grav=.2, gap=.1, wave=.085, freq=2, clump=.85, clumps=300, mess=.12, k=26),
 'afro': dict(len=.66, comb=c_out, lift=1, hold=.25, grav=.0, gap=.03, wave=.05, freq=4, clump=.55, clumps=1500, mess=.16, k=26),
 'buzz': dict(len=.1, comb=c_out, lift=1, grav=.05, gap=.0, clump=0, clumps=50, mess=.1, k=6),
 'bun': dict(len=.95, comb=c_bun, lift=.1, hold=.12, grav=.0, gap=.03, clump=.3, clumps=500, k=26),
}
WHO = {  # skin, lip, shirt, hair style, melanin, redness, eyes, shape, extras
 'c1': ('#e9b898', '#b8604f', '#e9e2d6', 'long', .55, 1.0, '#4f7a5a', dict(w=.96, lips=1.1)), 'c2': ('#cf9a75', '#a4624e', '#3c4148', 'curly', .9, .35, '#4a2f1d', dict(w=1.06, jaw=1.05, nose=1.1, lips=.85)),
 'c3': ('#6e432b', '#6b3329', '#17191b', 'afro', 1.0, .3, '#23130c', dict(w=1, nose=1.18, lips=1.35, smile=1.5)), 'c4': ('#e6b79c', '#b4695c', '#5b6f7e', 'pixie', .06, .1, '#5a7f9c', dict(w=1.0, smile=1.5, lips=.8)),
 'c5': ('#ecc3a2', '#bb5f55', '#f2f0ec', 'bob', 1.0, .1, '#22150f', dict(w=.98, nose=.92)), 'c6': ('#c08a63', '#984f43', '#7a2f35', 'long', .82, .5, '#3a2416', dict(w=.97, lips=1.15, smile=1.3)),
 'c7': ('#8a5a3a', '#7a4436', '#d9c7a4', 'short', 1.0, .2, '#22130b', dict(w=1.05, jaw=1.05, nose=1.15), 'beard'), 'c8': ('#efc6ab', '#c06a60', '#b9cbbd', 'straight', .14, .35, '#5b86a8', dict(w=.95, lips=1.0)),
 'c9': ('#5a3523', '#5c2c25', '#4b2f24', 'buzz', 1.0, .2, '#1b0f09', dict(w=1.04, jaw=1.03, nose=1.15, lips=1.25, smile=1.5)),
 's1': ('#d3a07c', '#a85a4c', '#134e3a', 'bun', .88, .4, '#3b2416', dict(w=.97)), 's2': ('#e0ad8a', '#ad6a57', '#134e3a', 'short', .6, .5, '#5d4a2c', dict(w=1.05, jaw=1.04), 'beard'), 's3': ('#e8bd9c', '#b55d52', '#134e3a', 'bob', .7, .6, '#3f2a1a', dict(w=.97, nose=.92)),
}
def portrait(who, count, n):
    skin, lip, shirt, style, mel, red, iris, shape, *ex = WHO[who]; store = {}
    v, t = grid(lambda P: head(P, **shape)[0], (-1, -1.15, -1.9), (1, 1.15, 1.3), n); o = mesh('head', v, t, skin_mat(skin, lip)); l = head(v, **shape)[1]
    a, b = np.array(rgb(skin)[:3]), np.array(rgb(lip)[:3]); k = np.clip((.016-l)/.02, 0, 1)[:, None]; blush = np.exp(-(((np.abs(v[:, 0])-.4)/.2)**2+((v[:, 2]+.14)/.17)**2))*(v[:, 1] < -.3)+.8*np.exp(-((v[:, 0]/.13)**2+((v[:, 2]+.13)/.1)**2))*(v[:, 1] < -.7)
    col = a*(1-.32*blush[:, None]*np.array((.1, .8, .8))); col = col*(1-k)+b*k; c = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.c_[col, np.ones(len(v))].reshape(-1).astype(np.float32))
    white, pup = mat('w', '#e9e6e2', .15), mat('pu', '#050505', .03, coat=1); ir = mat('i', iris, .06, coat=1); cor = mat('co', '#ffffff', .0, trans=1); cor.node_tree.nodes['Principled BSDF'].inputs['IOR'].default_value = 1.05
    lash = []
    for s in (-1, 1):
        x, y, z = s*EYE[0], EYE[1], EYE[2]; ball(white, x, y, z, .188)
        for m, r, dy in ((ir, .1, .168), (pup, .05, .182)): q = ball(m, x-s*.012, y-dy, z, r, (1, .25, 1))
        g = area  # the light in the eye comes from the lamps
        for i in range(60):
            a_ = -1+2*i/59; X = x+a_*.16; Z = z-.014+.08*(1-a_*a_)**.55; Y = y-math.sqrt(max(.0, .205**2-(a_*.16)**2-(Z-z)**2))-.002; u = np.linspace(0, 1, 6); ln = .06 if len(ex) == 0 else .035
            lash.append(np.stack([X+a_*ln*u, Y-ln*u, Z+ln*.7*u**1.6-.006*u], -1))
    strands('lash', np.array(lash), .0035, 1, 0)
    R = np.random.default_rng(3); br = []
    for s in (-1, 1):
        for i in range(420):
            a_ = R.uniform(0, 1); X = .11+a_*.36; Z = .385+.05*math.sin(a_*2.9)+R.normal(0, .016*(1.15-a_)); u = np.linspace(0, 1, 6)[:, None]; st = np.array([[X, -.95, Z]])
            for _ in range(40): st = st+np.array((0, 1, 0))*np.maximum(head(st, **shape)[0], 0)[:, None]
            br.append((st+u*np.array((.07, .012, .028-.04*a_))+np.array((0, -.006, 0)))*np.array((s, 1, 1)))
    strands('brow', np.array(br), .0036, max(mel, .22), red*.6)
    strands('hair', grow(style, 5, count), .0042, mel, red)
    if style == 'bun':
        d = norm(R.normal(size=(9000, 3))); u = np.linspace(0, 1, 20)[None, :, None]; ax = norm(np.cross(d, R.normal(size=d.shape))); P = d[:, None]*np.cos(u*1.6)+ax[:, None]*np.sin(u*1.6); strands('bun', P*.34*(1+.03*np.sin(u*9))+np.array((0, .45, 1.3)), .0045, mel, red)
    if style == 'bob':  # the fringe
        m = 5200; X = R.uniform(-.56, .56, m); z0 = .98-.25*X**2; u = np.linspace(0, 1, 16)[None, :]; zz = z0[:, None]-(z0[:, None]-.345-.05*np.abs(X)[:, None])*u; P = np.stack([X[:, None]*(1+.12*u), np.full_like(zz, -.5), zz], -1)
        for _ in range(30): pass
        yy = -np.sqrt(np.maximum(0, 1-(P[..., 0]/.86)**2-((P[..., 2]-.38)/.9)**2))*.97+.1-.05*u; P[..., 1] = yy+R.uniform(0, .05, m)[:, None]; strands('fringe', P, .0042, mel, red)
    if ex:
        full = ex[0] == 'beard'; m = 9000 if full else 5200; X = R.uniform(-.7, .7, m); Z = R.uniform(-1.0, -.02, m); ok = (Z < -.28+1.1*np.maximum(0, np.abs(X)-.36)) & ~((np.abs(X) < .2) & (Z > -.56) & (Z < -.385)) & ~((np.abs(X) < .33) & (Z > -.28)); st = np.stack([X, np.full(m, -1.1), Z], -1)[ok]
        for _ in range(60): st = st+np.array((0, 1, 0))*np.maximum(head(st, **shape)[0], 0)[:, None]*.8
        st = st[st[:, 1] < .1]; N = grad(lambda P: head(P, **shape)[0], st); ln = (.13 if full else .03); u = np.linspace(0, 1, 7)[None, :, None]; strands('beard', st[:, None]+u*ln*norm(N*.6+np.array((0, 0, -.8))+R.normal(0, .18, N.shape))[:, None], .0038, mel, red)
    cloth = mat('cloth', shirt, .9, sheen=.4, noise=120); f = lambda P: ss(su(ell(P, (0, .3, -2.38), (1.5, .7, 1.0)), cap_(P, (0, .2, -1.32), (0, .28, -1.75), .42, .55), .25), cap_(P, (0, .1, -.72), (0, .24, -1.3), .5, .385), .06); v, t = grid(f, (-1.7, -.8, -3.4), (1.7, 1.2, -1.0), .035); mesh('shirt', v, t, cloth)
if job == 'face':
    who, bg = sys.argv[6], sys.argv[7]; world('#ffffff', .35); b = mat('bg', bg, 1); b.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0; box(b, 0, 5, 0, 60, .1, 60)
    area((-3.4, -4.6, 3.2), (0, -.3, 0), 2.6, 330, '#fff3e6'); area((4.5, -3.5, .6), (0, -.2, 0), 3, 90, '#e8f0ff'); area((2.6, 3, 3.2), (0, 0, .4), 1.6, 260, '#fff6ea'); area((0, 2, 2), (0, 5, 0), 5, 180)
    portrait(who, int(sys.argv[8]), float(sys.argv[9])); cam((0, -10.5, .05), (0, 0, -.12 if sys.argv[10:] == [] else float(sys.argv[10])), 92 if sys.argv[11:] == [] else float(sys.argv[11])); sc.camera.data.shift_x = 0 if sys.argv[12:] == [] else float(sys.argv[12])

def set_(table=False):
    world('#f3efe9', .55); wall = mat('wall', '#cfcac3', .95, noise=3); box(wall, 0, 3, 5, 40, .1, 14); box(wood('#cfae8c', '#a98361'), 0, 0, -.05, 40, 6, .1)
    area((-5, -5, 6), (1.5, 0, 1), 4, 620, '#fff1de'); area((6, -4, 4), (2, 0, 1), 3, 170, '#dfeaff'); area((2, -2, 7), (2, .5, 0), 2, 130)
    box(mat('flag', '#0c0d0e', 1), -3, -9, 1, 1.2, .1, 6); box(mat('flag2', '#0c0d0e', 1), 7, -5, 2, .1, 1.5, 7)
def lathe(m, pr, x, y, N=96):
    me = bpy.data.meshes.new('l'); V = [(r*math.cos(2*math.pi*i/N), r*math.sin(2*math.pi*i/N), z) for r, z in pr for i in range(N)]
    me.from_pydata(V, [], [(k*N+i, k*N+(i+1) % N, (k+1)*N+(i+1) % N, (k+1)*N+i) for k in range(len(pr)-1) for i in range(N)]); o = bpy.data.objects.new('l', me); bpy.context.collection.objects.link(o); me.materials.append(m)
    me.polygons.foreach_set('use_smooth', [True]*len(me.polygons)); q = o.modifiers.new('b', 'BEVEL'); q.width = .02; q.segments = 3; o.location = (x, y, 0); return o
def bottle(x, y, r, h, col, pump=True, label='#ece7dd'):
    g = mat('glass', col, .12, coat=1); lathe(g, [(0, 0), (r*.97, 0), (r, .04), (r, h-.14), (r*.93, h-.05), (r*.5, h), (r*.34, h+.03), (r*.34, h+.12), (0, h+.12)], x, y)
    lathe(mat('label', label, .8), [(r*1.004, h*.24), (r*1.008, h*.245), (r*1.008, h*.68), (r*1.004, h*.685)], x, y); k = mat('cap', '#15181a', .35)
    if pump:
        lathe(k, [(0, h+.1), (r*.42, h+.1), (r*.42, h+.28), (r*.14, h+.3), (r*.14, h+.5), (r*.36, h+.5), (r*.36, h+.6), (0, h+.6)], x, y); tube(k, [(x, y, h+.55), (x-r*.5, y-.03, h+.56), (x-r*1.15, y-.07, h+.5)], .035)
    else: lathe(k, [(0, h+.1), (r*.45, h+.1), (r*.45, h+.4), (0, h+.4)], x, y)
if job == 'chair':
    set_(); chair(1.92, .2, math.radians(-30), '#04301f')
    cam((0, -14, 2.1), (0, 0, 1.72), 77)
if job == 'clock':
    set_(); gr, iv, ch = mat('rim', '#04301f', .3, coat=1), mat('dial', '#f4f0e8', .6), mat('hand', '#15181a', .4); X, Z = 2.0, 2.45
    o = add('primitive_cylinder_add', iv, True, radius=1.1, depth=.1, vertices=128, location=(X, 2.75, Z), rotation=(math.pi/2, 0, 0)); add('primitive_torus_add', gr, True, major_radius=1.13, minor_radius=.11, major_segments=160, minor_segments=32, location=(X, 2.68, Z), rotation=(math.pi/2, 0, 0))
    for i in range(12):
        t = math.radians(30*i); L = .2 if i % 3 == 0 else .1; o = box(ch, X+math.sin(t)*(.96-L/2), 2.685, Z+math.cos(t)*(.96-L/2), .04, .02, L); o.rotation_euler = (0, t, 0)
    for deg, L, w in ((252, .55, .065), (144, .84, .045)): t = math.radians(deg); o = box(ch, X+math.sin(t)*(L/2-.08), 2.63, Z+math.cos(t)*(L/2-.08), w, .025, L, .01); o.rotation_euler = (0, t, 0)
    add('primitive_cylinder_add', mat('pin', '#c8a15a', .25, 1), True, radius=.065, depth=.08, vertices=48, location=(X, 2.6, Z), rotation=(math.pi/2, 0, 0))
    for i, c in enumerate(('#f2eee6', '#f2eee6', '#0a4a33')): soft(mat('towel', c, .98, sheen=1, noise=70), 1.25+.03*i, .7, .13+.25*i, 1.5-.05*i, .95, .24, .11, .02, (0, 0, .03*i))
    bottle(2.75, .6, .27, .95, '#5a2a0c'); cam((0, -14, 2.1), (0, 0, 1.72), 77)
if job == 'shelf':
    set_(); bottle(1.05, .2, .3, 1.15, '#04301f'); bottle(1.8, .55, .36, 1.5, '#5a2a0c'); bottle(2.5, .15, .28, .8, '#e9e3d8', False, '#04301f')
    add('primitive_torus_add', mat('brass', '#c8a15a', .22, 1), True, major_radius=1.25, minor_radius=.045, major_segments=160, location=(1.9, 2.8, 2.35), rotation=(math.pi/2, 0, 0)); m = mat('mirror', '#eef1f2', .03, 1); add('primitive_cylinder_add', m, False, radius=1.23, depth=.02, vertices=128, location=(1.9, 2.82, 2.35), rotation=(math.pi/2, 0, 0))
    cam((0, -14, 2.1), (0, 0, 1.72), 77)
sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = sys.argv[5]; bpy.ops.render.render(write_still=True)
