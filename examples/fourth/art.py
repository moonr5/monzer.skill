"""Draws the pictures for Fourth. pip install bpy, then: python art.py hero 1200 1200 64 out.png
Other pictures: heroL, gear, top (floor colour, ground colour), face (background, shirt, skin, hair, style)."""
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

def court(floor, glass=True, near=True):
    f = mat('floor', floor, .85, noise=60); white = mat('line', '#ffffff', .7); steel = mat('steel', '#14231d', .35, .6)
    box(f, 0, 0, .02, 20, 10, .04)
    for x in (-6.95, 6.95): box(white, x, 0, .045, .07, 10, .012)
    box(white, 0, 0, .045, 13.9, .07, .012)
    net = mat('net', '#0d1512', .8); box(white, 0, 0, .9, .05, 10, .06)
    for i in range(61): box(net, 0, -5+i/6, .47, .012, .012, .84)
    for i in range(7): box(net, 0, 0, .1+i*.125, .012, 10, .012)
    for y in (-5.05, 5.05): box(steel, 0, y, .5, .1, .1, 1, .02)
    if not glass: return
    g = mat('glass', '#dff3ec', .02, trans=1); g.node_tree.nodes['Principled BSDF'].inputs['IOR'].default_value = 1.12
    for sx in (-1, 1):
        for i in range(5): box(g, sx*10.03, -4+i*2, 1.52, .03, 1.96, 3)
        for sy in (-1, 1):
            for i in range(2): box(g, sx*(9-i*2), sy*5.03, 1.52 if i == 0 else 1.02, 1.96, .03, 3 if i == 0 else 2)
            if sy < 0 and not near:
                box(steel, sx*10.03, sy*5.05, 2, .08, .08, 4, .015); continue
            for x, h in ((10.03, 4), (8, 4), (6, 3), (4, 3), (2, 3)): box(steel, sx*x, sy*5.05, h/2, .08, .08, h, .015)
            box(steel, sx*6, sy*5.05, 3, 8.1, .06, .06)
            if sy < 0 and not near: continue
            for i in range(27): box(net, sx*(2+i*.15), sy*5.05, 1.5, .012, .012, 3)
            for i in range(20): box(net, sx*4, sy*5.05, .15+i*.15, 4, .012, .012)
        for i in range(4): box(steel, sx*10.05, -3+i*2, 1.5, .06, .06, 3)
        box(steel, sx*10.05, 0, 3.02, .07, 10.1, .07); box(steel, sx*10.05, 0, 4, .06, 10.1, .06)
def person(x, y, face, shirt, hair, skin='#c98f6b', cap=None, swing=0, scale=1):
    """a small rounded player, about 1.75 m"""
    bpy.ops.object.empty_add(location=(0, 0, 0)); e = bpy.context.object; parts = []
    sk, sh, ha, sho = mat('sk', skin, .5), mat('sh', shirt, .8, sheen=.5), mat('ha', hair, .6), mat('so', '#f4f6f4', .6)
    P = parts.append
    for s in (-1, 1):
        P(ball(sk, 0, s*.13, .38, .085, (1, 1, 4))); P(ball(sho, .06, s*.13, .07, .1, (1.7, 1, .7)))
    P(ball(mat('st', '#12241d', .8), 0, 0, .78, .235, (.85, 1.05, .8))); P(ball(sh, 0, 0, 1.13, .26, (.8, 1.05, 1.35)))
    P(ball(sk, 0, 0, 1.63, .2)); P(ball(ha, -.035, 0, 1.68, .208, (1, 1.03, .98)))
    if cap: P(ball(mat('c', cap, .7), -.01, 0, 1.72, .212, (1.02, 1.04, .8))); P(ball(mat('c2', cap, .7), .17, 0, 1.72, .13, (1.3, 1, .16)))
    a = ball(sk, .2, -.33, 1.18, .075, (3.2, 1, 1)); a.rotation_euler = (0, -.5+swing, -.3); P(a)
    a = ball(sk, .14, .33, 1.05, .075, (3, 1, 1)); a.rotation_euler = (0, .5, .4); P(a)
    r = ball(mat('rk', '#dff24f', .4), .56, -.42, 1.42+swing*-.2, .15, (1.05, .18, 1.3)); r.rotation_euler = (0, .4, 0); P(r)
    for o in parts: o.parent = e
    e.location = (x, y, .05); e.rotation_euler[2] = face; e.scale = (scale,)*3
def tree(x, y, h, c):
    m = mat('leaf', c, .9, noise=9); box(mat('trunk', '#5b4636', .9), x, y, h*.2, .16, .16, h*.4)
    random.seed(x*7+y)
    for i in range(9): ball(m, x+random.uniform(-.7, .7), y+random.uniform(-.7, .7), h*.55+random.uniform(0, h*.4), random.uniform(.55, 1.05))
def padel_ball(x, y, z, r, rot=(0, 0, 0)):
    m = mat('felt', '#dcf13f', .95, noise=70/r*.3, sheen=1); b = ball(m, x, y, z, r); b.rotation_euler = rot
    cu = bpy.data.curves.new('s', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r*.028; sp = cu.splines.new('POLY'); sp.points.add(199); sp.use_cyclic_u = True
    for i in range(200):
        t = 2*math.pi*i/200; A, B = .75, .25; p = Vector((A*math.cos(t)+B*math.cos(3*t), A*math.sin(t)-B*math.sin(3*t), 2*math.sqrt(A*B)*math.sin(2*t))).normalized()*r*1.003; sp.points[i].co = (*p, 1)
    o = bpy.data.objects.new('s', cu); bpy.context.collection.objects.link(o); cu.materials.append(mat('seam', '#f7faf0', .8)); o.parent = b
def racket(loc, rot, face, edge):
    bpy.ops.object.empty_add(); e = bpy.context.object; f, ed, gr = mat('f', face, .3, coat=1), mat('e', edge, .3, coat=1), mat('g', '#10201b', .8)
    o = add('primitive_cylinder_add', f, radius=1.3, depth=.36, vertices=128); o.scale = (1, 1.08, 1); bpy.ops.object.transform_apply(scale=True)
    holes = []
    for i in range(-4, 5):
        for j in range(-4, 5):
            x, y = i*.23+(j % 2)*.115, j*.2+.1
            if math.hypot(x, y-.05) < .93: holes.append((x, y))
    for x, y in holes:
        bpy.ops.mesh.primitive_cylinder_add(radius=.058, depth=1, vertices=24, location=(x, y, 0)); h = bpy.context.object; h.hide_render = True; h.display_type = 'WIRE'
        q = o.modifiers.new('h', 'BOOLEAN'); q.object = h; q.operation = 'DIFFERENCE'; q.solver = 'FLOAT'; h.parent = e
    o.parent = e; bpy.context.view_layer.objects.active = o
    t = add('primitive_torus_add', ed, True, major_radius=1.3, minor_radius=.19, major_segments=128, minor_segments=24); t.scale = (1, 1.08, 1); t.parent = e
    for s in (-1, 1):
        a = box(ed, s*.36, -1.75, 0, .2, 1.1, .3, .09, s*-.45); a.parent = e
    g = box(gr, 0, -2.85, 0, .36, 1.5, .32, .14); g.parent = e
    for i in range(9): k = box(mat('w', '#24443a', .8), 0, -2.3-i*.15, 0, .375, .03, .335, .01); k.parent = e; k.rotation_euler = (0, 0, .25)
    e.location = loc; e.rotation_euler = rot

if job in ('hero', 'heroL'):
    world('#bcd6e6', 1.0); sun(math.radians(54), math.radians(-52), 4.6, '#ffd9ae', .02)
    box(mat('ground', '#4f9a78', .95, noise=20), 0, 0, -.05, 160, 160, .1); court('#ea7a5c', near=False)
    person(-6.4, 2.4, -.1, '#f7f8f4', '#1d1512', '#8d5a3c', swing=.3, scale=1.42); person(5.4, -2.6, math.pi, '#22497a', '#2b1b14', '#d8a07c', cap='#f7f8f4', scale=1.42); person(6.2, 2.5, math.pi+.2, '#f4c542', '#0f0f10', '#6d4530', scale=1.42)
    ring = mat('ring', '#dcf53c', .4, emit=1.1)
    for r, w in ((1.2, .09), (.75, .045)): add('primitive_torus_add', ring, True, major_radius=r, minor_radius=w, location=(-5.2, -2.5, .07), major_segments=96)
    padel_ball(1.7, 0.6, 2.4, .24)
    for x, y, h in ((-14, 9, 5), (-10, 10.5, 6), (-4, 10, 5), (3, 11, 6.5), (9, 9.8, 5), (14, 8, 6), (15, 1, 5), (-15, 2, 5.4), (0, 14, 7), (-8, 15, 7), (8, 15, 7)): tree(x, y, h, random.choice(('#6fae72', '#86bd74', '#5a9c74')))
    if job == 'hero': cam((-11.5, -19, 14), (-.2, -.3, .5), 50)
    else: cam((-13, -21, 13.5), (1.2, .7, .4), 48)
elif job == 'top':
    world('#c9dde2', .9); sun(math.radians(50), math.radians(40), 4, '#ffe2bd'); box(mat('ground', sys.argv[7], .95, noise=20), 0, 0, -.05, 60, 60, .1); court(sys.argv[6]); cam((0, 0, 40), (0, 0, 0), 50, ortho=21.6)
elif job == 'gear':
    world('#cfe0df', .55); sun(math.radians(52), math.radians(-35), 4.2, '#ffd9ad', .04)
    box(mat('floor', '#e8674a', .9, noise=30), 0, 0, -.05, 60, 60, .1); box(mat('l', '#ffffff', .8), 0, 1.7, .005, 60, .34, .012, rot=.16)
    racket((-.35, .5, .62), (.14, -.1, -.72), '#16382d', '#dcf53c'); padel_ball(2.15, -.95, .62, .62, (.6, .4, .3)); padel_ball(3.2, 1.25, .62, .62, (1.9, .2, 1.1))
    cam((1.1, -6.6, 5.4), (.75, .1, .35), 50, 5.6 if 0 else 0)
elif job == 'face':
    bg, shirt, skin, hair, style = sys.argv[6:11]
    world('#ffffff', .55); area((3, -4, 4), (0, 0, 1), 3, 260, '#fff0dc'); area((-4, -2, 2), (0, 0, 1), 3, 90, '#cfe6ff'); area((0, 3, 4), (0, 0, 1), 2, 200)
    b = mat('bg', bg, 1); b.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0; box(b, 0, 4, 0, 40, .1, 40)
    sk, ha, sh, dk = mat('s', skin, .45), mat('h', hair, .55, sheen=.4), mat('t', shirt, .8, sheen=.5), mat('d', '#1a1413', .25)
    ball(sh, 0, 0, -1.42, 1.05, (1.18, .75, 1)); ball(sk, 0, 0, -.42, .3, (1, 1, 1.5)); ball(sk, 0, 0, .35, .8, (.93, .9, 1.04))
    for s in (-1, 1):
        ball(sk, s*.75, .02, .3, .16, (.6, .8, 1)); ball(dk, s*.27, -.7, .4, .068, (1, .5, 1.25))
        w = ball(ha if style not in ('hijab', 'bald') else dk, s*.28, -.695, .61, .12, (1.15, .35, .24)); w.rotation_euler = (0, s*.12, 0)
    ball(sk, 0, -.76, .24, .085, (1, .9, 1)); 
    cu = add('primitive_torus_add', dk, True, major_radius=.17, minor_radius=.024, location=(0, -.69, .1), rotation=(math.pi/2-.15, 0, 0)); 
    import bmesh; bm = bmesh.new(); bm.from_mesh(cu.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y > -.07], context='VERTS'); bm.to_mesh(cu.data); bm.free()
    def cap(m, r, z, s, cut, tilt=.45):
        """part of a sphere: hair that leaves the face free"""
        o = ball(m, 0, .03, z, r, s); bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z - tilt*v.co.y*1.0 < cut and v.co.y < .25*r], context='VERTS'); bm.to_mesh(o.data); bm.free(); q = o.modifiers.new('so', 'SOLIDIFY'); q.thickness = .07; q.offset = 1; q2 = o.modifiers.new('su', 'SUBSURF'); q2.render_levels = 1; return o
    if style == 'short': cap(ha, .81, .4, (.97, .95, 1.03), .42)
    if style == 'curly':
        random.seed(4)
        for i in range(150):
            a, z = random.uniform(0, 2*math.pi), random.uniform(.28, 1); r = math.sqrt(1-z*z); x, y = r*math.cos(a), r*math.sin(a)
            if y < -.45 and z < .72: continue
            ball(ha, x*.8, y*.78+.05, .36+z*.84, random.uniform(.13, .19))
        for i in range(60):
            a = random.uniform(.0, math.pi); ball(ha, .8*math.cos(a), .74*math.sin(a)+.1, random.uniform(-.05, .6), .16)
    if style in ('long', 'bun'): 
        cap(ha, .83, .4, (.98, .97, 1.03), .34)
        if style == 'long': ball(ha, 0, .38, -.18, .82, (1.08, .55, 1.25))
        else: ball(ha, 0, .1, 1.38, .3)
    if style == 'hijab':
        o = ball(ha, 0, .1, .33, .95, (.98, .95, 1.06)); bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -.42 and (v.co.x/.70)**2+((v.co.z-.03)/.80)**2 < 1], context='VERTS'); bm.to_mesh(o.data); bm.free(); q = o.modifiers.new('so', 'SOLIDIFY'); q.thickness = .09
        ball(ha, 0, -.02, -.75, .72, (1.12, .88, .62)); w = ball(ha, .18, -.45, -.62, .4, (1.5, .5, .42)); w.rotation_euler = (0, .35, 0)
    if style == 'cap':
        cap(ha, .81, .36, (.98, .96, 1.0), .15, .1); cc = mat('cc', shirt, .7, sheen=.5); cap(cc, .85, .43, (.98, .97, .98), .36, .1); v = ball(cc, 0, -.82, .83, .5, (1.05, 1, .1)); v.rotation_euler = (.12, 0, 0)
    if style == 'beard':
        cap(ha, .81, .4, (.97, .95, 1.03), .44); o = ball(ha, 0, -.02, .3, .82, (.93, .92, 1.02)); bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > -.2+abs(v.co.x)*.35 or (abs(v.co.x) < .22 and -.33 < v.co.z and v.co.y < 0)], context='VERTS'); bm.to_mesh(o.data); bm.free(); q = o.modifiers.new('so', 'SOLIDIFY'); q.thickness = .06; q.offset = 1
    if style == 'glasses':
        cap(ha, .81, .4, (.97, .95, 1.03), .46)
        for s in (-1, 1): t = add('primitive_torus_add', dk, True, major_radius=.19, minor_radius=.026, location=(s*.28, -.75, .4), rotation=(math.pi/2, 0, s*.18))
        box(dk, 0, -.8, .42, .2, .03, .035)
    if style == 'band': cap(ha, .81, .4, (.97, .95, 1.03), .4); t = add('primitive_torus_add', mat('b', '#f7f8f4', .8), True, major_radius=.8, minor_radius=.075, location=(0, .02, .74), rotation=(.18, 0, 0)); t.scale = (.92, .9, 1.4)
    cam((0, -7.2, .35), (0, 0, .02), 70)
sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = sys.argv[5]; bpy.ops.render.render(write_still=True)
