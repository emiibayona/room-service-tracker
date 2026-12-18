import { catalog } from './catalog.ts'
import { apartmentStatus, deferredDate, localDate, validateCleaning, compareCleanings } from './model.ts'
import type { Apartment, Cleaning, CleaningInput, Data, LegacyCleaning, Occupancy } from './model.ts'

export interface Repository {
  load(): Promise<Data>
  setOccupancy(unit: string, value: Occupancy): Promise<void>
  addCleaning(input: CleaningInput): Promise<void>
  editCleaning(id: string, input: CleaningInput): Promise<void>
  deleteCleaning(id: string): Promise<void>
  postpone(unit: string): Promise<void>
  setHousekeepers(unit: string, names: string[]): Promise<void>
  importHistory(records: LegacyCleaning[]): Promise<void>
}

function initialData(): Data {
  return {
    apartments: catalog.map(x => ({
      unit: x.unit, housekeepers: [...x.housekeepers], occupancy: 'unknown',
      deferredUntil: null, deferredForId: null,
    })),
    housekeepers: [...new Set(catalog.flatMap(x => [...x.housekeepers]))].sort(),
    cleanings: [],
  }
}

const demoKey = 'glass-cleaning-demo-v1'

export function demoRepository(): Repository {
  function read(): Data {
    const value = localStorage.getItem(demoKey)
    return value ? JSON.parse(value) as Data : initialData()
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
    data.cleanings.push({ ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString(), sourceId })
    resetDeferrals(data, input.unit)
  }
  return {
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
