import type { Data } from '../data/model.ts'
import { formatDate } from '../data/model.ts'

export function Activity({data}:{data:Data}){
  const labels:Record<string,string>={glass_cleanings:'Limpieza',glass_schedules:'Agenda',glass_members:'Equipo',glass_assignments:'Responsable',glass_apartments:'Apartamento',INSERT:'Alta',UPDATE:'Cambio',DELETE:'Baja'}
  return <section className="grid gap-3">
    <h2>Movimientos recientes</h2>
    {data.events?.map(e=><article key={e.id} className="schedule-card">
      <strong>{labels[e.entity]} {e.unit} · {labels[e.operation]}</strong>
      <small>{new Date(e.happened_at).toLocaleString('es-UY',{timeZone:'America/Montevideo'})} · {e.actor?.slice(0,8)}</small>
      <span>{e.detail}</span>
    </article>)}
    <h2>Registro de limpiezas</h2>
    {data.cleanings.map(c=><article className="history-item" key={c.id}>Apto {c.unit} · {c.kind} · {formatDate(c.date)} {c.time}</article>)}
  </section>
}
export function Requests({data,userId,unit}:{data:Data;userId:string|null;unit?:string}){
  const status={requested:'Pendiente',scheduled:'Aceptado',declined:'Declinado',refused:'Declinado por ocupante',completed:'Realizado',cancelled:'Cancelado'}
  const items=data.schedules.filter(s=>s.requestedBy===userId&&(!unit||s.unit===unit)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))
  return <section className="grid gap-3"><h2>Mis solicitudes</h2>
    {!items.length&&<p className="muted">Sin solicitudes.</p>}
    {items.map(s=><article className="schedule-card" key={s.id}><strong>Apto {s.unit} · {status[s.status]}</strong>{formatDate(s.date)}</article>)}
  </section>
}
