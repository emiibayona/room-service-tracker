# Vidrios · Room Service Tracker

Seguimiento de limpieza de vidrios de un edificio de 92 apartamentos en 20 pisos. React, TypeScript, Vite y Supabase.

## Flujo de trabajo
- Elegí un piso o buscá por apartamento o mucama.
- Marcá el apartamento ocupado o libre. La ocupación inicial es **sin definir** para evitar asumir el estado real.
- Registrá una limpieza de Ingreso o Servicio, con la fecha real (hoy por defecto, o una fecha pasada) y observaciones opcionales.
- Ambos tipos de limpieza reinician el ciclo de 7 días calendario desde la limpieza más reciente. Una carga retroactiva no modifica el ciclo si ya existe una limpieza posterior.
- Aplazar suma 3 días al vencimiento vigente. Si ya se venció, suma 3 días a hoy. Cada nueva limpieza más reciente invalida el aplazamiento anterior.
- Libre desactiva el contador y conserva el historial. Al volver a ocupado, se calcula el vencimiento desde la última limpieza registrada, incluido un aplazamiento vigente.
- El detalle permite editar responsables (relaciones de muchos a muchos), consultar, editar y eliminar registros. Historial general con búsqueda, filtro de mes y tipo.
- Datos permite recuperar las limpiezas de un respaldo local de la versión anterior, y exportar una copia JSON de los datos actuales. Las visitas importadas se deduplican y los ingresos agendados se excluyen.

## Inicio local
Requiere Node 22.13+.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

La app necesita las siguientes variables para conectarse a Supabase. Si faltan, presenta una opción de demostración local aislada de los datos de producción.

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

También admite `VITE_SUPABASE_ANON_KEY` para proyectos con claves antiguas. Nunca usar una service_role key, secret key o contraseña de PostgreSQL en el frontend. No versionar .env.local.

## Supabase: preparar antes de publicar
1. Ejecutar el archivo `supabase/migrations/202612180001_glass_cleaning.sql` mediante Supabase CLI o SQL Editor. El archivo crea las tablas glass_* en una transacción, sin borrar ni modificar las tablas de la aplicación anterior. Ejecutarlo una sola vez.
2. Verificar que Email/Password esté habilitado en Authentication. Crear la cuenta de trabajo en Authentication → Users. Desactivar el registro público de nuevos usuarios si el proyecto está dedicado a esta aplicación. No hay registro de usuarios desde la app.
3. Configurar Site URL de Auth con la URL de producción de Vercel.
4. Iniciar sesión. La primera carga inicializa de forma atómica el catálogo de 92 unidades y 7 responsables, con 94 asignaciones. Las responsabilidades compartidas de 105 y 803 son dos relaciones; no duplican apartamentos.
5. Si existen limpiezas anteriores en el navegador, ir a Datos → Importar historial anterior. Se puede importar también un respaldo JSON previo. Si ya se migraron, no se vuelven a crear.

**Privacidad:** cada cuenta autenticada tiene su propio edificio e historial. Las políticas RLS y las claves foráneas compuestas restringen los datos a su titular. No se comparte información entre cuentas. El catálogo inicial contiene las asignaciones ya versionadas en el PR anterior; recomendar un repositorio privado y restringir el acceso al despliegue si se necesita confidencialidad de esas asignaciones. El historial de ocupación y limpieza jamás se incluye en el código.

## Vercel
Mantiene la integración con el repositorio `emiibayona/room-service-tracker`. El proyecto conserva la raíz del repositorio como Root Directory. `vercel.json` configura Vite, `npm ci`, `npm run build` y `dist`, sustituyendo la configuración anterior de sitio estático para cada deployment.

En Project Settings → Environment Variables, definir las dos variables públicas de Supabase para Preview y Production. Redeploy después de cambios de variables. La rama de PR permite verificar Preview antes de mergear a main.

La interfaz es responsive y utiliza áreas seguras del iPhone y controles táctiles. El manifiesto permite agregarla a la pantalla de inicio en Safari. La sincronización con Supabase requiere Internet. Esta versión retira el service worker anterior para no servir archivos obsoletos ni dar una falsa impresión de que las escrituras se sincronizan sin conexión.

## Verificación
```sh
npm test
npm run lint
npm run build
```

Las pruebas cubren el catálogo, los vencimientos y aplazamientos, la ocupación, las fechas históricas, la importación, y el SQL con una instancia PostgreSQL emulada en PGlite. Las políticas contra acceso anónimo y entre usuarios también se prueban localmente.

## Estructura
- `src/components/`: navegación del edificio, detalle, autenticación, historial y datos.
- `src/data/model.ts`: reglas de negocio, sin dependencias del UI.
- `src/data/repository.ts`: contrato de persistencia y adaptador de demostración local.
- `src/data/supabase.ts`: adaptador cloud y cliente de autenticación.
- `supabase/migrations/`: esquema, RLS, inicialización y operaciones SQL.
