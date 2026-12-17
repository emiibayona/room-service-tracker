// Inventario inicial transcrito de la lista de asignaciones.
// Las unidades 105 y 803 aparecen dos veces; se conserva una única unidad por número.
// Evelyn: 505 y 803 confirmadas. Lecturas manuscritas provisionales: 705 y 706.
const ROOM_CATALOG_VERSION = 1;
const ROOM_CATALOG = [
  {"unit":"101","owner":"Pareja 7"},
  {"unit":"102","owner":"Lorena"},
  {"unit":"103","owner":"Maria"},
  {"unit":"104","owner":"Fabiana"},
  {"unit":"105","owner":"Julia / Fabiana (por confirmar)"},
  {"unit":"106","owner":"Pareja 7"},
  {"unit":"201","owner":"Julia"},
  {"unit":"202","owner":"Julia"},
  {"unit":"203","owner":"Rosmary"},
  {"unit":"204","owner":"Lorena"},
  {"unit":"205","owner":"Julia"},
  {"unit":"206","owner":"Rosmary"},
  {"unit":"301","owner":"Rosmary"},
  {"unit":"302","owner":"Julia"},
  {"unit":"304","owner":"Pareja 7"},
  {"unit":"305","owner":"Rosmary"},
  {"unit":"306","owner":"Rosmary"},
  {"unit":"401","owner":"Julia"},
  {"unit":"402","owner":"Evelyn"},
  {"unit":"403","owner":"Fabiana"},
  {"unit":"404","owner":"Rosmary"},
  {"unit":"405","owner":"Julia"},
  {"unit":"406","owner":"Pareja 7"},
  {"unit":"501","owner":"Rosmary"},
  {"unit":"502","owner":"Rosmary"},
  {"unit":"503","owner":"Pareja 7"},
  {"unit":"504","owner":"Lorena"},
  {"unit":"505","owner":"Evelyn"},
  {"unit":"506","owner":"Rosmary"},
  {"unit":"601","owner":"Lorena"},
  {"unit":"602","owner":"Evelyn"},
  {"unit":"603","owner":"Evelyn"},
  {"unit":"604","owner":"Lorena"},
  {"unit":"605","owner":"Rosmary"},
  {"unit":"606","owner":"Pareja 7"},
  {"unit":"701","owner":"Lorena"},
  {"unit":"702","owner":"Lorena"},
  {"unit":"703","owner":"Lorena"},
  {"unit":"704","owner":"Evelyn"},
  {"unit":"705","owner":"Julia"},
  {"unit":"706","owner":"Rosmary"},
  {"unit":"801","owner":"Fabiana"},
  {"unit":"802","owner":"Julia"},
  {"unit":"803","owner":"Evelyn / Julia (por confirmar)"},
  {"unit":"804","owner":"Evelyn"},
  {"unit":"805","owner":"Evelyn"},
  {"unit":"806","owner":"Rosmary"},
  {"unit":"901","owner":"Julia"},
  {"unit":"902","owner":"Rosmary"},
  {"unit":"904","owner":"Pareja 7"},
  {"unit":"1001","owner":"Pareja 7"},
  {"unit":"1002","owner":"Maria"},
  {"unit":"1003","owner":"Maria"},
  {"unit":"1004","owner":"Maria"},
  {"unit":"1101","owner":"Fabiana"},
  {"unit":"1102","owner":"Fabiana"},
  {"unit":"1103","owner":"Fabiana"},
  {"unit":"1104","owner":"Fabiana"},
  {"unit":"1201","owner":"Maria"},
  {"unit":"1202","owner":"Maria"},
  {"unit":"1203","owner":"Maria"},
  {"unit":"1204","owner":"Maria"},
  {"unit":"1301","owner":"Evelyn"},
  {"unit":"1302","owner":"Evelyn"},
  {"unit":"1303","owner":"Lorena"},
  {"unit":"1304","owner":"Evelyn"},
  {"unit":"1401","owner":"Pareja 7"},
  {"unit":"1402","owner":"Maria"},
  {"unit":"1403","owner":"Maria"},
  {"unit":"1404","owner":"Maria"},
  {"unit":"1501","owner":"Lorena"},
  {"unit":"1502","owner":"Julia"},
  {"unit":"1503","owner":"Maria"},
  {"unit":"1504","owner":"Pareja 7"},
  {"unit":"1601","owner":"Lorena"},
  {"unit":"1602","owner":"Pareja 7"},
  {"unit":"1603","owner":"Fabiana"},
  {"unit":"1604","owner":"Fabiana"},
  {"unit":"1701","owner":"Lorena"},
  {"unit":"1702","owner":"Pareja 7"},
  {"unit":"1703","owner":"Lorena"},
  {"unit":"1704","owner":"Maria"},
  {"unit":"1801","owner":"Fabiana"},
  {"unit":"1802","owner":"Evelyn"},
  {"unit":"1803","owner":"Fabiana"},
  {"unit":"1804","owner":"Pareja 7"},
  {"unit":"1901","owner":"Fabiana"},
  {"unit":"1902","owner":"Fabiana"},
  {"unit":"1903","owner":"Rosmary"},
  {"unit":"1904","owner":"Evelyn"},
  {"unit":"2001","owner":"Julia"},
  {"unit":"2002","owner":"Julia"}
];

// Solo incorpora unidades faltantes una vez por versión del catálogo.
// Los registros existentes, sus IDs y sus referencias se conservan.
function seedRoomCatalog(database) {
  if (database.roomCatalogVersion >= ROOM_CATALOG_VERSION) return false;
  const units = new Set(database.apartments.map(room => String(room.unit).trim().toLowerCase()));
  const ids = new Set(database.apartments.map(room => room.id));
  for (const room of ROOM_CATALOG) {
    if (units.has(room.unit)) continue;
    let id = 'seed-room-' + room.unit;
    // Un respaldo podría contener un identificador igual para otra unidad.
    while (ids.has(id)) id += '-new';
    database.apartments.push({ id, unit: room.unit, owner: room.owner });
    units.add(room.unit);
    ids.add(id);
  }
  database.roomCatalogVersion = ROOM_CATALOG_VERSION;
  return true;
}
