import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demoRepository } from '../src/data/repository.ts'
import { parse,review,apply } from '../src/data/voice.ts'
import { localDate,dateAfter } from '../src/data/model.ts'

test('voz: previsualizar sin escribir, confirmar cambios, impedir borrado obsoleto',async()=>{
  const store=new Map<string,string>()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>store.get(k),setItem:(k:string,v:string)=>store.set(k,v)}})
  const repo=demoRepository()
  async function draft(text:string){return review(parse(text),await repo.load())}
  for(const text of ['Programá un ingreso en el 303 mañana a las 10:30','Registrá servicio 803 ayer a las 14']){
    const before=await repo.load()
    const [p]=await draft(text)
    assert.deepEqual(await repo.load(),before)
    await apply(repo,p)
    await assert.rejects(apply(repo,p))
  }
  assert.equal((await repo.load()).schedules[0].date,dateAfter(localDate(),1))
  const [old]=await draft('Cancelá ingreso 303')
  await apply(repo,(await draft('Reagendá ingreso 303 pasado mañana a las 11'))[0])
  await assert.rejects(apply(repo,old))
  await apply(repo,(await draft('Cancelar ingreso 303'))[0])
  assert.equal((await repo.load()).schedules[0].status,'cancelled')
  await apply(repo,(await draft('Cambiá servicio 803 hoy a las 9 y media'))[0])
  assert.equal((await repo.load()).cleanings[0].time,'09:30')
  await apply(repo,(await draft('Hice servicio 803 ayer'))[0])
  assert.equal((await draft('Borrar servicio 803')).length,2)
  await apply(repo,(await draft('Borrar servicio 803 ayer'))[0])
  assert.equal((await repo.load()).cleanings.length,1)
  for(const bad of ['Borrar 803','No borrar servicio 803','Programar servicio 999 mañana','Registrar servicio 803 a las 25','Borrar servicio 803 y 303'])await assert.rejects(draft(bad))
})
