import { ArrowLeft, ArrowRight, Building2, CalendarClock, CheckCircle2, ChevronRight, DoorOpen, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Apartment, ApartmentStatus, Data } from '../data/model.ts'
import { floorOf, formatDate, localDate, statusText } from '../data/model.ts'

export type StateMap = Map<string, ApartmentStatus>
type Filter = 'all' | 'pending' | 'current' | 'free' | 'unknown'

export function OccupancyBadge({ apartment }: { apartment: Apartment }) {
  return <span className={'occupancy ' + apartment.occupancy}><span className="dot" />{
    ({occupied:'Ocupado',free:'Libre',unknown:'Sin definir'})[apartment.occupancy]
  }</span>
}

export function StateLabel({ state }: { state: ApartmentStatus }) {
  return <span className={'state-label state-' + state.status}><span className="dot" />{statusText(state)}</span>
}

export function isPending(state: ApartmentStatus) { return state.status === 'due' || state.status === 'no-history' }
function isCurrent(state: ApartmentStatus) { return state.status === 'current' || state.status === 'soon' }

function ApartmentCard({ apartment, state, onOpen }: { apartment: Apartment; state: ApartmentStatus; onOpen: () => void }) {
  return <button className={'apartment-card state-border-' + state.status} onClick={onOpen}>
    <div className="apartment-card-top"><span className="apartment-number">{apartment.unit}</span><ChevronRight size={19} aria-hidden="true" /></div>
    <OccupancyBadge apartment={apartment} />
    <span className="apartment-people">{apartment.housekeepers.join(' · ') || 'Sin responsable'}</span>
    <div className="room-last"><span>Última limpieza</span><strong>{state.latest ? formatDate(state.latest.date) : 'Sin registro'}</strong></div>
    <StateLabel state={state}/>
  </button>
}

function FloorMap({ floors, data, states, onFloor }: { floors: number[]; data: Data; states: StateMap; onFloor: (floor: number) => void }) {
  return <div className="floor-map">
    <div className="tower-roof" aria-hidden="true"><span/><Building2 size={24} strokeWidth={1.55}/><span/></div>
    <div className="building-grid" aria-label="Pisos del edificio">
      {floors.map(floor=>{
        const apts = data.apartments.filter(a=>floorOf(a.unit)===floor).sort((a,b)=>Number(a.unit)-Number(b.unit))
        const pending = apts.filter(a=>isPending(states.get(a.unit)!)).length
        const soon = apts.filter(a=>states.get(a.unit)!.status==='soon').length
        const free = apts.filter(a=>a.occupancy==='free').length
        const unknown = apts.filter(a=>a.occupancy==='unknown').length
        return <button className={'floor-card '+(pending?'floor-pending':'')} key={floor} onClick={()=>onFloor(floor)} aria-label={`Piso ${floor}, ${apts.length} apartamentos, ${pending} pendientes${soon ? ', '+soon+' próximos a vencer' : ''}, ${free} libres, ${unknown} sin definir`}>
          <div className="floor-number">{String(floor).padStart(2,'0')}</div>
          <div className="floor-dots" aria-hidden="true">{apts.map(a=><i className={'room-dot state-'+states.get(a.unit)!.status} key={a.unit}/>)}</div>
          <span className="floor-count">{pending ? <span className="pending-count">{pending} pend.</span> : apts.length+' aptos'}</span>
          <ChevronRight size={15} aria-hidden="true"/>
        </button>
      })}
    </div>
    <div className="tower-base" aria-hidden="true"/>
  </div>
}

const FILTER_LABEL: Record<Filter,string> = { all:'Edificio',pending:'Pendientes',current:'Al día',free:'Apartamentos libres',unknown:'Ocupación sin definir' }

export function Building({
  data, states, selectedFloor, onFloor, onRoom, restricted=false,
}: { data: Data; states: StateMap; selectedFloor: number | null; onFloor: (n: number | null) => void; onRoom: (unit: string) => void; restricted?:boolean }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const floors = useMemo(() => [...new Set(data.apartments.map(x => floorOf(x.unit)))].sort((a,b) => b-a), [data.apartments])
  const counts = useMemo(() => ({
    pending: data.apartments.filter(x => isPending(states.get(x.unit)!)).length,
    current: data.apartments.filter(x => isCurrent(states.get(x.unit)!)).length,
    free: data.apartments.filter(x => x.occupancy === 'free').length,
    unknown: data.apartments.filter(x => x.occupancy === 'unknown').length,
  }), [data.apartments, states])
  const visible = data.apartments.filter(a => {
    if (selectedFloor !== null && floorOf(a.unit) !== selectedFloor) return false
    if (query.trim() && !a.unit.includes(query.trim()) && !a.housekeepers.some(n=>n.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))) return false
    if (filter === 'pending') return isPending(states.get(a.unit)!)
    if (filter === 'current') return isCurrent(states.get(a.unit)!)
    if (filter === 'free' || filter === 'unknown') return a.occupancy === filter
    return true
  })
  const listing = selectedFloor !== null || query.trim().length > 0 || filter !== 'all'
  const todayCount = data.cleanings.filter(c=>c.date===localDate()).length
  const dateLabel = new Intl.DateTimeFormat('es-UY', { weekday:'long', day:'numeric', month:'long', timeZone:'America/Montevideo' }).format(new Date())
  function chooseFilter(value: Filter) { setQuery(''); setFilter(value); onFloor(null) }
  function goFloor(floor: number | null) { setFilter('all'); setQuery(''); onFloor(floor) }
  const metrics = [
    {id:'pending',label:'Pendientes',Icon:CalendarClock,tone:'warning'},
    {id:'current',label:'Al día',Icon:CheckCircle2,tone:'green'},
    {id:'free',label:'Libres',Icon:DoorOpen,tone:'blue'},
    {id:'unknown',label:'Sin definir',Icon:Building2,tone:'neutral'},
  ] as const

  return <section className="content-section building-screen">
    {selectedFloor === null && <>
      <div className="building-hero night-sky">
        <div className="hero-date"><CalendarClock size={15}/>{dateLabel}</div>
        <h1>{restricted?'Mis apartamentos':'Tu edificio'}<span>.</span></h1>
        <div className="hero-meta"><span>{data.apartments.length} apartamentos · {floors.length} pisos</span><span className="hero-today"><CheckCircle2 size={15}/>{todayCount} limpiezas hoy</span></div>
      </div>
      <div className="summary-panel" aria-label="Filtrar por estado">
        {metrics.map(({id,label,Icon,tone})=><button key={id} className={filter===id?'selected':''} onClick={()=>chooseFilter(filter===id?'all':id)} aria-pressed={filter===id}>
          <span className={'summary-icon '+tone}><Icon size={17}/></span><strong>{counts[id]}</strong><span>{label}</span>
        </button>)}
      </div>
    </>}
    {selectedFloor !== null && <button className="back-link" onClick={()=>goFloor(null)}><ArrowLeft size={18}/> Todos los pisos</button>}
    <div className="section-heading">
      <div><h2 className="page-title">{selectedFloor !== null ? 'Piso '+selectedFloor : query.trim() ? 'Resultados' : filter==='all'?'Mapa de pisos':FILTER_LABEL[filter]}</h2>
        <p>{listing ? visible.length+' apartamentos' : 'Seleccioná un piso de la torre'}</p></div>
      {selectedFloor !== null && <div className="floor-navigation">
        <button className="icon-button" aria-label="Piso anterior" disabled={!floors.includes(selectedFloor-1)} onClick={()=>goFloor(selectedFloor-1)}><ArrowLeft size={19}/></button>
        <button className="icon-button" aria-label="Piso siguiente" disabled={!floors.includes(selectedFloor+1)} onClick={()=>goFloor(selectedFloor+1)}><ArrowRight size={19}/></button>
      </div>}
      {!listing && <select className="floor-jump" aria-label="Ir a piso" value="" onChange={e=>{if(e.target.value)goFloor(Number(e.target.value))}}><option value="">Ir a piso</option>{floors.map(n=><option key={n} value={n}>Piso {n}</option>)}</select>}
      {filter !== 'all' && <button className="secondary small-button" onClick={()=>chooseFilter('all')}>Ver todos</button>}
    </div>
    {selectedFloor === null && <label className="search-field"><Search size={20} aria-hidden="true"/><input value={query} onChange={e=>{setQuery(e.target.value);setFilter('all')}} placeholder="Buscar apartamento o mucama" aria-label="Buscar apartamento o mucama"/>{query && <button aria-label="Limpiar búsqueda" onClick={()=>setQuery('')}><X size={18}/></button>}</label>}
    {!listing ? <>
      <div className="floor-legend"><span><i className="dot legend-green"/> Al día</span><span><i className="dot legend-amber"/> Próxima</span><span><i className="dot legend-due"/> Pendiente</span><span><i className="dot legend-free"/> Libre</span><span><i className="dot legend-neutral"/> Sin definir</span></div>
      <FloorMap floors={floors} data={data} states={states} onFloor={goFloor}/>
    </> : <div className="apartment-grid">
      {visible.map(apartment=><ApartmentCard key={apartment.unit} apartment={apartment} state={states.get(apartment.unit)!} onOpen={()=>onRoom(apartment.unit)}/>)}
      {!visible.length && <div className="empty-state">No hay apartamentos que coincidan.</div>}
    </div>}
  </section>
}
