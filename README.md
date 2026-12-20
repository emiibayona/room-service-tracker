# Torre Van Gogh · Control de vidrios

Seguimiento de limpieza de vidrios de un edificio de 92 apartamentos en 20 pisos. React, TypeScript, Vite y Supabase.

## Flujo de trabajo
- **Mi día** muestra hoy y los dos días siguientes, con navegación por cualquier fecha. Incluye servicios e ingresos programados, atrasos y vencimientos del ciclo de siete días.
- Programar no registra una limpieza real ni modifica el contador. Al completar una tarea, el vidriero confirma la fecha real y el backend registra la limpieza y cierra la programación en una sola transacción.
- La mucama ve los apartamentos que tiene asignados, puede programar y reprogramar/cancelar sus propias solicitudes, pero no registrar limpiezas ni cambiar ocupación o responsables.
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

### Base de datos y roles
1. Para una base nueva, ejecutar primero `supabase/migrations/202612180001_glass_cleaning.sql`. Si ya está aplicado, no volver a ejecutarlo.
2. Aplicar una sola vez `supabase/migrations/20261220003058_shared_team_and_workday.sql` (requiere aprobación si se utiliza la conexión ChatGPT/Supabase; reemplaza las políticas de acceso del MVP sin borrar sus datos). Conserva las tablas e IDs existentes y agrega `glass_members`, `glass_access_requests` y `glass_schedules`.
3. En el proyecto original, si existe exactamente una cuenta confirmada, se la conserva como administradora y el ID de esa cuenta sigue siendo la clave del espacio de trabajo. En cualquier instalación nueva o con varias cuentas, el propietario debe provisionarse explícitamente desde SQL Editor usando el UUID verificado de su cuenta:
   ```sql
   insert into public.glass_members(user_id, owner_id, role)
   values ('UUID_DE_LA_CUENTA_ADMIN', 'UUID_DE_LA_CUENTA_ADMIN', 'admin');
   ```
   No aprovisionar al primer usuario que llegue por registro público.
4. Entrar con la cuenta administradora. El catálogo se inicializa de manera atómica e idempotente: 92 unidades, siete responsables y 94 asignaciones, incluidas 105 y 803 compartidas. La primera sesión debe ocurrir antes de aprobar mucamas.
5. En **Datos → Equipo**: revisar solicitudes, aprobar perfil de vidriero o mucama; para mucama elegir su nombre del catálogo. Revocar acceso si corresponde. Los usuarios sin aprobación no pueden leer ni modificar datos de la torre.
6. Si existen limpiezas anteriores en el navegador, ingresar como vidriero y usar Datos → Importar historial anterior. El historial de ingresos agendados se excluye y las limpiezas se deduplican.

**Seguridad:** las políticas RLS validan la pertenencia al espacio compartido y el rol en cada operación. Una mucama no puede asignarse otro rol, ni ver apartamentos que no le corresponden, ni completar limpiezas. Las funciones de consulta de membresía viven en un esquema no expuesto. El cierre de una programación es atómico y bloquea la fila para prevenir duplicados. El catálogo original está versionado en GitHub público: conviene hacer privado el repositorio si los nombres o asignaciones requieren confidencialidad.

### Autenticación por Google y correo
- En Authentication → Providers / Sign In habilitar Email y Allow new users to sign up. Mantener confirmación de correo; registrarse no equivale a obtener acceso.
- En Authentication → URL Configuration, Site URL: `https://room-service-tracker.vercel.app/`. Añadir la URL exacta de cualquier preview autorizado y el entorno local si se utiliza. La app utiliza el origen actual como URL de regreso.
- Configurar [Google Auth Platform](https://console.cloud.google.com/auth/clients): crear un cliente OAuth de tipo Web application. En Authorized redirect URIs, indicar la URL de callback de Supabase (`https://<project-ref>.supabase.co/auth/v1/callback`). Habilitar Google en Supabase y copiar el Client ID y Client Secret **solamente a los campos del proveedor de Supabase**. No incluir el secret en Vercel frontend, Git ni chat. Si la app Google está en modo Testing, agregar empleados como test users o publicar el consentimiento según corresponda. [Documentación de Google Sign In](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).
- Para registros de correo externos al equipo de Supabase, configurar [SMTP personalizado](https://supabase.com/docs/guides/auth/auth-smtp). El SMTP predeterminado está pensado para pruebas y no entrega correos a cualquier dirección. Alternativamente, el propietario puede crear una cuenta confirmada desde el panel de Authentication → Users; la aprobación de rol se mantiene.
- No desactivar RLS ni usar claves de servicio para resolver un error de login o permisos.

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

Las pruebas cubren el catálogo, los vencimientos y aplazamientos, la ocupación, las fechas históricas, la importación, y el SQL con una instancia PostgreSQL emulada en PGlite. Las políticas contra acceso anónimo, escalación de rol, acceso a apartamentos ajenos y finalización por mucamas también se prueban localmente. La agenda tiene pruebas de vencimientos, programación, finalización atómica y cancelación.

## Estructura
- `src/components/`: navegación del edificio, detalle, autenticación, historial y datos.
- `src/data/model.ts` y `src/data/team.ts`: reglas de negocio, roles y agenda, sin dependencias del UI.
- `src/data/repository.ts`: contrato de persistencia y adaptador de demostración local.
- `src/data/supabase.ts`: adaptador cloud y cliente de autenticación.
- `supabase/migrations/`: esquema, RLS, inicialización y operaciones SQL.
