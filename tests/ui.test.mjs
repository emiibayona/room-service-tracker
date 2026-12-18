import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { catalog } from '../src/data/catalog.ts'
import { apartmentStatus } from '../src/data/model.ts'

test('vista de Torre Van Gogh: 20 pisos, 92 ventanas, navegación y acciones de limpieza', async () => {
  const vite = await createServer({ server: { middlewareMode: true, watch: null }, appType: 'custom' })
  try {
    const { Building } = await vite.ssrLoadModule('/src/components/Building.tsx')
    const { ApartmentDetail } = await vite.ssrLoadModule('/src/components/ApartmentDetail.tsx')
    const apartments = catalog.map(a => ({ unit: a.unit, housekeepers: [...a.housekeepers], occupancy: 'unknown', deferredUntil: null, deferredForId: null }))
    const data = { apartments, cleanings: [], housekeepers: [...new Set(apartments.flatMap(a => a.housekeepers))] }
    const states = new Map(apartments.map(a => [a.unit, apartmentStatus(a, [], '2026-12-18')]))
    const props = { data, states, onFloor: () => {}, onRoom: () => {} }
    const overview = renderToStaticMarkup(createElement(Building, { ...props, selectedFloor: null }))
    assert.equal((overview.match(/class="floor-card /g) ?? []).length, 20)
    assert.equal((overview.match(/class="room-dot /g) ?? []).length, 92)
    assert.match(overview, /aria-label="Ir a piso"/)
    assert.match(overview, /Piso 20, 2 apartamentos/)
    assert.match(overview, /Pendientes/)
    assert.match(overview, /Al día/)
    const floor = renderToStaticMarkup(createElement(Building, { ...props, selectedFloor: 8 }))
    assert.equal((floor.match(/class="apartment-card /g) ?? []).length, 6)
    assert.match(floor, /Evelyn · Julia/)
    assert.match(floor, /Todos los pisos/)
    const apartment = apartments.find(a => a.unit === '803')
    const action = async () => true
    const detail = renderToStaticMarkup(createElement(ApartmentDetail, {
      apartment, state: states.get('803'), history: [], housekeepers: data.housekeepers,
      busy: false, onBack: () => {}, onOccupancy: action, onAdd: action, onEdit: action,
      onDelete: action, onPostpone: action, onHousekeepers: action,
    }))
    for (const label of ['Ocupado', 'Libre', 'Ingreso', 'Servicio', 'Última limpieza', 'Mucamas responsables']) assert.ok(detail.includes(label), label)
  } finally {
    await vite.close()
  }
})
