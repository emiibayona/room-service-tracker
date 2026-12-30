import { Activity, Requests } from './components/Roles.tsx'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Building2, CalendarClock, CalendarDays, CheckCircle2, Cloud, CloudOff, RefreshCw, Settings as SettingsIcon, X } from 'lucide-react'
import { Building } from './components/Building.tsx'
import { ApartmentDetail } from './components/ApartmentDetail.tsx'
import { History } from './components/History.tsx'
import { Settings } from './components/Settings.tsx'
import { Login } from './components/Login.tsx'
import { Brand } from './components/Brand.tsx'
import { Workday } from './components/Workday.tsx'
import { AccessGate } from './components/Access.tsx'
import type { AccessRequest, Membership, Role, WorkerRole } from './data/team.ts'
import { roleLabel, canClean } from './data/team.ts'
import { apartmentStatus, floorOf, historyFor, localDate } from './data/model.ts'
import type { Data } from './data/model.ts'
import type { Repository } from './data/repository.ts'
import { demoRepository } from './data/repository.ts'
import { cloudRepository, getAccess, requestAccess, resubmitAccess, supabase } from './data/supabase.ts'

type Page = 'workday'|'building'|'history'|'settings'
function messageOf(error:unknown) { return error instanceof Error ? error.message : 'No se pudo completar la operación.' }

function useToday() {
  const [today, setToday] = useState(localDate)
  useEffect(()=>{
    const update=()=>setToday(localDate())
    const timer=window.setInterval(update,60_000)
    document.addEventListener('visibilitychange',update)
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',update)}
  },[])
  return today
}

export default function App() {
  const [session,setSession]=useState<Session|null>(null)
  const [checking,setChecking]=useState(!!supabase)
  const [demo,setDemo]=useState(false)
  useEffect(()=>{
    if (!supabase) return
    let active=true
    void supabase.auth.getSession().then(({data})=>{if(active){setSession(data.session);setChecking(false)}}).catch(()=>{if(active)setChecking(false)})
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,value)=>{if(active){setSession(value);setChecking(false)}})
    return ()=>{active=false;subscription.unsubscribe()}
  },[])
  const localRepository=useMemo(()=>demo?demoRepository():null,[demo])
  if(checking)return <div className="loading-page"><Building2 size={30}/><p>Conectando…</p></div>
  if(demo&&localRepository)return <Workspace repository={localRepository} demo role="vidriero" userId={null} onExit={async()=>setDemo(false)}/>
  if(!session)return <Login onDemo={()=>setDemo(true)}/>
  return <Authenticated key={session.user.id} session={session}/>
}

function Authenticated({session}:{session:Session}){
  const userId=session.user.id
  const [access,setAccess]=useState<{member:Membership|null;request:AccessRequest|null}|null>(null)
  const [busy,setBusy]=useState(true)
  const [error,setError]=useState('')
  const refresh=useCallback(async()=>{
    setBusy(true);setError('')
    try{
      const next=await getAccess(userId)
      setAccess(prev=>JSON.stringify(prev)===JSON.stringify(next)?prev:next)
    }catch(e){setAccess(null);setError(messageOf(e))}
    finally{setBusy(false)}
  },[userId])
  useEffect(()=>{
    let active=true
    void refresh()
    const check=()=>{if(active&&document.visibilityState==='visible')void refresh()}
    const interval=window.setInterval(check,60_000)
    document.addEventListener('visibilitychange',check)
    return ()=>{active=false;window.clearInterval(interval);document.removeEventListener('visibilitychange',check)}
  },[refresh])
  const repository=useMemo(()=>access?.member?cloudRepository(access.member):null,[access])
  async function signOut(){if(supabase){const {error}=await supabase.auth.signOut();if(error)throw error}}
  async function submit(role:WorkerRole){
    setBusy(true);setError('')
    try{if(!session.user.email)throw new Error('La cuenta necesita un correo confirmado.');await requestAccess(userId,session.user.email,role);await refresh()}
    catch(e){setError(messageOf(e))}finally{setBusy(false)}
  }
  if(repository&&access?.member)return <Workspace key={access.member.ownerId+':'+access.member.role+':'+access.member.housekeeper} repository={repository} demo={false} role={access.member.role} userId={userId} email={session.user.email} onExit={signOut}/>
  if(!access)return <div className="loading-page"><Building2 size={30}/><p>{busy?'Verificando acceso…':error||'No se pudo verificar el acceso.'}</p>{!busy&&<button className="primary" onClick={()=>void refresh()}>Reintentar</button>}<button className="secondary" onClick={()=>void signOut().catch(e=>setError(messageOf(e)))}>Cerrar sesión</button></div>
  return <AccessGate request={access.request} email={session.user.email} busy={busy} error={error} onRequest={role=>void submit(role)} onResubmit={()=>{setBusy(true);void resubmitAccess(userId).then(refresh).catch(e=>setError(messageOf(e))).finally(()=>setBusy(false))}} onRefresh={()=>void refresh()} onExit={()=>void signOut().catch(e=>setError(messageOf(e)))}/>
}

function Workspace({ repository, demo, role, userId, email, onExit }: { repository:Repository; demo:boolean; role:Role; userId:string|null; email?:string; onExit:()=>Promise<void> }) {
  const [data,setData]=useState<Data|null>(null)
  const [page,setPage]=useState<Page>(role==='mucama'?'building':'workday')
  const [floor,setFloor]=useState<number|null>(null)
  const [room,setRoom]=useState<string|null>(null)
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const today=useToday()
  const busyRef=useRef(false)
  const mounted=useRef(false)
  const refresh=useCallback(async()=>{
    if(busyRef.current)return
    busyRef.current=true
    setLoading(true);setError('')
    try{const next=await repository.load();if(mounted.current)setData(next)}
    catch(e){if(mounted.current)setError(messageOf(e))}
    finally{busyRef.current=false;if(mounted.current)setLoading(false)}
  },[repository])
  useEffect(()=>{
    mounted.current=true
    void refresh()
    return ()=>{mounted.current=false}
  },[refresh])
  useEffect(()=>{
    if(!notice)return
    const id=window.setTimeout(()=>setNotice(''),3500)
    return ()=>window.clearTimeout(id)
  },[notice])
  async function act(action:()=>Promise<void>, success:string):Promise<boolean>{
    if(busyRef.current)return false
    busyRef.current=true;setBusy(true);setError('')
    let committed=false
    try{
      await action();committed=true
      const updated=await repository.load()
      if(mounted.current){setData(updated);setNotice(success)}
      return true
    }catch(e){
      if(mounted.current)setError(committed?'El cambio se guardó, pero no se pudo actualizar la vista. Usá Recargar antes de volver a registrar.':messageOf(e))
      return committed
    }finally{busyRef.current=false;if(mounted.current)setBusy(false)}
  }
  const states=useMemo(()=>new Map((data?.apartments??[]).map(a=>[a.unit,apartmentStatus(a,data?.cleanings??[],today)])),[data,today])
  const current=data?.apartments.find(a=>a.unit===room)
  const scheduleActions={
    refuse:(unit:string,id?:string)=>void act(()=>repository.refuse(unit,id),'Servicio declinado · próximo en 7 días'),
    review:(id:string,accept:boolean)=>void act(()=>repository.review(id,accept),accept?'Servicio aceptado':'Solicitud declinada'),
    phones:data?.phones,onSuggested:(unit:string,date:string,time:string)=>act(()=>repository.addCleaning({unit,date,time,kind:'Servicio',note:''}),'Servicio registrado'),busy:busy||loading,canComplete:canClean(role),userId,onSchedule:(input:import('./data/team.ts').ScheduleInput)=>act(()=>repository.schedule(input),'Limpieza programada'),onComplete:(id:string,date:string,time?:string)=>act(()=>repository.completeSchedule(id,date,time),'Limpieza realizada'),onReschedule:(id:string,date:string,time?:string)=>act(()=>repository.reschedule(id,date,time),'Fecha actualizada'),onCancel:(id:string)=>act(()=>repository.cancelSchedule(id),'Programación cancelada')}
  function navigate(next:Page){setPage(next);setRoom(null);setFloor(null);window.scrollTo({top:0})}
  function openRoom(unit:string){setPage('building');setFloor(floorOf(unit));setRoom(unit);window.scrollTo({top:0})}
  function back(){setRoom(null);window.scrollTo({top:0})}
  function chooseFloor(value:number|null){setFloor(value);window.scrollTo({top:0})}
  return <div className="app-shell">
    <header className="topbar">
      <div className="topbar-inner"><button className="brand" aria-label="Ir al edificio" onClick={()=>navigate('building')}><Brand/></button>
      <div className="topbar-right"><span className={'connection '+(demo?'local':'')} title={demo?'Datos locales':'Conectado a Supabase'}>{demo?<CloudOff size={16}/>:<Cloud size={16}/>}<span>{demo?'Local':'Nube'}</span></span><button className="header-button" disabled={busy||loading} aria-label="Recargar datos" onClick={()=>void refresh()}><RefreshCw size={20} className={loading?'spin':''}/></button></div></div>
    </header>
    {!demo&&<div className="role-banner">{roleLabel(role)}</div>}
    {demo&&<div className="demo-notice">Modo de prueba · los datos se guardan solo en este navegador</div>}
    <main className="main-area">
      {error&&<div className="error-message top-error" role="alert"><span>{error}</span><button onClick={()=>setError('')} aria-label="Cerrar error"><X size={17}/></button></div>}
      {!data ? <div className="empty-state loading"><Building2 size={29}/><p>{loading?'Cargando edificio…':'No se pudo cargar el edificio.'}</p>{!loading&&<button className="primary" onClick={()=>void refresh()}>Reintentar</button>}{!loading&&!demo&&<button className="secondary" onClick={()=>void onExit()}>Cerrar sesión</button>}</div>
      : role==='admin'?<section className="content-section"><Settings data={data} role={role} email={email} demo={false} busy={busy} onExit={()=>void onExit()} onPhone={async()=>false} onImport={async()=>false}/><Activity data={data}/></section>
      : role==='mucama'&&current?<section className="content-section">
        <button className="secondary" onClick={back}>Volver al piso</button>
        <h1>Apto {current.unit}</h1>
        <button className="primary active:scale-95" disabled={busy||loading||data.schedules.some(s=>s.unit===current.unit&&s.status==='requested')} onClick={()=>void act(()=>repository.schedule({kind:'Servicio',unit:current.unit,date:today,note:'',requested:true}),'Solicitud enviada')}>Solicitar servicio de vidrios</button>
        <Requests data={data} userId={userId} unit={current.unit}/>
      </section>
      : role==='mucama'&&page==='workday'?<Requests data={data} userId={userId}/>
      : current ? <ApartmentDetail key={current.unit} apartment={current} state={states.get(current.unit)!} history={historyFor(data.cleanings,current.unit)} housekeepers={data.housekeepers} busy={busy||loading} canComplete={canClean(role)} schedules={data.schedules} scheduleActions={scheduleActions}
        onBack={back} onOccupancy={value=>act(()=>repository.setOccupancy(current.unit,value),'Ocupación actualizada')}
        onAdd={input=>act(()=>repository.addCleaning(input),'Limpieza registrada')}
        onEdit={(id,input)=>act(()=>repository.editCleaning(id,input),'Limpieza actualizada')}
        onDelete={id=>act(()=>repository.deleteCleaning(id),'Limpieza eliminada')}
        onPostpone={()=>act(()=>repository.postpone(current.unit),'Limpieza aplazada 3 días')}
        onHousekeepers={names=>act(()=>repository.setHousekeepers(current.unit,names),'Responsables actualizados')}/>
      : page==='workday'?<Workday data={data} states={states} today={today} actions={scheduleActions} onRoom={openRoom}/>
      : page==='building'?<Building  data={data} states={states} selectedFloor={floor} onFloor={chooseFloor} onRoom={openRoom}/>
      :page==='history'?<History cleanings={data.cleanings} onRoom={openRoom}/>
      :<Settings onPhone={(name,phone)=>act(()=>repository.savePhone!(name,phone),'Contacto actualizado')} data={data} demo={demo} role={role} email={email} busy={busy||loading} onExit={()=>void onExit().catch(e=>setError(messageOf(e)))} onImport={records=>act(()=>repository.importHistory(records),'Historial importado')}/>}
    </main>
    {notice&&<div className="toast" role="status"><CheckCircle2 size={20}/>{notice}</div>}
    {role!=='admin'&&<nav className="bottom-nav" aria-label="Navegación principal">
      {([{page:'workday',label:'Mi día',Icon:CalendarClock},{page:'building',label:'Edificio',Icon:Building2},{page:'history',label:'Historial',Icon:CalendarDays},{page:'settings',label:'Datos',Icon:SettingsIcon}] as const).filter(item=>role!=='mucama'||item.page!=='history').map(({page:target,label,Icon})=>
        <button key={target} className={page===target?'active':''} aria-current={page===target?'page':undefined} onClick={()=>navigate(target)}><Icon size={22}/><span>{role==='mucama'&&target==='workday'?'Solicitudes':label}</span></button>)}
    </nav>}
  </div>
}
