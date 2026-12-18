import { ArrowLeft, ArrowRight, Building2, CalendarDays, ChevronRight, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Apartment, ApartmentStatus, Data } from '../data/model.ts'
import { floorOf, formatDate, statusText } from '../data/model.ts'

export type StateMap = Map<string, ApartmentStatus>
type Filter = 'all' | 'pending' | 'free' | 'unknown'

export function OccupancyBadge({ apartment }: { apartment: Apartment }) {
  return <span className={'occupancy ' + apartment.occupancy}><span className="dot" />{
    ({occupied:'Ocupado',free:'Libre',unknown:'Sin definir'})[apartment.occupancy]
  }</span>
}

export function StateLabel({ state }: { state: ApartmentStatus }) {
  return <span className={'state-label state-' + state.status}><span className="dot" />{statusText(state)}</span>
}

export function isPending(state: ApartmentStatus) { return state.status === 'due' || state.status === 'no-history' }

function ApartmentCard({ apartment, state, onOpen }: { apartment: Apartment; state: ApartmentStatus; onOpen: () => void }) {
  return <button className={'apartment-card state-border-' + state.status} onClick={onOpen}>
    <div className="apartment-card-top"><span className="apartment-number">{apartment.unit}</span><ChevronRight size={17} aria-hidden="true" /></div>
    <OccupancyBadge apartment={apartment} />
    <div className="room-last"><span>Última limpieza</span><strong>{state.latest ? formatDate(state.latest.date) : 'Sin registro'}</strong></div>
    <StateLabel state={state}/>
  </button>
}

export function Building({
  data, states, selectedFloor, onFloor, onRoom,
}: { data: Data; states: StateMap; selectedFloor: number | null; onFloor: (n: number | null) => void; onRoom: (unit: string) => void }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const floors = useMemo(() => [...new Set(data.apartments.map(x => floorOf(x.unit)))].sort((a,b) => b-a), [data.apartments])
  const counts = useMemo(() => ({
    pending: data.apartments.filter(x => isPending(states.get(x.unit)!)).length,
    occupied: data.apartments.filter(x => x.occupancy === 'occupied').length,
    free: data.apartments.filter(x => x.occupancy === 'free').length,
    unknown: data.apartments.filter(x => x.occupancy === 'unknown').length,
  }), [data.apartments, states])
  const visible = data.apartments.filter(a => {
    if (selectedFloor !== null && floorOf(a.unit) !== selectedFloor) return false
    if (query.trim() && !a.unit.includes(query.trim()) && !a.housekeepers.some(n=>n.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))) return false
    if (filter === 'pending') return isPending(states.get(a.unit)!)
    if (filter === 'free' || filter === 'unknown') return a.occupancy === filter
    return true
  })
  const listing = selectedFloor !== null || query.trim().length > 0 || filter !== 'all'
  function chooseFilter(value: Filter) { setQuery(''); setFilter(value); onFloor(null) }
  function goFloor(floor: number | null) { setFilter('all'); setQuery(''); onFloor(floor) }

  return <section className="content-section">
    {selectedFloor === null && <div className="summary-panel">
      <button className={filter==='pending'?'selected':''} onClick={()=>chooseFilter(filter==='pending'?'all':'pending')} aria-pressed={filter==='pending'}>
        <span className="summary-icon warning"><CalendarDays size={18}/></span><strong>{counts.pending}</strong><span>Pendientes</span>
      </button>
      <button className={filter==='free'?'selected':''} onClick={()=>chooseFilter(filter==='free'?'all':'free')} aria-pressed={filter==='free'}>
        <span className="summary-icon green"><Building2 size={18}/></span><strong>{counts.free}</strong><span>Libres</span>
      </button>
      <button className={filter==='unknown'?'selected':''} onClick={()=>chooseFilter(filter==='unknown'?'all':'unknown')} aria-pressed={filter==='unknown'}>
        <span className="summary-icon neutral">?</span><strong>{counts.unknown}</strong><span>Sin definir</span>
      </button>
    </div>}
    {selectedFloor !== null && <button className="back-link" onClick={()=>goFloor(null)}><ArrowLeft size={18}/> Todos los pisos</button>}
    <div className="section-heading">
      <div><h1>{selectedFloor !== null ? 'Piso '+selectedFloor : filter === 'pending' ? 'Pendientes' : filter === 'free' ? 'Apartamentos libres' : filter === 'unknown' ? 'Ocupación sin definir' : 'Edificio'}</h1>
        <p>{selectedFloor !== null ? visible.length+' apartamentos' : data.apartments.length+' apartamentos · '+floors.length+' pisos'}</p>
      </div>
      {selectedFloor !== null && <div className="floor-navigation">
        <button className="icon-button" aria-label="Piso anterior" disabled={!floors.includes(selectedFloor-1)} onClick={()=>goFloor(selectedFloor-1)}><ArrowLeft size={19}/></button>
        <button className="icon-button" aria-label="Piso siguiente" disabled={!floors.includes(selectedFloor+1)} onClick={()=>goFloor(selectedFloor+1)}><ArrowRight size={19}/></button>
      </div>}
      {filter !== 'all' && <button className="secondary small-button" onClick={()=>chooseFilter('all')}>Ver todos</button>}
    </div>
    {selectedFloor === null && <label className="search-field"><Search size={19} aria-hidden="true"/><input value={query} onChange={e=>{setQuery(e.target.value);setFilter('all')}} placeholder="Buscar apartamento o mucama" aria-label="Buscar apartamento o mucama"/>{query && <button aria-label="Limpiar búsqueda" onClick={()=>setQuery('')}><X size={17}/></button>}</label>}
    {!listing ? <>
      <div className="floor-legend"><span><i className="dot legend-green"/> Al día</span><span><i className="dot legend-amber"/> Pendiente</span><span><i className="dot legend-neutral"/> Sin definir / libre</span></div>
      <div className="building-grid" aria-label="Pisos del edificio">
        {floors.map(floor=>{
          const apts = data.apartments.filter(a=>floorOf(a.unit)===floor)
          const pending = apts.filter(a=>isPending(states.get(a.unit)!)).length
          const occupied = apts.filter(a=>a.occupancy==='occupied').length
          return <button className={'floor-card '+(pending?'floor-pending':occupied?'floor-current':'')} key={floor} onClick={()=>goFloor(floor)} aria-label={`Piso ${floor}, ${apts.length} apartamentos, ${pending} pendientes`}>
            <span className="floor-label">PISO</span>
            <div className="floor-number">{String(floor).padStart(2,'0')}</div>
            <div className="floor-dots" aria-hidden="true">{apts.map(a=><i className={'room-dot state-'+states.get(a.unit)!.status} key={a.unit}/>)}</div>
            <span className="floor-count">{pending ? <span className="pending-count">{pending} pend.</span> : apts.length+' aptos'}</span>
          </button>
        })}
      </div>
    </> : <div className="apartment-grid">
      {visible.map(apartment=><ApartmentCard key={apartment.unit} apartment={apartment} state={states.get(apartment.unit)!} onOpen={()=>onRoom(apartment.unit)}/>)}
      {!visible.length && <div className="empty-state">No hay apartamentos que coincidan.</div>}
    </div>}
  </section>
}
