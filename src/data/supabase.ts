import { createClient } from '@supabase/supabase-js'
import { catalog } from './catalog.ts'
import { validateCleaning } from './model.ts'
import type { Apartment, Cleaning, CleaningInput, Data, Occupancy } from './model.ts'
import type { Repository } from './repository.ts'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY)?.trim()
export const supabase = url && key ? createClient(url, key) : null

type AptRow = { unit: string; occupancy: Occupancy; deferred_until: string | null; deferred_for_id: string | null }
type PersonRow = { name: string }
type AssignmentRow = { unit: string; housekeeper: string }
type CleaningRow = { id: string; unit: string; kind: Cleaning['kind']; cleaned_on: string; note: string; created_at: string; source_id: string | null }
type Result<T> = { data: T | null; error: { message: string } | null }
function unwrap<T>(result: Result<T>): T {
  if (result.error) throw new Error(result.error.message)
  return result.data as T
}

export function cloudRepository(userId: string): Repository {
  if (!supabase) throw new Error('Supabase no está configurado.')
  const client = supabase
  let initialized = false

  async function allCleanings(): Promise<Cleaning[]> {
    const rows: CleaningRow[] = []
    for (let offset = 0; ; offset += 500) {
      const batch = unwrap(await client.from('glass_cleanings').select('id,unit,kind,cleaned_on,note,created_at,source_id')
        .eq('owner_id', userId).order('cleaned_on', { ascending: false }).order('created_at', { ascending: false })
        .order('id', { ascending: false }).range(offset, offset + 499)) as CleaningRow[]
      rows.push(...batch)
      if (batch.length < 500) break
    }
    return rows.map(r => ({ id: r.id, unit: r.unit, kind: r.kind, date: r.cleaned_on,
      note: r.note, createdAt: r.created_at, sourceId: r.source_id ?? undefined }))
  }

  function cleaningRow(input: CleaningInput) {
    validateCleaning(input)
    return { owner_id: userId, unit: input.unit, kind: input.kind, cleaned_on: input.date, note: input.note.trim() }
  }

  return {
    async load(): Promise<Data> {
      if (!initialized) {
        unwrap(await client.rpc('glass_initialize_catalog', { p_catalog: catalog }))
        initialized = true
      }
      const [a, h, r, cleanings] = await Promise.all([
        client.from('glass_apartments').select('unit,occupancy,deferred_until,deferred_for_id').eq('owner_id', userId),
        client.from('glass_housekeepers').select('name').eq('owner_id', userId).order('name'),
        client.from('glass_assignments').select('unit,housekeeper').eq('owner_id', userId),
        allCleanings(),
      ])
      const assignments = unwrap(r) as AssignmentRow[]
      const apartments: Apartment[] = (unwrap(a) as AptRow[]).map(x => ({
        unit: x.unit, occupancy: x.occupancy, deferredUntil: x.deferred_until, deferredForId: x.deferred_for_id,
        housekeepers: assignments.filter(y => y.unit === x.unit).map(y => y.housekeeper).sort(),
      })).sort((x, y) => Number(x.unit) - Number(y.unit))
      return { apartments, cleanings, housekeepers: (unwrap(h) as PersonRow[]).map(x => x.name) }
    },
    async setOccupancy(unit, value) {
      unwrap(await client.from('glass_apartments').update({ occupancy: value }).eq('owner_id', userId).eq('unit', unit).select('unit').single())
    },
    async addCleaning(input) { unwrap(await client.from('glass_cleanings').insert(cleaningRow(input))) },
    async editCleaning(id, input) {
      const row = cleaningRow(input)
      unwrap(await client.from('glass_cleanings').update({ kind: row.kind, cleaned_on: row.cleaned_on, note: row.note })
        .eq('owner_id', userId).eq('unit', row.unit).eq('id', id).select('id').single())
    },
    async deleteCleaning(id) {
      unwrap(await client.from('glass_cleanings').delete().eq('owner_id', userId).eq('id', id).select('id').single())
    },
    async postpone(unit) { unwrap(await client.rpc('glass_postpone', { p_unit: unit })) },
    async setHousekeepers(unit, names) { unwrap(await client.rpc('glass_set_housekeepers', { p_unit: unit, p_names: names })) },
    async importHistory(records) {
      // Upload in bounded batches, with a unique owner/source_id to make retries safe.
      for (let i = 0; i < records.length; i += 100) {
        const rows = records.slice(i, i + 100).map(r => ({ ...cleaningRow(r), source_id: r.sourceId }))
        unwrap(await client.from('glass_cleanings').upsert(rows, { onConflict: 'owner_id,source_id', ignoreDuplicates: true }))
      }
    },
  }
}
