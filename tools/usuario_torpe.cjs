/**
 * Un usuario torpe con el mouse: aprieta, arrastra y escribe al azar (con semilla: la misma semilla repite lo mismo) en
 * todas las etapas. Después de cada acción controla que no haya errores de la página, que en pantalla no aparezca «NaN»,
 * «Infinity» ni «undefined» y que el proyecto que quedó guardado se pueda volver a abrir (el lector lo acepta). Al final
 * deshace todo y controla que la torre quede como al principio.
 *
 * Variables: EJEMPLO=gherkin|citicorp|34 arranca con esa torre; ZOOM=1.25 con la interfaz agrandada; METODO=cirsoc.
 *
 * Uso: con la app en marcha (npx vite --port 5191 --strictPort), `node tools/usuario_torpe.cjs [semilla] [segundos] [etapas]`.
 */
const { chromium } = require('playwright');
const URL = process.env.TORRE_URL ?? 'http://localhost:5191/';
let s = Number(process.argv[2] ?? 1) * 7919 + 13; const T = Number(process.argv[3] ?? 50) * 1000;
const ETAPAS = (process.argv[4] ?? 'diseno,viento,fuerzas,estabilidad,rigidez,rototrasl,flexion,exo,carta,resumen').split(',');
const ORDEN = ['diseno', 'viento', 'fuerzas', 'estabilidad', 'rigidez', 'rototrasl', 'flexion', 'exo', 'vista3d', 'carta', 'resumen'];
const az = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
const de = l => l[Math.floor(az() * l.length)];
// lo que saca de la app, baja archivos, cambia de proyecto o tarda (no es lo que se prueba acá)
const NO = /exportar|descargar|bajar|abrir \/|escribir planilla|ejemplo|torre nueva|nueva$|mis proyectos|imprimir|grabar|\.xlsx|\.pdf|pdf|powerpoint|↗|presentación|pantalla completa|simular|correr|sheets|tutorial|recorrido|deshacer|rehacer|borrar todo|vaciar|dimensionar|gpu|foto|copiar|fem|combinado/i;
const VALORES = ['0', '-3', '2,5', '1000', '', 'abc', '0,2', '12', '1.234,5', '-0,01', '7'];
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  let errs = []; const malos = []; const hist = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.dismiss().catch(() => {})); pg.on('popup', p => p.close().catch(() => {}));
  await pg.goto(URL);
  await pg.evaluate(e => { localStorage.clear(); localStorage.setItem('torre3d.indicaciones', '1'); localStorage.setItem('torre3d.etapa', e); }, ETAPAS[0]);
  if (process.env.ZOOM) await pg.evaluate(z => localStorage.setItem('torre3d.zoomUI', z), process.env.ZOOM);
  await pg.reload(); await pg.waitForTimeout(2000);
  if (process.env.EJEMPLO) { await pg.evaluate(i => document.getElementById(i).click(), { gherkin: 'b-ejemplo-gherkin', citicorp: 'b-ejemplo-citicorp-fachada', 34: 'b-ejemplo-34' }[process.env.EJEMPLO]); await pg.waitForTimeout(4000); }
  if (process.env.METODO) { await pg.evaluate(async m => { const { estado } = await import(performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes('/src/ui/estado.ts')) ?? '/src/ui/estado.ts'); estado.cambiar(() => { estado.proyecto.calculo = { ...estado.proyecto.calculo, metodo: m }; }); }, process.env.METODO); await pg.waitForTimeout(1500); }
  const leer = () => pg.evaluate(async () => { const { estado } = await import(performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes('/src/ui/estado.ts')) ?? '/src/ui/estado.ts'); return JSON.stringify(estado.proyecto); });
  const estados = new Set(); let noPudo = 0; const inicio = await leer(); const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < T) {
    n++; errs = [];
    const q = az(); let que = '';
    try {
      if (n % 20 === 1) { const e = de(ETAPAS); que = `etapa ${e}`; await pg.locator('#riel button').nth(ORDEN.indexOf(e)).click({ timeout: 800 }); const sp = pg.locator('#subpasos button, .dist-pasos button:visible'), k = await sp.count(); if (k) { await sp.nth(Math.floor(az() * k)).click({ timeout: 800 }); } await pg.locator('#panel .plegar-todas button', { hasText: 'Abrir todas' }).first().click({ timeout: 300 }).catch(() => {}); }
      else if (q < 0.5) {
        const l = await pg.evaluate(no => { const re = new RegExp(no, 'i'); return [...document.querySelectorAll('button, summary, input[type=checkbox], select')].map((x, i) => { x.dataset.torpe = i; return x; }).filter(x => { const r = x.getBoundingClientRect(); return x.offsetParent && !x.disabled && r.width > 4 && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && !x.closest('#riel') && !re.test((x.textContent || '') + ' ' + (x.title || '') + ' ' + (x.getAttribute('aria-label') || '')); }).map(x => ({ i: x.dataset.torpe, t: x.tagName, n: (x.textContent || x.getAttribute('aria-label') || x.id || '').trim().replace(/\s+/g, ' ').slice(0, 40) })); }, NO.source);
        const c = de(l); if (!c) continue; que = `${c.t === 'SELECT' ? 'elegir en' : 'clic en'} «${c.n}»`;
        const e = pg.locator(`[data-torpe="${c.i}"]`).first();
        if (c.t === 'SELECT') { const k = await e.evaluate(x => x.options.length); await e.selectOption({ index: Math.floor(az() * k) }, { timeout: 800 }); }
        else { const r = await e.boundingBox(); await pg.mouse.click(r.x + r.width / 2, r.y + r.height / 2); }
      } else if (q < 0.68) {
        const l = await pg.evaluate(() => [...document.querySelectorAll('input:not([type]), input[type=text], input[type=number]')].map((x, i) => { x.dataset.torpe = 'i' + i; return x; }).filter(x => { const r = x.getBoundingClientRect(); return x.offsetParent && !x.disabled && !x.readOnly && r.top >= 0 && r.bottom <= innerHeight; }).map(x => ({ i: x.dataset.torpe, n: x.id || x.closest('label')?.textContent?.trim().slice(0, 30) || x.getAttribute('aria-label') || x.title?.slice(0, 40) || '' })));
        const c = de(l); if (!c) continue; const v = de(VALORES); que = `escribir «${v}» en «${c.n}»`;
        const e = pg.locator(`[data-torpe="${c.i}"]`).first(); await e.click({ timeout: 800 }); await e.fill(v, { timeout: 800 }); await pg.keyboard.press(az() < 0.7 ? 'Enter' : 'Tab');
      } else {
        const r = await pg.locator('#lienzo').boundingBox(); const P = () => [r.x + 20 + az() * (r.width - 40), r.y + 150 + az() * (r.height - 200)];
        const a = P(), z = P();
        if (q < 0.85) { que = `clic en el dibujo ${a.map(Math.round)}`; await pg.mouse.click(...a, { clickCount: az() < 0.2 ? 2 : 1, button: az() < 0.1 ? 'right' : 'left' }); }
        else { que = `arrastrar ${a.map(Math.round)} → ${z.map(Math.round)}`; await pg.mouse.move(...a); await pg.mouse.down(); await pg.mouse.move((a[0] + z[0]) / 2, (a[1] + z[1]) / 2, { steps: 3 }); await pg.mouse.move(...z, { steps: 3 }); await pg.mouse.up(); }
        if (az() < 0.1) { const k = de(['Escape', 'Delete', 'Enter', 'ArrowLeft', 'Control+z', 'Control+y', 'Control+d', 'Control+a']); que += ` + ${k}`; await pg.keyboard.press(k); }
      }
    } catch (e) { que += ' (no se pudo)'; noPudo++; }
    await pg.waitForTimeout(60); hist.push(que);
    const r = await pg.evaluate(async () => {
      const { estado } = await import(performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes('/src/ui/estado.ts')) ?? '/src/ui/estado.ts'); const { leerProyecto } = await import('/src/engine/lector.ts');
      const txt = JSON.stringify(estado.proyecto), l = leerProyecto(txt); let hu = 0; for (let i = 0; i < txt.length; i++) hu = (hu * 31 + txt.charCodeAt(i)) | 0; const t = document.body.innerText.match(/.{0,40}\b(NaN|Infinity|undefined)\b.{0,20}|\[object .{0,20}/);
      return { hu, lector: l.ok ? '' : l.errores.join(' · '), texto: t ? t[0].replace(/\s+/g, ' ') : '', dialogo: document.querySelector('dialog[open]')?.innerText.slice(0, 60) ?? '' };
    }).catch(e => ({ lector: '', texto: '', dialogo: '', roto: e.message }));
    if (r.hu !== undefined) estados.add(r.hu);
    for (const [k, v] of [['ERROR', errs[0]], ['NO SE PODRÍA REABRIR', r.lector], ['TEXTO', r.texto], ['ROTO', r.roto]]) if (v && !malos.includes(k + v)) { malos.push(k + v); console.log(`MAL ${k}: ${String(v).slice(0, 240)}\n    después de: ${hist.slice(-4).join(' → ')}`); }
    if (r.dialogo && az() < 0.5) await pg.keyboard.press('Escape');
  }
  await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape');
  await pg.evaluate(async () => { const { estado } = await import(performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes('/src/ui/estado.ts')) ?? '/src/ui/estado.ts'); let k = 0; while (estado.puedeDeshacer && k++ < 2000) estado.deshacer(); });
  const fin = await leer();
  // (el historial tiene un tope de pasos: si la torre no vuelve al principio se dice qué quedó distinto)
  const dif = (a, z, k = '') => (typeof a !== 'object' || !a || typeof z !== 'object' || !z) ? (a !== z ? [`${k}: ${JSON.stringify(a)}→${JSON.stringify(z)}`.slice(0, 120)] : []) : [...new Set([...Object.keys(a), ...Object.keys(z)])].flatMap(q => dif(a[q], z[q], `${k}.${q}`));
  const d = dif(JSON.parse(inicio), JSON.parse(fin));
  console.log(`semilla ${process.argv[2] ?? 1}: ${n} acciones (${noPudo} no se pudieron), ${estados.size} torres distintas, ${malos.length} problemas; al deshacer todo ${d.length ? `quedan ${d.length} diferencias: ${d.slice(0, 4).join(' | ')}` : 'vuelve al principio'}`);
  await b.close();
})();
