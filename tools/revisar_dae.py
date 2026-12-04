"""Revisa un .dae exportado por Torre 3D (Exportar → Modelo 3D) como lo leería SketchUp:
XML bien formado, ids únicos y en ASCII, referencias que existen, cantidades que coinciden, sin NaN, sin triángulos
degenerados ni aristas de menos de 1 mm (SketchUp no crea esas caras), unidades y eje vertical declarados; y lo abre
con pycollada (un lector estricto de COLLADA).

    python3 -m venv /tmp/venv && /tmp/venv/bin/pip install pycollada
    /tmp/venv/bin/python tools/revisar_dae.py modelo.dae
"""
import sys, re, math, xml.etree.ElementTree as ET, collections
f = sys.argv[1]
txt = open(f, encoding='utf-8').read()
ns = {'c': 'http://www.collada.org/2005/11/COLLADASchema'}
root = ET.fromstring(txt.encode('utf-8'))
probs = []
ids = [e.get('id') for e in root.iter() if e.get('id') is not None]
dup = [k for k, v in collections.Counter(ids).items() if v > 1]
if dup: probs.append(f'ids repetidos: {dup[:5]}')
noascii = [i for i in ids if not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_.-]*', i)]
if noascii: probs.append(f'ids no válidos o no ASCII: {noascii[:8]}')
idset = set(ids)
for e in root.iter():
    for k in ('url', 'source', 'target', 'symbol'):
        v = e.get(k)
        if v and v.startswith('#') and v[1:] not in idset: probs.append(f'referencia rota {k}={v}')
nan = 0; tri = 0; degen = 0; mal = 0; cortas = 0
for fa in root.iter('{%s}float_array' % ns['c']):
    vals = fa.text.split() if fa.text else []
    if int(fa.get('count')) != len(vals): mal += 1
    xs = [float(v) for v in vals]
    nan += sum(1 for x in xs if not math.isfinite(x))
for tr in root.iter('{%s}triangles' % ns['c']):
    p = tr.find('c:p', ns).text.split()
    n = int(tr.get('count'))
    if len(p) != 3 * n: mal += 1
    tri += n
for g in root.iter('{%s}geometry' % ns['c']):
    xs = [float(v) for v in g.find('.//c:float_array', ns).text.split()]
    for i in range(0, len(xs), 9):
        a, b, c = xs[i:i+3], xs[i+3:i+6], xs[i+6:i+9]
        u = [b[j]-a[j] for j in range(3)]; v = [c[j]-a[j] for j in range(3)]
        cr = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]
        if math.sqrt(sum(x*x for x in cr)) < 1e-10: degen += 1
        if min(math.dist(a, b), math.dist(b, c), math.dist(c, a)) < 0.001: cortas += 1
names = [e.get('name') for e in root.iter() if e.get('name')]
print(f'geometrías {len(list(root.iter("{%s}geometry" % ns["c"])))} · triángulos {tri} · degenerados {degen} · NaN {nan} · cantidades mal {mal} · triángulos con aristas < 1 mm {cortas}')
print('nombres con caracteres no ASCII:', sorted({n for n in names if any(ord(ch) > 127 for ch in n)})[:8])
print('PROBLEMAS:' if probs else 'sin problemas de estructura', probs[:10])
import collada
d = collada.Collada(f)
print('pycollada:', len(d.geometries), 'geometrías,', len(d.scene.nodes), 'nodos en la escena,', sum(1 for _ in d.scene.objects('geometry')), 'objetos; errores:', d.errors[:5])
u = root.find('c:asset/c:unit', ns); ax = root.find('c:asset/c:up_axis', ns)
print('unidad:', u.get('name') if u is not None else 'FALTA', '· eje vertical:', ax.text if ax is not None else 'FALTA')
sys.exit(1 if (probs or nan or degen or mal or cortas or d.errors) else 0)
