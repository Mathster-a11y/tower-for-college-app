/**
 * Cómo se ven los esquemas de Ecuaciones, en este navegador: piel, disposición y división generales, y lo que cada
 * tarjeta cambió con su menú (por método y capítulo). Lo usan la vista y la guía para imprimir.
 */
import type { Ajuste } from '../../esquemas';
import type { PreferenciasEsquema } from '../grafo';

/** piel, disposición y división generales, y lo que cada tarjeta cambió con su menú (por método y capítulo) */
const CLAVE_PREF = 'torre3d.esquemas.v1';
type Pref = PreferenciasEsquema & { tarjetas: Record<string, Record<string, Ajuste>> };
let prefMem: Pref | null = null;
export function preferencias(): Pref {
  if (prefMem) return prefMem;
  let o: Partial<Pref> = {};
  try { const t = localStorage.getItem(CLAVE_PREF); o = t ? JSON.parse(t) : {}; } catch { o = {}; }
  prefMem = {
    piel: o.piel === 'plano' ? 'plano' : 'circuito', modo: o.modo === 'v' ? 'v' : 'h', division: o.division === 'linea' ? 'linea' : 'barra', desplegar: o.desplegar === true,
    tarjetas: o.tarjetas && typeof o.tarjetas === 'object' ? o.tarjetas : {},
  };
  return prefMem;
}
export function guardarPreferencias() { try { localStorage.setItem(CLAVE_PREF, JSON.stringify(preferencias())); } catch { /* sin almacenamiento: duran hasta recargar */ } }
export function ajustarTarjeta(clave: string, id: string, a: Ajuste) {
  const t = preferencias().tarjetas, l = (t[clave] ??= {});
  if (Object.keys(a).length) l[id] = a; else delete l[id];
  if (!Object.keys(l).length) delete t[clave];
  guardarPreferencias();
}

/** lo que recibe vistaGrafo para un capítulo */
export const preferenciasDe = (metodo: string, capitulo: string): PreferenciasEsquema => {
  const p = preferencias();
  return { piel: p.piel, modo: p.modo, division: p.division, desplegar: p.desplegar, porTarjeta: p.tarjetas[`${metodo}/${capitulo}`] ?? {} };
};
