import { useState } from 'react'
import { Trash2, MessageCircle, Ban, ArrowLeft, ArrowRight, CalendarClock, CalendarDays, CheckCircle2, ChevronRight, Clock, Plus, X } from 'lucide-react'
import type { Apartment, ApartmentStatus, Data, CleaningKind } from '../data/model.ts'
import { dateAfter, daysBetween, formatDate, localDate } from '../data/model.ts'
import type { Schedule, ScheduleInput } from '../data/team.ts'
import { ARRIVAL_LOOKAHEAD_DAYS, arrivalGroups, plannedForDay, scheduleWorkDate } from '../data/team.ts'

export type ScheduleActions = {
  refuse:(unit:string,id?:string)=>void; review:(id:string,accept:boolean)=>void;
  phones?:Record<string,string>; onSuggested:(unit:string,date:string,time:string)=>Promise<boolean>;
  busy:boolean; canComplete:boolean; userId:string|null;
  onSchedule:(input:ScheduleInput)=>Promise<boolean>;
  onComplete:(id:string,date:string,time?:string)=>Promise<boolean>;
  onReschedule:(id:string,date:string,time?:string)=>Promise<boolean>;
  onCancel:(id:string)=>Promise<boolean>
}

export function ScheduleForm({ apartments, initialUnit, initialDate, busy, onSave, onClose }:{
  apartments:Apartment[];initialUnit?:string;initialDate?:string;busy:boolean;
  onSave:(input:ScheduleInput)=>Promise<boolean>;onClose:()=>void
}) {
  const [unit,setUnit]=useState(initialUnit??'')
  const [kind,setKind]=useState<CleaningKind>('Servicio')
  const [date,setDate]=useState(initialDate&&initialDate>=localDate()?initialDate:localDate())
  const [time,setTime]=useState('')
  const [weekly,setWeekly]=useState(false)
  const [note,setNote]=useState('')
  return <form className="inline-editor schedule-form" onSubmit={async e=>{e.preventDefault();if(await onSave({unit,kind,date,time,note,weekly:weekly&&kind==="Servicio"}))onClose()}}>
    <div className="editor-heading"><h3>Programar limpieza</h3><button type="button" className="icon-button" aria-label="Cerrar programación" onClick={onClose} disabled={busy}><X size={20}/></button></div>
    {!initialUnit&&<label>Apartamento<select required value={unit} onChange={e=>setUnit(e.target.value)} disabled={busy}><option value="">Elegir apartamento</option>{apartments.map(a=><option key={a.unit} value={a.unit}>{a.unit}{a.housekeepers.length?' · '+a.housekeepers.join(' / '):''}</option>)}</select></label>}
    <label>Tipo<select value={kind} onChange={e=>setKind(e.target.value as CleaningKind)} disabled={busy}><option>Servicio</option><option>Ingreso</option></select></label>
    {kind==='Servicio'&&<label className="flex items-center gap-3 py-2"><input type="checkbox" checked={weekly} onChange={e=>setWeekly(e.target.checked)}/> Repetir cada semana</label>}
    <label>{kind==='Ingreso'?'Fecha de ingreso':'Fecha programada'}<input required type="date" min={localDate()} value={date} onChange={e=>setDate(e.target.value)} disabled={busy}/></label>
    {kind==='Ingreso'&&date&&<p className="muted">Limpieza a más tardar el {formatDate(scheduleWorkDate({kind,date}))}.</p>}
    <label>{kind==='Ingreso'?'Hora de ingreso':'Hora prevista'} (opcional)<input type="time" value={time} disabled={busy} onChange={e=>setTime(e.target.value)}/></label>
    <label>Observaciones (opcional)<textarea rows={2} value={note} onChange={e=>setNote(e.target.value)} maxLength={500} disabled={busy}/></label>
    <button className="primary full-width" disabled={busy||!unit}><CalendarClock size={18}/> {busy?'Guardando…':'Programar limpieza'}</button>
  </form>
}

function WhatsApp({apartment,phones,event}:{apartment:Apartment;phones?:Record<string,string>;event:Schedule}) {
  const [show,setShow]=useState(false)
  const workDate=scheduleWorkDate(event)
  const arrivalInfo=event.kind==='Ingreso'
    ? " (ingreso el "+formatDate(event.date)+(event.time?" a las "+event.time:"")+")"
    : event.time?" a las "+event.time:""
  const text=encodeURIComponent("Hola, ¿coordinamos la limpieza de vidrios del apto "+event.unit+(workDate<localDate()?" pendiente desde el ":" para el ")+formatDate(workDate)+arrivalInfo+"? Gracias.")
  const names=apartment.housekeepers
  const link=(name:string)=>phones?.[name]
    ? <a className="tool chat" aria-label={"WhatsApp · "+name} title={"WhatsApp · "+name} key={name} href={'https://wa.me/'+phones[name]+'?text='+text} target="_blank" rel="noopener noreferrer"><MessageCircle size={20}/>{show&&name}</a>
    : <p className="muted" key={name}>Falta el teléfono de {name}. El administrador puede cargarlo en Datos.</p>
  if(names.length===1&&phones?.[names[0]])return link(names[0])
  return <>
    <button type="button" className="tool chat" title="WhatsApp" aria-label="WhatsApp" aria-expanded={show} onClick={()=>setShow(!show)}><MessageCircle size={20}/></button>
    {show&&(names.length?names.map(link):<p className="muted">Este apartamento no tiene mucama asignada.</p>)}
  </>
}

export function ScheduleCard({ overdueSince,suggested=false,schedule:s, apartment, actions, onRoom, today }: {
  overdueSince?:string; suggested?:boolean; schedule:Schedule; apartment?:Apartment; actions:ScheduleActions; onRoom?: (unit:string)=>void; today:string
}) {
  const [edit,setEdit]=useState<'complete'|'reschedule'|null>(null)
  const [date,setDate]=useState(today)
  const [time,setTime]=useState('')
  async function save(){
    if(edit==='complete')return suggested?actions.onSuggested(s.unit,date,time):actions.onComplete(s.id,date,time)
    return suggested?actions.onSchedule({unit:s.unit,kind:'Servicio',date,time,note:''}):actions.onReschedule(s.id,date,time)
  }
  const open=s.status==='scheduled'
  const canEdit=open&&actions.canComplete
  const workDate=scheduleWorkDate(s)
  const isArrival=s.kind==='Ingreso'
  const combined=isArrival&&workDate===s.date
  const due=(!!overdueSince||workDate<today)&&open
  return <article className="schedule-card">
    <div className="schedule-card-title">
      <span className={'history-icon '+(s.kind==='Ingreso'?'entry':'service')}><CalendarClock size={20}/></span>
      <div className="history-text"><strong>{onRoom?<button className="schedule-room-link" onClick={()=>onRoom(s.unit)}>Apto {s.unit} <ChevronRight size={15}/></button>:'Apto '+s.unit} · {suggested?'Servicio sugerido':s.kind}</strong>{!!apartment?.housekeepers.length&&<span>{apartment.housekeepers.join(' / ')}</span>}</div>
      <span className={'schedule-status '+(s.status==='completed'?'done':due?'late':s.status)}>{s.status==='refused'?'Declinado por ocupante':s.status==='declined'?'Solicitud declinada':s.status==='completed'?'Realizado':s.status==='cancelled'?'Cancelado':due?'Vencido':suggested?'Sugerido':'Programado'}</span>
    </div>
    {s.weekly&&<strong className="text-sm text-indigo-700">Semanal</strong>}
    <div className={'schedule-timing'+(due?' timing-late':'')+(combined?' combined':'')}>
      <div className="schedule-date-cell"><CalendarDays size={18}/><div>
        <span className="timing-label">{combined?'Ingreso y limpieza':'Día de limpieza'}</span>
        <time dateTime={workDate}>{formatDate(workDate)}</time>
        <span className="timing-relative">{relativeDay(workDate,today)}</span>
        {combined&&s.time&&<small>Ingreso · {s.time}</small>}
      </div></div>
      {!combined&&<div className={isArrival?'schedule-date-cell':'schedule-time-cell'}>
        {isArrival?<CalendarClock size={18}/>:<Clock size={18}/>}
        <div><span className="timing-label">{isArrival?'Día de ingreso':'Hora de limpieza'}</span>
        {isArrival?<><time dateTime={s.date}>{formatDate(s.date)}</time>{s.time&&<small>{s.time}</small>}</>:s.time?<time dateTime={s.time}>{s.time}</time>:<span>Sin hora</span>}</div>
      </div>}
    </div>
    {overdueSince&&overdueSince!==s.date&&<p className="muted">Venció el {formatDate(overdueSince)} · Programado para el {formatDate(s.date)}</p>}
    {s.note&&<p className="muted schedule-note">{s.note}</p>}
    {canEdit&&<div className="schedule-actions">
      {actions.canComplete&&<button className="tool finish" title="Completar" aria-label="Completar" disabled={actions.busy} onClick={()=>{setDate(today);setTime('');setEdit('complete')}}><CheckCircle2 size={21}/></button>}
      <button className="tool" title="Reagendar" aria-label="Reagendar" disabled={actions.busy} onClick={()=>{setDate(workDate<today?today:workDate);setTime(s.time||'');setEdit('reschedule')}}><CalendarClock size={20}/></button>
      {actions.canComplete&&apartment&&<WhatsApp apartment={apartment} phones={actions.phones} event={s}/>}
      {!isArrival&&actions.canComplete&&apartment?.occupancy==='occupied'&&<button className="tool refuse" title="Declinar servicio" aria-label="Declinar servicio" disabled={actions.busy} onClick={()=>{if(confirm('¿El ocupante declinó el servicio? El próximo vence en 7 días.'))actions.refuse(s.unit,suggested?undefined:s.id)}}><Ban size={20}/></button>}
      {!suggested&&<button className="tool remove" aria-label={isArrival?'Eliminar ingreso':'Eliminar servicio'} title={isArrival?'Eliminar ingreso':'Eliminar servicio'} disabled={actions.busy} onClick={()=>{if(confirm(s.weekly?'¿Eliminar el servicio y detener la repetición semanal?':'¿Eliminar esta programación?'))void actions.onCancel(s.id)}}><Trash2 size={20}/></button>}
    </div>}
    {edit&&open&&<form className="schedule-edit" onSubmit={async e=>{e.preventDefault();if(await save())setEdit(null)}}>
      <label>{edit==='complete'?'Fecha real de limpieza':'Nueva fecha de limpieza'}<input type="date" required value={date} onChange={e=>setDate(e.target.value)} min={edit==='reschedule'?today:undefined} max={edit==='complete'?today:undefined} disabled={actions.busy}/></label>
      {edit==='reschedule'&&isArrival?<p className="muted">Ingreso · {formatDate(s.date)}</p>:<label>Hora de limpieza (opcional)<input type="time" value={time} disabled={actions.busy} onChange={e=>setTime(e.target.value)}/></label>}
      <div className="schedule-actions"><button className="primary small-button" disabled={actions.busy}>{edit==='complete'?'Confirmar limpieza':'Guardar fecha'}</button><button type="button" className="secondary small-button" disabled={actions.busy} onClick={()=>setEdit(null)}>Volver</button></div>
    </form>}
  </article>
}

function serviceList(data:Data,states:Map<string,ApartmentStatus>,day:string,today:string,planned:Schedule[]) {
  const cards:{event:Schedule;suggested:boolean;overdueSince?:string}[]=planned
    .filter(s=>s.kind==='Servicio')
    .map(event=>({event,suggested:false,overdueSince:event.date<today?event.date:undefined}))
  for(const {unit} of data.apartments){
    const date=states.get(unit)?.dueDate
    const overdue=!!date&&day===today&&date<today
    if(!date||(!overdue&&date!==day))continue
    const existing=cards.find(c=>c.event.unit===unit)
    if(existing){
      if(overdue&&(!existing.overdueSince||date<existing.overdueSince))existing.overdueSince=date
      continue
    }
    const future=data.schedules.filter(s=>s.unit===unit&&s.kind==='Servicio'&&s.status==='scheduled'&&s.date>day&&s.date>=today)
      .sort((a,b)=>a.date.localeCompare(b.date))[0]
    if(future||(!overdue&&planned.some(s=>s.unit===unit)))continue
    cards.push({suggested:true,overdueSince:overdue?date:undefined,event:{
      id:'suggestion-'+unit,unit,kind:'Servicio',date,note:'',status:'scheduled',requestedBy:null,createdAt:'',cleaningId:null
    }})
  }
  return cards.sort((a,b)=>(a.overdueSince??'9999').localeCompare(b.overdueSince??'9999'))
}
function shortDay(date:string) {return new Intl.DateTimeFormat('es-UY',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'))}
function relativeDay(date:string,today:string) {
  const distance=daysBetween(today,date)
  if(distance===0)return 'Hoy'
  if(distance===1)return 'Mañana'
  if(distance===2)return 'Pasado mañana'
  if(distance===3)return 'En 3 días'
  return new Intl.DateTimeFormat('es-UY',{weekday:'long',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'))
}

export function Workday({ data,states,today,actions,onRoom }:{
  data:Data;states:Map<string,ApartmentStatus>;today:string;actions:ScheduleActions;onRoom:(unit:string)=>void
}){
  const [chosen,setSelected]=useState<string|null>(null)
  const selected=chosen??today
  const [adding,setAdding]=useState(false)
  const days=Array.from({length:ARRIVAL_LOOKAHEAD_DAYS+1},(_,i)=>dateAfter(today,i))

  const closed=data.schedules.filter(s=>scheduleWorkDate(s)===selected&&!['scheduled','requested','declined'].includes(s.status))
  const noHistory=data.apartments.filter(a=>states.get(a.unit)?.status==='no-history'&&!data.schedules.some(s=>s.unit===a.unit&&s.status==='scheduled'))
  function agenda(day:string) {
    const planned=plannedForDay(data.schedules,day,today)
    const arrivals=planned.filter(s=>s.kind==='Ingreso')
    const services=serviceList(data,states,day,today,planned)
    return {day,arrivals,services,total:arrivals.length+services.length}
  }
  const preview=days.map(agenda)
  const {services}=preview.find(item=>item.day===selected)??agenda(selected)
  const arrivals=arrivalGroups(data.schedules,selected,today)
  const arrivalCount=arrivals.reduce((total,group)=>total+group.arrivals.length,0)
  const overdue=services.filter(c=>c.overdueSince).length
  const suggested=services.filter(c=>c.suggested&&!c.overdueSince).length
  const renderSchedule=(s:Schedule)=><ScheduleCard key={s.id} schedule={s} apartment={data.apartments.find(a=>a.unit===s.unit)} actions={actions} onRoom={onRoom} today={today}/>
  return <section className="content-section workday-screen">
    <div className="building-hero night-sky"><div className="hero-date"><CalendarDays size={16}/>{shortDay(today)}</div><h1>Día de trabajo<span>.</span></h1><div className="hero-meta"><span>{preview[0].total} pendientes hoy</span><span className="hero-today">{data.cleanings.filter(c=>c.date===today).length} realizadas</span></div></div>
    {data.schedules.filter(s=>s.status==='requested').map(s=><article key={s.id} className="schedule-card">
      <strong>Servicio requerido · Apto {s.unit}</strong><span>{formatDate(s.date)}</span>
      <div className="schedule-actions"><button className="primary" disabled={actions.busy} onClick={()=>actions.review(s.id,true)}>Aceptar</button><button className="secondary" disabled={actions.busy} onClick={()=>actions.review(s.id,false)}>Declinar</button></div>
    </article>)}
    {data.schedules.filter(s=>s.status==='declined'&&s.date===selected).map(s=><p key={s.id}>Servicio requerido · Apto {s.unit} · Declinado</p>)}
    <div className="day-strip" aria-label="Hoy y próximos 3 días">{preview.map(({day,arrivals,services})=><button key={day} aria-pressed={selected===day} className={selected===day?'selected':''} onClick={()=>setSelected(day===today?null:day)}><span>{relativeDay(day,today)}</span><strong>{shortDay(day)}</strong><span>{arrivals.length} ing. · {services.length} serv.</span></button>)}</div>
    <div className="agenda-date"><button className="icon-button" aria-label="Día anterior" onClick={()=>setSelected(dateAfter(selected,-1))}><ArrowLeft size={20}/></button><label>Fecha de trabajo<input type="date" value={selected} aria-label="Fecha de trabajo" onChange={e=>{if(e.target.value)setSelected(e.target.value)}}/></label><button className="icon-button" aria-label="Día siguiente" onClick={()=>setSelected(dateAfter(selected,1))}><ArrowRight size={20}/></button></div>
    <button className="primary full-width" disabled={actions.busy||!data.apartments.length} onClick={()=>setAdding(!adding)}><Plus size={20}/> Programar servicio o ingreso</button>
    {adding&&<ScheduleForm apartments={data.apartments} initialDate={selected} busy={actions.busy} onSave={actions.onSchedule} onClose={()=>setAdding(false)}/>}
    <div className="section-heading"><div><h2 className="page-title">Ingresos ({arrivalCount})</h2><p>Limpiezas del {formatDate(selected)} · ingresos del {formatDate(dateAfter(selected,1))}</p></div></div>
    {arrivals.length ? arrivals.map(group=><div key={group.overdue?'overdue':group.date} className={'arrival-group'+(group.overdue?' arrival-group-overdue':'')}>
      <h3 className="arrival-group-heading"><CalendarDays size={16} aria-hidden="true"/><span>{group.overdue?'Ingresos vencidos':relativeDay(group.date,today)+' · '+formatDate(group.date)}</span><span className="arrival-group-count">{group.arrivals.length}</span></h3>
      {group.arrivals.map(renderSchedule)}
    </div>) : <div className="empty-state"><CalendarClock size={23}/> Sin ingresos pendientes.</div>}
    <div className="section-heading"><div><h2 className="page-title">Servicios ({services.length})</h2>
      <p>{formatDate(selected)}</p>
      <p>{overdue} vencidos · {services.length-overdue-suggested} programados · {suggested} sugeridos</p>
    </div></div>
    {services.map(({event,suggested,overdueSince})=><ScheduleCard key={event.id+selected} schedule={event} suggested={suggested}
      overdueSince={overdueSince} apartment={data.apartments.find(a=>a.unit===event.unit)} actions={actions} today={today} onRoom={onRoom}/>)}
    {!services.length&&<div className="empty-state"><CheckCircle2 size={23}/> Sin servicios pendientes.</div>}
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
    {pending.map(s=><ScheduleCard key={s.id} schedule={s} apartment={apartment} actions={actions} today={localDate()}/>)}
    {!pending.length&&!adding&&<p className="muted">Sin servicios o ingresos programados.</p>}
  </section>
}
