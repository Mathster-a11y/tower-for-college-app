"""Capturas de la planilla 2025 original y corregida, para el reporte de errores (PDFS/errores_planilla_2025.pdf).

Usa las planillas llenas de tools/corregida/planillas.ts y el recorte de tools/dudas/capturas.py (LibreOffice recalcula,
resalta y exporta el recorte con los encabezados de filas y columnas). En la original, naranja: las celdas que se
corrigieron; en la corregida, verde: las mismas celdas ya corregidas; violeta: lo que se lee o se compara.

Uso: python3 tools/corregida/capturas.py <carpeta con las planillas> <carpeta de salida> [figuras...]
"""
import json, os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dudas'))
import capturas as K   # noqa: E402

MAL, BIEN, OJO, FBIEN = K.MAL, K.BIEN, K.OJO, K.FBIEN
FMAL = 0xFF9933   # más fuerte que el durazno que ya usa la planilla en algunas columnas
J, JO, RA, FX = 'J Tabiques paralelos', 'J Tabiques ortogonales', 'Rototrasl. cara mayor', 'Flex comp PB paralelos'
SOLO = set(sys.argv[3:])


def cols(a, b):
    """columnas de a a b (letras), sin a ni b"""
    def n(c):
        x = 0
        for ch in c: x = x * 26 + ord(ch) - 64
        return x
    def l(x):
        s = ''
        while x: x, r = divmod(x - 1, 26); s = chr(65 + r) + s
        return s
    return [l(i) for i in range(n(a) + 1, n(b))]


def figuras(c):
    V = {}

    def par(nombre, ej, hoja, rango, cambiadas, ojo=(), **k):
        """la misma vista en la original (naranja) y en la corregida (verde)"""
        for ver, fondo, borde in (('original', FMAL, MAL), ('corregida', FBIEN, BIEN)):
            n = f'{nombre}_{ver}'
            if SOLO and nombre not in SOLO: continue
            res = [(r, fondo, borde) for r in cambiadas] + [(r, None, OJO) for r in ojo]
            if hoja == FX and 'alto_filas' not in k: k['alto_filas'] = {2: 2300}
            V[n] = K.recorte(c, f'{ej}_{ver}.xlsx', hoja, rango, n, resaltar=res, **k)
            print('  ', n)

    # 1 · Rototrasl.: el momento de cada pieza (torre asimétrica)
    par('e01_val', 'asim', RA, 'A3:O10', ['O5:O10'], ['G5:G10', 'N5:N10', 'D5', 'F5'])
    par('e01_for', 'asim', RA, 'A3:O7', ['O5:O7'], ['G5:G7', 'N5:N7', 'D5', 'F5'], formulas=True,
        ocultar_cols=['B', 'C', 'E', 'H', 'I', 'J', 'K', 'L', 'M'], ancho_cols={'D': 3000, 'F': 3000, 'G': 3000, 'N': 3000, 'O': 6500})
    # 2 · Flex comp: cargas cruzadas (torre asimétrica)
    par('e02_for', 'asim', FX, 'A2:P6', ['O4:P6'], ['H4:I6'], formulas=True,
        ocultar_cols=['B', 'C', 'D', 'E', 'F', 'G', 'J', 'K', 'L', 'M', 'N'], ancho_cols={'H': 3000, 'I': 3000, 'O': 11000, 'P': 11000})
    par('e02_val', 'asim', FX, 'A2:P9', ['O4:P9'], ['H4:I9'])
    # 3 · Flex comp lee el área de otra fila de la hoja J desde la fila 10 (torre de 34 pisos)
    par('e03_for', 'p34', FX, 'A2:B23', ['B10:B23'], ['B4:B9'], formulas=True, ancho_cols={'B': 13500}, ocultar_filas=[3])
    # 4 · el W de cada fila: la columna BD de la hoja J (W único) y M, O, P de Flex comp (ejemplo de la guía)
    par('e04_bd', 'guia', J, 'A2:BD7', ['BD4:BD7'], ['Q4:Q7', 'AN4:AN7'], formulas=True,
        ocultar_cols=cols('A', 'Q') + cols('Q', 'V') + cols('V', 'AN') + cols('AN', 'AZ') + ['BA', 'BB', 'BC'],
        ancho_cols={'Q': 4500, 'V': 4500, 'AN': 6000, 'AZ': 4500, 'BD': 15000}, ocultar_filas=[3])
    par('e04_val', 'guia', FX, 'A2:P9', ['M4:P9'], ['J4:J9'])
    # 5 y 7 · Flex comp de la torre de 34 pisos entera: área, volumen, W y tensiones
    par('e05_val', 'p34', FX, 'A2:P23', ['B4:B23', 'M4:P23'], ['J4:J23'])
    par('e07_val', 'p34', FX, 'A2:E20', ['D13:D20'], ['E13:E20'], ocultar_filas=list(range(4, 12)))
    # 9 · hoja J paralelos: área con el ala inferior y W con la fibra más alejada (núcleos de la torre de 34)
    oc9 = cols('A', 'O') + cols('O', 'X') + ['Y', 'Z', 'AA', 'AC', 'AD', 'AE', 'AF', 'AG', 'AJ', 'AL']
    par('e09_par', 'p34', J, 'A2:AN5', ['O4:O5', 'AN4:AN5'], ['AH4:AI5', 'AK4:AK5', 'AM4:AM5'], ocultar_cols=oc9, ocultar_filas=[3])
    par('e09_par_for', 'p34', J, 'A2:AN5', ['O4:O5', 'AN4:AN5'], [], formulas=True, ocultar_filas=[3],
        ocultar_cols=cols('A', 'O') + cols('O', 'AN'), ancho_cols={'O': 30000, 'AN': 9000})
    oc9o = cols('A', 'O') + cols('O', 'X') + ['Y', 'Z', 'AB', 'AC', 'AD', 'AE', 'AH', 'AJ']
    par('e09_ort', 'p34', JO, 'A2:AL5', ['O4:O5', 'AL4:AL5'], ['AF4:AG5', 'AI4:AI5', 'AK4:AK5'], ocultar_cols=oc9o, ocultar_filas=[3])
    # 10 · J ortogonales N23
    par('e10_for', 'asim', JO, 'A2:N23', ['N23'], ['N22'], formulas=True, ocultar_cols=cols('A', 'N'),
        ocultar_filas=[3] + list(range(4, 21)), ancho_cols={'N': 7000})
    # 13 · viento B: Cp de sotavento y presión propios (torre de 34 pisos)
    par('e13_vto', 'p34', 'viento', 'A2:V27', ['U3:V27'], ['L4', 'R23:R27'], ocultar_filas=list(range(5, 23)), ocultar_cols=cols('B', 'J') + ['K', 'M', 'N', 'O', 'S', 'T'])
    par('e13_vto2', 'p34', 'viento', 'A2:V55', ['U50:V55'], ['L4', 'R50:R55'], ocultar_filas=list(range(4, 50)),
        ocultar_cols=cols('A', 'J') + ['K', 'M', 'N', 'O', 'S', 'T'])
    par('e13_mnq', 'p34', 'M,NyQ', 'A2:O8', ['N4:N8'], ['G4:G8'], formulas=True,
        ocultar_cols=['C', 'E', 'H', 'I', 'J', 'K', 'L', 'M'], ancho_cols={'D': 3000, 'F': 3000, 'G': 3200, 'N': 7000, 'O': 4000}, ocultar_filas=[3])
    # 14 · Kz debajo de 5 m (ejemplo de la guía: PB a 4 m)
    par('e14_val', 'guia', 'viento', 'A2:H55', ['H54'], ['B54'], ocultar_filas=list(range(4, 50)))
    par('e14_for', 'guia', 'viento', 'A2:H55', ['H54'], ['B54'], formulas=True, ocultar_filas=list(range(4, 52)),
        ocultar_cols=cols('B', 'H'), ancho_cols={'H': 13500})
    # 15 · J mínimo: altura de la torre
    par('e15_for', 'guia', J, 'H44:K45', ['J45'], ['I45', 'K45'], formulas=True, ancho_cols={'I': 7000, 'J': 11000, 'K': 9000}, alto_filas={44: 900, 45: 1400})
    par('e15_val', 'guia', J, 'H44:O48', ['J45'], ['K45:O48'], alto_filas={44: 900, 45: 1400, 46: 1400, 47: 1400, 48: 1400})
    return V


def figuras05(c):
    """planilla anterior (CIRSOC 102-2005): ejemplos de la guía y torre asimétrica"""
    V = {}

    def par(nombre, ej, hoja, rango, cambiadas, ojo=(), **k):
        for ver, fondo, borde in (('original', FMAL, MAL), ('corregida', FBIEN, BIEN)):
            n = f'{nombre}_{ver}'
            if SOLO and nombre not in SOLO: continue
            res = [(r, fondo, borde) for r in cambiadas] + [(r, None, OJO) for r in ojo]
            if hoja == FX and 'alto_filas' not in k: k['alto_filas'] = {2: 2300}
            V[n] = K.recorte(c, f'{ej}_{ver}.xlsx', hoja, rango, n, resaltar=res, **k)
            print('  ', n)

    RB = 'Rototrasl. cara menor'
    par('e01_val', 'asim', RA, 'A3:O10', ['O5:O10'], ['G5:G10', 'N5:N10', 'D5', 'F5'])
    par('e01_for', 'asim', RA, 'A3:O7', ['O5:O7'], ['G5:G7', 'N5:N7', 'D5', 'F5'], formulas=True,
        ocultar_cols=['B', 'C', 'E', 'H', 'I', 'J', 'K', 'L', 'M'], ancho_cols={'D': 3000, 'F': 3000, 'G': 3000, 'N': 3000, 'O': 6500})
    par('e02_for', 'asim', FX, 'A2:P6', ['O4:P6'], ['H4:I6'], formulas=True,
        ocultar_cols=['B', 'C', 'D', 'E', 'F', 'G', 'J', 'K', 'L', 'M', 'N'], ancho_cols={'H': 3000, 'I': 3000, 'O': 11000, 'P': 11000})
    par('e02_val', 'asim', FX, 'A2:P9', ['O4:P9'], ['H4:I9'])
    par('e04_bd', 'guia', J, 'A2:BD7', ['BD4:BD7'], ['Q4:Q7', 'AN4:AN7'], formulas=True,
        ocultar_cols=cols('A', 'Q') + cols('Q', 'V') + cols('V', 'AN') + cols('AN', 'AZ') + ['BA', 'BB', 'BC'],
        ancho_cols={'Q': 4500, 'V': 4500, 'AN': 6000, 'AZ': 4500, 'BD': 15000}, ocultar_filas=[3])
    par('e04_val', 'guia', FX, 'A2:P9', ['M4:P9'], ['J4:J9'])
    par('e05_for', 'guia', FX, 'A2:B23', ['B4:B23'], [], formulas=True, ancho_cols={'B': 13500}, ocultar_filas=[3])
    par('e06_v', 'guia', J, 'A2:V7', ['V4:V7'], ['S4:U7'], formulas=True, ocultar_cols=cols('A', 'S'), ancho_cols={'V': 4500}, ocultar_filas=[3])
    par('e06_o', 'guia', J, 'A2:O23', ['O21:O23'], ['O20'], formulas=True, ocultar_cols=cols('A', 'O'), ancho_cols={'O': 30000},
        ocultar_filas=[3] + list(range(4, 20)))
    par('e07_for', 'guia', FX, 'A2:D20', ['D13:D20'], ['D12'], formulas=True, ocultar_filas=[3] + list(range(4, 12)), ancho_cols={'D': 4000})
    par('e08_for', 'guia', J, 'A2:AC12', ['Y11:Y12', 'AC11:AC12'], ['Y10', 'AC10'], formulas=True,
        ocultar_cols=cols('A', 'Y') + cols('Y', 'AC'), ancho_cols={'Y': 13000, 'AC': 14000}, ocultar_filas=[3] + list(range(4, 10)))
    oc9 = cols('A', 'O') + cols('O', 'X') + ['Y', 'Z', 'AA', 'AC', 'AD', 'AE', 'AF', 'AG', 'AJ', 'AL']
    par('e09_par', 'guia', J, 'A2:AN5', ['O4:O5', 'AN4:AN5'], ['AH4:AI5', 'AK4:AK5', 'AM4:AM5'], ocultar_cols=oc9, ocultar_filas=[3])
    par('e09_for', 'guia', J, 'A2:AN5', ['O4:O5', 'AN4:AN5'], [], formulas=True, ocultar_filas=[3],
        ocultar_cols=cols('A', 'O') + cols('O', 'AN'), ancho_cols={'O': 30000, 'AN': 9000})
    par('e09_ort', 'guia', JO, 'A2:AN5', ['O4:O5', 'AN4:AN5'], [], formulas=True, ocultar_filas=[3],
        ocultar_cols=cols('A', 'O') + cols('O', 'AN'), ancho_cols={'O': 30000, 'AN': 9000})
    par('e10_for', 'asim', JO, 'A2:N23', ['N23'], ['N22'], formulas=True, ocultar_cols=cols('A', 'N'),
        ocultar_filas=[3] + list(range(4, 21)), ancho_cols={'N': 7000})
    par('e11_for', 'guia', 'M,NyQ', 'A52:H57', ['G55:G57'], ['G52:G54'], formulas=True, ocultar_cols=['C', 'D', 'E', 'F'],
        ancho_cols={'A': 2600, 'B': 3000, 'G': 6000, 'H': 4200})
    par('e12_for', 'asim', RB, 'A49:O51', ['B51', 'I51'], ['L51:M51'], formulas=True,
        ocultar_cols=['C', 'D', 'E', 'F', 'G', 'H', 'J', 'K', 'N', 'O'], ancho_cols={'B': 6500, 'I': 4800, 'L': 4800, 'M': 4800})
    vcols = cols('B', 'J') + ['K', 'M', 'N', 'O']
    par('e13_vto', 'guia', 'viento', 'A2:V55', ['U3:V4', 'U50:V55'], ['L4', 'R50:S55'], ocultar_filas=list(range(5, 50)), ocultar_cols=vcols)
    par('e13_mnq', 'guia', 'M,NyQ', 'A2:O8', ['N4:N8'], ['G4:G8'], formulas=True,
        ocultar_cols=['C', 'E', 'H', 'I', 'J', 'K', 'L', 'M'], ancho_cols={'D': 3000, 'F': 3000, 'G': 3200, 'N': 7000, 'O': 4000}, ocultar_filas=[3])
    par('e14_val', 'guia', 'viento', 'A2:H55', ['H54'], ['B54'], ocultar_filas=list(range(4, 50)))
    par('e14_for', 'guia', 'viento', 'A2:H55', ['H54'], ['B54'], formulas=True, ocultar_filas=list(range(4, 52)),
        ocultar_cols=cols('B', 'H'), ancho_cols={'H': 13500})
    par('e15_for', 'guia', J, 'H35:K37', ['J37'], ['I37', 'K37'], formulas=True, ancho_cols={'I': 7000, 'J': 11000, 'K': 9000}, alto_filas={36: 900, 37: 1400})
    par('e16_val', 'guia', 'viento', 'A2:S55', ['N50:N55', 'Q50:Q55'], ['M50:M55', 'R55'], ocultar_filas=list(range(5, 50)),
        ocultar_cols=cols('B', 'J') + ['K', 'O'])
    par('e16_for', 'guia', 'viento', 'A2:Q7', ['N5:N7', 'Q5:Q7'], ['N4'], formulas=True, ocultar_cols=cols('A', 'M') + ['O', 'P'],
        ancho_cols={'M': 6000, 'N': 7000, 'Q': 5000})
    par('e17_for', 'asim', RA, 'A3:L25', ['L25'], ['L24'], formulas=True, ocultar_cols=cols('A', 'K'), ocultar_filas=list(range(5, 22)),
        ancho_cols={'K': 3500, 'L': 4500})
    return V


if __name__ == '__main__':
    K.PLAN = os.path.abspath(sys.argv[1]); K.SAL = os.path.abspath(sys.argv[2])
    os.makedirs(K.SAL, exist_ok=True)
    c = K.Calc()
    try:
        V = figuras05(c) if os.environ.get('PLANILLA') == '2005' else figuras(c)
    finally:
        c.cerrar()
    ruta = os.path.join(K.SAL, 'valores.json')
    viejo = json.load(open(ruta)) if SOLO and os.path.exists(ruta) else {}
    viejo.update(V)
    json.dump(viejo, open(ruta, 'w'), indent=1, ensure_ascii=False)
    print('listo', len(V))
