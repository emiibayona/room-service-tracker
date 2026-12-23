import { dateAfter,isDate,localDate } from './model.ts'
import type { CleaningInput,Data } from './model.ts'
import type { Repository } from './repository.ts'

export type Intent = {
  action:'crear'|'editar'|'quitar'
  scope:'agenda'|'historial'
  unit:string
  kind:'Ingreso'|'Servicio'
  date?:string
  time?:string
}

export function parse(text:string,today=localDate()):Intent {
  const s=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  const dates=s.match(/\b(pasado manana|manana|ayer|hoy|\d{4}-\d\d-\d\d|\d{1,2}\/\d{1,2}(?:\/\d{4})?)\b/g)??[]
  const units=s.replace(/\d{4}-\d\d-\d\d|\d{1,2}\/\d{1,2}\/\d{4}/g,'').match(/\b\d{3,4}\b/g)
  const kinds=s.match(/\b(servicio|ingreso)\b/g)
  const verbs=s.match(/\b(?:programa|agenda|registra|anota|agrega|hice|realice|reagenda|reprograma|cambia|modifica|edita|borra|elimina|quita|cancela)r?\b/g)
  if(units?.length!==1||kinds?.length!==1||verbs?.length!==1||dates.length>1||/\b(no|excepto|todos|todas)\b/.test(s))
    throw Error('Decí una acción, un tipo y un apartamento en cifras. Usá una sola fecha.')
  const verb=verbs[0]
  const action=/^(quita|cancela|borra|elimina)/.test(verb)?'quitar':/^(re|cambia|modifica|edita)/.test(verb)&&!verb.startsWith('registra')?'editar':'crear'
  const agenda=/^(agenda|programa|reagenda|reprograma|cancela)/.test(verb)||/\b(agenda|evento|programado|agendado)\b/.test(s)
  const d=dates[0]
  let date=d
  if(d?.includes('/')){
    const [day,month,year=today.slice(0,4)]=d.split('/')
    date=year+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0')
  }else if(d&&!d.includes('-'))date=dateAfter(today,d==='ayer'?-1:d==='manana'?1:d==='pasado manana'?2:0)
  const times=[...s.matchAll(/(?:\ba las?\s+|\b(?=\d{1,2}:))(\d{1,2})(?::(\d\d)| y (media|cuarto))?\b/g)]
  if(times.length>1)throw Error('Indicá una sola hora.')
  const t=times[0]
  let time
  if(t){
    let h=Number(t[1])
    if(/p\.?\s*m\b|de la (tarde|noche)/.test(s)&&h<12)h+=12
    if(/a\.?\s*m\b/.test(s)&&h===12)h=0
    time=String(h).padStart(2,'0')+':'+(t[2]??(t[3]==='media'?'30':t[3]?'15':'00'))
  }
  return {action,scope:agenda?'agenda':'historial',unit:units[0],kind:kinds[0]==='ingreso'?'Ingreso':'Servicio',date,time}
}

export function review(i:Intent,data:Data,today=localDate()){
  if(!i||!['crear','editar','quitar'].includes(i.action)||!['agenda','historial'].includes(i.scope)||
    !['Ingreso','Servicio'].includes(i.kind)||!data.apartments.some(a=>a.unit===i.unit)||
    (i.date!=null&&!isDate(i.date))||(i.time!=null&&(typeof i.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(i.time))))
    throw Error('Verificá apartamento, fecha y hora.')
  const agenda=i.scope==='agenda'
  const rows=agenda?data.schedules.filter(s=>s.status==='scheduled'):data.cleanings
  const matches=rows.filter(r=>r.unit===i.unit&&r.kind===i.kind)
  if(i.action==='crear'&&agenda&&!i.date)throw Error('Indicá la fecha de la reserva.')
  if(i.action==='editar'&&!i.date&&!i.time)throw Error('Indicá la nueva fecha u hora.')
  const targets=i.action==='crear'?[undefined]:matches.filter(r=>i.action!=='quitar'||((!i.date||r.date===i.date)&&(!i.time||r.time===i.time)))
  if(!targets.length)throw Error('Sin coincidencias. Para reservas decí “programado” o “cancelar”.')
  return targets.map(old=>{
    const next:CleaningInput={unit:i.unit,kind:i.kind,date:i.date??old?.date??today,time:i.time??old?.time,note:old?.note??''}
    if(i.action!=='quitar'&&(agenda?next.date<today:next.date>today))throw Error('Revisá la fecha. Agenda desde hoy e historial hasta hoy.')
    return {old,next,action:i.action,scope:i.scope}
  })
}

export type Proposal=ReturnType<typeof review>[number]
export async function apply(repo:Repository,p:Proposal){
  const {old,next,scope,action}=p
  const agenda=scope==='agenda'
  const data=await repo.load()
  if(action==='crear'){
    const rows=agenda?data.schedules.filter(s=>s.status==='scheduled'):data.cleanings
    if(rows.some(r=>r.unit===next.unit&&r.kind===next.kind&&r.date===next.date&&r.time===next.time))
      throw Error('Ese registro ya existe.')
    return agenda?repo.schedule(next):repo.addCleaning(next)
  }
  const current=(agenda?data.schedules:data.cleanings).find(r=>r.id===old?.id)
  if(!old||JSON.stringify(current)!==JSON.stringify(old))throw Error('El registro cambió. Volvé a revisarlo.')
  if(action==='quitar')return agenda?repo.cancelSchedule(old.id):repo.deleteCleaning(old.id)
  return agenda?repo.reschedule(old.id,next.date,next.time):repo.editCleaning(old.id,next)
}
