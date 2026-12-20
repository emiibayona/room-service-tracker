import { localDate } from './model.ts'
import type { Intent } from './voice.ts'
export const mode='IA local · Ollama'
export async function interpret(text:string):Promise<Intent>{
  const res=await fetch('/voice-interpret',{
    method:'POST',headers:{'Content-Type':'application/json','X-Local-Voice':'1'},
    body:JSON.stringify({text,today:localDate()})
  })
  if(!res.ok)throw Error('No se pudo consultar Ollama. Revisá el modelo y el servidor local.')
  const result=await res.json()
  if(!result||result.action==='invalida'||/\b(no|nunca)\b/i.test(text))
    throw Error('Necesito una única indicación clara.')
  if(result.action==='quitar'&&!/\b(borr|elimin|cancel|quit|anul|suprim)/i.test(text))
    throw Error('Para quitar un registro pedilo explícitamente.')
  return {...result,date:result.date??undefined,time:result.time??undefined}
}
