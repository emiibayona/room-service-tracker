import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrivalGroups, plannedForDay, scheduleWorkDate, validateSchedule } from '../src/data/team.ts'
import type { Schedule } from '../src/data/team.ts'
import { demoRepository } from '../src/data/repository.ts'
import { apartmentStatus, dateAfter, localDate } from '../src/data/model.ts'

test('agenda: vistas de hoy, atrasados y días futuros sin mezclar tareas cerradas',()=>{
  const today='2026-12-19'
  const base={unit:'803',kind:'Servicio',note:'',requestedBy:null,createdAt:'',cleaningId:null} as const
  const tasks:Schedule[]=[
    {...base,id:'1',date:'2026-12-18',status:'scheduled'},
    {...base,id:'2',date:today,status:'scheduled'},
    {...base,id:'3',date:dateAfter(today,1),status:'scheduled'},
    {...base,id:'4',date:today,status:'completed'},
    {...base,id:'5',date:today,status:'cancelled'},
  ]
  assert.deepEqual(plannedForDay(tasks,today,today).map(s=>s.id),['1','2'])
  assert.deepEqual(plannedForDay(tasks,dateAfter(today,1),today).map(s=>s.id),['3'])
  assert.throws(()=>validateSchedule({...base,date:'2026-12-18'},today))
  validateSchedule({...base,date:'2026-12-20'},today)
})

test('ingresos: cada día de trabajo corresponde al ingreso del día siguiente; vencidos solo se acumulan hoy',()=>{
  const today='2026-12-30'
  const entry:Schedule={id:'base',unit:'803',kind:'Ingreso',date:today,note:'',requestedBy:null,createdAt:'',cleaningId:null,status:'scheduled'}
  const tasks:Schedule[]=[
    {...entry,id:'day3',date:'2027-01-02',time:'13:20'},
    {...entry,id:'late',date:'2026-12-29'},
    {...entry,id:'arrives-today'},
    {...entry,id:'no-time',date:'2026-12-31'},
    {...entry,id:'scheduled-early',date:'2026-12-31',time:'09:15'},
    {...entry,id:'scheduled-late',date:'2026-12-31',time:'11:40'},
    {...entry,id:'day2',date:'2027-01-01'},
    {...entry,id:'day4',date:'2027-01-03'},
    {...entry,id:'day5',date:'2027-01-04'},
    {...entry,id:'closed',date:'2026-12-31',status:'completed'},
    {...entry,id:'cancelled',date:'2027-01-02',status:'cancelled'},
    {...entry,id:'service',kind:'Servicio'},
  ]
  const groups=arrivalGroups(tasks,today,today)
  assert.deepEqual(groups.map(g=>[g.overdue,g.date,g.arrivals.map(s=>s.id)]),[
    [true,today,['late','arrives-today']],
    [false,today,['scheduled-early','scheduled-late','no-time']],
  ])
  for(const [day,ids] of [
    ['2026-12-28',['late']],
    ['2026-12-29',['arrives-today']],
    ['2026-12-31',['day2']],
    ['2027-01-01',['day3']],
    ['2027-01-02',['day4']],
    ['2027-01-03',['day5']],
    ['2027-01-04',[]],
  ] as const){
    const selectedGroups=arrivalGroups(tasks,day,today)
    assert.deepEqual(selectedGroups.flatMap(g=>g.arrivals.map(s=>s.id)),ids)
    assert.ok(selectedGroups.every(g=>!g.overdue))
  }
  assert.equal(scheduleWorkDate({kind:'Ingreso',date:'2027-01-01'}),'2026-12-31')
  assert.equal(scheduleWorkDate({kind:'Servicio',date:'2027-01-01'}),'2027-01-01')
  assert.ok(plannedForDay(tasks,today,today).some(s=>s.id==='service'))
  assert.equal(tasks.find(s=>s.id==='day2')!.date,'2027-01-01')
})

test('un ingreso admite limpieza el día anterior sin alterar su fecha u hora original',async()=>{
  const values=new Map<string,string>()
  const original=globalThis.localStorage
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v)}})
  try {
    const repo=demoRepository(),today=localDate(),arrival=dateAfter(today,1)
    await repo.schedule({unit:'803',kind:'Ingreso',date:arrival,time:'14:00',note:''})
    let data=await repo.load()
    const id=data.schedules[0].id
    assert.equal(plannedForDay(data.schedules,today,today)[0].id,id)
    await repo.completeSchedule(id,today,'10:00')
    data=await repo.load()
    assert.equal(data.schedules[0].date,arrival)
    assert.equal(data.schedules[0].time,'14:00')
    assert.equal(data.schedules[0].status,'completed')
    assert.equal(data.cleanings[0].date,today)
    assert.equal(data.cleanings[0].time,'10:00')
    assert.equal(arrivalGroups(data.schedules,today,today).length,0)
  }finally {Object.defineProperty(globalThis,'localStorage',{configurable:true,value:original})}
})

test('agenda local: programar no registra limpieza; completar sí; evitar duplicados y cancelar',async()=>{
  const values=new Map<string,string>()
  const original=globalThis.localStorage
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v)}})
  try {
    const repo=demoRepository(),today=localDate()
    await repo.setOccupancy('803','occupied')
    const input={unit:'803',kind:'Servicio' as const,date:dateAfter(today,1),note:'Pedido'}
    await repo.schedule(input)
    await assert.rejects(repo.schedule(input))
    let data=await repo.load()
    assert.equal(data.cleanings.length,0)
    assert.equal(apartmentStatus(data.apartments.find(a=>a.unit==='803')!,data.cleanings,today).status,'no-history')
    const id=data.schedules[0].id
    await repo.reschedule(id,today)
    await repo.completeSchedule(id,today)
    await assert.rejects(repo.completeSchedule(id,today))
    data=await repo.load()
    assert.equal(data.cleanings.length,1)
    assert.equal(data.schedules[0].status,'completed')
    assert.equal(apartmentStatus(data.apartments.find(a=>a.unit==='803')!,data.cleanings,today).days,7)
    await repo.schedule({...input,date:today})
    data=await repo.load()
    await repo.cancelSchedule(data.schedules[1].id)
    assert.equal((await repo.load()).cleanings.length,1)
    assert.equal((await repo.load()).schedules[1].status,'cancelled')
  }finally {Object.defineProperty(globalThis,'localStorage',{configurable:true,value:original})}
})

test('reagendar conserva el ingreso y declinar reinicia el ciclo sin limpieza',async()=>{
  const values=new Map<string,string>()
  const original=globalThis.localStorage
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v)}})
  try{
    const repo=demoRepository(), today=localDate(),arrival=dateAfter(today,4)
    await repo.setOccupancy('803','occupied')
    await repo.schedule({kind:'Ingreso',date:arrival,time:'15:00',unit:'803',note:''})
    const id=(await repo.load()).schedules[0].id
    await repo.reschedule(id,arrival)
    const [s]=(await repo.load()).schedules
    assert.equal(s.date,arrival)
    assert.equal(s.time,'15:00')
    assert.equal(scheduleWorkDate(s),arrival)
    assert.equal(arrivalGroups([s],dateAfter(arrival,-1),today).length,0)
    await repo.refuse('803')
    const d=await repo.load()
    assert.equal(d.cleanings.length,0)
    assert.equal(apartmentStatus(d.apartments.find(a=>a.unit==='803')!,[],today).days,7)
  }finally{Object.defineProperty(globalThis,'localStorage',{configurable:true,value:original})}
})
