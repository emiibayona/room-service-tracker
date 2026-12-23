import { validateSchedule } from './team.ts'
import type { ScheduleInput } from './team.ts'
import { catalog } from './catalog.ts'
import { apartmentStatus, deferredDate, localDate, validateCleaning, compareCleanings } from './model.ts'
import type { Apartment, Cleaning, CleaningInput, Data, LegacyCleaning, Occupancy } from './model.ts'

export interface Repository {
  savePhone?:(name:string,phone:string)=>Promise<void>
  load(): Promise<Data>
  setOccupancy(unit: string, value: Occupancy): Promise<void>
  addCleaning(input: CleaningInput): Promise<void>
  editCleaning(id: string, input: CleaningInput): Promise<void>
  deleteCleaning(id: string): Promise<void>
  postpone(unit: string): Promise<void>
  setHousekeepers(unit: string, names: string[]): Promise<void>
  importHistory(records: LegacyCleaning[]): Promise<void>
  schedule(input: ScheduleInput):Promise<void>
  reschedule(id:string, date:string,time?:string):Promise<void>
  cancelSchedule(id:string):Promise<void>
  completeSchedule(id:string, date:string,time?:string):Promise<void>
}

function initialData(): Data {
  return {
    apartments: [...catalog, {unit:'303',housekeepers:[]}].sort((a,b)=>Number(a.unit)-Number(b.unit)).map(x => ({
      unit: x.unit, housekeepers: [...x.housekeepers], occupancy: 'unknown',
      deferredUntil: null, deferredForId: null,
    })),
    housekeepers: [...new Set(catalog.flatMap(x => [...x.housekeepers]))].sort(),
    cleanings: [], schedules: [],
  }
}

const demoKey = import.meta.env?.DEV ? 'glass-voice-rules-v1' : 'glass-cleaning-demo-v1'

// Local identifiers also work on a phone on a private HTTP development network.
function demoId(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
}

export function demoRepository(): Repository {
  function read(): Data {
    const value = localStorage.getItem(demoKey)
    if (!value) return initialData()
    const data = JSON.parse(value) as Data
    return { ...data, schedules: data.schedules ?? [] }
  }
  function write(data: Data) { localStorage.setItem(demoKey, JSON.stringify(data)) }
  function find(data: Data, unit: string) {
    const apartment = data.apartments.find(x => x.unit === unit)
    if (!apartment) throw new Error('Apartamento no encontrado.')
    return apartment
  }
  function resetDeferrals(data: Data, unit: string, changedDateId?: string) {
    const a = find(data, unit)
    const latest = data.cleanings.filter(c => c.unit === unit).sort(compareCleanings)[0]
    if (a.deferredForId && (a.deferredForId !== latest?.id || a.deferredForId === changedDateId)) {
      a.deferredForId = null
      a.deferredUntil = null
    }
  }
  function add(data: Data, input: CleaningInput, sourceId?: string) {
    validateCleaning(input)
    find(data, input.unit)
    data.cleanings.push({ ...input, id: demoId(), createdAt: new Date().toISOString(), sourceId })
    resetDeferrals(data, input.unit)
  }
  function openSchedule(data:Data,id:string) {
    const s=data.schedules.find(x=>x.id===id&&x.status==='scheduled')
    if(!s)throw new Error('La limpieza ya no está pendiente.')
    return s
  }
  function noDuplicate(data:Data,input:ScheduleInput,except?:string) {
    if(data.schedules.some(s=>s.id!==except&&s.status==='scheduled'&&s.unit===input.unit&&s.kind===input.kind&&s.date===input.date))throw new Error('Ya hay una limpieza de ese tipo programada para ese día.')
  }
  return {
    async schedule(input) {
      validateSchedule(input);const data=read();find(data,input.unit);noDuplicate(data,input)
      data.schedules.push({...input,id:demoId(),status:'scheduled',requestedBy:null,createdAt:new Date().toISOString(),cleaningId:null});write(data)
    },
    async reschedule(id,date,time) {
      const data=read(),s=openSchedule(data,id);validateSchedule({...s,date});noDuplicate(data,{...s,date},id);s.date=date;s.time=time;write(data)
    },
    async cancelSchedule(id) {const data=read();openSchedule(data,id).status='cancelled';write(data)},
    async completeSchedule(id,date,time) {
      const data=read(),s=openSchedule(data,id);add(data,{unit:s.unit,kind:s.kind,date,time,note:s.note});s.status='completed';s.cleaningId=data.cleanings.at(-1)!.id;write(data)
    },
    async load() { return read() },
    async setOccupancy(unit, value) {
      const data = read(); find(data, unit).occupancy = value; write(data)
    },
    async addCleaning(input) { const data = read(); add(data, input); write(data) },
    async editCleaning(id, input) {
      validateCleaning(input)
      const data = read(), old = data.cleanings.find(c => c.id === id)
      if (!old || old.unit !== input.unit) throw new Error('Registro no encontrado.')
      const dateChanged = old.date !== input.date
      Object.assign(old, input)
      resetDeferrals(data, old.unit, dateChanged ? id : undefined)
      write(data)
    },
    async deleteCleaning(id) {
      const data = read(), old = data.cleanings.find(c => c.id === id)
      if (!old) throw new Error('Registro no encontrado.')
      data.cleanings = data.cleanings.filter(c => c.id !== id)
      for(const s of data.schedules)if(s.cleaningId===id)s.cleaningId=null
      resetDeferrals(data, old.unit); write(data)
    },
    async postpone(unit) {
      const data = read(), a = find(data, unit), today = localDate()
      const state = apartmentStatus(a, data.cleanings, today)
      a.deferredUntil = deferredDate(state, today)
      a.deferredForId = state.latest!.id
      write(data)
    },
    async setHousekeepers(unit, names) {
      const data = read()
      find(data, unit).housekeepers = [...new Set(names.map(x => x.trim()).filter(Boolean))]
      data.housekeepers = [...new Set([...data.housekeepers, ...names.map(x => x.trim()).filter(Boolean)])].sort()
      write(data)
    },
    async importHistory(records) {
      const data = read(), existing = new Set(data.cleanings.map(c => c.sourceId))
      for (const record of records) {
        if (existing.has(record.sourceId)) continue
        add(data, record, record.sourceId)
        existing.add(record.sourceId)
      }
      write(data)
    },
  }
}

export type { Apartment, Cleaning, CleaningInput, Data }
