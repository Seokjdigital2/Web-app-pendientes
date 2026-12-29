// Corrección puntual: el viernes 4 de diciembre de 2026 se habían quedado
// programadas actividades de Ali que en realidad no se trabajaron ese día.
// Este script:
//   1) Busca todas las actividades (tasks + items) de Ali fechadas 2026-12-04.
//   2) Las deja sin fecha y en estatus "Pendiente" (vuelven al backlog para
//      acomodarlas esta semana).
//   3) Crea las 3 actividades que sí se trabajaron de verdad:
//        - LAU LEÓN / UTMs · GA4           — 4h — 2026-12-04 — Ali — Hecho
//        - KJ SEO / Corregir Conexión GTM - CMS — 1h — 2026-12-04 — Ali — Hecho
//        - KJ SEO / Corregir Conexión GTM - CMS — 1h — 2026-12-07 — Ali — Hecho
//
// Uso:
//   DATABASE_URL="..." node scripts/fix-2026-12-04-ali.mjs            -> dry run (solo muestra qué cambiaría)
//   DATABASE_URL="..." node scripts/fix-2026-12-04-ali.mjs --apply    -> aplica los cambios de verdad
//
// Es seguro volver a correrlo: si ya no quedan actividades de Ali en esa
// fecha, el paso 1-2 simplemente no encuentra nada; y antes de crear cada una
// de las 3 actividades de abajo revisa que no exista ya una igual (mismo
// cliente + actividad + fecha + responsable) para no duplicarla.

import { neon } from '@neondatabase/serverless';
import { taskMatchesPerson, peopleOf } from '../lib/gantt.js';

const APPLY = process.argv.includes('--apply');
const TARGET_DATE = '2026-12-04';
const TODAY = '2026-12-07';
const PERSON_ID = 'ali';

function taskRowToLogical(r) {
  return {
    id: r.id,
    resp: r.resp || '',
    assigneeIds: Array.isArray(r.assignee_ids) ? r.assignee_ids : [],
  };
}

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('Falta DATABASE_URL en el entorno. Ejemplo: DATABASE_URL="..." node scripts/fix-2026-12-04-ali.mjs');
    process.exit(1);
  }
  const sql = neon(process.env.DATABASE_URL);

  const tasks = await sql('SELECT * FROM tasks WHERE start = $1', [TARGET_DATE]);
  const aliTasks = tasks.filter((t) => taskMatchesPerson(taskRowToLogical(t), PERSON_ID));

  const items = await sql('SELECT * FROM items WHERE date = $1', [TARGET_DATE]);
  const aliItems = items.filter((i) => peopleOf(i.resp || '').some((p) => p.k === PERSON_ID));

  console.log(`Actividades de Ali en ${TARGET_DATE}:`);
  console.log(`  tasks: ${aliTasks.length}`);
  aliTasks.forEach((t) => console.log(`    - [${t.id}] ${t.client} / ${t.activity} (status=${t.status}, hours=${t.hours})`));
  console.log(`  items: ${aliItems.length}`);
  aliItems.forEach((i) => console.log(`    - [${i.id}] ${i.client} / ${i.activity} (status=${i.status}, hours=${i.hours}, isHistory=${i.is_history})`));

  if (!APPLY) {
    console.log('\nDRY RUN: no se modificó nada todavía.');
    console.log('Revisa la lista de arriba y, si se ve bien, vuelve a correr agregando --apply.');
    return;
  }

  for (const t of aliTasks) {
    await sql(
      `UPDATE tasks SET start='', "end"='', status='Pendiente', progress=0, updated_at=now() WHERE id=$1`,
      [t.id]
    );
  }
  for (const i of aliItems) {
    if (i.is_history) {
      await sql('DELETE FROM items WHERE id=$1', [i.id]);
    } else {
      await sql(`UPDATE items SET date='', status='Pendiente', updated_at=now() WHERE id=$1`, [i.id]);
    }
  }
  console.log(`Limpiadas ${aliTasks.length} tasks + ${aliItems.length} items de Ali en ${TARGET_DATE}.`);

  async function ensureClientId(name) {
    const rows = await sql('SELECT id FROM clients WHERE lower(name) = lower($1) LIMIT 1', [name]);
    if (rows[0]) return rows[0].id;
    console.log(`  (!) no encontré un cliente llamado "${name}" — voy a crear uno nuevo. Si ya existe con otro nombre/acentos, cancela (Ctrl+C) y avísame.`);
    const countRows = await sql('SELECT COUNT(*)::int AS n FROM clients');
    const id = 'c_' + name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    await sql(
      `INSERT INTO clients (id, name, color, "order", meetings, last_meeting, updated_at)
       VALUES ($1,$2,'',$3,'[]',NULL,'') ON CONFLICT (id) DO NOTHING`,
      [id, name, 900 + (countRows[0]?.n ?? 0)]
    );
    return id;
  }

  async function ensureWorkedTask({ clientName, activity, date, hours }) {
    const clientId = await ensureClientId(clientName);
    const existing = await sql(
      `SELECT id FROM tasks WHERE client=$1 AND activity=$2 AND start=$3 AND resp=$4`,
      [clientId, activity, date, 'Ali']
    );
    if (existing.length) {
      console.log(`  (ya existía) ${clientName} / ${activity} — ${date}`);
      return;
    }
    const id = `task_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    await sql(
      `INSERT INTO tasks (id, client, activity, start, "end", resp, assignee_ids, status, progress, hours)
       VALUES ($1,$2,$3,$4,$4,$5,$6,'Hecho',100,$7)`,
      [id, clientId, activity, date, 'Ali', JSON.stringify(['ali']), String(hours)]
    );
    console.log(`  creada: ${clientName} / ${activity} — ${date} — ${hours}h`);
  }

  console.log('\nCreando actividades realmente trabajadas:');
  await ensureWorkedTask({ clientName: 'LAU LEÓN', activity: 'UTMs / GA4', date: TARGET_DATE, hours: 4 });
  await ensureWorkedTask({ clientName: 'KJ SEO', activity: 'Corregir Conexión GTM - CMS', date: TARGET_DATE, hours: 1 });
  await ensureWorkedTask({ clientName: 'KJ SEO', activity: 'Corregir Conexión GTM - CMS', date: TODAY, hours: 1 });

  console.log('\nListo.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
