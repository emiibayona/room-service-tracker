import {test} from 'node:test'
import assert from 'node:assert/strict'
import {interpret} from '../src/data/interpret.ts'
import {review} from '../src/data/voice.ts'
import {demoRepository} from '../src/data/repository.ts'

test('IA solo propone, rechaza órdenes inválidas y falla sin ejecutar',async t=>{
  const original=globalThis.fetch
  t.after(()=>{globalThis.fetch=original})
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null}})
  const data=await demoRepository().load()
  const response={action:'crear',scope:'historial',unit:'803',kind:'Servicio',date:null,time:'10:00'}
  globalThis.fetch=async()=>Response.json(response)
  const text='Hice un servicio en el 803 a las diez'
  assert.equal(review(await interpret(text),data)[0].next.time,'10:00')
  response.unit='999'
  const invalid=await interpret(text)
  assert.throws(()=>review(invalid,data))
  response.action='quitar'
  await assert.rejects(interpret(text))
  globalThis.fetch=async()=>new Response(null,{status:502})
  await assert.rejects(interpret(text))
})
