import { createClient } from '@supabase/supabase-js'
import { catalog } from './catalog.ts'
import { validateCleaning, localDate, isDate } from './model.ts'
import type { Apartment, Cleaning, CleaningInput, Data, Occupancy } from './model.ts'
import type { AccessRequest, Membership, Schedule, ScheduleInput, WorkerRole, Role } from './team.ts'
import { validateSchedule } from './team.ts'
import type { Repository } from './repository.ts'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY)?.trim()
export const supabase = url && key ? createClient(url, key) : null
export const authRedirect = () => new URL('/', window.location.origin).href
type AptRow = { declined_on:string|null; unit:string; occupancy:Occupancy; deferred_until:string|null; deferred_for_id:string|null }
type PersonRow = {name:string}
type AssignmentRow = {unit:string;housekeeper:string}
type CleaningRow = {id:string;unit:string;kind:Cleaning['kind'];cleaned_on:string;cleaned_time:string|null;note:string;created_at:string;source_id:string|null}
type ScheduleRow = {weekly:boolean;work_on:string|null;id:string;unit:string;kind:Cleaning['kind'];scheduled_on:string;scheduled_time:string|null;note:string;status:Schedule['status'];requested_by:string|null;created_at:string;completed_cleaning_id:string|null}
type MemberRow = {user_id:string;owner_id:string;role:Role;housekeeper:string|null}
type RequestRow = {user_id:string;email:string;requested_role:WorkerRole;status:AccessRequest['status'];created_at:string}
type Result<T> = {data:T|null;error:{message:string;code?:string}|null}
function unwrap<T>(result:Result<T>):T {
  if(result.error)throw new Error(result.error.code==='23505'?'Ya existe un registro con esos datos.':result.error.message)
  return result.data as T
}
function client() {if(!supabase)throw new Error('Supabase no está configurado.');return supabase}
const memberFrom = (r:MemberRow):Membership => ({userId:r.user_id,ownerId:r.owner_id,role:r.role,housekeeper:r.housekeeper})
const requestFrom = (r:RequestRow):AccessRequest => ({userId:r.user_id,email:r.email,requestedRole:r.requested_role,status:r.status,createdAt:r.created_at})

export async function getAccess(userId:string) {
  const c=client()
  const member=unwrap(await c.from('glass_members').select('user_id,owner_id,role,housekeeper').eq('user_id',userId).maybeSingle()) as MemberRow|null
  if(member)return {member:memberFrom(member),request:null}
  const req=unwrap(await c.from('glass_access_requests').select('user_id,email,requested_role,status,created_at').eq('user_id',userId).maybeSingle()) as RequestRow|null
  return {member:null,request:req?requestFrom(req):null}
}
export async function requestAccess(userId:string,email:string,role:WorkerRole) {
  unwrap(await client().from('glass_access_requests').insert({user_id:userId,email,requested_role:role}))
}
export async function resubmitAccess(userId:string) {unwrap(await client().from('glass_access_requests').update({status:'pending'}).eq('user_id',userId).eq('status','rejected').select('user_id').single())}
export async function listTeam() {
  const c=client()
  const [m,r]=await Promise.all([c.from('glass_members').select('user_id,owner_id,role,housekeeper'),c.from('glass_access_requests').select('user_id,email,requested_role,status,created_at').order('created_at',{ascending:false})])
  return {members:(unwrap(m) as MemberRow[]).map(memberFrom),requests:(unwrap(r) as RequestRow[]).map(requestFrom)}
}
export async function reviewAccess(userId:string,approve:boolean,role?:WorkerRole,housekeeper?:string) {
  unwrap(await client().rpc('glass_review_access',{p_user:userId,p_approve:approve,p_role:role??null,p_housekeeper:housekeeper??null}))
}
export async function revokeAccess(userId:string) {unwrap(await client().rpc('glass_revoke_access',{p_user:userId}))}

export function cloudRepository(membership:Membership):Repository {
  const c=client(), ownerId=membership.ownerId
  let initialized=false
  async function allCleanings():Promise<Cleaning[]> {
    const rows:CleaningRow[]=[]
    for(let offset=0;;offset+=500){
      const batch=unwrap(await c.from('glass_cleanings').select('id,unit,kind,cleaned_on,cleaned_time,note,created_at,source_id')
        .eq('owner_id',ownerId).order('cleaned_on',{ascending:false}).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+499)) as CleaningRow[]
      rows.push(...batch);if(batch.length<500)break
    }
    return rows.map(r=>({id:r.id,unit:r.unit,kind:r.kind,date:r.cleaned_on,time:r.cleaned_time?.slice(0,5),note:r.note,createdAt:r.created_at,sourceId:r.source_id??undefined}))
  }
  async function allSchedules():Promise<Schedule[]> {
    const rows:ScheduleRow[]=[]
    for(let offset=0;;offset+=500){
      const batch=unwrap(await c.from('glass_schedules').select('id,unit,kind,weekly,work_on,scheduled_on,scheduled_time,note,status,requested_by,created_at,completed_cleaning_id')
        .eq('owner_id',ownerId).order('scheduled_on').order('id').range(offset,offset+499)) as ScheduleRow[]
      rows.push(...batch);if(batch.length<500)break
    }
    return rows.map(r=>({id:r.id,unit:r.unit,kind:r.kind,weekly:r.weekly,workDate:r.work_on??undefined,date:r.scheduled_on,time:r.scheduled_time?.slice(0,5),note:r.note,status:r.status,requestedBy:r.requested_by,createdAt:r.created_at,cleaningId:r.completed_cleaning_id}))
  }
  function cleaningRow(input:CleaningInput){
    validateCleaning(input)
    return {owner_id:ownerId,unit:input.unit,kind:input.kind,cleaned_on:input.date,cleaned_time:input.time||null,note:input.note.trim()}
  }
  async function updateSchedule(id:string,values:Record<string,unknown>){
    unwrap(await c.from('glass_schedules').update(values).eq('owner_id',ownerId).eq('id',id).eq('status','scheduled').select('id').single())
  }
  return {
    async load():Promise<Data>{
      if(!initialized && membership.role==='admin'&&membership.userId===ownerId){
        unwrap(await c.rpc('glass_initialize_catalog',{p_catalog:catalog}));initialized=true
      }
      const [a,h,r,cleanings,schedules,contacts]=await Promise.all([
        c.from('glass_apartments').select('unit,occupancy,declined_on,deferred_until,deferred_for_id').eq('owner_id',ownerId),
        c.from('glass_housekeepers').select('name').eq('owner_id',ownerId).order('name'),
        c.from('glass_assignments').select('unit,housekeeper').eq('owner_id',ownerId),
        allCleanings(),allSchedules(),
        c.from('glass_contacts').select('name,phone').eq('owner_id',ownerId),
      ])
      const assignments=unwrap(r) as AssignmentRow[]
      const apartments:Apartment[]=(unwrap(a) as AptRow[]).map(x=>({
        unit:x.unit,declinedOn:x.declined_on,occupancy:x.occupancy,deferredUntil:x.deferred_until,deferredForId:x.deferred_for_id,
        housekeepers:assignments.filter(y=>y.unit===x.unit).map(y=>y.housekeeper).sort(),
      })).sort((x,y)=>Number(x.unit)-Number(y.unit))
      const events=membership.role==='admin'?unwrap(await c.from('glass_events').select('*').order('id',{ascending:false}).limit(250)):undefined
      return {events,phones:Object.fromEntries(unwrap(contacts).map(x=>[x.name,x.phone])),apartments,cleanings,housekeepers:(unwrap(h) as PersonRow[]).map(x=>x.name),schedules}
    },
    async savePhone(name,phone){
      const table=c.from('glass_contacts')
      unwrap(await (phone?table.upsert({owner_id:ownerId,name,phone}):table.delete().eq('owner_id',ownerId).eq('name',name)))
    },
    async setOccupancy(unit,value){unwrap(await c.from('glass_apartments').update({occupancy:value}).eq('owner_id',ownerId).eq('unit',unit).select('unit').single())},
    async addCleaning(input){unwrap(await c.from('glass_cleanings').insert(cleaningRow(input)))},
    async editCleaning(id,input){const row=cleaningRow(input);unwrap(await c.from('glass_cleanings').update({kind:row.kind,cleaned_on:row.cleaned_on,cleaned_time:row.cleaned_time,note:row.note}).eq('owner_id',ownerId).eq('unit',row.unit).eq('id',id).select('id').single())},
    async deleteCleaning(id){unwrap(await c.from('glass_cleanings').delete().eq('owner_id',ownerId).eq('id',id).select('id').single())},
    async postpone(unit){unwrap(await c.rpc('glass_postpone',{p_unit:unit}))},
    async setHousekeepers(unit,names){unwrap(await c.rpc('glass_set_housekeepers',{p_unit:unit,p_names:names}))},
    async importHistory(records){
      for(let i=0;i<records.length;i+=100){const rows=records.slice(i,i+100).map(r=>({...cleaningRow(r),source_id:r.sourceId}));unwrap(await c.from('glass_cleanings').upsert(rows,{onConflict:'owner_id,source_id',ignoreDuplicates:true}))}
    },
    async schedule(input:ScheduleInput){
      validateSchedule(input)
      unwrap(await c.from('glass_schedules').insert({owner_id:ownerId,unit:input.unit,kind:input.kind,weekly:!!input.weekly,status:input.requested?'requested':'scheduled',scheduled_on:input.date,scheduled_time:input.time||null,note:input.note.trim(),requested_by:membership.userId}))
    },
    async reschedule(id,date,time){if(!isDate(date)||date<localDate())throw new Error('Elegí hoy o una fecha futura.');const row=unwrap(await c.from('glass_schedules').select('kind').eq('id',id).single()) as {kind:string}|null
      if(!row)throw Error('Programación no disponible')
      await updateSchedule(id,row.kind==='Ingreso'?{work_on:date}:{scheduled_on:date,scheduled_time:time||null})},
    async refuse(unit,id){unwrap(await c.rpc('glass_refuse',{p_unit:unit,p_id:id??null}))},
    async review(id,accept){
      unwrap(await c.from('glass_schedules').update({status:accept?'scheduled':'declined'}).eq('id',id).eq('status','requested').select('id').single())
    },
    async cancelSchedule(id){await updateSchedule(id,{status:'cancelled'})},
    async completeSchedule(id,date,time){if(!isDate(date)||date>localDate())throw new Error('Elegí una fecha real de limpieza.');unwrap(await c.rpc('glass_complete_timed',{p_id:id,p_cleaned_on:date,p_time:time||null}))},
  }
}
