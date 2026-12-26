"""Contraste de las columnas en hélice (src/engine/fem/columnasHelice.ts) con OpenSeesPy y con Pynite.

Entrada: los modelos que escribe helice.ts (test/fixtures/motor_fem/helice.entrada.json). La misma torre en los dos
programas: el núcleo como ménsula en el eje, las columnas como barras 3D inclinadas y cada losa como diafragma rígido
(las columnas bajan y cabecean libres). Dos cargas: el peso D en los nudos de las columnas y 10 t por piso en y.

Uso:  python tools/motor_fem/helice.py   → escribe test/fixtures/motor_fem/helice.resultados.json
(OpenSees no se redistribuye con la app: uso educativo e interno, docs/motor-fem/CONTEXTO.md, sección 4.)
"""
import json, math, os

AQUI = os.path.dirname(os.path.abspath(__file__))
FIX = os.path.join(AQUI, '..', '..', 'test', 'fixtures', 'motor_fem')
CHICO = 1e-6


def nucleo(d):
    """inercias del núcleo en cada dirección, su torsión y su altura"""
    a = next(p for p in d['piezas'] if p['dir'] == 'A'); b = next(p for p in d['piezas'] if p['dir'] == 'B')
    return a['J'], b['J'], d['torsores'][0]['GJt'] / d['G']


def opensees(d, caso):
    import openseespy.opensees as ops
    E, G, zs = d['E'], d['G'], [0.0] + d['z']
    ops.wipe(); ops.model('basic', '-ndm', 3, '-ndf', 6)
    JA, JB, Jt = nucleo(d); nt = [0]

    def nuevo(): nt[0] += 1; return nt[0]
    eje = []
    ops.geomTransf('Linear', 1, 1, 0, 0)          # eje local z = x global: Iz flexiona en y
    for k, z in enumerate(zs):
        t = nuevo(); ops.node(t, 0, 0, z); eje.append(t)
        ops.fix(t, *([1] * 6 if k == 0 else [0] * 6))
    for k in range(1, len(zs)): ops.element('elasticBeamColumn', nuevo(), eje[k - 1], eje[k], 30.0, E, G, Jt, JB, JA, 1)
    ops.timeSeries('Linear', 1); ops.pattern('Plain', 1, 1)
    pies, tr = {}, 1
    for c in d['helices']:
        ns = []
        for i, q in enumerate(c['nudos']):
            t = nuevo(); ops.node(t, q['x'], q['y'], q['z']); ns.append(t)
            if i == 0: ops.fix(t, 1, 1, 1, 1, 1, 1)
            else:
                ops.rigidDiaphragm(3, eje[i], t)
                if caso == 'peso': ops.load(t, 0, 0, -c['PD'][i - 1], 0, 0, 0)
        for i, s in enumerate(c['tramos']):
            # el lado largo de la sección va en la dirección «ang»: eje local z = x' × lado largo
            a, b = c['nudos'][i], c['nudos'][i + 1]; v = [b[k] - a[k] for k in 'xyz']; L = math.sqrt(sum(x * x for x in v)); x = [q / L for q in v]
            h = [math.cos(s['ang']), math.sin(s['ang']), 0]; z = [x[1] * h[2] - x[2] * h[1], x[2] * h[0] - x[0] * h[2], x[0] * h[1] - x[1] * h[0]]
            tr += 1; ops.geomTransf('Linear', tr, *z); e = nuevo()
            ops.element('elasticBeamColumn', e, ns[i], ns[i + 1], s['A'], E, G, s['It'], s['I2'], s['I1'], tr)
            if i == 0: pies[c['nombre']] = e
    if caso == 'viento':
        for k in range(1, len(zs)): ops.load(eje[k], 0, 10, 0, 0, 0, 0)
    ops.system('UmfPack'); ops.numberer('RCM'); ops.constraints('Transformation'); ops.integrator('LoadControl', 1); ops.algorithm('Linear'); ops.analysis('Static')
    assert ops.analyze(1) == 0
    base = next(iter(pies))
    f = ops.eleForce(pies[base])
    dz = zs[1]; th = [ops.nodeDisp(t, 6) for t in eje]
    return {'uy': [ops.nodeDisp(t, 2) for t in eje[1:]], 'rz': th[1:], 'Tnucleo': [G * Jt * (th[k] - th[k - 1]) / (zs[k] - zs[k - 1]) for k in range(1, len(zs))], 'pie': {'columna': base, 'Fx': f[0], 'Fy': f[1], 'Fz': f[2], 'Mx': f[3], 'My': f[4]}}


def pynite(d, caso):
    from Pynite import FEModel3D
    E, G, zs = d['E'], d['G'], [0.0] + d['z']; m = FEModel3D(); m.add_material('h', E, G, 0.2, 0)
    JA, JB, Jt = nucleo(d)
    # Pynite no tiene diafragma rígido: brazos horizontales muchísimo más rígidos que las columnas, articulados en las
    # puntas para que la columna baje y cabecee libre
    m.add_section('N', 30.0, JB, JA, Jt); m.add_section('R', 1e5, 1e5, 1e5, 1e5)
    for k, z in enumerate(zs): m.add_node(f'E{k}', 0, 0, z)
    m.def_support('E0', *[True] * 6)
    for k in range(1, len(zs)): m.add_member(f'n{k}', f'E{k-1}', f'E{k}', 'h', 'N')
    for c in d['helices']:
        for i, q in enumerate(c['nudos']):
            n = f"{c['nombre']}_{i}"; m.add_node(n, q['x'], q['y'], q['z'])
            if i == 0: m.def_support(n, *[True] * 6)
            else:
                # el brazo toma ux, uy y rz de la columna; suelta el descenso (Fz), el cabeceo y la torsión en su punta
                m.add_member('b' + n, f'E{i}', n, 'h', 'R'); m.def_releases('b' + n, False, False, False, False, False, False, False, False, True, True, True, False)
                if caso == 'peso': m.add_node_load(n, 'FZ', -c['PD'][i - 1])
        for i, s in enumerate(c['tramos']):
            sn = f"s{c['nombre']}_{i}"; m.add_section(sn, s['A'], s['I2'], s['I1'], s['It'])
            b = f"c{c['nombre']}_{i}"; m.add_member(b, f"{c['nombre']}_{i}", f"{c['nombre']}_{i+1}", 'h', sn)
            # el eje local y, sobre el lado largo de la sección (la dirección «ang» llevada al plano de la sección)
            R = m.members[b].T()[:3, :3]; h = [math.cos(s['ang']), math.sin(s['ang']), 0]; hy, hz = (sum(R[k][q] * h[q] for q in range(3)) for k in (1, 2))
            m.members[b].rotation = math.degrees(math.atan2(hz, hy)); R = m.members[b].T()[:3, :3]
            assert abs(sum(R[2][q] * h[q] for q in range(3))) < 1e-9
    if caso == 'viento':
        for k in range(1, len(zs)): m.add_node_load(f'E{k}', 'FY', 10)
    m.analyze_linear() if hasattr(m, 'analyze_linear') else m.analyze()
    c = 'Combo 1'; th = [m.nodes[f'E{k}'].RZ[c] for k in range(len(zs))]
    return {'uy': [m.nodes[f'E{k}'].DY[c] for k in range(1, len(zs))], 'rz': th[1:], 'Tnucleo': [G * Jt * (th[k] - th[k - 1]) / (zs[k] - zs[k - 1]) for k in range(1, len(zs))]}


if __name__ == '__main__':
    entradas = json.load(open(os.path.join(FIX, 'helice.entrada.json'))); out = {}
    for nombre, d in entradas.items():
        out[nombre] = {caso: {'opensees': opensees(d, caso), 'pynite': pynite(d, caso)} for caso in ('peso', 'viento')}
        o, p = (out[nombre]['peso'][k]['Tnucleo'] for k in ('opensees', 'pynite')); print(nombre, 'T en el núcleo, por piso · OpenSees', [round(x) for x in o[:4]], '· Pynite', [round(x) for x in p[:4]])
    json.dump(out, open(os.path.join(FIX, 'helice.resultados.json'), 'w'))
