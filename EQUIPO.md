# Activación del equipo
Coordinar el despliegue con la migración work_orders. La versión anterior no entiende las solicitudes y el nuevo cliente necesita las columnas nuevas. Probar primero en un proyecto de pruebas con un catálogo inicializado.

Ejecutar scripts/provision.mjs desde una terminal privada con Node 22 o posterior y un archivo .env.local excluido de Git. Usar SUPABASE_URL, SUPABASE_SECRET_KEY, SUPABASE_PUBLISHABLE_KEY, WORKER_EMAIL (titular actual), ADMIN_EMAIL, ADMIN_PASSWORD, MAID_EMAIL, MAID_PASSWORD y MAID_NAME (nombre exacto del catálogo). Usar contraseñas únicas admitidas por Auth. Nunca usar VITE_ para secretos.

    node --env-file=.env.local scripts/provision.mjs

El script comprueba las dos sesiones antes de asignar los tres roles en una transacción. Si falla una creación, una cuenta de Auth puede quedar sin permisos. El script se puede repetir sin sustituir claves. El propietario original sigue siendo la clave del edificio. Mantener su usuario de Auth.

Los servicios semanales generan la próxima cita al cerrar la actual. Reagendar cambia la fecha de referencia. Eliminar detiene la serie. Los rechazos del ocupante se distinguen de los rechazos de solicitudes. La bitácora registra movimientos desde la instalación y presenta los últimos 250.
