import { isDate, localDate } from './model.ts'
import type { CleaningKind } from './model.ts'

export type Role = 'admin' | 'vidriero' | 'mucama'
export type WorkerRole = Exclude<Role, 'admin'>
export type Membership = { userId:string; ownerId:string; role:Role; housekeeper:string|null }
export type AccessRequest = { userId:string; email:string; requestedRole:WorkerRole; status:'pending'|'approved'|'rejected'; createdAt:string }
export type ScheduleStatus = 'scheduled'|'completed'|'cancelled'
export type ScheduleInput = { unit:string; kind:CleaningKind; date:string; time?:string; note:string }
export type Schedule = ScheduleInput & { id:string; status:ScheduleStatus; requestedBy:string|null; createdAt:string; cleaningId:string|null }
export const canClean = (role:Role) => role !== 'mucama'
export const roleLabel = (role:Role) => role === 'admin' ? 'Administrador · Vidriero' : role === 'vidriero' ? 'Vidriero' : 'Mucama'

export function validateSchedule(input:ScheduleInput, today=localDate()) {
  if (!['Ingreso','Servicio'].includes(input.kind)) throw new Error('Elegí un tipo de limpieza válido.')
  if (!isDate(input.date) || input.date<today) throw new Error('Elegí hoy o una fecha futura.')
  if (input.note.trim().length>500) throw new Error('La observación no puede superar 500 caracteres.')
}
export function plannedForDay(schedules:Schedule[], day:string, today:string) {
  return schedules.filter(s=>s.status==='scheduled' && (s.date===day || (day===today && s.date<today)))
    .sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'99').localeCompare(b.time||'99')||Number(a.unit)-Number(b.unit))
}
