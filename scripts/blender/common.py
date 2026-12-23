"""Small helpers shared by the Blender model scripts (run with the `bpy` module, no Blender window needed)."""
import math

import bpy
import numpy as np


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, rough=0.5, metal=0.0, emit=None):
    """Materials are matched by name in the game (src/ui/models3d.ts), which may repaint them."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    c = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    b.inputs['Base Color'].default_value = (*lin, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


class Mesh:
    """Collects vertices, faces, face materials and corner UVs, then becomes one Blender object."""

    def __init__(self):
        self.v, self.f, self.m, self.uv, self.flat = [], [], [], [], []

    def add(self, verts, faces, mat, uvs=None, flat=False):
        o = len(self.v)
        self.v += [tuple(map(float, p)) for p in verts]
        for f in faces:
            self.f.append([o + i for i in f])
            self.m.append(mat)
            self.flat.append(flat)
            self.uv.append([uvs[i] if uvs is not None else (0.0, 0.0) for i in f])

    def grid(self, P, mat, uv=None, close=False, flip=False, flat=False):
        """P[i][j] is a grid of points; close joins the last column to the first."""
        P = np.asarray(P, float)
        n, k = P.shape[:2]
        faces = []
        for i in range(n - 1):
            for j in range(k if close else k - 1):
                q = [i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j]
                faces.append(q[::-1] if flip else q)
        U = None if uv is None else [tuple(x) for x in np.asarray(uv, float).reshape(-1, 2)]
        self.add(P.reshape(-1, 3), faces, mat, U, flat)

    def fan(self, ring, mat, flip=False, uv=None, flat=True):
        idx = list(range(len(ring)))
        self.add(ring, [idx[::-1] if flip else idx], mat, uv, flat)

    def box(self, c, s, mat, rz=0.0, ry=0.0):
        x, y, z = (k / 2 for k in s)
        V = [(a * x, b * y, d * z) for d in (-1, 1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        cy, sy, cz, sz = math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
        out = []
        for px, py, pz in V:
            px, pz = px * cy + pz * sy, -px * sy + pz * cy
            px, py = px * cz - py * sz, px * sz + py * cz
            out.append((c[0] + px, c[1] + py, c[2] + pz))
        self.add(out, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, flat=True)

    def tube(self, a, b, r, mat, n=8, r2=None, caps=True):
        a, b = np.asarray(a, float), np.asarray(b, float)
        d = (b - a) / np.linalg.norm(b - a)
        u = np.cross(d, (0, 0, 1) if abs(d[2]) < 0.9 else (1, 0, 0))
        u /= np.linalg.norm(u)
        w = np.cross(d, u)
        r2 = r if r2 is None else r2
        t = np.arange(n) * 2 * math.pi / n
        A = [a + r * (math.cos(k) * u + math.sin(k) * w) for k in t]
        B = [b + r2 * (math.cos(k) * u + math.sin(k) * w) for k in t]
        self.grid([A, B], mat, close=True)
        if caps:
            self.fan(A, mat, flip=True)
            self.fan(B, mat)

    def build(self, name, angle=38):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        slots = {}
        for m in self.m:
            if m not in slots:
                slots[m] = len(slots)
                me.materials.append(bpy.data.materials[m])
        layer = me.uv_layers.new(name='UVMap')
        for p, m, uv, fl in zip(me.polygons, self.m, self.uv, self.flat):
            p.material_index = slots[m]
            p.use_smooth = not fl
            for li, q in zip(p.loop_indices, uv):
                layer.data[li].uv = q
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        # Weld, drop zero-size faces, and make all faces point outwards per loose part.
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.remove_doubles(threshold=0.0004)
        bpy.ops.mesh.dissolve_degenerate(threshold=0.0004)
        bpy.ops.object.mode_set(mode='OBJECT')
        me.set_sharp_from_angle(angle=math.radians(angle))
        return ob


def bake_ao(obs, samples=48, distance=4.0, floor=0.0):
    """Soft contact shadows baked into the vertex colours (Cycles)."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    if sc.world is None:
        sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = distance
    for ob in obs:
        ca = ob.data.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
        ob.data.color_attributes.active_color = ca
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        n = len(ca.data)
        a = np.empty(n * 4, np.float32)
        ca.data.foreach_get('color', a)
        a = a.reshape(-1, 4)
        k = floor + (1 - floor) * np.clip(a[:, 0], 0, 1)
        a[:, 0] = a[:, 1] = a[:, 2] = k
        a[:, 3] = 1
        # One value per vertex, so the shading does not get facets.
        vi = np.empty(n, np.int32)
        ob.data.loops.foreach_get('vertex_index', vi)
        s = np.bincount(vi, a[:, 0], len(ob.data.vertices)) / np.maximum(1, np.bincount(vi, minlength=len(ob.data.vertices)))
        a[:, 0] = a[:, 1] = a[:, 2] = s[vi]
        ca.data.foreach_set('color', a.ravel())


def export(path):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False, export_skins=False, export_morph=False)
    tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
    import os
    print('MODEL', path, 'tris', tris, 'KB', os.path.getsize(path) // 1024)
