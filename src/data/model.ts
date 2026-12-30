import type { Schedule } from './team.ts'

export type Occupancy = 'unknown' | 'occupied' | 'free'
export type CleaningKind = 'Ingreso' | 'Servicio'
export type Apartment = { declinedOn?:string|null;
  unit: string
  housekeepers: string[]
  occupancy: Occupancy
  deferredUntil: string | null
  deferredForId: string | null
}
export type Cleaning = {
  id: string
  unit: string
  kind: CleaningKind
  date: string
  time?: string
  note: string
  createdAt: string
  sourceId?: string
}
export type CleaningInput = Pick<Cleaning, 'unit' | 'kind' | 'date' | 'time' | 'note'>
export type Data = { events?:{id:number;actor:string;entity:string;operation:string;unit:string;detail:string;happened_at:string}[]; phones?:Record<string,string>; apartments: Apartment[]; cleanings: Cleaning[]; housekeepers: string[]; schedules: Schedule[] }
export type Status = 'free' | 'unknown' | 'no-history' | 'due' | 'soon' | 'current'
export type ApartmentStatus = { status: Status; latest: Cleaning | null; dueDate: string | null; days: number | null; deferred: boolean }

export function localDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Montevideo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}`
}

export function dateAfter(date: string, days: number) {
  const d = new Date(date + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to + 'T12:00:00Z') - Date.parse(from + 'T12:00:00Z')) / 86_400_000)
}

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const time = Date.parse(value + 'T12:00:00Z')
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}

export function floorOf(unit: string) {
  return Math.floor(Number(unit) / 100)
}

export function compareCleanings(a: Cleaning, b: Cleaning) {
  return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)
}

export function historyFor(cleanings: Cleaning[], unit: string) {
  return cleanings.filter(c => c.unit === unit).sort(compareCleanings)
}

export function apartmentStatus(apartment: Apartment, cleanings: Cleaning[], today: string): ApartmentStatus {
  const latest = historyFor(cleanings, apartment.unit)[0] ?? null
  const base = { latest, dueDate: null, days: null, deferred: false }
  if (apartment.occupancy === 'free') return { ...base, status: 'free' }
  if (apartment.occupancy === 'unknown') return { ...base, status: 'unknown' }
  if(apartment.declinedOn && (!latest || apartment.declinedOn>latest.date)){
    const dueDate=dateAfter(apartment.declinedOn,7)
    const days=daysBetween(today,dueDate)
    return {latest,dueDate,days,deferred:false,status:days<=0?'due':days<=2?'soon':'current'}
  }
  if (!latest) return { ...base, status: 'no-history' }
  const regularDue = dateAfter(latest.date, 7)
  const deferred = apartment.deferredForId === latest.id && !!apartment.deferredUntil
    && apartment.deferredUntil > regularDue
  const dueDate = deferred ? apartment.deferredUntil! : regularDue
  const days = daysBetween(today, dueDate)
  return { latest, dueDate, days, deferred, status: days <= 0 ? 'due' : days <= 2 ? 'soon' : 'current' }
}

export function deferredDate(status: ApartmentStatus, today: string) {
  if (!status.dueDate || !status.latest) throw new Error('El apartamento necesita una limpieza registrada y estar ocupado.')
  return dateAfter(status.dueDate > today ? status.dueDate : today, 3)
}

export function formatDate(date: string) {
  return new Intl.DateTimeFormat('es-UY', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(date + 'T12:00:00Z'))
}

export function statusText(state: ApartmentStatus) {
  switch (state.status) {
    case 'free': return 'Sin contador'
    case 'unknown': return 'Definir ocupación'
    case 'no-history': return 'Sin limpieza registrada'
    case 'due': return state.days === 0 ? 'Vence hoy' : `${Math.abs(state.days!)} d de atraso`
    default: return `${state.days} d restantes`
  }
}

export function validateCleaning(input: CleaningInput, today = localDate()) {
  if (!['Ingreso', 'Servicio'].includes(input.kind)) throw new Error('Elegí un tipo de limpieza válido.')
  if (!isDate(input.date) || input.date > today) throw new Error('Elegí una fecha de limpieza válida, hasta hoy.')
  if (input.note.length > 500) throw new Error('La observación no puede superar 500 caracteres.')
}

export type LegacyCleaning = CleaningInput & { sourceId: string }

export function parseLegacy(raw: unknown, units: Set<string>, today = localDate()): LegacyCleaning[] {
  if (!raw || typeof raw !== 'object') throw new Error('El respaldo no es válido.')
  const snapshot = raw as { apartments?: unknown; visits?: unknown }
  if (!Array.isArray(snapshot.apartments) || !Array.isArray(snapshot.visits)) throw new Error('No se encontró el formato de respaldo anterior.')
  const byId = new Map(snapshot.apartments.filter(x => x && typeof x.id === 'string' && typeof x.unit === 'string')
    .map(x => [x.id, x.unit.trim()]))
  const result: LegacyCleaning[] = []
  const ids = new Set<string>()
  for (const visit of snapshot.visits) {
    const unit = byId.get(visit?.apt)
    if (!unit || !units.has(unit) || typeof visit.id !== 'string' || !visit.id || ids.has(visit.id)) continue
    const input = { unit, kind: visit.type, date: visit.date, note: typeof visit.note === 'string' ? visit.note.slice(0, 500) : '' }
    try { validateCleaning(input, today) } catch { continue }
    result.push({ ...input, sourceId: 'legacy:' + visit.id })
    ids.add(visit.id)
  }
  return result
}
