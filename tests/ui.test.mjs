import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { catalog } from '../src/data/catalog.ts'
import { apartmentStatus } from '../src/data/model.ts'

test('vista de Torre Van Gogh: 20 pisos, 92 ventanas, navegación y acciones de limpieza', async () => {
  const vite = await createServer({ server: { middlewareMode: true, watch: null }, optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom' })
  try {
    const { Building } = await vite.ssrLoadModule('/src/components/Building.tsx')
    const { ApartmentDetail } = await vite.ssrLoadModule('/src/components/ApartmentDetail.tsx')
    const { Workday } = await vite.ssrLoadModule('/src/components/Workday.tsx')
    const apartments = catalog.map(a => ({ unit: a.unit, housekeepers: [...a.housekeepers], occupancy: 'unknown', deferredUntil: null, deferredForId: null }))
    const data = { apartments, cleanings: [], schedules: [], housekeepers: [...new Set(apartments.flatMap(a => a.housekeepers))] }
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
    const scheduleActions={busy:false,canComplete:false,userId:'maid',onSchedule:action,onComplete:action,onReschedule:action,onCancel:action}
    const planData={...data,schedules:[{id:'one',unit:'803',kind:'Servicio',date:'2026-12-18',note:'Pedido',status:'scheduled',requestedBy:'maid',createdAt:'',cleaningId:null}]}
    const today=renderToStaticMarkup(createElement(Workday,{data:planData,states,today:'2026-12-18',actions:scheduleActions,onRoom:()=>{}}))
    for(const label of ['Día de trabajo','Mañana','Pasado mañana','Ingresos (0)','Servicios (1)','Apto 803','Reagendar'])assert.ok(today.includes(label),label)
    assert.ok(!today.includes('Completado'))
    const agendaData={...planData,schedules:[...planData.schedules,{...planData.schedules[0],id:'two',unit:'101',kind:'Ingreso',date:'2026-12-19'}]}
    const dueStates=new Map(states)
    for(const unit of ['101','102','803']) {
      dueStates.set(unit,apartmentStatus({unit,occupancy:'occupied'},[{unit,date:'2026-12-11',id:unit}],'2026-12-18'))
    }
    const agenda=renderToStaticMarkup(createElement(Workday,{...props,data:agendaData,states:dueStates,today:'2026-12-18',actions:scheduleActions}))
    for(const label of ['Ingresos (1)','Servicios (2)','1 ing. · 2 serv.','Servicio sugerido'])assert.ok(agenda.includes(label),label)
    assert.equal(agenda.match(/Servicio sugerido/g)?.length,1)
    const entry=agendaData.schedules[1]
    const horizon={...agendaData,schedules:[
      ...agendaData.schedules,
      {...entry,id:'overdue-entry',unit:'104',date:'2026-12-17'},
      {...entry,id:'arrives-today',unit:'103',date:'2026-12-18'},
      {...entry,id:'tomorrow-entry',unit:'105',date:'2026-12-19',time:'08:45'},
      {...entry,id:'day-2',unit:'106',date:'2026-12-20'},
      {...entry,id:'day-3',unit:'201',date:'2026-12-21',time:'13:30'},
      {...entry,id:'outside-window',unit:'202',date:'2026-12-22'},
      {...entry,id:'cancelled-entry',unit:'203',date:'2026-12-21',status:'cancelled'},
      {...entry,id:'future-service',unit:'204',kind:'Servicio',date:'2026-12-21'},
    ]}
    const horizonView=renderToStaticMarkup(createElement(Workday,{...props,data:horizon,states:dueStates,today:'2026-12-18',actions:scheduleActions}))
    for(const label of ['Ingresos (4)','Ingresos vencidos','En 3 días','Apto 101','Apto 103','Apto 104','Apto 105','08:45','Fecha de ingreso','Hora de ingreso','Limpiar a más tardar','Fecha prevista','Hora prevista','Sin hora','Servicios (2)','Vencimiento','4 ing. · 2 serv.','1 ing. · 1 serv.'])assert.ok(horizonView.includes(label),label)
    for(const unit of ['106','201','202','203','204'])assert.ok(!horizonView.includes('Apto '+unit),unit)
    assert.equal(horizonView.match(/class="arrival-group(?: arrival-group-overdue)?"/g)?.length,2)
    assert.equal(horizonView.match(/class="arrival-deadline arrival-deadline-late"/g)?.length,2)
    assert.match(horizonView,/<time dateTime="08:45">08:45<\/time>/)
    const arrivalCard=horizonView.match(/<article class="schedule-card">(?:(?!<\/article>)[\s\S])*?Apto 105(?:(?!<\/article>)[\s\S])*?<\/article>/)?.[0]
    assert.ok(arrivalCard?.includes('dateTime="2026-12-18"'))
    assert.ok(arrivalCard?.includes('dateTime="2026-12-19"'))
    const closedView=renderToStaticMarkup(createElement(Workday,{...props,data:{...data,schedules:[
      {...entry,id:'done',date:'2026-12-19',status:'completed'},
      {...entry,id:'cancelled',unit:'104',date:'2026-12-19',status:'cancelled'},
      {...entry,id:'other-day',unit:'105',date:'2026-12-20',status:'completed'},
    ]},today:'2026-12-18',actions:scheduleActions}))
    assert.ok(closedView.includes('Ingresos (0)'))
    assert.ok(closedView.includes('Realizadas o canceladas'))
    assert.ok(closedView.includes('Apto 101'))
    assert.ok(closedView.includes('Apto 104'))
    assert.ok(!closedView.includes('Apto 105'))
    const staff={...scheduleActions,canComplete:true,phones:{Lorena:'59899000000'}}
    const staffView=renderToStaticMarkup(createElement(Workday,{...props,data:agendaData,states:dueStates,today:'2026-12-18',actions:staff}))
    assert.ok(staffView.includes('https://wa.me/59899000000?text='))
    assert.ok(staffView.includes('Completado'))
    const moved={...agendaData,schedules:[...agendaData.schedules,{...planData.schedules[0],id:'later',unit:'102',date:'2026-12-19',time:'11:15'}]}
    const movedView=renderToStaticMarkup(createElement(Workday,{...props,data:moved,states:dueStates,today:'2026-12-18',actions:staff}))
    assert.ok(!movedView.includes('Servicio sugerido'))
    const lateStates=new Map(dueStates)
    for(const unit of ['102','103','803']){
      lateStates.set(unit,apartmentStatus({unit,occupancy:'occupied'},[{unit,date:'2026-12-09',id:unit}],'2026-12-18'))
    }
    const lateData={...moved,schedules:[...moved.schedules,{...planData.schedules[0],id:'old',unit:'104',date:'2026-12-15'}]}
    const lateView=renderToStaticMarkup(createElement(Workday,{...props,data:lateData,states:lateStates,today:'2026-12-18',actions:staff}))
    for(const label of ['Servicios (4)','4 vencidos','1 ing. · 4 serv.','Programado para el','11:15'])assert.ok(lateView.includes(label),label)
    assert.equal(lateView.match(/>Vencido</g)?.length,4)
    assert.equal(lateView.match(/Apto 102/g)?.length,1)
    assert.equal(lateView.match(/Servicio sugerido/g)?.length,1)
    const maidView=renderToStaticMarkup(createElement(ApartmentDetail,{apartment,state:states.get('803'),history:[],housekeepers:data.housekeepers,busy:false,canComplete:false,schedules:planData.schedules,scheduleActions,onBack:()=>{},onOccupancy:action,onAdd:action,onEdit:action,onDelete:action,onPostpone:action,onHousekeepers:action}))
    assert.ok(maidView.includes('Agenda del apartamento'))
    assert.ok(!maidView.includes('Registrar limpieza'))
    assert.ok(!maidView.includes('Editar responsables'))
    for (const label of ['Ocupado', 'Libre', 'Ingreso', 'Servicio', 'Última limpieza', 'Mucamas responsables']) assert.ok(detail.includes(label), label)
  } finally {
    await vite.close()
  }
})
