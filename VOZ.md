# Prueba de dictado con reglas
Usá Node 22.13 o superior, npm ci y npm run dev. Abrí localhost con el puerto que indique Vite. En desarrollo el cliente Supabase se desactiva incluso con .env.local. El botón Dictar cambio solo aparece en la demo de desarrollo. No uses el preview de Vercel para probar el dictado. Los datos quedan en localStorage en este navegador. Usá datos ficticios.

En iPhone usá un origen HTTPS de confianza para el micrófono o usá el dictado del teclado sobre el campo y tocá Revisar. El reconocimiento del dispositivo o navegador puede usar servicios externos. El intérprete de reglas trabaja sobre texto local. Usá números en cifras, una acción por vez, fecha relativa o DD/MM/AAAA y hora de 24 horas. Corregí el texto si el dictado incluye palabras inesperadas.

- Registrá servicio 803 ayer a las 14:30
- Modificá servicio 803 hoy a las 12
- Eliminá servicio 803 hoy
- Programá ingreso 303 mañana a las 10
- Reagendá ingreso 303 pasado mañana a las 11
- Cancelá ingreso 303

Para editar, la fecha y hora dictadas son el nuevo horario. Elegí el original si hay varios. Para reservas usá reagendar o cancelar. El historial admite editar fecha y hora y borrar. Cancelar una reserva conserva su historial. No se procesan órdenes en lote. Descartar no guarda cambios.
