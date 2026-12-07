// Elimina la actividad "Programar publicaciones de la semana" del cliente
// Cruce Teques (tasks + items, incluida cualquier fila histórica de una
// recurrente), para que deje de aparecer en Gantt/Calendario/Tiempo.
//
// Uso:
//   DATABASE_URL="..." node scripts/delete-cruceteques-programar-publicaciones.mjs           -> dry run
//   DATABASE_URL="..." node scripts/delete-cruceteques-programar-publicaciones.mjs --apply    -> borra de verdad

import { neon } from '@neondatabase/serverless';

const APPLY = process.argv.includes('--apply');
const CLIENT_NAME = 'Cruce Teques';
const ACTIVITY = 'Programar publicaciones de la semana';

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('Falta DATABASE_URL en el entorno. Ejemplo: DATABASE_URL="..." node scripts/delete-cruceteques-programar-publicaciones.mjs');
    process.exit(1);
  }
  const sql = neon(process.env.DATABASE_URL);

  const clients = await sql('SELECT id, name FROM clients WHERE lower(name) = lower($1)', [CLIENT_NAME]);
  if (!clients.length) {
    console.error(`No encontré ningún cliente llamado "${CLIENT_NAME}". Revisa el nombre exacto en la app y ajusta el script.`);
    process.exit(1);
  }
  const client = clients[0];

  const tasks = await sql(
    `SELECT * FROM tasks WHERE client = $1 AND activity ILIKE $2`,
    [client.id, `%${ACTIVITY}%`]
  );
  const items = await sql(
    `SELECT * FROM items WHERE lower(client) = lower($1) AND activity ILIKE $2`,
    [CLIENT_NAME, `%${ACTIVITY}%`]
  );

  console.log(`Cliente: ${client.name} (${client.id})`);
  console.log(`tasks que coinciden: ${tasks.length}`);
  tasks.forEach((t) => console.log(`    - [${t.id}] ${t.activity} (start=${t.start || '—'}, end=${t.end || '—'}, status=${t.status}, freq=${t.freq || '—'})`));
  console.log(`items que coinciden: ${items.length}`);
  items.forEach((i) => console.log(`    - [${i.id}] ${i.activity} (date=${i.date || '—'}, status=${i.status}, freq=${i.freq || '—'}, isHistory=${i.is_history})`));

  if (!tasks.length && !items.length) {
    console.log('\nNada que borrar: no encontré esa actividad para este cliente.');
    return;
  }

  if (!APPLY) {
    console.log('\nDRY RUN: no se borró nada todavía.');
    console.log('Revisa la lista de arriba y, si se ve bien, vuelve a correr agregando --apply.');
    return;
  }

  for (const t of tasks) await sql('DELETE FROM tasks WHERE id=$1', [t.id]);
  for (const i of items) await sql('DELETE FROM items WHERE id=$1', [i.id]);
  console.log(`\nBorrados ${tasks.length} tasks + ${items.length} items.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
