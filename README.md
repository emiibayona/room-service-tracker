# Room Service Tracker

Control de visitas a habitaciones de un edificio. MVP mobile-first en español, sin dependencias.

## Funciones
- Habitaciones: alta, edición y responsable asignado (por ejemplo, camarera/o).
- Visitas: servicio o ingreso, fecha, responsable (conservado en el historial) y observaciones.
- Ingresos: agenda mensual editable; inicio muestra pendientes hasta hoy + 2 días inclusive, incluidos atrasados.
- Servicios: siguiente servicio a 7 días calendario del último servicio realizado. Los ingresos no reinician el ciclo. Las habitaciones sin servicio registrado aparecen como pendientes.
- Historial y búsqueda; respaldo y restauración JSON.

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
Esta versión almacena los registros en localStorage del navegador. No sincroniza dispositivos, no tiene autenticación ni servidor central. Exportar respaldos regularmente; los registros no se escriben en GitHub. Evitar datos sensibles de huéspedes. El repositorio se entrega sin datos reales. Para sincronización centralizada, incorporar una base de datos con autenticación y políticas de acceso.

## Verificar
```sh
node --check app.js
node --check sw.js
node --test tests/logic.test.cjs
```
