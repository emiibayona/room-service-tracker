import { ArrowLeft, CalendarDays, Check, Clock3, DoorOpen, Pencil, Plus, Sparkles, Trash2, Users, X } from 'lucide-react'
import { useState } from 'react'
import type { Apartment, ApartmentStatus, Cleaning, CleaningInput, CleaningKind, Occupancy } from '../data/model.ts'
import { floorOf, formatDate, localDate, statusText } from '../data/model.ts'
import { OccupancyBadge } from './Building.tsx'
import { ApartmentSchedule } from './Workday.tsx'
import type { ScheduleActions } from './Workday.tsx'
import type { Schedule } from '../data/team.ts'

type Props = {
  apartment: Apartment; state: ApartmentStatus; history: Cleaning[]; housekeepers: string[]; busy: boolean;
  canComplete?:boolean; schedules?:Schedule[]; scheduleActions?:ScheduleActions;
  onBack: () => void; onOccupancy: (value: Occupancy) => Promise<boolean>;
  onAdd: (input: CleaningInput) => Promise<boolean>; onEdit: (id:string,input:CleaningInput)=>Promise<boolean>;
  onDelete: (id:string)=>Promise<boolean>; onPostpone: ()=>Promise<boolean>; onHousekeepers:(names:string[])=>Promise<boolean>
}

type RecordDraft = { id?: string; kind: CleaningKind; date: string; time?:string; note: string }

function HousekeeperEditor({ current, names, busy, close, save }: { current: string[]; names: string[]; busy: boolean; close: ()=>void; save:(names:string[])=>Promise<boolean> }) {
  const [selected, setSelected] = useState(current)
  const [newName, setNewName] = useState('')
  const list = [...new Set([...names, ...selected])].sort()
  function toggle(name:string) { setSelected(prev=>prev.includes(name)?prev.filter(x=>x!==name):[...prev,name]) }
  function add() { const name = newName.trim(); if(name && !selected.includes(name)){setSelected(prev=>[...prev,name]);setNewName('')} }
  return <section className="inline-editor">
    <div className="editor-heading"><h3>Responsables</h3><button className="icon-button" aria-label="Cerrar edición de responsables" onClick={close} disabled={busy}><X size={19}/></button></div>
    <div className="check-grid">{list.map(name=><label key={name}><input type="checkbox" checked={selected.includes(name)} onChange={()=>toggle(name)} disabled={busy}/>{name}</label>)}</div>
    <div className="add-person"><input value={newName} maxLength={100} onChange={e=>setNewName(e.target.value)} placeholder="Nueva mucama" aria-label="Nueva mucama"/><button className="secondary" aria-label="Añadir nueva mucama" onClick={add} disabled={!newName.trim()||busy}><Plus size={19}/></button></div>
    <button className="primary full-width" disabled={busy} onClick={async()=>{if(await save(selected))close()}}>Guardar responsables</button>
  </section>
}

export function ApartmentDetail(p: Props) {
  const { apartment, state, history, housekeepers, busy, canComplete=true } = p
  const [draft, setDraft] = useState<RecordDraft|null>(null)
  const [editingPeople, setEditingPeople] = useState(false)
  function start(kind:CleaningKind) { setDraft({kind,date:localDate(),note:''}) }
  const occupation = [{value:'occupied',label:'Ocupado'}, {value:'free',label:'Libre'}, {value:'unknown',label:'Sin definir'}] as const
  return <section className="content-section detail-screen">
    <button className="back-link" onClick={p.onBack}><ArrowLeft size={18}/> Volver al piso</button>
    <div className="detail-heading night-sky">
      <div><span className="eyebrow">PISO {floorOf(apartment.unit)} · APARTAMENTO</span><h1>{apartment.unit}</h1></div>
      <OccupancyBadge apartment={apartment}/>
    </div>
    {canComplete&&<section className="detail-card">
      <div className="card-heading"><DoorOpen size={20}/><h2>Ocupación</h2></div>
      <div className="segmented" role="group" aria-label="Estado de ocupación">{occupation.map(o=>
        <button key={o.value} disabled={busy} className={apartment.occupancy===o.value?'active':''} aria-pressed={apartment.occupancy===o.value} onClick={()=>void p.onOccupancy(o.value)}>
          {apartment.occupancy===o.value&&<Check size={15}/>} {o.label}
        </button>)}</div>
    </section>}
    {canComplete&&<section className="record-section">
      <h2>Registrar limpieza</h2>
      <div className="record-actions">
        <button className="primary" onClick={()=>start('Ingreso')} disabled={busy}><DoorOpen size={22}/> Ingreso <Plus size={17}/></button>
        <button className="secondary filled" onClick={()=>start('Servicio')} disabled={busy}><Sparkles size={21}/> Servicio <Plus size={17}/></button>
      </div>
      {draft && <form className="inline-editor cleaning-editor" onSubmit={async e=>{
        e.preventDefault()
        const input:CleaningInput={unit:apartment.unit,kind:draft.kind,date:draft.date,time:draft.time,note:draft.note.trim()}
        if(await (draft.id?p.onEdit(draft.id,input):p.onAdd(input)))setDraft(null)
      }}>
        <div className="editor-heading"><h3>{draft.id?'Editar':'Nueva'} limpieza · {draft.kind}</h3><button type="button" className="icon-button" disabled={busy} aria-label="Cerrar formulario" onClick={()=>setDraft(null)}><X size={19}/></button></div>
        <label>Tipo<select value={draft.kind} disabled={busy} onChange={e=>setDraft({...draft,kind:e.target.value as CleaningKind})}><option>Ingreso</option><option>Servicio</option></select></label>
        <label>Hora de limpieza (opcional)<input type="time" disabled={busy} value={draft.time||''} onChange={e=>setDraft({...draft,time:e.target.value})}/></label>
        <label>Fecha de limpieza<input type="date" max={localDate()} value={draft.date} disabled={busy} required onChange={e=>setDraft({...draft,date:e.target.value})}/></label>
        <label>Observaciones (opcional)<textarea maxLength={500} rows={2} placeholder="Ej. balcón y ventanas" disabled={busy} value={draft.note} onChange={e=>setDraft({...draft,note:e.target.value})}/></label>
        <button className="primary full-width" disabled={busy}>{busy?'Guardando…':'Guardar limpieza'}</button>
      </form>}
    </section>}
    {p.scheduleActions&&<ApartmentSchedule apartment={apartment} schedules={p.schedules??[]} actions={p.scheduleActions}/>}
    <section className={'countdown-panel state-border-'+state.status}>
      <div className="countdown-content">
        <div><span className="countdown-label"><Clock3 size={17}/> Próxima limpieza</span><h2>{statusText(state)}</h2>
          <p>{state.dueDate ? (state.deferred?'Aplazada hasta ':'Vence el ')+formatDate(state.dueDate) : apartment.occupancy==='free'?'El contador está desactivado mientras esté libre.':apartment.occupancy==='unknown'?'Marcá el apartamento ocupado para activar el ciclo.':'Registrá una limpieza para iniciar el ciclo de 7 días.'}</p></div>
        {state.days !== null && <div className={'days-circle state-'+state.status}><strong>{Math.abs(state.days)}</strong><span>{state.days<0?'atraso':'días'}</span></div>}
      </div>
      <div className="countdown-bottom"><span>Última limpieza</span><strong>{state.latest ? formatDate(state.latest.date)+(state.latest.time?' · '+state.latest.time:'')+' · '+state.latest.kind:'Sin registro'}</strong></div>
      {canComplete && state.dueDate && <button className="postpone-button" disabled={busy} onClick={()=>void p.onPostpone()}><Clock3 size={17}/> Aplazar 3 días</button>}
    </section>
    <section className="detail-card">
      <div className="card-heading"><Users size={20}/><h2>Mucamas responsables</h2>{canComplete&&<button className="icon-button" disabled={busy} aria-label="Editar responsables" onClick={()=>setEditingPeople(!editingPeople)}><Pencil size={17}/></button>}</div>
      <div className="person-chips">{apartment.housekeepers.length?apartment.housekeepers.map(x=><span key={x}>{x}</span>):<span>Sin responsable</span>}</div>
      {canComplete&&editingPeople&&<HousekeeperEditor current={apartment.housekeepers} names={housekeepers} busy={busy} close={()=>setEditingPeople(false)} save={p.onHousekeepers}/>}
    </section>
    <section className="history-section">
      <div className="section-heading"><div><h2>Historial de limpieza</h2><p>{history.length} {history.length===1?'registro':'registros'}</p></div></div>
      {!history.length&&<div className="empty-state"><CalendarDays size={25}/><span>Todavía no hay limpiezas registradas.</span></div>}
      <div className="history-list">{history.map(c=><article className="history-item" key={c.id}>
        <div className={'history-icon '+(c.kind==='Ingreso'?'entry':'service')}><CalendarDays size={20}/></div>
        <div className="history-text"><strong>{c.kind}</strong><span>{formatDate(c.date)}{c.time&&" · "+c.time}</span>{c.note&&<p>{c.note}</p>}</div>
        {canComplete&&<><button className="icon-button" aria-label={'Editar limpieza '+c.kind+' del '+c.date} disabled={busy} onClick={()=>{setDraft({id:c.id,kind:c.kind,date:c.date,time:c.time,note:c.note});window.setTimeout(()=>document.querySelector('.cleaning-editor')?.scrollIntoView({block:'center'}),0)}}><Pencil size={16}/></button>
        <button className="icon-button danger" aria-label={'Eliminar limpieza '+c.kind+' del '+c.date} disabled={busy} onClick={()=>{if(window.confirm('¿Eliminar esta limpieza del historial?'))void p.onDelete(c.id)}}><Trash2 size={16}/></button></>}
      </article>)}</div>
    </section>
  </section>
}
