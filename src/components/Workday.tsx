import { useState } from 'react'
import { ArrowLeft, ArrowRight, CalendarClock, CalendarDays, CheckCircle2, ChevronRight, Clock3, Plus, X } from 'lucide-react'
import type { Apartment, ApartmentStatus, Data, CleaningKind } from '../data/model.ts'
import { dateAfter, formatDate, localDate } from '../data/model.ts'
import type { Schedule, ScheduleInput } from '../data/team.ts'
import { plannedForDay } from '../data/team.ts'

export type ScheduleActions = {
  busy:boolean; canComplete:boolean; userId:string|null;
  onSchedule:(input:ScheduleInput)=>Promise<boolean>;
  onComplete:(id:string,date:string)=>Promise<boolean>;
  onReschedule:(id:string,date:string)=>Promise<boolean>;
  onCancel:(id:string)=>Promise<boolean>
}

export function ScheduleForm({ apartments, initialUnit, initialDate, busy, onSave, onClose }:{
  apartments:Apartment[];initialUnit?:string;initialDate?:string;busy:boolean;
  onSave:(input:ScheduleInput)=>Promise<boolean>;onClose:()=>void
}) {
  const [unit,setUnit]=useState(initialUnit??'')
  const [kind,setKind]=useState<CleaningKind>('Servicio')
  const [date,setDate]=useState(initialDate&&initialDate>=localDate()?initialDate:localDate())
  const [note,setNote]=useState('')
  return <form className="inline-editor schedule-form" onSubmit={async e=>{e.preventDefault();if(await onSave({unit,kind,date,note}))onClose()}}>
    <div className="editor-heading"><h3>Programar limpieza</h3><button type="button" className="icon-button" aria-label="Cerrar programación" onClick={onClose} disabled={busy}><X size={20}/></button></div>
    {!initialUnit&&<label>Apartamento<select required value={unit} onChange={e=>setUnit(e.target.value)} disabled={busy}><option value="">Elegir apartamento</option>{apartments.map(a=><option key={a.unit} value={a.unit}>{a.unit}{a.housekeepers.length?' · '+a.housekeepers.join(' / '):''}</option>)}</select></label>}
    <label>Tipo<select value={kind} onChange={e=>setKind(e.target.value as CleaningKind)} disabled={busy}><option>Servicio</option><option>Ingreso</option></select></label>
    <label>Fecha programada<input required type="date" min={localDate()} value={date} onChange={e=>setDate(e.target.value)} disabled={busy}/></label>
    <label>Observaciones (opcional)<textarea rows={2} value={note} onChange={e=>setNote(e.target.value)} maxLength={500} disabled={busy}/></label>
    <button className="primary full-width" disabled={busy||!unit}><CalendarClock size={18}/> {busy?'Guardando…':'Programar limpieza'}</button>
  </form>
}

export function ScheduleCard({ schedule:s, apartment, actions, onRoom, today }: {
  schedule:Schedule; apartment?:Apartment; actions:ScheduleActions; onRoom?: (unit:string)=>void; today:string
}) {
  const [edit,setEdit]=useState<'complete'|'reschedule'|null>(null)
  const [date,setDate]=useState(today)
  const open=s.status==='scheduled'
  const canEdit=open&&(actions.canComplete||s.requestedBy===actions.userId)
  const due=s.date<today&&open
  return <article className="schedule-card">
    <div className="schedule-card-title">
      <span className={'history-icon '+(s.kind==='Ingreso'?'entry':'service')}><CalendarClock size={20}/></span>
      <div className="history-text"><strong>{onRoom?<button className="schedule-room-link" onClick={()=>onRoom(s.unit)}>Apto {s.unit} <ChevronRight size={15}/></button>:'Apto '+s.unit} · {s.kind}</strong><span>{formatDate(s.date)}{apartment?.housekeepers.length?' · '+apartment.housekeepers.join(' / '):''}</span></div>
      <span className={'schedule-status '+(s.status==='completed'?'done':due?'late':s.status)}>{s.status==='completed'?'Realizado':s.status==='cancelled'?'Cancelado':due?'Atrasado':'Programado'}</span>
    </div>
    {s.note&&<p className="muted schedule-note">{s.note}</p>}
    {canEdit&&<div className="schedule-actions">
      {actions.canComplete&&<button className="primary small-button" disabled={actions.busy} onClick={()=>{setDate(today);setEdit('complete')}}><CheckCircle2 size={16}/> Completar</button>}
      <button className="secondary small-button" disabled={actions.busy} onClick={()=>{setDate(s.date<today?today:s.date);setEdit('reschedule')}}>Reprogramar</button>
      <button className="cancel-link" disabled={actions.busy} onClick={()=>void actions.onCancel(s.id)}>Cancelar</button>
    </div>}
    {edit&&open&&<form className="schedule-edit" onSubmit={async e=>{e.preventDefault();if(await (edit==='complete'?actions.onComplete(s.id,date):actions.onReschedule(s.id,date)))setEdit(null)}}>
      <label>{edit==='complete'?'Fecha real de limpieza':'Nueva fecha'}<input type="date" required value={date} onChange={e=>setDate(e.target.value)} min={edit==='reschedule'?today:undefined} max={edit==='complete'?today:undefined} disabled={actions.busy}/></label>
      <div className="schedule-actions"><button className="primary small-button" disabled={actions.busy}>{edit==='complete'?'Confirmar limpieza':'Guardar fecha'}</button><button type="button" className="secondary small-button" disabled={actions.busy} onClick={()=>setEdit(null)}>Volver</button></div>
    </form>}
  </article>
}

function automaticForDay(data:Data,states:Map<string,ApartmentStatus>,day:string,today:string) {
  return data.apartments.filter(a=>{
    const s=states.get(a.unit)
    return !!s?.dueDate && (s.dueDate===day||(day===today&&s.dueDate<today))
      && !data.schedules.some(x=>x.unit===a.unit&&x.status==='scheduled'&&(x.date===day||(day===today&&x.date<today)))
  })
}
function shortDay(date:string) {return new Intl.DateTimeFormat('es-UY',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'))}

export function Workday({ data,states,today,actions,onRoom }:{
  data:Data;states:Map<string,ApartmentStatus>;today:string;actions:ScheduleActions;onRoom:(unit:string)=>void
}){
  const [selected,setSelected]=useState(today)
  const [adding,setAdding]=useState(false)
  const days=[today,dateAfter(today,1),dateAfter(today,2)]

  const closed=data.schedules.filter(s=>s.date===selected&&s.status!=='scheduled')
  const noHistory=data.apartments.filter(a=>states.get(a.unit)?.status==='no-history'&&!data.schedules.some(s=>s.unit===a.unit&&s.status==='scheduled'))
  function agenda(day:string) {
    const planned=plannedForDay(data.schedules,day,today)
    const arrivals=planned.filter(s=>s.kind==='Ingreso')
    const services=planned.filter(s=>s.kind==='Servicio')
    const suggestions=automaticForDay(data,states,day,today)
    return {day,arrivals,services,suggestions,total:planned.length+suggestions.length}
  }
  const preview=days.map(agenda)
  const {arrivals,services,suggestions}=preview.find(item=>item.day===selected)??agenda(selected)
  const renderSchedule=(s:Schedule)=><ScheduleCard key={s.id} schedule={s} apartment={data.apartments.find(a=>a.unit===s.unit)} actions={actions} onRoom={onRoom} today={today}/>
  return <section className="content-section workday-screen">
    <div className="building-hero night-sky"><div className="hero-date"><CalendarDays size={16}/>{shortDay(today)}</div><h1>Día de trabajo<span>.</span></h1><div className="hero-meta"><span>{preview[0].total} pendientes hoy</span><span className="hero-today">{data.cleanings.filter(c=>c.date===today).length} realizadas</span></div></div>
    <div className="day-strip" aria-label="Próximos días">{preview.map(({day,arrivals,services,suggestions},i)=><button key={day} aria-pressed={selected===day} className={selected===day?'selected':''} onClick={()=>setSelected(day)}><span>{i===0?'Hoy':i===1?'Mañana':'Pasado mañana'}</span><strong>{shortDay(day)}</strong><span>{arrivals.length} ing. · {services.length+suggestions.length} serv.</span></button>)}</div>
    <div className="agenda-date"><button className="icon-button" aria-label="Día anterior" onClick={()=>setSelected(dateAfter(selected,-1))}><ArrowLeft size={20}/></button><label>Fecha de trabajo<input type="date" value={selected} aria-label="Fecha de trabajo" onChange={e=>{if(e.target.value)setSelected(e.target.value)}}/></label><button className="icon-button" aria-label="Día siguiente" onClick={()=>setSelected(dateAfter(selected,1))}><ArrowRight size={20}/></button></div>
    <button className="primary full-width" disabled={actions.busy||!data.apartments.length} onClick={()=>setAdding(!adding)}><Plus size={20}/> Programar servicio o ingreso</button>
    {adding&&<ScheduleForm apartments={data.apartments} initialDate={selected} busy={actions.busy} onSave={actions.onSchedule} onClose={()=>setAdding(false)}/>}
    <div className="section-heading"><div><h2 className="page-title">Ingresos ({arrivals.length})</h2><p>{formatDate(selected)}</p></div></div>
    {arrivals.length ? arrivals.map(renderSchedule) : <div className="empty-state"><CalendarClock size={23}/> Sin ingresos pendientes.</div>}
    <div className="section-heading"><div><h2 className="page-title">Servicios ({services.length+suggestions.length})</h2>
      <p>{services.length} programados · {suggestions.length} sugeridos</p>
    </div></div>
    {services.map(renderSchedule)}
    {!services.length&&!suggestions.length&&<div className="empty-state"><CheckCircle2 size={23}/> Sin servicios pendientes.</div>}
    {suggestions.map(a=>{
      const state=states.get(a.unit)!
      const due=state.dueDate!
      return <button className="history-item history-link" key={a.unit} onClick={()=>onRoom(a.unit)}>
        <span className="history-icon service"><Clock3 size={20}/></span>
        <span className="history-text"><strong>Apto {a.unit} · Servicio sugerido</strong>
          <span>{due<today?'Vencido desde el':'Vence el'} {formatDate(due)}{state.deferred?' · Aplazado':''}</span>
        </span><ChevronRight size={18}/>
      </button>
    })}
    {selected===today&&!!noHistory.length&&<><h2>Ocupados sin registro ({noHistory.length})</h2>{noHistory.map(a=><button className="history-item history-link" key={a.unit} onClick={()=>onRoom(a.unit)}><span className="history-text"><strong>Apto {a.unit}</strong><span>Sin limpieza registrada</span></span><ChevronRight size={18}/></button>)}</>}
    {!!closed.length&&<><h2>Realizadas o canceladas</h2>{closed.map(s=><ScheduleCard key={s.id} schedule={s} actions={actions} today={today} onRoom={onRoom}/>)}</>}
  </section>
}

export function ApartmentSchedule({ apartment,schedules,actions }: {apartment:Apartment;schedules:Schedule[];actions:ScheduleActions}) {
  const [adding,setAdding]=useState(false)
  const pending=schedules.filter(s=>s.unit===apartment.unit&&s.status==='scheduled').sort((a,b)=>a.date.localeCompare(b.date))
  return <section className="record-section">
    <h2>Agenda del apartamento</h2>
    <button className="secondary full-width" onClick={()=>setAdding(!adding)} disabled={actions.busy}><CalendarClock size={20}/> Programar limpieza</button>
    {adding&&<ScheduleForm apartments={[apartment]} initialUnit={apartment.unit} busy={actions.busy} onSave={actions.onSchedule} onClose={()=>setAdding(false)}/>}
    {pending.map(s=><ScheduleCard key={s.id} schedule={s} actions={actions} today={localDate()}/>)}
    {!pending.length&&!adding&&<p className="muted">Sin servicios o ingresos programados.</p>}
  </section>
}
