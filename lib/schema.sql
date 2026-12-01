CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  resp TEXT DEFAULT '',
  client TEXT DEFAULT '',
  p TEXT DEFAULT '2',
  "order" INTEGER DEFAULT 1,
  activity TEXT DEFAULT '',
  description TEXT DEFAULT '',
  doc TEXT DEFAULT '',
  date TEXT DEFAULT '',
  freq TEXT DEFAULT '',
  hours TEXT DEFAULT '',
  status TEXT DEFAULT '',
  is_history BOOLEAN DEFAULT FALSE,
  seq INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Categoría y Entregable/Meta agregados para que las tareas sintéticas del
-- Gantt (provenientes del panel de pendientes) también sean editables ahí.
ALTER TABLE items ADD COLUMN IF NOT EXISTS category TEXT DEFAULT '';
ALTER TABLE items ADD COLUMN IF NOT EXISTS deliverable TEXT DEFAULT '';

-- PMO multidisciplinario: tipo de proyecto, objetivos y dependencias también
-- en los pendientes sintéticos (items), igual que en las tareas reales.
ALTER TABLE items ADD COLUMN IF NOT EXISTS project_type TEXT DEFAULT '';
ALTER TABLE items ADD COLUMN IF NOT EXISTS objective_general TEXT DEFAULT '';
ALTER TABLE items ADD COLUMN IF NOT EXISTS objective_particular TEXT DEFAULT '';
ALTER TABLE items ADD COLUMN IF NOT EXISTS depends_on TEXT DEFAULT '';
ALTER TABLE items ADD COLUMN IF NOT EXISTS review_date TEXT DEFAULT '';
ALTER TABLE items ADD COLUMN IF NOT EXISTS metric TEXT DEFAULT '';

CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT DEFAULT '',
  "order" INTEGER DEFAULT 0,
  meetings JSONB DEFAULT '[]',
  last_meeting JSONB,
  updated_at TEXT DEFAULT ''
);

-- Tipos de proyecto del cliente (SEO/RRSS/Diseño Web/Ads-SEM/Interno), el
-- Objetivo General vigente, y si sigue activo (baja reversible: se oculta de
-- la interfaz sin borrar su historial).
ALTER TABLE clients ADD COLUMN IF NOT EXISTS project_types JSONB DEFAULT '[]';
ALTER TABLE clients ADD COLUMN IF NOT EXISTS objective_general TEXT DEFAULT '';
ALTER TABLE clients ADD COLUMN IF NOT EXISTS active BOOLEAN DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  client TEXT DEFAULT '',
  activity TEXT DEFAULT '',
  category TEXT DEFAULT '',
  date_kind TEXT DEFAULT '',
  doc TEXT DEFAULT '',
  start TEXT DEFAULT '',
  "end" TEXT DEFAULT '',
  note TEXT DEFAULT '',
  resp TEXT DEFAULT '',
  source TEXT DEFAULT '',
  status TEXT DEFAULT '',
  milestone BOOLEAN DEFAULT FALSE,
  meeting_url TEXT DEFAULT '',
  meeting_date TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Columnas agregadas por el rediseño del Gantt (catálogo de responsables,
-- avance manual, bloqueo con motivo, entregable/meta). ALTER idempotente
-- para que correr migrate.mjs de nuevo contra una base ya existente no falle.
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS assignee_ids JSONB DEFAULT '[]';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS progress INTEGER;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS blocked_reason TEXT DEFAULT '';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS deliverable TEXT DEFAULT '';

-- PMO multidisciplinario: tipo de proyecto, prioridad (1/2/3 — "R" de
-- recurrente ya no es prioridad, ver date_kind/freq para la frecuencia),
-- objetivos, dependencia entre tareas ("Depende de") y frecuencia real.
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS project_type TEXT DEFAULT '';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT '2';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS objective_general TEXT DEFAULT '';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS objective_particular TEXT DEFAULT '';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS freq TEXT DEFAULT '';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS depends_on TEXT DEFAULT '';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS review_date TEXT DEFAULT '';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS metric TEXT DEFAULT '';

-- Horas estimadas por actividad, para medir capacidad/disponibilidad por
-- persona (pestaña Tiempo). En una recurrente, este valor de la tarea real
-- es el default; cada ocurrencia (items) puede traer su propio override.
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS hours TEXT DEFAULT '';

-- "Depende de" ahora admite varias tareas anteriores (antes solo una,
-- columna `depends_on`). Se migra una sola vez: si ya existía un valor en
-- `depends_on` y todavía no se migró, se convierte en un arreglo de un solo
-- elemento. Correrlo de nuevo no pisa enlaces ya agregados desde la app
-- (solo toca filas con depends_on_ids vacío). `depends_on` se deja tal cual,
-- como dato histórico — la app ya no lee ni escribe ahí.
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS depends_on_ids JSONB DEFAULT '[]';
UPDATE tasks SET depends_on_ids = jsonb_build_array(depends_on)
  WHERE depends_on IS NOT NULL AND depends_on <> ''
    AND (depends_on_ids IS NULL OR depends_on_ids = '[]'::jsonb);

-- Horas por día dentro de una tarea de varios días (ej. lunes 1h, martes
-- 2h): mapa { 'YYYY-MM-DD': horas }. Si un día no tiene entrada aquí, se usa
-- `hours` (el valor plano) como default para ese día.
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS daily_hours JSONB DEFAULT '{}';

CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  "order" INTEGER DEFAULT 0
);

-- Login por perfil: cada integrante del equipo elige su perfil después del
-- login único de la app (ver lib/auth.js); is_admin decide si ve los
-- pendientes de todos (como antes) o solo los suyos por default.
ALTER TABLE people ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE;

-- Historial de cambios manuales (fecha, estatus, avance, bloqueo, responsables)
-- por tarea de Gantt. old_value/new_value se guardan como texto (JSON cuando
-- el valor no es un string simple) para no tener que tipar una columna por campo.
CREATE TABLE IF NOT EXISTS task_history (
  id BIGSERIAL PRIMARY KEY,
  task_id TEXT NOT NULL,
  field TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT,
  note TEXT DEFAULT '',
  changed_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS task_history_task_id_idx ON task_history (task_id);
