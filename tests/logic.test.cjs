const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const context=vm.createContext({Intl,Date,localStorage:{getItem:()=>null,setItem:()=>{}},document:{getElementById:()=>({}),addEventListener(){}},navigator:{}});
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../rooms.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8'),context);
const run=code=>vm.runInContext(code,context);
test('fecha local ISO y semana cruzando el año',()=>{assert.match(run('date()'),/^\d{4}-\d{2}-\d{2}$/);assert.equal(run("add('2026-12-28',7)"),'2027-01-04')});
test('servicio semanal ignora ingresos y conserva el último servicio',()=>{run("db.apartments=[{id:'a',unit:'7B',owner:'Ana'}];db.visits=[{apt:'a',type:'Servicio',date:'2026-12-07'},{apt:'a',type:'Ingreso',date:'2026-12-15'},{apt:'a',type:'Servicio',date:'2026-12-01'}]");assert.equal(run("due(apt('a'))"),'2026-12-14');assert.equal(run("due({id:'b'})"),null)});
test('ingreso realizado solo cuando está asociado a la visita',()=>{run("db.visits=[{apt:'a',type:'Ingreso',arrival:'r1'}]");assert.equal(run("done({id:'r1'})"),true);assert.equal(run("done({id:'r2'})"),false)});

test('catálogo inicial de 92 unidades únicas, ordenadas y persistidas',()=>{
  assert.equal(run('ROOM_CATALOG.length'),92);
  assert.equal(run('new Set(ROOM_CATALOG.map(r=>r.unit)).size'),92);
  assert.equal(run("ROOM_CATALOG.find(r=>r.unit==='105').owner"),'Julia / Fabiana (por confirmar)');
  assert.equal(run("ROOM_CATALOG.find(r=>r.unit==='803').owner"),'Evelyn / Julia (por confirmar)');
  assert.equal(run("ROOM_CATALOG.find(r=>r.unit==='505').owner"),'Evelyn');
  assert.equal(run("ROOM_CATALOG.some(r=>r.unit==='303')"),false);
  assert.equal(run("ROOM_CATALOG.some(r=>r.unit==='903')"),false);
  assert.equal(run("(()=>{const d=blank();seedRoomCatalog(d);return d.apartments.length})()"),92);
});
test('migración conserva responsables, IDs y relaciones y no duplica',()=>{
  assert.equal(run(`(()=>{const d={apartments:[{id:'custom',unit:'105',owner:'Editada'},{id:'seed-room-101',unit:'custom-unit',owner:'Custom'}],visits:[{apt:'custom'}],arrivals:[{apt:'custom'}]};seedRoomCatalog(d);return d.apartments.length===93&&d.apartments[0].owner==='Editada'&&d.apartments[0].id==='custom'&&d.visits[0].apt==='custom'&&d.arrivals[0].apt==='custom'&&new Set(d.apartments.map(r=>r.id)).size===93&&!seedRoomCatalog(d)})()`),true);
});
test('una habitación eliminada no reaparece después de recargar',()=>{
  assert.equal(run(`(()=>{const d=blank();seedRoomCatalog(d);d.apartments=d.apartments.filter(r=>r.unit!=='101');const restored=JSON.parse(JSON.stringify(d));return !seedRoomCatalog(restored)&&!restored.apartments.some(r=>r.unit==='101')})()`),true);
});
