# Panel de Pendientes — KJ Publicidad

Web app de Next.js que reemplaza el artefacto de Claude. Guarda sus datos en una
base de datos Postgres (Neon), para que los cambios se vean en todos los
dispositivos.

## Acceso

- **Login único**: una sola contraseña (variable de entorno `APP_PASSWORD`)
  protege toda la app. La define quien administre el proyecto en Vercel.
- **Perfil**: ya dentro, cada quien elige su perfil (Ali, Alin, Lalo,
  Alejandro, Laura, Elena) para ver primero sus propios pendientes. No tiene
  contraseña propia — es solo para identificarse, se puede cambiar cuando sea
  desde el botón "cambiar perfil" del encabezado.
- **Admin**: un perfil admin ve los pendientes de todos (como antes); el resto
  arranca viendo solo lo suyo, pero puede seguir tocando los filtros de equipo
  para ver o editar lo de cualquier otra persona — nada queda bloqueado.

## Pestañas

- **Gantt** — Super Gantt y Gantt por cliente, con CRUD completo de pendientes.
- **Flujo** — diagrama de proceso por cliente y por mes: cada pendiente es un
  nodo; arrastra del borde derecho de uno a otro para marcar "depende de", o
  suelta en un espacio vacío para crear uno nuevo ya enlazado. Reutiliza el
  mismo campo "Depende de" del Gantt (una tarea puede depender de una sola
  anterior, pero puede tener varias tareas después dependiendo de ella).
- **Calendario** — vista de mes, con filtro por integrante.
- **Tiempo** — capacidad/disponibilidad de cada persona del equipo.

## Desarrollo local

```bash
npm install
APP_PASSWORD=lo-que-sea npm run dev
```

Sin `DATABASE_URL` configurada, la app corre en modo de solo lectura con los
datos de ejemplo en `seed-data/` (útil para probar la interfaz sin tocar la
base de datos real); en ese modo no hay perfiles para elegir (no hay catálogo
de personas sin base de datos), así que se entra directo con el admin
implícito.

## Conectar la base de datos (Neon en Vercel)

1. En el proyecto de Vercel, pestaña **Storage** → **Create Database** → **Neon (Postgres)**.
   Esto agrega automáticamente la variable `DATABASE_URL` al proyecto.
2. Copia esa misma `DATABASE_URL` a tu `.env.local` (o cópiala de Vercel → Settings → Environment Variables).
3. Corre las migraciones y la carga inicial de datos (una sola vez):

   ```bash
   DATABASE_URL="postgres://..." npm run db:migrate
   DATABASE_URL="postgres://..." npm run db:seed
   ```

   `db:seed` carga los 250 pendientes, los 10 clientes y las 104 tareas de
   Gantt que ya existían en el artefacto original (archivos en `seed-data/`),
   y da de alta al equipo base (Ali, Alin, Lalo, Alejandro, Laura, Elena) con
   Alejandro como admin. Usa `ON CONFLICT ... DO UPDATE`, así que se puede
   correr más de una vez sin duplicar nada ni resetear cambios ya hechos
   desde la app (por ejemplo, si luego le das admin a alguien más desde ahí).

## Variables de entorno

- `DATABASE_URL` — conexión a Neon (ver arriba).
- `APP_PASSWORD` — la contraseña del login único. **Sin esto, nadie puede
  entrar a la app** (el login siempre rechaza). Configúrala en Vercel →
  Settings → Environment Variables antes de desplegar.

## Desplegar en Vercel

1. Sube este repo a GitHub (ya está vinculado a `Seokjdigital2/Web-app-pendientes`).
2. En Vercel: **Add New Project** → importa el repo de GitHub.
3. Conecta la base de datos Neon (paso anterior) y define `APP_PASSWORD` antes o después del primer deploy.
4. Deploy. Cada push a `main` vuelve a desplegar automáticamente.

## Estructura

- `app/` — páginas y rutas de API (Next.js App Router). `app/login/` es la
  pantalla del login único; `middleware.js` (raíz del repo) la protege.
- `components/` — las pestañas (Gantt, Flujo, Calendario, Tiempo) y piezas
  compartidas (tabla agrupada, modal de día, grid de Gantt, selector de perfil).
- `lib/auth.js` — login único (contraseña + cookie de sesión firmada con Web Crypto).
- `lib/logic.js` — fechas, recurrencias, colores de cliente.
- `lib/gantt.js` — lógica del Gantt y del Flujo (ventana de fechas, filtros por persona, tareas sintéticas desde el panel, jornada/capacidad del equipo).
- `lib/store.js` — acceso a datos (Postgres o, si no hay `DATABASE_URL`, los JSON de `seed-data/`).
- `scripts/migrate.mjs` / `scripts/seed.mjs` — crear tablas, cargar los datos iniciales y dar de alta al equipo base.

## Notas de la migración

- El Gantt ya no sincroniza en vivo con Tactiq (eso vivía dentro de Claude). Los
  datos de juntas que ya existían se migraron tal cual a la tabla `clients`
  (campo `meetings` / `last_meeting`). Para añadir juntas nuevas, hay que
  insertar manualmente en esa tabla (o pedirle a Claude que lo haga por ti
  contra la base de Neon).
- El diagrama de Flujo solo muestra tareas reales del Gantt (no los pendientes
  sintéticos del panel) y, por mes, solo las que tienen fecha de inicio — las
  que no tienen fecha aparecen en una lista aparte debajo del lienzo.
