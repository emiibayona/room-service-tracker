import { test } from 'node:test'
import assert from 'node:assert/strict'
import { plannedForDay, validateSchedule } from '../src/data/team.ts'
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
