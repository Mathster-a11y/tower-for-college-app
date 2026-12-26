/**
 * Revisión de la planta con mouse, lápiz y toque: los mismos gestos con los tres punteros (por el protocolo de Chrome:
 * Input.dispatchMouseEvent con pointerType 'pen' para el lápiz e Input.dispatchTouchEvent para el dedo).
 *
 * Uso: con la app en marcha (npx vite --port 5191 --strictPort), `node tools/revision_punteros.cjs [mouse|pen|touch]`.
 * Escribe una línea «ok» o «MAL» por prueba y las capturas en la carpeta temporal del sistema.
 */
const { chromium } = require('playwright');
const URL_ = globalThis.URL;
const D = require('path').join(require('os').tmpdir(), 'revision_punteros_');
const SOLO = process.argv[2];
const PARTE = process.argv[3];   // 'nuevas' (curva, puertas en curvas, formas, ejes radiales), 'contornos' (misma curvatura, suavizar, correa, por tangentes, círculos, cónicas) o 'resto'; sin nada, todo
const DIST = process.env.DIST ?? 'C';   // la distribución de herramientas: C (mesa de dibujo), D (columna con nombres) o E (barra abajo)
const URL = process.env.TORRE_URL ?? 'http://localhost:5191/';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true });
  const pg = await ctx.newPage();
  const cdp = await ctx.newCDPSession(pg);
  const FONDO = DIST === 'E' ? 0.1 : 0.2;   // un punto del fondo que no caiga sobre M1 (en E la planta es más ancha)
  // después de editar código, Vite sirve estado.ts con «?t=…» y las pruebas leerían otra copia del estado
  if (/estado\.ts\?t=/.test(await (await ctx.request.get(new URL_('/src/app.ts', URL).href)).text())) { console.log('Reiniciá Vite: hay dos copias del estado (se editó código con el servidor en marcha).'); await b.close(); process.exit(1); }
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const espera = ms => pg.waitForTimeout(ms);
  // gesto: apoyar en el primer punto, pasar por los del medio y levantar en el último
  async function gesto(tipo, pts, o = {}) {
    const pasos = o.pasos ?? 6;
    if (tipo === 'touch') {
      const tp = (p) => [{ x: p[0], y: p[1], id: 1, radiusX: 4, radiusY: 4, force: 1 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp(pts[0]) });
      for (let i = 1; i < pts.length; i++) for (let k = 1; k <= pasos; k++) { const a = pts[i - 1], c = pts[i]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp([a[0] + (c[0] - a[0]) * k / pasos, a[1] + (c[1] - a[1]) * k / pasos]) }); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      const ev = (type, p, extra = {}) => cdp.send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: o.clicks ?? 1, pointerType: tipo, ...extra });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pts[0][0], y: pts[0][1], button: 'none', buttons: 0, pointerType: tipo });
      await ev('mousePressed', pts[0]);
      for (let i = 1; i < pts.length; i++) for (let k = 1; k <= pasos; k++) { const a = pts[i - 1], c = pts[i]; await ev('mouseMoved', [a[0] + (c[0] - a[0]) * k / pasos, a[1] + (c[1] - a[1]) * k / pasos]); }
      await ev('mouseReleased', pts[pts.length - 1]);
    }
    await espera(o.espera ?? 250);
  }
  const toque = (tipo, p, o) => gesto(tipo, [p], o);
  const est = (f) => pg.evaluate(async (src) => { const { estado } = await import('/src/ui/estado.ts'); return new Function('estado', 'return (' + src + ')(estado)')(estado); }, f.toString());
  const caja = async (sel) => { if (!(await pg.locator(sel).count())) return null; const r = await pg.locator(sel).first().boundingBox({ timeout: 3000 }).catch(() => null); return r ? [r.x + r.width / 2, r.y + r.height / 2, r] : null; };
  const res = [];
  const anota = (tipo, prueba, ok, det = '') => { res.push({ tipo, prueba, ok, det }); console.log(`${ok ? 'ok ' : 'MAL'} [${tipo}] ${prueba}${det ? ' · ' + det : ''}`); };
  async function inicio() {
    await pg.goto(URL); await espera(1200);
    await pg.evaluate(async D => { localStorage.clear(); localStorage.setItem('torre3d.indicaciones', '1'); localStorage.setItem('torre3d.recorrido.visto', '1'); localStorage.setItem('torre3d.distribucion', D); const { estado } = await import('/src/ui/estado.ts'); const { ejemploGuia } = await import('/src/engine/modelo.ts'); estado.reemplazar(ejemploGuia()); }, DIST);
    await pg.reload(); await espera(1600);
  }
  // (el botón se lleva a la vista antes, como haría una persona: en una carta larga puede estar más abajo)
  const boton = async (tipo, sel) => { await pg.locator(sel).first().scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {}); const c = await caja(sel); if (!c) throw new Error('no está ' + sel); await toque(tipo, [c[0], c[1]]); };

  for (const tipo of ['mouse', 'pen', 'touch']) {
    if (SOLO && SOLO !== tipo) continue;
    // una herramienta por su id: va al paso de Diseño que la tiene y, en la barra de abajo (E), a su pestaña
    const PASO = { muro: 'estructura', muroCurvo: 'estructura', vano: 'estructura', losa: 'losa', aMano: 'losa', forma: 'losa', sumar: 'losa' }, TRAZAR = ['guias', 'tangentes', 'cota'];
    const herr = async (id) => {
      const paso = PASO[id];
      if (paso && (await pg.locator(`.dist-pasos [data-paso=${paso}]`).getAttribute('aria-current')) !== 'step') { await boton(tipo, `.dist-pasos [data-paso=${paso}]`); await espera(400); }
      if (id === 'losa') { await boton(tipo, '.dist-pasos [data-paso=losa]'); await espera(300); return; }
      const pest = pg.locator(`.dist-pie [data-pest=${TRAZAR.includes(id) ? 'trazar' : id === 'repetir' ? 'elegido' : 'paso'}]`);
      if (DIST === 'E' && id !== 'elegir' && await pest.count()) { await boton(tipo, `.dist-pie [data-pest=${TRAZAR.includes(id) ? 'trazar' : id === 'repetir' ? 'elegido' : 'paso'}]`); await espera(200); }
      const s = `.dist [data-herr=${id === 'tangentes' && DIST === 'E' ? 'tg-recta' : id}]:visible`; if ((await pg.locator(s).first().getAttribute('aria-pressed')) !== 'true') await boton(tipo, s); await espera(300);
      if (id === 'tangentes' && DIST !== 'E') { await boton(tipo, '.dist-vuelo [data-herr=tg-recta]'); await espera(300); }
    };
    const enCarta = async (t, raiz = 'main') => boton(tipo, `${raiz} button:visible:text-is("${t}")`);
    // metros de la planta a píxeles, con dos muros conocidos del ejemplo
    const aPx = async (x, y) => pg.evaluate(async ([x, y]) => {
      const { estado } = await import('/src/ui/estado.ts');
      const cs = estado.proyecto.muros.filter(m => ['M1', 'M2'].includes(m.id)).map(m => { const r = document.querySelector(`[data-muro="${m.id}"] polygon, [data-muro="${m.id}"] rect`).getBoundingClientRect(); return { m, x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      const m2 = cs.find(c => c.m.id === 'M2'), r2 = document.querySelector('[data-muro="M2"] polygon, [data-muro="M2"] rect').getBoundingClientRect(), k = Math.max(r2.width, r2.height) / m2.m.largo;
      return [m2.x + (x - m2.m.x) * k, m2.y - (y - m2.m.y) * k];
    }, [x, y]);
    const tocar = async (x, y) => { await espera(420); await toque(tipo, await aPx(x, y)); };   // (la espera: que no sea un doble toque)
    const arrastra = async (sel, k, dx, dy) => { const c = await pg.locator(sel).nth(k).boundingBox(), p = [c.x + c.width / 2, c.y + c.height / 2]; await gesto(tipo, [p, [p[0] + dx, p[1] + dy]]); };
    const forma = () => pg.evaluate(() => [...document.querySelectorAll('.tg-sol.elegida')].map(e => e.getAttribute('d')).join(' '));
    // 0 · herramientas nuevas: estirar un muro, muro por puntos con una puerta, restar una forma, ejes radiales y zona común
    if (!PARTE || PARTE === 'nuevas') {
    await inicio();
    const nuevas = async () => {
      // estirar
      const m = await est(e => { const m = e.proyecto.muros.find(m => m.id === 'M1'); return { dir: m.dir, x: m.x, y: m.y, largo: m.largo }; });
      await tocar(m.x, m.y); await espera(700);
      const pt = await caja('.punta-muro rect');
      if (pt) await gesto(tipo, [[pt[0], pt[1]], m.dir === 'X' ? [pt[0] - 40, pt[1]] : [pt[0], pt[1] + 40]]);
      const l1 = await est(e => e.proyecto.muros.find(m => m.id === 'M1').largo);
      anota(tipo, 'estirar un muro desde la punta', !!pt && Math.abs(l1 - m.largo) > 0.2, `largo ${m.largo} → ${l1}`);
      await pg.keyboard.press('Control+z'); await espera(300); await pg.keyboard.press('Escape');
      // con dos dedos en medio de un estiramiento: se pellizca y el muro queda como estaba
      if (tipo === 'touch') {
        await tocar(m.x, m.y); await espera(700);
        const p2 = await caja('.punta-muro rect'), t = (...ps) => ps.map((p, i) => ({ x: p[0], y: p[1], id: i + 1 }));
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: t(p2) });
        for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: t(m.dir === 'X' ? [p2[0] - i * 8, p2[1]] : [p2[0], p2[1] + i * 8]) });
        const medio = await est(e => e.proyecto.muros.find(m => m.id === 'M1').largo), a2 = m.dir === 'X' ? [p2[0] - 40, p2[1]] : [p2[0], p2[1] + 40], b2 = [p2[0] + 80, p2[1] + 80];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: t(a2, b2) });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await espera(400);
        const l2 = await est(e => e.proyecto.muros.find(m => m.id === 'M1').largo);
        anota(tipo, 'pellizcar a mitad de un estiramiento no deja el muro cambiado', medio !== m.largo && l2 === m.largo, `${m.largo} → ${medio} → ${l2}`);
        await pg.keyboard.press('Escape'); await espera(300);
      }
      // anillo de unión: quieto sobre la punta de M2 (con el dedo no hay «quieto encima»: se pega al tocar, como siempre)
      {
        const n = await est(e => { const m = e.proyecto.muros.find(m => m.id === 'M2'); return { x: m.x, y: m.y - m.largo / 2 }; }), n1 = await est(e => e.proyecto.muros.length);
        await herr('muro'); await tocar(n.x - 4, n.y); await espera(420);
        const q = await aPx(n.x, n.y); let medio = 0, listo = 0;
        if (tipo !== 'touch') {
          const va = (x, y) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0, pointerType: tipo });
          await va(q[0] - 30, q[1]); await va(q[0] + 2, q[1] + 1); await espera(450); medio = await pg.locator('.anillo-union:not(.listo)').count(); await espera(600); listo = await pg.locator('.anillo-union.listo').count();
        }
        await toque(tipo, q); await espera(300);
        const u = await est(e => { const m = e.proyecto.muros.at(-1); return { n: e.proyecto.muros.length, x: m.x + m.largo / 2, y: m.y }; });
        anota(tipo, 'unir un muro al nodo de otro', u.n === n1 + 1 && Math.hypot(u.x - n.x, u.y - n.y) < 0.002 && (tipo === 'touch' || (medio === 1 && listo === 1)), tipo === 'touch' ? '' : `anillo cerrándose ${medio}, cerrado ${listo}`);
        await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape'); await pg.keyboard.press('Control+z'); await espera(300);
      }
      // (el lugar libre de muros: entre el núcleo y el borde de arriba de la losa)
      await herr('muroCurvo');
      const nM = await est(e => e.proyecto.muros.length);
      await tocar(-3, 5); await tocar(0, 6.5); await tocar(3, 5);
      await boton(tipo, 'main button:visible:text-matches("^Guardar")'); await espera(400);
      const cur = await est(e => { const m = e.proyecto.muros.at(-1); return { n: e.proyecto.muros.length, v: m.receta?.v.length ?? 0 }; });
      anota(tipo, 'muro curvo por tres puntos', cur.n === nM + 1 && cur.v === 3, `${cur.n - nM} muro, ${cur.v} puntos`);
      await pg.keyboard.press('Escape'); await espera(200);
      await herr('vano'); await tocar(0, 6.5); await espera(300);
      const ab = await est(e => e.proyecto.muros.at(-1).aberturas?.length ?? 0);
      anota(tipo, 'puerta en el muro curvo', ab === 1, `${ab} aberturas`);
      await pg.screenshot({ path: D + tipo + '_nuevas.png' });
      await pg.keyboard.press('Escape'); await espera(200);
      // restar un círculo en el medio de la losa: queda un hueco
      await herr('sumar'); await espera(400);
      await enCarta('Restar'); await enCarta('Poner en la planta');
      const h0 = await est(e => (e.proyecto.huecosLosa ?? []).length);
      await tocar(0, 0); await espera(400);
      const h1 = await est(e => (e.proyecto.huecosLosa ?? []).length);
      anota(tipo, 'restar un círculo a la losa', h1 === h0 + 1, `${h0} → ${h1} huecos`);
      await pg.screenshot({ path: D + tipo + '_formas.png' });
      await pg.keyboard.press('Escape'); await espera(200); await pg.keyboard.press('Escape'); await espera(200);
      // ejes radiales con el centro tocado en la planta
      await herr('guias'); await espera(300);
      await enCarta('Radial', '.guias-panel'); await enCarta('Tocar', '.guias-panel'); await tocar(1, 1); await enCarta('Armar los ejes', '.guias-panel'); await espera(300);
      const gs = await est(e => (e.proyecto.guias ?? []).filter(g => g.deEjes).length);
      anota(tipo, 'ejes radiales', gs > 5, `${gs} guías`);
      // tangentes: con dos círculos guía, la recta que toca a los dos, la que sale de un punto y el arco de radio dado
      await pg.keyboard.press('Escape'); await espera(200);
      const C1 = { x: -4, y: 5, r: 1.2 }, C2 = { x: 3, y: 5, r: 1.8 };
      await pg.evaluate(async ([a, b]) => { const { estado } = await import('/src/ui/estado.ts'); estado.cambiar(p => { p.guias = [a, b].map((c, i) => ({ id: `L${i + 1}`, t: 'circulo', c: { x: c.x, y: c.y }, r: c.r })); p.caminos = []; }); }, [C1, C2]);
      await herr('tangentes'); await espera(300);
      const rec = () => est(e => { const g = e.proyecto.guias.at(-1), t = (g.ang ?? 0) * Math.PI / 180; return { n: e.proyecto.guias.length, d: g.t === 'recta' ? [[-4, 5], [3, 5], [-7, 6.5]].map(([x, y]) => Math.abs((x - g.p.x) * Math.sin(t) - (y - g.p.y) * Math.cos(t))) : [] }; });
      await tocar(-4, 6.2); await tocar(3, 6.8); await espera(300);
      const nS = await pg.locator('.tg-sols button').count(); await enCarta('2', '.tg-sols'); await enCarta('Poner la 2', '.tangentes-panel'); await espera(300);
      const r2 = await rec();
      anota(tipo, 'recta tangente a dos curvas, eligiendo la 2', nS === 4 && r2.n === 3 && Math.abs(r2.d[0] - 1.2) < 1e-3 && Math.abs(r2.d[1] - 1.8) < 1e-3, `${nS} soluciones, distancias ${r2.d.slice(0, 2).map(v => v.toFixed(4))}`);
      await pg.keyboard.press('Control+z'); await espera(300);
      if (tipo === 'touch') {   // pellizcar con la herramienta activa no suma condiciones
        const a = await aPx(-4, 6.2), b2 = [a[0] + 90, a[1] + 60], t = (...ps) => ps.map((p, i) => ({ x: p[0], y: p[1], id: i + 1 }));
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: t(a) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: t(a, b2) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await espera(400);
        anota(tipo, 'pellizcar no suma condiciones', (await pg.locator('.tg-lista li').count()) === 0);
      }
      await tocar(-4, 6.2); await enCarta('Pasa por', '.tangentes-panel'); await tocar(-7, 6.5); await espera(300);
      const sP = await pg.locator('.tg-num').first().boundingBox(); await toque(tipo, [sP.x + sP.width / 2, sP.y + sP.height / 2]); await espera(300);
      const rp = await rec();
      anota(tipo, 'recta tangente desde un punto, tocando su número', rp.n === 3 && Math.abs(rp.d[0] - 1.2) < 1e-3 && rp.d[2] < 0.06, `distancias ${rp.d.map(v => v.toFixed(4))}`);
      await pg.keyboard.press('Control+z'); await espera(300);
      await enCarta('Círculo', '.tangentes-panel'); await enCarta('Según toque', '.tangentes-panel'); await tocar(-4, 6.2); await tocar(3, 6.8);
      await pg.locator('.tangentes-panel input[type=text]').first().fill('6'); await pg.keyboard.press('Tab'); await espera(300);
      await enCarta('Arco', '.tangentes-panel'); await pg.keyboard.press('Enter'); await espera(400);
      const ar = await est(e => { const c = e.proyecto.caminos.at(-1); return c ? c.v : null; });
      const okA = !!ar && Math.abs(Math.hypot(ar[0].x + 4, ar[0].y - 5) - 1.2) < 2e-3 && Math.abs(Math.hypot(ar[1].x - 3, ar[1].y - 5) - 1.8) < 2e-3 && Math.abs(Math.hypot(ar[1].x - ar[0].x, ar[1].y - ar[0].y) * (1 + ar[0].b ** 2) / (4 * Math.abs(ar[0].b)) - 6) < 0.01;
      anota(tipo, 'arco de 6 m tangente a dos curvas', okA, ar ? `${ar.length} vértices` : 'sin camino');
      await pg.screenshot({ path: D + tipo + '_tangentes.png' });
      // curva libre: sale de un círculo, llega al otro y no pierde la tangencia al correr una manija y una punta
      const falla = () => est(e => { const v = e.proyecto.caminos.at(-1)?.v; if (!v || !v[0].c1) return 9; const n = v.length - 1, f = (p, q, c, r) => Math.max(Math.abs(Math.hypot(p.x - c[0], p.y - c[1]) - r), Math.abs(((q.x - p.x) * (p.x - c[0]) + (q.y - p.y) * (p.y - c[1])) / (Math.hypot(q.x - p.x, q.y - p.y) * r))); return Math.max(f(v[0], v[0].c1, [-4, 5], 1.2), f(v[n], v[n - 1].c2, [3, 5], 1.8)); });
      await enCarta('Curva libre', '.tangentes-panel'); await tocar(-4, 6.2); await tocar(3, 3.2); await espera(300);
      const f0 = await forma();
      if (tipo === 'touch') {   // dos dedos en medio de un arrastre: la curva queda como estaba
        const c = await pg.locator('.tg-manija').first().boundingBox(), a = [c.x + c.width / 2, c.y + c.height / 2], t = (...ps) => ps.map((p, i) => ({ x: p[0], y: p[1], id: i + 1 }));
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: t(a) }); for (let i = 1; i <= 4; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: t([a[0] + i * 10, a[1] + i * 10]) });
        const medio = await forma(), b2 = [a[0] + 120, a[1] + 100];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: t([a[0] + 40, a[1] + 40], b2) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await espera(400);
        anota(tipo, 'pellizcar a mitad de un arrastre no cambia la curva', medio !== f0 && (await forma()) === f0);
      }
      await arrastra('.tg-manija', 0, 40, -30); const f1 = await forma(); await arrastra('.tg-punto.fijo', 1, 35, -20); const f2 = await forma();
      // un toque en la línea suma un punto libre, que se arrastra
      const en = await pg.evaluate(() => { const e = document.querySelector('.tg-sol.elegida'), p = e.getPointAtLength(e.getTotalLength() * 0.5), m = e.getScreenCTM(); return [p.x * m.a + m.e, p.y * m.d + m.f]; });
      await espera(420); await toque(tipo, en); const nLibre = await pg.locator('.tg-medio').count(); await arrastra('.tg-medio', 0, 15, 25); const f3 = await forma();
      await pg.screenshot({ path: D + tipo + '_curva_libre.png' });
      await enCarta('Guardar', '.tangentes-panel'); await espera(400);
      const e1 = await falla(), nV = await est(e => e.proyecto.caminos.at(-1).v.length);
      anota(tipo, 'curva libre corregida a mano, tangente a las dos', new Set([f0, f1, f2, f3]).size === 4 && nLibre === 1 && nV === 3 && e1 < 2e-3, `se aparta ${e1.toExponential(1)}, ${nV} vértices`);
      // cambia una curva de apoyo: lo que la toca se acomoda solo; se mueve con el puntero y también
      const rotas = () => pg.evaluate(async () => { const { estado } = await import('/src/ui/estado.ts'), m = await import('/src/engine/seguirTangencias.ts'); return [(estado.proyecto.tangencias ?? []).length, m.tangenciasRotas(estado.proyecto).length]; });
      const lib = () => est(e => { const g = e.proyecto.guias[1], v = e.proyecto.caminos.at(-1).v, q = v[2], c = v[1].c2; return Math.max(Math.abs(Math.hypot(q.x - g.c.x, q.y - g.c.y) - g.r), Math.abs(((c.x - q.x) * (q.x - g.c.x) + (c.y - q.y) * (q.y - g.c.y)) / Math.hypot(c.x - q.x, c.y - q.y) / g.r)); });
      await pg.evaluate(async () => { const { estado } = await import('/src/ui/estado.ts'); estado.cambiar(p => { p.guias[1].r = 1.95; }); }); await espera(300);
      const e2 = await lib(), t2 = await rotas();
      anota(tipo, 'el arco y la curva libre siguen a la curva que cambió', e2 < 2e-3 && t2[0] === 2 && t2[1] === 0, `se aparta ${e2.toExponential(1)}, ${t2[1]} de ${t2[0]} sin llegar`);
      await enCarta('Curva libre', '.tangentes-panel'); await espera(500);                       // (sin herramienta, con la carta abierta)
      const g1 = () => est(e => e.proyecto.guias[1].c.x), x1 = await g1(), borde = await aPx(4.95, 5);
      if (tipo === 'touch') {
        const t = (...ps) => ps.map((p, i) => ({ x: p[0], y: p[1], id: i + 1 }));
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: t(borde) }); for (let i = 1; i <= 4; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: t([borde[0] + i * 8, borde[1]]) });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: t([borde[0] + 32, borde[1]], [borde[0] - 60, borde[1] + 90]) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await espera(400);
        anota(tipo, 'pellizcar mientras se mueve una guía la deja en su lugar', (await g1()) === x1);
      }
      const b1 = await aPx(4.95, 5); await gesto(tipo, [b1, [b1[0] + 45, b1[1] + 20]]); await espera(400);
      const x2 = await g1(), e3 = await lib(), t3 = await rotas();
      anota(tipo, 'mover una guía con el puntero: todo sigue tangente', x2 > x1 + 0.3 && e3 < 2e-3 && t3[1] === 0, `se corrió ${(x2 - x1).toFixed(2)} m, se aparta ${e3.toExponential(1)}`);
      await pg.screenshot({ path: D + tipo + '_siguen.png' });
      await pg.keyboard.press('Control+z'); await espera(300);
      anota(tipo, 'deshacer vuelve la guía y lo que la seguía', (await g1()) === x1 && (await rotas())[1] === 0 && (await lib()) < 2e-3);
      // imán: un muro en cualquier ángulo se pega donde queda tangente al círculo
      await pg.keyboard.press('Escape'); await espera(200); await pg.keyboard.press('Escape'); await espera(200);
      await herr('muro'); await boton(tipo, DIST === 'C' ? '.dist-orden [data-campo=orto]' : '#lienzo button:visible:text-matches("Orto")'); await espera(200);
      await tocar(-8, 2); await tocar(-5.05, 5.65); await espera(400);
      const im = await est(e => { const m = e.proyecto.muros.at(-1), v = m.perfil?.v; if (!v) return 9; const p = [0, 1, 2, 3].map(i => [v[i].x + m.x, v[i].y + m.y]), md = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = [0, 1].map(k => [md(p[k], p[k + 1]), md(p[k + 2], p[(k + 3) % 4])]).sort((x, y) => Math.hypot(y[1][0] - y[0][0], y[1][1] - y[0][1]) - Math.hypot(x[1][0] - x[0][0], x[1][1] - x[0][1]))[0], [a, b] = l, L = Math.hypot(b[0] - a[0], b[1] - a[1]); return Math.abs(Math.abs((b[0] - a[0]) * (5 - a[1]) - (b[1] - a[1]) * (-4 - a[0])) / L - 1.2); });
      anota(tipo, 'el imán deja el muro tangente al círculo', im < 2e-3, `se aparta ${im.toExponential(1)} m`);
      await pg.screenshot({ path: D + tipo + '_iman.png' });
    };
    await nuevas().catch(async e => { await pg.screenshot({ path: D + tipo + '_falla.png' }); anota(tipo, 'herramientas nuevas', false, String(e.message).split('\n')[0]); });
    }
    // 0b · la segunda mitad de la carta «Tangentes»
    if (!PARTE || PARTE === 'contornos') {
      await inicio();
      const TG = '.tangentes-panel', leer = (f, ...a) => pg.evaluate(async ([src, a]) => { const [{ estado }, t, c, k, s, u] = await Promise.all([import('/src/ui/estado.ts'), import('/src/engine/tangencias.ts'), import('/src/engine/contornosTg.ts'), import('/src/engine/conicas.ts'), import('/src/engine/seguirTangencias.ts'), import('/src/engine/suavizar.ts')]); return new Function('m', 'a', 'return (' + src + ')(m, ...a)')({ p: estado.proyecto, ...t, ...c, ...k, ...s, ...u }, a); }, [f.toString(), a]);
      const sanas = () => leer(m => m.tangenciasRotas(m.p).length === 0);
      const seis = async () => {
        await pg.evaluate(async () => { const { estado } = await import('/src/ui/estado.ts'); estado.cambiar(p => { p.guias = [{ id: 'L1', t: 'circulo', c: { x: -4, y: 5 }, r: 1.2 }, { id: 'L2', t: 'circulo', c: { x: 3, y: 5 }, r: 1.8 }]; p.caminos = []; }); });
        await herr('tangentes'); await espera(300);
        // misma curvatura en las dos puntas
        await enCarta('Curva libre', TG); await tocar(-4, 6.2); await tocar(3, 3.2); await espera(300);
        await boton(tipo, `${TG} button:text-is("misma curvatura")`); await boton(tipo, `${TG} button:text-is("misma curvatura") >> nth=1`); await espera(200); await pg.screenshot({ path: D + tipo + '_misma_curvatura.png' }); await enCarta('Guardar', TG); await espera(300);
        const k = await leer(m => { const T = m.tramosDeContorno(m.p.caminos.at(-1).v, false); return [Math.abs(m.curvaturaTramo(T[0], 0)), Math.abs(m.curvaturaTramo(T.at(-1), 1)), m.p.tangencias.at(-1).cs.filter(c => c.g2).length]; });
        anota(tipo, 'curva libre con la misma curvatura', Math.abs(k[0] - 1 / 1.2) < 0.01 && Math.abs(k[1] - 1 / 1.8) < 0.01 && k[2] === 2, `radios ${(1 / k[0]).toFixed(3)} y ${(1 / k[1]).toFixed(3)}`);
        // correa de los dos círculos, con separación
        await enCarta('Contorno', TG); await enCarta('Correa', TG); await tocar(-5.2, 5); await tocar(4.8, 5); await espera(300);
        await pg.locator(`${TG} input[type=text]`).first().fill('0,3'); await pg.keyboard.press('Tab'); await espera(200); await pg.screenshot({ path: D + tipo + '_correa.png' }); await enCarta('Guardar', TG); await espera(300);
        const co = () => leer(m => { const v = m.p.caminos.at(-1).v, g = m.p.guias; return [v.length, Math.max(...v.map(q => Math.min(...g.slice(0, 2).map(z => Math.abs(Math.hypot(q.x - z.c.x, q.y - z.c.y) - z.r - 0.3)))))]; }), c1 = await co();
        anota(tipo, 'correa con separación', c1[0] >= 4 && c1[1] < 2e-3 && await sanas(), `${c1[0]} vértices, se aparta ${c1[1].toExponential(1)}`);
        // se corre una de las formas: la correa y la curva la siguen
        await enCarta('Contorno', TG); await espera(500); const bo = await aPx(4.8, 5); await gesto(tipo, [bo, [bo[0] + 40, bo[1] + 15]]); await espera(400);
        const c2 = await co(), x2 = await leer(m => m.p.guias[1].c.x); anota(tipo, 'la correa sigue a la forma que se corrió', x2 > 3.2 && c2[1] < 2e-3 && await sanas(), `la guía fue a x ${x2}`); await pg.keyboard.press('Control+z'); await espera(300);
        // circunscripto a los dos círculos e inscripto en la losa
        const limpia = async () => { await pg.evaluate(async () => { const { estado } = await import('/src/ui/estado.ts'); estado.cambiar(p => { p.caminos = []; p.tangencias = []; p.guias = p.guias.slice(0, 2); }); }); await espera(300); };
        await limpia(); await enCarta('Contorno', TG); await enCarta('Circunscripto', TG); await tocar(-4, 6.2); await tocar(3, 6.8); await enCarta('Guardar', TG); await espera(300);
        const ci = await leer(m => m.p.guias.at(-1)); anota(tipo, 'círculo circunscripto', Math.abs(ci.r - 5) < 1e-3 && Math.abs(ci.c.y - 5) < 1e-3, `radio ${ci.r}`);
        await enCarta('Inscripto', TG); await tocar(0.4, 4); await espera(200); await pg.screenshot({ path: D + tipo + '_inscripto.png' }); await enCarta('Guardar', TG); await espera(300);
        const li = await leer(m => { const g = m.p.guias.at(-1), cu = m.curvasDePlanta(m.p, 0).filter(c => /^(losa|m:)/.test(c.id)); return [m.p.guias.length, g.r, Math.min(...cu.map(c => m.masCercano(c, g.c).d))]; });
        anota(tipo, 'círculo inscripto sin pisar muros', li[0] === 4 && Math.abs(li[1] - li[2]) < 2e-3 && await sanas(), `radio ${li[1]}, distancia ${li[2].toFixed(4)}`);
        // curva cerrada por tangentes: cuatro vértices, cerrar en el primero, correr uno
        await enCarta('Por tangentes', TG); for (const [x, y] of [[-6, -2], [5, -3], [6, 3], [-5, 3], [-6, -2]]) await tocar(x, y); await espera(300);
        const nV = await pg.locator('.tg-medio').count(), f0 = await forma(); await espera(420); await arrastra('.tg-medio', 1, 30, 25); await pg.screenshot({ path: D + tipo + '_por_tangentes.png' }); const f1 = await forma(); await enCarta('Camino', TG); await enCarta('Guardar', TG); await espera(300);
        const pt = await leer(m => m.leerPorTangentes(m.p.caminos.at(-1).v)?.v.length ?? 0); anota(tipo, 'curva cerrada por tangentes, corrida', nV === 4 && pt === 4 && f0 !== f1, `${nV} vértices, se lee con ${pt}`);
        await limpia();
        // cónica tangente a los dos círculos, y catenaria a un punto suelto con la panza corrida
        await enCarta('Cónica', TG); await tocar(-4, 6.2); await tocar(4.8, 5); await enCarta('Parábola', TG); await enCarta('Guardar', TG); await espera(300);
        const pa = await leer(m => m.leerConica(m.p.caminos.at(-1).v)); await pg.screenshot({ path: D + tipo + '_parabola.png' }); anota(tipo, 'parábola tangente a dos círculos', pa?.rho === 0.5 && !pa.cat && await sanas(), pa ? `ρ ${pa.rho}` : 'no se lee'); await limpia();
        await tocar(-5.2, 5); await tocar(-7, -4); await enCarta('Catenaria', TG); await espera(420); const g0 = await forma(); await arrastra('.tg-punto:not(.fijo)', 0, -25, 0); const g1 = await forma(); await pg.screenshot({ path: D + tipo + '_catenaria.png' }); await enCarta('Guardar', TG); await espera(300);
        const ca = await leer(m => m.leerConica(m.p.caminos.at(-1).v)); anota(tipo, 'catenaria con la panza corrida', !!ca?.cat && g0 !== g1 && await sanas());
        // suavizar un rectángulo redondeado
        await pg.evaluate(async () => { const { estado } = await import('/src/ui/estado.ts'); const { rectangulo, empalme } = await import('/src/engine/contorno.ts'); let v = rectangulo(0, -3, 8, 5); for (const i of [3, 2, 1, 0]) v = empalme(v, i, 1.5); estado.cambiar(p => { p.tangencias = []; p.guias = []; p.caminos = [{ id: 'c1', nombre: 'Camino 1', cerrado: true, v }]; }); }); await espera(300);
        const sa = () => leer(m => m.uniones(m.p.caminos[0].v, true).length), s0 = await sa(); await enCarta('Suavizar', TG); await tocar(0, -5.5); await espera(200); await pg.screenshot({ path: D + tipo + '_suavizar.png' }); await enCarta('Aplicar', TG); await espera(300);
        const s1 = await sa(); anota(tipo, 'suavizar saca los saltos de curvatura', s0 === 8 && s1 === 0, `${s0} → ${s1}`);
      };
      await seis().catch(e => anota(tipo, 'contornos', false, String(e.message).split('\n')[0]));
    }
    if (PARTE === 'nuevas' || PARTE === 'contornos') { await pg.screenshot({ path: D + tipo + '.png' }); continue; }
    await inicio();
    // 1 · elegir un muro
    let c = await caja('[data-muro="M1"] polygon, [data-muro="M1"] rect');
    await toque(tipo, [c[0], c[1]]);
    anota(tipo, 'elegir un muro', await est(e => e.seleccion) === 'M1', String(await est(e => e.seleccion)));
    await espera(700);                                   // (si no, el toque siguiente es un doble toque)
    // 2 · arrastrar el muro elegido 60 px a la derecha
    const x0 = await est(e => e.proyecto.muros.find(m => m.id === 'M1').x);
    c = await caja('[data-muro="M1"] polygon, [data-muro="M1"] rect');
    await gesto(tipo, [[c[0], c[1]], [c[0] + 60, c[1]]]);
    const x1 = await est(e => e.proyecto.muros.find(m => m.id === 'M1').x);
    anota(tipo, 'arrastrar un muro', x1 > x0 + 0.5, `${x0} → ${x1}`);
    await pg.keyboard.press('Control+z'); await espera(300);
    // 3 · tocar el fondo suelta la selección
    const sv = await caja('svg.planta');
    // el fondo libre empieza debajo de la tira de pasos y de la barra de herramientas (en una notebook ocupan arriba)
    const libre = await pg.evaluate(() => Math.max(0, ...[...document.querySelectorAll('.dist-pasos, .dist-orden')].filter(e => !e.hidden).map(e => e.getBoundingClientRect().bottom)));
    const yFondo = Math.max(sv[2].y + sv[2].height * 0.22, libre + 30), yDib = Math.max(sv[2].y + 90, libre + 40);
    await espera(700); await toque(tipo, [sv[2].x + sv[2].width * FONDO, yFondo]);
    anota(tipo, 'tocar el fondo suelta', await est(e => e.seleccion) === null, String(await est(e => e.seleccion)));
    // 4 · desplazar la vista arrastrando el fondo
    const m0 = (await caja('[data-muro="M2"] polygon, [data-muro="M2"] rect'))[0];
    await gesto(tipo, [[sv[2].x + sv[2].width * FONDO, yFondo], [sv[2].x + sv[2].width * FONDO + 100, yFondo]]);
    const m1 = (await caja('[data-muro="M2"] polygon, [data-muro="M2"] rect'))[0];
    await espera(1000);
    anota(tipo, 'correr la vista con el fondo', Math.abs(m1 - m0 - 100) < 15, `${(m1 - m0).toFixed(0)} px`);
    // 5 · dibujar un muro (dos toques) y terminar con doble toque / Esc
    await herr('muro');
    const n0 = await est(e => e.proyecto.muros.length);
    const pA = [sv[2].x + sv[2].width * 0.35, yDib], pB = [sv[2].x + sv[2].width * 0.6, yDib];
    await toque(tipo, pA, { espera: 450 }); await toque(tipo, pB, { espera: 450 });
    const n1 = await est(e => e.proyecto.muros.length);
    anota(tipo, 'dibujar un muro con dos toques', n1 === n0 + 1, `${n0} → ${n1}`);
    if (tipo === 'mouse') await pg.keyboard.press('Escape'); else await toque(tipo, pB, { espera: 300 });
    const enc = await pg.evaluate(() => document.querySelector('svg.planta .tramo-nuevo, svg.planta .muro-nuevo, svg.planta line.goma') !== null);
    anota(tipo, 'terminar el encadenado', (await est(e => e.proyecto.muros.length)) === n1, `muros ${await est(e => e.proyecto.muros.length)}`);
    await pg.keyboard.press('Escape'); await espera(200);
    await herr('elegir');
    // 6 · el abanico de variantes: se abre dejando apretado (o tocando el triángulo) y se cierra tocando afuera
    await pg.keyboard.press('Escape'); await espera(300);
    { const q = DIST === 'E' ? '.dist [data-herr=nucleo]' : '.dist [data-herr=guias]:visible'; await pg.locator(q).first().scrollIntoViewIfNeeded(); }
    { const x = await caja(DIST === 'E' ? '.dist [data-herr=nucleo]' : '.dist [data-herr=guias]:visible'); await toque(tipo, [x[2].x + x[2].width - 4, x[2].y + x[2].height - 4]); }
    await pg.screenshot({ path: D + tipo + '_vuelo.png' });
    const abre = await pg.locator('.dist-vuelo:not([hidden])').count();
    await toque(tipo, [sv[2].x + sv[2].width * 0.5, sv[2].y + sv[2].height * 0.3]);
    const cierra = await pg.locator('.dist-vuelo:not([hidden])').count();
    anota(tipo, 'las variantes de una herramienta abren y se cierran afuera', abre === 1 && cierra === 0, `${abre}/${cierra}`);
    // 7 · carta: mover con el asa y cambiar el tamaño
    await inicio(); { const m = await caja('[data-muro="M1"] polygon, [data-muro="M1"] rect'); await toque(tipo, [m[0], m[1]]); } await espera(500);
    // (con el panel plegado la carta flota sobre la planta; con el panel abierto va fija arriba de los datos del paso)
    await boton(tipo, '.divisor-lat .divisor-flecha'); await espera(500); await herr('repetir'); await espera(400);
    const asa = await caja('.dock-planta > .asa-mover');
    const pos0 = (await caja('.dock-planta'))[2];
    if (asa) await gesto(tipo, [[asa[0], asa[1]], [asa[0] + 80, asa[1] + 40]]);
    const pos1 = (await caja('.dock-planta'))[2];
    anota(tipo, 'mover una carta con el asa', !!asa && Math.abs(pos1.x - pos0.x - 80) < 12, asa ? `${(pos1.x - pos0.x).toFixed(0)} px` : 'sin asa');
    const tam = await caja('.colocar-panel:not([hidden]) .asa-tamano');
    const w0 = (await caja('.colocar-panel:not([hidden])'))[2].width;
    if (tam) await gesto(tipo, [[tam[0], tam[1]], [tam[0] + 70, tam[1] - 60]]);
    const w1 = (await caja('.colocar-panel:not([hidden])'))[2].width;
    anota(tipo, 'agrandar una carta con el tirador', !!tam && w1 > w0 + 40, tam ? `${w0.toFixed(0)} → ${w1.toFixed(0)}` : 'sin tirador');
    // la carta también se arrastra desde el borde (acá, el izquierdo, hacia la izquierda)
    const cd = (await caja('.dock-planta'))[2], bx = cd.x + 3, by = cd.y + Math.min(cd.height / 2, 60);
    await gesto(tipo, [[bx, by], [bx - 60, by]]);
    const cd1 = (await caja('.dock-planta'))[2];
    anota(tipo, 'mover una carta desde el borde', Math.abs(cd1.x - cd.x + 60) < 12, `${(cd1.x - cd.x).toFixed(0)} px`);
    await boton(tipo, '.divisor-lat .divisor-flecha'); await espera(300);
    // 8 · losa: arrastrar un vértice (con las cartas en su lugar)
    await inicio();
    await herr('losa'); await espera(500);
    const vtx = await caja('svg.planta .manija-vertice');
    const s0 = await est(e => JSON.stringify(e.proyecto.niveles.find(n => n.nombre === 'PB').silueta ?? null));
    if (vtx) await gesto(tipo, [[vtx[0], vtx[1]], [vtx[0] - 40, vtx[1] - 30]]);
    const s1 = await est(e => JSON.stringify(e.proyecto.niveles.find(n => n.nombre === 'PB').silueta ?? null));
    await pg.screenshot({ path: D + tipo + '_losa.png' });
    anota(tipo, 'losa: arrastrar un vértice', !!vtx && s0 !== s1, vtx ? '' : 'sin manija');
    // 9 · losa a mano: cuatro toques y cerrar tocando el primero
    await herr('aMano'); await espera(300);
    const cx = sv[2].x + sv[2].width * 0.62, cy = sv[2].y + sv[2].height * 0.5;
    for (const [dx, dy] of [[-90, 80], [90, 80], [90, -80], [-90, -80], [-90, 80]]) await toque(tipo, [cx + dx, cy + dy], { espera: 200 });
    await pg.screenshot({ path: D + tipo + '_amano.png' });
    const sm = await est(e => (e.proyecto.niveles.find(n => n.nombre === 'PB').silueta ?? []).length);
    anota(tipo, 'losa a mano: cuatro toques y cerrar', sm === 4, `${sm} vértices`);
    // 10 · editor de contornos: arrastrar el centro de un arco
    await pg.evaluate(async () => { const { estado } = await import('/src/ui/estado.ts'); estado.cambiar(p => { p.niveles.find(n => n.nombre === 'PB').silueta = [{ x: -10, y: -8, b: 0.25 }, { x: 10, y: -8 }, { x: 10, y: 8 }, { x: -10, y: 8 }]; }); });
    await espera(400);
    await boton(tipo, '.silueta-panel button:has-text("Herramientas CAD")'); await espera(600);
    const ah = await caja('[data-h="arco:0:0"]');
    if (ah) await toque(tipo, [ah[0], ah[1]]);
    const ch = await caja('[data-h="centro:0:0"]');
    const b0 = await pg.evaluate(() => document.querySelector('.contorno-panel')?.textContent?.match(/radio/) !== null);
    if (ch) await gesto(tipo, [[ch[0], ch[1]], [ch[0], ch[1] - 80]]);
    const rad = await pg.evaluate(() => { const i = [...document.querySelectorAll('.contorno-panel label')].find(l => l.textContent.startsWith('radio'))?.querySelector('input'); return i ? i.value : null; });
    anota(tipo, 'arco: elegir y arrastrar el centro', !!ah && !!ch && rad !== null && parseFloat(rad.replace(',', '.')) > 22, `radio ${rad}`);
    await pg.keyboard.press('Escape'); await espera(300);
    // 11 · mantener apretado un vértice de la losa (en el toque eso es el «clic derecho») y después arrastrarlo
    await pg.keyboard.press('Escape'); await espera(200);
    await herr('losa');
    await espera(400);
    const nv0 = await est(e => (e.proyecto.niveles.find(n => n.nombre === 'PB').silueta ?? []).length);
    const vt = await caja('svg.planta .manija-vertice');
    if (vt) {
      if (tipo === 'touch') { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: vt[0], y: vt[1], id: 1 }] }); await espera(900); for (let k = 1; k <= 5; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: vt[0] - k * 6, y: vt[1] - k * 4, id: 1 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else { await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: vt[0], y: vt[1], button: 'left', buttons: 1, clickCount: 1, pointerType: tipo }); await espera(900); for (let k = 1; k <= 5; k++) await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: vt[0] - k * 6, y: vt[1] - k * 4, button: 'left', buttons: 1, pointerType: tipo }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: vt[0] - 30, y: vt[1] - 20, button: 'left', buttons: 0, clickCount: 1, pointerType: tipo }); }
      await espera(400);
    }
    const nv1 = await est(e => (e.proyecto.niveles.find(n => n.nombre === 'PB').silueta ?? []).length);
    const menu = await pg.locator('.menu-contextual:not([hidden])').count();
    anota(tipo, 'mantener apretado un vértice no lo borra', !!vt && nv1 === nv0, `${nv0} → ${nv1} vértices${menu ? ' · se abrió un menú' : ''}`);
    await pg.keyboard.press('Escape'); await espera(200);
    await herr('elegir').catch(() => {});
    // 12 · pellizcar (solo con dos dedos)
    if (tipo === 'touch') {
      const svz = (await caja('svg.planta'))[2], cxz = svz.x + svz.width * 0.55, cyz = svz.y + svz.height * 0.5;
      const ancho0 = (await caja('[data-muro="M2"] polygon, [data-muro="M2"] rect'))[2].height;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cxz - 40, y: cyz, id: 1 }, { x: cxz + 40, y: cyz, id: 2 }] });
      for (let k = 1; k <= 8; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cxz - 40 - k * 10, y: cyz, id: 1 }, { x: cxz + 40 + k * 10, y: cyz, id: 2 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await espera(500);
      const ancho1 = (await caja('[data-muro="M2"] polygon, [data-muro="M2"] rect'))[2].height;
      const n0p = await est(e => e.proyecto.muros.length);
      anota(tipo, 'pellizcar acerca sin mover muros', ancho1 > ancho0 * 1.5, `alto de M2 ${ancho0.toFixed(0)} → ${ancho1.toFixed(0)} px · muros ${n0p}`);
    }
    // 13 · exoesqueleto 3D: tocar elige una barra; arrastrar gira sin elegir
    await pg.evaluate(async () => { const { estado } = await import('/src/ui/estado.ts'); const { EXO_POR_DEFECTO } = await import('/src/engine/exo.ts'); estado.cambiar(p => { p.exo = structuredClone(EXO_POR_DEFECTO); }); });
    await boton(tipo, ':text-is("Exoesqueleto"):visible'); await espera(800);
    await boton(tipo, 'button:has-text("Diseño 3D")'); await espera(1200);
    const lz = (await caja('.exo3d-lienzo canvas'))?.[2];
    let elegida = false;
    if (lz) for (let dx = -160; dx <= 160 && !elegida; dx += 10) for (let dy = -180; dy <= 180 && !elegida; dy += 30) { await toque(tipo, [lz.x + lz.width / 2 + dx, lz.y + lz.height / 2 + dy], { espera: 30 }); elegida = (await pg.locator('.exo3d-n').count()) > 0; }
    anota(tipo, 'exo 3D: tocar una barra la elige', elegida);
    if (lz) { await pg.keyboard.press('Escape'); await espera(200); const antes = await pg.locator('.exo3d-n').count(); await gesto(tipo, [[lz.x + lz.width * 0.3, lz.y + lz.height * 0.8], [lz.x + lz.width * 0.6, lz.y + lz.height * 0.75]]); const despues = await pg.locator('.exo3d-n').count(); anota(tipo, 'exo 3D: arrastrar gira y no elige', despues === 0, `${antes} → ${despues}`); }
    await pg.screenshot({ path: D + tipo + '.png' });
  }
  console.log('errores', JSON.stringify(errs.slice(0, 8)));
  require('fs').writeFileSync(D + 'res.json', JSON.stringify(res, null, 1));
  await b.close();
})();
