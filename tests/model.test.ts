import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog } from '../src/data/catalog.ts'
import { apartmentStatus, dateAfter, daysBetween, deferredDate, floorOf, localDate, parseLegacy, validateCleaning } from '../src/data/model.ts'
import type { Apartment, Cleaning } from '../src/data/model.ts'
const today = '2026-12-18'
const apartment: Apartment = { unit:'105',housekeepers:['Julia','Fabiana'],occupancy:'occupied',deferredUntil:null,deferredForId:null }
const cleaning = (date:string, kind:Cleaning['kind']='Servicio', id='one'):Cleaning => ({id,unit:'105',kind,date,note:'',createdAt:date+'T12:00:00Z'})

test('catálogo: 92 unidades distintas, 20 pisos y responsabilidades compartidas',()=>{
  assert.equal(catalog.length,92)
  assert.equal(new Set(catalog.map(a=>a.unit)).size,92)
  assert.equal(new Set(catalog.map(a=>floorOf(a.unit))).size,20)
  assert.deepEqual(catalog.find(a=>a.unit==='105')?.housekeepers,['Julia','Fabiana'])
  assert.deepEqual(catalog.find(a=>a.unit==='803')?.housekeepers,['Evelyn','Julia'])
})
test('ambos tipos de limpieza reinician el ciclo a siete días',()=>{
  for (const kind of ['Ingreso','Servicio'] as const){
    const r=apartmentStatus(apartment,[cleaning('2026-12-14',kind)],today)
    assert.equal(r.dueDate,'2026-12-21');assert.equal(r.days,3);assert.equal(r.status,'current')
  }
})
test('fecha más reciente determina el ciclo, incluso si se registra una fecha anterior',()=>{
  const r=apartmentStatus(apartment,[cleaning('2026-12-18','Ingreso'),cleaning('2026-12-09','Servicio','two')],today)
  assert.equal(r.dueDate,'2026-12-25');assert.equal(r.latest?.kind,'Ingreso')
})
test('aviso de vencimiento hoy, atraso y próximo en dos días',()=>{
  assert.equal(apartmentStatus(apartment,[cleaning('2026-12-11')],today).days,0)
  assert.equal(apartmentStatus(apartment,[cleaning('2026-12-07')],today).days,-4)
  assert.equal(apartmentStatus(apartment,[cleaning('2026-12-13')],today).status,'soon')
})
test('aplazar tres días desde el vencimiento o desde hoy si quedó vencido',()=>{
  assert.equal(deferredDate(apartmentStatus(apartment,[cleaning('2026-12-14')],today),today),'2026-12-24')
  assert.equal(deferredDate(apartmentStatus(apartment,[cleaning('2026-12-04')],today),today),'2026-12-21')
  const r=apartmentStatus({...apartment,deferredForId:'one',deferredUntil:'2026-12-21'},[cleaning('2026-12-04')],today)
  assert.equal(r.days,3);assert.equal(r.deferred,true);assert.equal(deferredDate(r,today),'2026-12-24')
})
test('una nueva limpieza invalida los aplazamientos anteriores',()=>{
  const r=apartmentStatus({...apartment,deferredForId:'one',deferredUntil:'2026-12-30'},[cleaning('2026-12-04'),cleaning('2026-12-18','Ingreso','two')],today)
  assert.equal(r.deferred,false);assert.equal(r.dueDate,'2026-12-25')
})
test('libre desactiva contador y conserva última limpieza; ocupado vuelve a activarlo',()=>{
  const history=[cleaning('2026-12-04')]
  const r=apartmentStatus({...apartment,occupancy:'free'},history,today)
  assert.equal(r.dueDate,null);assert.equal(r.status,'free');assert.equal(r.latest?.date,'2026-12-04')
  assert.equal(apartmentStatus(apartment,history,today).status,'due')
})
test('ocupación no confirmada y sin historial no inventan un vencimiento',()=>{
  assert.equal(apartmentStatus({...apartment,occupancy:'unknown'},[],today).status,'unknown')
  assert.equal(apartmentStatus(apartment,[],today).status,'no-history')
  assert.throws(()=>deferredDate(apartmentStatus(apartment,[],today),today))
})
test('fechas calendario de Uruguay y cambio de año',()=>{
  assert.equal(dateAfter('2026-12-28',7),'2027-01-04')
  assert.equal(daysBetween('2026-12-28','2027-01-04'),7)
  assert.equal(localDate(new Date('2026-12-19T01:30:00Z')),'2026-12-18')
})
test('registros históricos válidos, sin fechas futuras e inválidas',()=>{
  validateCleaning({unit:'105',kind:'Ingreso',date:'2026-01-10',note:''},today)
  assert.throws(()=>validateCleaning({unit:'105',kind:'Servicio',date:'2026-12-19',note:''},today))
  assert.throws(()=>validateCleaning({unit:'105',kind:'Servicio',date:'2026-02-30',note:''},today))
})
test('importación legacy mapea IDs a unidades y no importa ingresos agendados, duplicados o datos inválidos',()=>{
  const visits=[{id:'v1',apt:'a',type:'Servicio',date:'2026-12-10',note:'Ok'},{id:'v1',apt:'a',type:'Servicio',date:'2026-12-10'},{id:'v2',apt:'a',type:'Ingreso',date:'2026-12-19'},{id:'v3',apt:'unknown',type:'Servicio',date:'2026-12-10'}]
  const result=parseLegacy({apartments:[{id:'a',unit:'105'}],visits,arrivals:[{apt:'a',date:today}]},new Set(['105']),today)
  assert.deepEqual(result,[{unit:'105',kind:'Servicio',date:'2026-12-10',note:'Ok',sourceId:'legacy:v1'}])
})
