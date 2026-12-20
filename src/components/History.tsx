import { useState } from 'react'
import { CalendarDays, ChevronRight, Search } from 'lucide-react'
import type { Cleaning, CleaningKind } from '../data/model.ts'
import { compareCleanings, formatDate } from '../data/model.ts'

export function History({ cleanings, onRoom }: { cleanings: Cleaning[]; onRoom:(unit:string)=>void }) {
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<CleaningKind|'all'>('all')
  const [month,setMonth]=useState('')
  const records = cleanings.filter(x=>(!query || x.unit.includes(query.trim()))&&(kind==='all'||x.kind===kind)&&(!month||x.date.startsWith(month))).sort(compareCleanings)
  const [limit,setLimit]=useState(50)
  return <section className="content-section">
    <div className="section-heading"><div><h1>Historial</h1><p>{records.length} limpiezas registradas</p></div></div>
    <label className="search-field"><Search size={18}/><input placeholder="Buscar por apartamento" aria-label="Buscar por apartamento" value={query} onChange={e=>{setQuery(e.target.value);setLimit(50)}} inputMode="numeric"/></label>
    <div className="history-filters"><label>Tipo<select value={kind} onChange={e=>{setKind(e.target.value as CleaningKind|'all');setLimit(50)}}><option value="all">Todos</option><option>Ingreso</option><option>Servicio</option></select></label><label>Mes<input type="month" value={month} onChange={e=>{setMonth(e.target.value);setLimit(50)}}/></label></div>
    <div className="history-list">{records.slice(0,limit).map(c=><button className="history-item history-link" key={c.id} onClick={()=>onRoom(c.unit)}>
      <span className={'history-icon '+(c.kind==='Ingreso'?'entry':'service')}><CalendarDays size={19}/></span>
      <span className="history-text"><strong>Apto {c.unit} · {c.kind}</strong><span>{formatDate(c.date)}{c.time&&" · "+c.time}</span>{c.note&&<span className="note">{c.note}</span>}</span><ChevronRight size={18}/>
    </button>)}</div>
    {!records.length&&<div className="empty-state"><CalendarDays size={25}/> No hay limpiezas para mostrar.</div>}
    {records.length>limit&&<button className="secondary full-width" onClick={()=>setLimit(x=>x+50)}>Ver más limpiezas</button>}
  </section>
}
