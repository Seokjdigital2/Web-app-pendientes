// Lógica pura del Gantt de clientes, portada de la pestaña #gx del panel original.
import { colorForClient, nextOccurrence } from './logic.js';

export const DAY = 86400000;
export const N = 35; // ventana de 5 semanas (escala "día", compatibilidad hacia atrás)

// Escalas de zoom del cronograma: cambian solo cuántos días caben en pantalla
// y el ancho de cada día en px — nunca las fechas reales de las tareas, que
// siempre se posicionan con el mismo cálculo (días reales * pxPerDay).
export const SCALES = {
  dia: { label: 'Día', pxPerDay: 28, days: 35 },
  semana: { label: 'Semana', pxPerDay: 40 / 7, days: 12 * 7 },
  mes: { label: 'Mes', pxPerDay: 90 / 30, days: 365 },
};
const MON = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const DOW = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
// "Bloqueado" no es un estatus que se elige a mano: se calcula solo, a
// partir de "Depende de" + que esa otra actividad no esté Hecho (ver
// `dependencyPending` en GanttTab.jsx). Por eso no vive en esta lista.
export const STATUSES = ['Pendiente', 'En proceso', 'En aprobación', 'Pospuesto', 'Hecho'];
export const SKEY = { Pendiente: 'p', 'En proceso': 'e', 'En aprobación': 'a', Hecho: 'h', 'Por confirmar': 'c', Pospuesto: 'x', Cancelado: 'x' };
const DN = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

// PMO multidisciplinario (KJ Publicidad): tipos de proyecto, prioridad y
// taxonomía de categorías por fase (antes/durante/después), definidas con
// el cliente para que el Gantt razone como un consejero de operación, no
// solo como una lista de tareas.
export const PROJECT_TYPES = ['SEO', 'RRSS', 'Diseño Web', 'Ads/SEM', 'Interno'];

export const PRIORITIES = [
  ['1', '1 · Inamovible'],
  ['2', '2 · Importante'],
  ['3', '3 · Movible'],
];

export const FREQ_LABELS = [
  ['', 'One-shot'],
  ['Diaria', 'Diaria'],
  ['Semanal', 'Semanal'],
  ['Quincenal', 'Quincenal'],
  ['Mensual', 'Mensual'],
  ['Trimestral', 'Trimestral'],
  ['Mensual (1er lunes)', 'Mensual · 1er lunes'],
];

// Horas en incrementos fijos de 15 minutos — nada de valores como .33 o .67.
export function formatHours(h) {
  const n = Number(h);
  if (!n) return '';
  const totalMin = Math.round(n * 60);
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  if (hh === 0) return `${mm}m`;
  if (mm === 0) return `${hh}h`;
  return `${hh}h${mm}`;
}
export const HOUR_OPTIONS = [
  ['', '—'],
  ['0.25', '15m'],
  ['0.5', '30m'],
  ['0.75', '45m'],
  ['1', '1h'],
  ['1.25', '1h15'],
  ['1.5', '1h30'],
  ['1.75', '1h45'],
  ['2', '2h'],
  ['2.5', '2h30'],
  ['3', '3h'],
  ['3.5', '3h30'],
  ['4', '4h'],
  ['5', '5h'],
  ['6', '6h'],
  ['8', '8h'],
];

export const CATEGORY_TAXONOMY = {
  Antes: ['Alta de cuentas', 'Brief', 'Contrato/NDA', 'Onboarding'],
  SEO: ['Estrategia', 'On-page', 'Blog', 'Técnico SEO', 'Link building', 'Publicación'],
  RRSS: ['Estrategia', 'Guion', 'Producción', 'Edición', 'Publicación', 'Community'],
  'Diseño Web': ['Estrategia', 'UX/Wireframe', 'UI Diseño', 'Desarrollo', 'QA', 'Publicación'],
  'Ads/SEM': ['Configurar cuenta', 'Estrategia Ads', 'Creativos Ads', 'Config. campaña', 'Optimización Ads'],
  Interno: ['Prospección', 'Estrategia', 'On-page', 'Blog', 'Técnico SEO', 'Link building', 'Publicación'],
  Después: ['Weekly/Revisión', 'Reporte', 'Métricas', 'Cobranza'],
};

export function categoriesFor(projectType) {
  return [...(CATEGORY_TAXONOMY.Antes || []), ...(CATEGORY_TAXONOMY[projectType] || []), ...(CATEGORY_TAXONOMY.Después || [])];
}

export function allCategoryOptions() {
  const seen = new Set();
  Object.values(CATEGORY_TAXONOMY).forEach((list) => list.forEach((c) => seen.add(c)));
  return [...seen];
}

export const OBJECTIVE_TEMPLATES = {
  SEO: 'Aumentar tráfico orgánico y mejorar el posicionamiento de las páginas/productos pilar definidos en la estrategia, medido contra la línea base del trimestre anterior.',
  RRSS: 'Aumentar alcance, seguidores y engagement de forma sostenida, con retención de audiencia medida mes a mes.',
  'Diseño Web': 'Tener un sitio funcional, rápido y bien conectado con SEO y RRSS.',
  'Ads/SEM': 'Generar conversiones (leads o ventas) a un costo por resultado dentro del rango acordado con el cliente.',
  Interno: 'Mantener la operación y prospección de la agencia alineadas a sus metas de crecimiento.',
};

export const METRIC_OPTIONS = [
  'Tráfico orgánico',
  'Posicionamiento / Ranking de keywords',
  'Link building publicado',
  'Alcance / Reach',
  'Engagement',
  'Leads / Conversión',
  'CTR / CPC / CPA',
  'Tráfico al sitio / Core Web Vitals',
  'Entregado a tiempo',
  'Aprobado sin retrabajo',
  'Ventas / Ingresos',
];

// "Depende de" ahora admite varias tareas anteriores (antes solo una). Una
// tarea vieja que todavía no tenga `dependsOnIds` migrado se trata como si
// tuviera un arreglo de un solo elemento con su `dependsOn` legado.
export function dependsOnIdsOf(t) {
  if (Array.isArray(t.dependsOnIds) && t.dependsOnIds.length) return t.dependsOnIds;
  return t.dependsOn ? [t.dependsOn] : [];
}

// Las dependencias de `t` (de la lista `siblingTasks`, normalmente del mismo
// cliente) que todavía no están Hecho — si hay al menos una, `t` está
// bloqueada. Enlazar siempre va "hacia adelante" (de la tarea anterior a la
// siguiente), así que una tarea puede tener varias anteriores (fan-in) pero
// el enlace mismo se crea arrastrando desde cada anterior hacia ésta.
export function blockingDependencies(t, siblingTasks) {
  return dependsOnIdsOf(t)
    .map((id) => siblingTasks.find((x) => x.id === id))
    .filter((dep) => dep && dep.status !== 'Hecho');
}

// Una tarea está "atrasada" en cuanto pasa su fecha de entrega sin estar en
// Hecho — sin margen de gracia (regla acordada para la revisión de viernes).
export function isOverdue(t, todayISO) {
  if (!t.end || t.status === 'Hecho' || t.status === 'Pospuesto') return false;
  // Toda recurrente (diaria, semanal, quincenal, mensual) se queda en una
  // sola fila colapsada (ver panelTasks) que muestra la fecha del día más
  // viejo sin marcar — eso no es "atraso" real, es solo que todavía no se
  // marca el día en curso.
  if (t.freq) return false;
  return t.end < todayISO;
}

function p2(n) {
  return (n < 10 ? '0' : '') + n;
}
export function U(s) {
  const a = s.split('-').map(Number);
  return Date.UTC(a[0], a[1] - 1, a[2]);
}
export function dm(ms) {
  const d = new Date(ms);
  return d.getUTCDate() + ' ' + MON[d.getUTCMonth()];
}
export function fmt(s) {
  return dm(U(s));
}
export function fmtY(s) {
  const d = new Date(U(s));
  return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
}
export function todayStr() {
  const n = new Date();
  return n.getFullYear() + '-' + p2(n.getMonth() + 1) + '-' + p2(n.getDate());
}
export function mondayMs(ms) {
  const d = new Date(ms);
  return ms - ((d.getUTCDay() + 6) % 7) * DAY;
}

export function colorOf(c) {
  return colorForClient(c.name) || c.color || '#6b6f8a';
}
export function onColor(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#fff';
  const n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#1A1B4B' : '#ffffff';
}

export function span(t, winStart, windowDays = N) {
  if (t.occ) {
    const ks = Object.keys(t.occ).sort();
    const i0 = (U(ks[0] || t.start) - winStart) / DAY;
    return { s: i0, e: i0, out: !ks.length };
  }
  if (!t.start) return null;
  const s = (U(t.start) - winStart) / DAY;
  const e = t.milestone ? s : t.end ? (U(t.end) - winStart) / DAY : windowDays - 1;
  return { s, e, out: e < 0 || s > windowDays - 1 };
}
export function datesText(t) {
  if (t.occ) return t.rule;
  if (!t.start) return 'sin fecha';
  if (t.milestone || t.end === t.start) return fmt(t.start);
  return t.end ? fmt(t.start) + ' → ' + fmt(t.end) : 'desde ' + fmt(t.start);
}

function nk(x) {
  return String(x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
export function peopleOf(resp) {
  const out = [];
  const seen = {};
  String(resp || '').split(/[.;,]/).forEach((seg) => {
    seg = seg.split(':')[0].trim();
    seg.split(/\s+y\s+/).forEach((part) => {
      const w = part.trim().split(/\s+/)[0];
      if (!w || !/^[A-ZÁÉÍÓÚÑ]/.test(w)) return;
      let lab = w.toUpperCase() === w && w.length <= 4 ? w.charAt(0) + w.slice(1).toLowerCase() : w;
      let k = nk(lab);
      if (k === 'alitzel') { k = 'ali'; lab = 'Ali'; }
      if (k === 'lau') { k = 'laura'; lab = 'Laura'; }
      if (seen[k]) return;
      seen[k] = 1;
      out.push({ k, label: lab });
    });
  });
  return out;
}
export function isMine(resp) {
  return peopleOf(resp).some((p) => p.k === 'ali');
}

export function slug(n) {
  return String(n).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function isoOf(ms) {
  const d = new Date(ms);
  return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
}
export function isDate(x) {
  return /^\d{4}-\d{2}-\d{2}$/.test(x || '');
}

// Horas de una tarea en un día puntual: si esa fecha tiene su propio valor
// en `dailyHours` (tarea de varios días con horas distintas por día), se usa
// ese; si no, se usa el valor plano `hours` como default para todos los días.
export function hoursOnDay(t, dateISO) {
  if (t.dailyHours && Object.prototype.hasOwnProperty.call(t.dailyHours, dateISO)) {
    return Number(t.dailyHours[dateISO]) || 0;
  }
  return Number(t.hours) || 0;
}

export function ruleText(freq, dates) {
  const f = String(freq || '').toLowerCase();
  if (f === 'diaria') return 'Diaria · lun–vie';
  if (f === 'semanal' || f === 'quincenal') {
    const seen = {};
    const names = [];
    dates.forEach((d) => {
      const n = DN[new Date(U(d)).getUTCDay()];
      if (!seen[n]) { seen[n] = 1; names.push(n); }
    });
    return (f === 'semanal' ? 'Semanal' : 'Cada 15 días') + ' · ' + names.join(' y ');
  }
  if (f === 'mensual (1er lunes)') return 'Mensual · 1er lunes';
  if (f === 'mensual' && dates[0]) return 'Mensual · día ' + Number(dates[0].slice(8));
  return String(freq || '');
}

const HIDE = { 'ZE-Scooters': 1, Traxión: 1, BICIEXPO: 1, 'Sistemas Internos': 1, Cuentas: 1, 'KJ Publicidad': 1, SOAINT: 1 };

export function panelItems(items) {
  return items.filter((i) => i.client && String(i.id).indexOf('g-') !== 0 && !i.isHistory);
}
export function allPanel(items) {
  return items.filter((i) => i.client && String(i.id).indexOf('g-') !== 0);
}

export function allClients(clients, items) {
  const out = clients.filter((c) => !HIDE[c.name]);
  const names = {};
  out.forEach((c) => { names[c.name] = 1; });
  const extra = {};
  panelItems(items).forEach((i) => { if (!names[i.client] && !HIDE[i.client]) extra[i.client] = 1; });
  Object.keys(extra).sort().forEach((n, k) => out.push({ id: 'p:' + slug(n), name: n, order: 900 + k, virtual: true }));
  return out;
}

export function panelTasks(c, items, winStart, nextOcc, windowDays = N) {
  const wS = isoOf(winStart);
  const wE = isoOf(winStart + (windowDays - 1) * DAY);
  const mine = allPanel(items).filter((i) => i.client === c.name);
  const groups = {};
  const order = [];
  mine.forEach((i) => {
    const lb = /link\s*building/i.test(i.activity || '');
    const k = lb ? 'id:' + i.id : 'act:' + (i.activity || '').trim().toLowerCase();
    if (!groups[k]) { groups[k] = []; order.push(k); }
    groups[k].push(i);
  });
  const out = [];
  order.forEach((k) => {
    const g = groups[k];
    const rec = g.filter((i) => i.freq && !i.isHistory && isDate(i.date));
    if (!rec.length) {
      g.forEach((i) => {
        if (i.isHistory) return;
        const d = isDate(i.date) ? i.date : '';
        out.push({
          id: 'p-' + i.id, panel: true, client: c.id, activity: i.activity, resp: i.resp, status: i.status || 'Pendiente', start: d, end: d,
          note: i.desc || '', doc: i.doc || '', category: i.category || '', deliverable: i.deliverable || '', dateKind: 'agreed',
          projectType: i.projectType || '', priority: i.p || '2', objectiveGeneral: i.objectiveGeneral || '', objectiveParticular: i.objectiveParticular || '', freq: i.freq || '', dependsOn: i.dependsOn || '', reviewDate: i.reviewDate || '', metric: i.metric || '',
        });
      });
      return;
    }
    const first = rec[0];
    const isDaily = String(first.freq || '').toLowerCase() === 'diaria';

    // Filas que ya existen para alguna fecha concreta de esta serie: la
    // plantilla misma (su propia fecha) y cualquier ocurrencia puntual ya
    // guardada (is_history, creada al editar un estatus/horas de una
    // semana/mes en particular). Si coinciden en la misma fecha, la
    // ocurrencia puntual gana sobre la plantilla.
    const byDate = {};
    g.forEach((i) => { if (!i.isHistory && isDate(i.date)) byDate[i.date] = i; });
    g.forEach((i) => { if (i.isHistory && isDate(i.date)) byDate[i.date] = i; });

    const dates = new Set(Object.keys(byDate).filter((d) => d >= wS && d <= wE));
    rec.forEach((i) => {
      let x = i.date;
      let n = 0;
      while (n++ < 800) {
        x = nextOcc(x, i.freq);
        if (!x || x > wE) break;
        if (isDaily) {
          const w = new Date(U(x)).getUTCDay();
          if (w === 0 || w === 6) continue;
        }
        if (x >= wS) dates.add(x);
      }
    });

    // Toda recurrente (diaria, semanal, quincenal o mensual) se queda
    // colapsada en una sola fila fija — si no, serían demasiadas filas; el
    // histórico por fecha vive en el mismo lugar de siempre (occ), sin fila
    // propia por ocurrencia.
    const occ = {};
    [...dates].sort().forEach((d) => {
      const row = byDate[d];
      // Las horas por ocurrencia también se pueden sobreescribir (misma fila
      // histórica is_history que ya guarda el estatus de esa fecha en
      // particular) — si esa fecha no tiene su propia fila, cae al default
      // de la plantilla (first.hours).
      occ[d] = { status: row ? row.status || (row.isHistory ? 'Hecho' : 'Pendiente') : 'Pendiente', hours: row && row.hours ? row.hours : first.hours };
    });
    const lb2 = /link\s*building/i.test(first.activity || '');
    const rule = ruleText(first.freq, rec.map((i) => i.date));
    const ds = Object.keys(occ).sort();
    const base = rec.map((i) => i.date).sort()[0];
    out.push({
      id: 'p-' + first.id, panel: true, ro: true, client: c.id,
      activity: lb2 && first.desc ? first.activity + ' — ' + first.desc : first.activity,
      resp: first.resp, status: (ds[0] && occ[ds[0]]?.status) || 'Pendiente', start: ds[0] || base, end: ds[0] || base,
      occ, rule: '↻ ' + rule, note: lb2 ? '' : first.desc || '', doc: first.doc || '', category: first.category || '', deliverable: first.deliverable || '', dateKind: 'agreed',
      projectType: first.projectType || '', priority: first.p || '2', objectiveGeneral: first.objectiveGeneral || '', objectiveParticular: first.objectiveParticular || '', freq: first.freq || '', dependsOn: first.dependsOn || '', reviewDate: first.reviewDate || '', metric: first.metric || '', hours: first.hours || '',
    });
  });
  return out;
}

// Tareas (tabla `tasks`, con rango start/end) marcadas con freq: a diferencia
// de los pendientes del panel (que colapsan a una sola fila con cuadritos),
// aquí cada ciclo futuro se proyecta como una barra propia — se preserva la
// duración (end - start) del bloque original, y la fecha se aproxima con el
// mismo `nextOccurrence` que usan los recurrentes del panel, para que cada
// mes caiga "en el mismo sentido" aunque el día de semana cambie. Son filas
// virtuales (no existen en la base) — no se pueden editar ni borrar como una
// tarea normal.
export function projectRecurringTasks(list, winStart, windowDays = N) {
  const wS = isoOf(winStart);
  const wE = isoOf(winStart + (windowDays - 1) * DAY);
  const out = [];
  list.forEach((t) => {
    if (!t.freq || !isDate(t.start)) return;
    const duration = t.end && isDate(t.end) ? Math.round((U(t.end) - U(t.start)) / DAY) : 0;
    let x = t.start;
    let n = 0;
    while (n++ < 60) {
      x = nextOccurrence(x, t.freq);
      if (!x || x > wE) break;
      if (x < wS) continue;
      const newEnd = isoOf(U(x) + duration * DAY);
      out.push({ ...t, id: t.id + '__occ-' + x, start: x, end: newEnd, virtualOccurrence: true });
    }
  });
  return out;
}

export function tasksOf(cid, clients, items, tasks, winStart, windowDays = N) {
  const c = allClients(clients, items).find((x) => x.id === cid);
  const own = tasks.filter((t) => t.client === cid);
  const projected = projectRecurringTasks(own, winStart, windowDays);
  return c ? own.concat(projected).concat(panelTasks(c, items, winStart, nextOccurrence, windowDays)) : own.concat(projected);
}

// Rango real [minStart,maxEnd] (en ms) de una lista de tareas con fecha, para
// "ver proyecto completo". Ignora tareas sin fecha de inicio.
export function fullRangeOf(list) {
  let min = null;
  let max = null;
  list.forEach((t) => {
    if (!t.start) return;
    const s = U(t.start);
    const e = U(t.end || t.start);
    if (min === null || s < min) min = s;
    if (max === null || e > max) max = e;
  });
  return min === null ? null : { min, max };
}

export function byStart(a, b) {
  return (a.start || '').localeCompare(b.start || '') || (a.end || '9').localeCompare(b.end || '9');
}

// Horas comprometidas por cliente, semana por semana (lunes-domingo), a
// partir de hoy — para la sección "Por cliente" del Tiempo. Reusa el mismo
// criterio que la cuadrícula de horas del Gantt: la misma hora se cuenta
// cada día que la tarea/ocurrencia cubre, y lo Hecho no cuenta.
export function weeklyHoursByClient(clients, items, tasks, weeksCount = 6, startISO = todayStr(), personId = null) {
  const winStart = mondayMs(U(startISO));
  const windowDays = weeksCount * 7;
  const CL = allClients(clients, items).filter((c) => c.id !== 'super');

  const weekRanges = [];
  for (let w = 0; w < weeksCount; w++) {
    const s = winStart + w * 7 * DAY;
    weekRanges.push({ start: s, end: s + 6 * DAY, label: `Sem ${w + 1}`, range: `${dm(s)} – ${dm(s + 6 * DAY)}` });
  }

  const weekTotals = new Array(weeksCount).fill(0);
  const perClient = [];

  CL.forEach((c) => {
    const own = tasksOf(c.id, clients, items, tasks, winStart, windowDays);
    const weeks = new Array(weeksCount).fill(0);
    own.forEach((t) => {
      if (t.status === 'Hecho') return;
      if (personId && !taskMatchesPerson(t, personId)) return;
      if (t.occ) {
        Object.keys(t.occ).forEach((d) => {
          const hh = Number(t.occ[d].hours) || 0;
          if (!hh) return;
          const i = Math.floor((U(d) - winStart) / DAY);
          if (i >= 0 && i < windowDays) weeks[Math.floor(i / 7)] += hh;
        });
        return;
      }
      if (!t.start) return;
      const sp = span(t, winStart, windowDays);
      if (!sp || sp.out) return;
      const s0 = Math.max(sp.s, 0);
      const e0 = Math.min(sp.e, windowDays - 1);
      for (let i = s0; i <= e0; i++) {
        const hh = hoursOnDay(t, isoOf(winStart + i * DAY));
        if (hh) weeks[Math.floor(i / 7)] += hh;
      }
    });
    const total = weeks.reduce((a, b) => a + b, 0);
    weeks.forEach((h, i) => { weekTotals[i] += h; });
    if (total > 0) perClient.push({ id: c.id, name: c.name, color: colorOf(c), weeks, total });
  });

  return { weekRanges, perClient, weekTotals, grandTotal: weekTotals.reduce((a, b) => a + b, 0) };
}

// Las recurrentes (freq) siempre van fijas hasta arriba de cada cliente, en
// orden alfabético (posición estable, no se mueven con la fecha); el resto
// de actividades (variables / agregadas) van después, por fecha.
export function byRecurringThenStart(a, b) {
  const ra = a.freq ? 0 : 1;
  const rb = b.freq ? 0 : 1;
  if (ra !== rb) return ra - rb;
  if (ra === 0) return String(a.activity || '').localeCompare(String(b.activity || ''));
  return byStart(a, b);
}

// Ocurrencias de todas las tareas reales del Gantt (+ sintéticas del panel)
// de todos los clientes, agrupadas por día, para el Calendario unificado.
// Cada tarea con fecha se "ancla" en su fecha de entrega (o inicio si no
// tiene entrega); las recurrentes usan sus ocurrencias proyectadas (occ).
export function calendarOccurrences(clients, items, tasks, startISO, endISO) {
  const winStart = U(startISO);
  const windowDays = Math.round((U(endISO) - winStart) / DAY) + 1;
  const map = {};
  function add(dateISO, task, client) {
    if (!dateISO || dateISO < startISO || dateISO > endISO) return;
    (map[dateISO] = map[dateISO] || []).push({ ...task, clientName: client.name, clientColor: colorOf(client) });
  }
  allClients(clients, items).forEach((c) => {
    tasksOf(c.id, clients, items, tasks, winStart, windowDays).forEach((t) => {
      if (t.occ) {
        Object.keys(t.occ).forEach((d) => add(d, { ...t, status: t.occ[d].status }, c));
      } else {
        add(t.end || t.start, t, c);
      }
    });
  });
  return map;
}

// ---- Pestaña Tiempo: cuántas horas de cada persona se van en qué, para
// poder decidir si hay margen para proyectos nuevos. Jornada de referencia
// de todo el equipo de KJ (mismo default 8h/día · 40h/semana para todos;
// ajústalo aquí si alguien trabaja medio tiempo u otro horario).
export const PEOPLE_CAPACITY = {
  ali: { label: 'Ali', hoursPerDay: 8, hoursPerWeek: 40 },
  alin: { label: 'Alin', hoursPerDay: 8, hoursPerWeek: 40 },
  lalo: { label: 'Lalo', hoursPerDay: 8, hoursPerWeek: 40 },
  alejandro: { label: 'Alejandro', hoursPerDay: 8, hoursPerWeek: 40 },
  laura: { label: 'Laura', hoursPerDay: 8, hoursPerWeek: 40 },
  elena: { label: 'Elena', hoursPerDay: 8, hoursPerWeek: 40 },
};

// Equipo interno de KJ (no clientes): usado tanto para el acceso rápido del
// Gantt (filtra por nombre/label) como para el filtro por perfil del
// Calendario y para dar de alta el catálogo base de personas (ver
// ensureCoreTeam en lib/store.js) — una sola fuente para los 6 integrantes.
export const KJ_TEAM = ['Ali', 'Alin', 'Lalo', 'Alejandro', 'Laura', 'Elena'];
export const KJ_TEAM_IDS = { Ali: 'ali', Alin: 'alin', Lalo: 'lalo', Alejandro: 'alejandro', Laura: 'laura', Elena: 'elena' };

export function taskMatchesPerson(t, personId) {
  if (Array.isArray(t.assigneeIds) && t.assigneeIds.length) return t.assigneeIds.includes(personId);
  return peopleOf(t.resp).some((p) => p.k === personId);
}

export function weekRange(dateISO = todayStr()) {
  const mon = mondayMs(U(dateISO));
  return { start: isoOf(mon), end: isoOf(mon + 6 * DAY) };
}

export function monthRange(dateISO = todayStr()) {
  const d = new Date(U(dateISO));
  const first = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const last = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0);
  return { start: isoOf(first), end: isoOf(last) };
}

// Horas hábiles (lun–vie) de referencia dentro de un rango de fechas, para
// comparar "horas comprometidas" contra una jornada diaria.
export function businessHoursInRange(startISO, endISO, hoursPerDay) {
  let days = 0;
  let x = startISO;
  let n = 0;
  while (x <= endISO && n++ < 400) {
    const w = new Date(U(x)).getUTCDay();
    if (w !== 0 && w !== 6) days++;
    x = isoOf(U(x) + DAY);
  }
  return days * hoursPerDay;
}

// Resumen de horas comprometidas de una persona en [startISO,endISO]: fijo
// (recurrente) vs. proyectos (one-shot), y desglose por cliente — lo que
// necesita alguien que NO es la persona (ej. Alejandro) para decidir si
// hay margen para tomar más proyectos, solo viendo el panel.
export function computeTimeSummary(personId, startISO, endISO, clients, items, tasks) {
  const winStart = U(startISO);
  const windowDays = Math.round((U(endISO) - winStart) / DAY) + 1;
  const byClient = {};
  let fijo = 0;
  let proyecto = 0;

  allClients(clients, items).forEach((c) => {
    tasksOf(c.id, clients, items, tasks, winStart, windowDays).forEach((t) => {
      if (!taskMatchesPerson(t, personId)) return;
      let hoursInPeriod = 0;
      if (t.occ) {
        Object.keys(t.occ).forEach((d) => {
          if (d >= startISO && d <= endISO) hoursInPeriod += Number(t.occ[d].hours) || 0;
        });
      } else if (t.start) {
        const sp = span(t, winStart, windowDays);
        if (sp && !sp.out) {
          const s0 = Math.max(sp.s, 0);
          const e0 = Math.min(sp.e, windowDays - 1);
          for (let i = s0; i <= e0; i++) {
            const d = isoOf(winStart + i * DAY);
            if (d >= startISO && d <= endISO) hoursInPeriod += hoursOnDay(t, d);
          }
        }
      }
      if (!hoursInPeriod) return;
      if (t.freq) fijo += hoursInPeriod; else proyecto += hoursInPeriod;
      byClient[c.name] = (byClient[c.name] || 0) + hoursInPeriod;
    });
  });

  const total = fijo + proyecto;
  const clientBreakdown = Object.entries(byClient)
    .map(([name, hours]) => ({ name, hours, pct: total ? Math.round((hours / total) * 100) : 0 }))
    .sort((a, b) => b.hours - a.hours);

  return { fijo, proyecto, total, clientBreakdown };
}
