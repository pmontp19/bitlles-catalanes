"""Sauló compactat. Mostra de 2,048 m a 1 mm per texel, sense llum incorporada."""
from pathlib import Path
import bpy
import numpy as np

bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[1] / 'models'
scene = bpy.context.scene
scene.view_settings.view_transform = 'Standard'
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.quality = 89
rng = np.random.default_rng(12807)
N = 2048


def noise(nx, ny=None):
    """Soroll periòdic amb interpolació cúbica per evitar costures."""
    ny = ny or nx
    a = rng.standard_normal((ny, nx), dtype=np.float32)
    for count in (nx, ny):
        x = np.arange(N, dtype=np.float32) * (count / N)
        i = x.astype(int)
        t = x-i.astype(np.float32)
        t = t*t*(3-2*t)
        a = (a[:, i]*(1-t) + a[:, (i+1) % count]*t).T
    return a


def save(name, channels, raw=True):
    size = channels[0].shape[0]
    image = bpy.data.images.new(name, size, size, alpha=False, float_buffer=True)
    data = np.ones((size, size, 4), dtype=np.float32)
    for i, channel in enumerate(channels):
        data[:, :, i] = np.clip(channel, 0, 1)
    if raw:
        # La sortida Standard codifica sRGB. Compensem per conservar dades lineals.
        data[:, :, :3] = np.where(data[:, :, :3] <= .04045, data[:, :, :3]/12.92,
                                   ((data[:, :, :3]+.055)/1.055)**2.4)
    image.pixels.foreach_set(data.ravel())
    image.save_render(str(out/(name+'.jpg')), scene=scene)
    bpy.data.images.remove(image)


# Pols d'argila entre els grans, petites pedres de quars i mica fosca.
fons = noise(7)*.06 + noise(24)*.04 + noise(83)*.038 + noise(190)*.04
gra = noise(760)
sorra = noise(N)
quars = np.clip((gra-.85)*1.8, 0, 1)
mica = np.clip((-gra-1.05)*2, 0, 1)
pedra = np.clip((noise(335)+gra*.23-1.26)*1.5, 0, 1)
llum = 1+fons + .095*sorra + .32*quars - .38*mica + pedra*noise(190)*.42
relleu = .075*sorra + .08*gra + .29*quars + .21*mica + .68*pedra
# Traces discontínues d'arrossegament i de rastell, en mil·límetres.
for _ in range(60):
    length = rng.integers(45, 205)
    x = np.arange(-18, 19)[None,:]
    z = np.arange(-length, length)[:,None]
    u = z/length
    dx = x - u*rng.uniform(-10,10) - u*u*rng.uniform(-5,5)
    patch = np.ix_((z[:,0]+rng.integers(N))%N,(x[0]+rng.integers(N))%N)
    strength = (1-u*u)**2 * np.clip(.55 + gra[patch]*.28, 0, 1)
    cut = np.exp(-(dx/rng.uniform(1,6))**2)*strength
    relleu[patch] -= cut*.4
    llum[patch] -= cut*.19

save('saulo', (.46*llum, .343*llum+.022*quars, .238*llum+.036*quars), False)
# Derivades en l'espai tangent, amb la mateixa escala als dos eixos.
dx, dy = [(np.roll(relleu,1,axis=i)-np.roll(relleu,-1,axis=i))*.5 for i in (1,0)]
norm = .5 / np.sqrt(1+dx*dx+dy*dy)
save('saulo-normal', (.5+dx*norm, .5+dy*norm, .5+norm))
def half(a):
    return a.reshape(N//2,2,N//2,2).mean(axis=(1,3))
save('saulo-arm', (half(.96+.15*relleu-.05*pedra),half(.93-.19*pedra-.1*quars+.04*sorra),np.zeros((N//2,N//2))))

# Mostra de taller a escala real amb els mateixos mapes que el navegador.
bpy.ops.mesh.primitive_plane_add(size=2.048)
surface = bpy.context.object
surface.name = 'Sauló compactat'
mat = bpy.data.materials.new('Sauló')
surface.data.materials.append(mat)
mat.use_nodes = True
nodes, links = mat.node_tree.nodes, mat.node_tree.links
bsdf = nodes.get('Principled BSDF')
for i,name in enumerate(('saulo','saulo-normal','saulo-arm')):
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(str(out/(name+'.jpg')))
    tex.location = (-780, 300-i*340)
    if i:
        tex.image.colorspace_settings.name = 'Non-Color'
    if i == 0:
        links.new(tex.outputs[0],bsdf.inputs['Base Color'])
    else:
        convert = nodes.new('ShaderNodeNormalMap' if i==1 else 'ShaderNodeSeparateColor')
        convert.location = (-420,300-i*340)
        links.new(tex.outputs[0],convert.inputs['Color'])
        links.new(convert.outputs[i-1],bsdf.inputs['Normal' if i==1 else 'Roughness'])
    tex.image.filepath = '//'+name+'.jpg'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'saulo.blend'),compress=True,relative_remap=False)
