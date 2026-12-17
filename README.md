# Room Service Tracker

Control de visitas a habitaciones de un edificio. MVP mobile-first en español, sin dependencias.

## Funciones
- Habitaciones: alta, edición y responsable asignado (por ejemplo, camarera/o).
- Visitas: servicio o ingreso, fecha, responsable (conservado en el historial) y observaciones.
- Ingresos: agenda mensual editable; inicio muestra pendientes hasta hoy + 2 días inclusive, incluidos atrasados.
- Servicios: siguiente servicio a 7 días calendario del último servicio realizado. Los ingresos no reinician el ciclo. Las habitaciones sin servicio registrado aparecen como pendientes.
- Historial y búsqueda; respaldo y restauración JSON.

## Catálogo inicial
El array `ROOM_CATALOG` de `rooms.js` contiene 93 unidades únicas a partir de 94 asignaciones de la lista. La unidad 105 tiene dos responsables señalados y queda marcada por confirmar. Las lecturas manuscritas 505 y 903 (Evelyn), 705 y 706 son provisionales; la 303 no figura en la lista y no se inventa una asignación.
La precarga agrega las unidades que falten una sola vez por versión, tanto en una instalación nueva como al actualizar datos existentes; conserva IDs, responsables editados, historial e ingresos. El mismo criterio se aplica a respaldos antiguos sin versión de catálogo. Una vez ejecutada, eliminar unidades no provoca que reaparezcan al recargar.

## Ejecutar
```sh
python3 -m http.server 8000
```
Abrir http://localhost:8000.

## Vercel
Importar este repositorio como proyecto, seleccionar **Other**, sin comandos de instalación ni compilación, y usar la raíz (.) como directorio de salida. No necesita variables de entorno.
En iPhone: abrir el sitio publicado en Safari, Compartir > Añadir a pantalla de inicio.
La configuración incluye manifiesto y service worker básico para el uso sin conexión después de la primera visita.

## Persistencia y seguridad
Esta versión almacena los registros en localStorage del navegador. No sincroniza dispositivos, no tiene autenticación ni servidor central. Exportar respaldos regularmente; los registros no se escriben en GitHub. Evitar datos sensibles de huéspedes. El catálogo inicial incluye los primeros nombres de responsables y las unidades; si son datos laborales reales, mantener el repositorio y el despliegue bajo acceso autorizado. Para sincronización centralizada, incorporar una base de datos con autenticación y políticas de acceso.

## Verificar
```sh
node --check rooms.js
node --check app.js
node --check sw.js
node --test tests/logic.test.cjs
```
