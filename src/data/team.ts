import { dateAfter, isDate, localDate } from './model.ts'
import type { CleaningKind } from './model.ts'

export type Role = 'admin' | 'vidriero' | 'mucama'
export type WorkerRole = Exclude<Role, 'admin'>
export type Membership = { userId:string; ownerId:string; role:Role; housekeeper:string|null }
export type AccessRequest = { userId:string; email:string; requestedRole:WorkerRole; status:'pending'|'approved'|'rejected'; createdAt:string }
export type ScheduleStatus = 'scheduled'|'completed'|'cancelled'|'requested'|'declined'|'refused'
export type ScheduleInput = { weekly?:boolean; workDate?:string; requested?:boolean; unit:string; kind:CleaningKind; date:string; time?:string; note:string }
export type Schedule = ScheduleInput & { id:string; status:ScheduleStatus; requestedBy:string|null; createdAt:string; cleaningId:string|null }
export const canClean = (role:Role) => role === 'vidriero'
export const roleLabel = (role:Role) => role === 'admin' ? 'Administrador' : role === 'vidriero' ? 'Vidriero' : 'Mucama'

export function validateSchedule(input:ScheduleInput, today=localDate()) {
  if (!['Ingreso','Servicio'].includes(input.kind)) throw new Error('Elegí un tipo de limpieza válido.')
  if (!isDate(input.date) || input.date<today) throw new Error('Elegí hoy o una fecha futura.')
  if (input.note.trim().length>500) throw new Error('La observación no puede superar 500 caracteres.')
}
// The stored date is the actual arrival date, not the window-cleaning deadline.
export function scheduleWorkDate(schedule:Pick<ScheduleInput,'kind'|'date'|'workDate'>) {
  return schedule.kind==='Ingreso'?(schedule.workDate??dateAfter(schedule.date,-1)):schedule.date
}

export function plannedForDay(schedules:Schedule[], day:string, today:string) {
  return schedules.filter(s=>{
    if(s.status!=='scheduled')return false
    const workDate=scheduleWorkDate(s)
    return workDate===day||(day===today&&workDate<today)
  }).sort((a,b)=>scheduleWorkDate(a).localeCompare(scheduleWorkDate(b))||(a.time||'99').localeCompare(b.time||'99')||Number(a.unit)-Number(b.unit))
}

export const ARRIVAL_LOOKAHEAD_DAYS = 3

// Each selected workday shows arrivals to prepare for that day. Only today
// also includes pending arrivals whose preparation deadline has passed.
export function arrivalGroups(schedules:Schedule[], selected:string, today:string) {
  const groups:{date:string;overdue:boolean;arrivals:Schedule[]}[]=[]
  const arrivals=plannedForDay(schedules,selected,today).filter(s=>s.kind==='Ingreso')
  const overdue=arrivals.filter(s=>scheduleWorkDate(s)<selected)
  if(overdue.length)groups.push({date:selected,overdue:true,arrivals:overdue})
  const sameDay=arrivals.filter(s=>scheduleWorkDate(s)===selected)
  if(sameDay.length)groups.push({date:selected,overdue:false,arrivals:sameDay})
  return groups
}
