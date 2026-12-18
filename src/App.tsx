import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Building2, CalendarDays, CheckCircle2, Cloud, CloudOff, RefreshCw, Settings as SettingsIcon, X } from 'lucide-react'
import { Building } from './components/Building.tsx'
import { ApartmentDetail } from './components/ApartmentDetail.tsx'
import { History } from './components/History.tsx'
import { Settings } from './components/Settings.tsx'
import { Login } from './components/Login.tsx'
import { apartmentStatus, floorOf, historyFor, localDate } from './data/model.ts'
import type { Data } from './data/model.ts'
import type { Repository } from './data/repository.ts'
import { demoRepository } from './data/repository.ts'
import { cloudRepository, supabase } from './data/supabase.ts'

type Page = 'building'|'history'|'settings'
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
  const userId=session?.user.id
  const repository=useMemo(()=>demo?demoRepository():userId?cloudRepository(userId):null,[demo,userId])
  if(checking)return <div className="loading-page"><Building2 size={30}/><p>Conectando…</p></div>
  if(!repository)return <Login onDemo={()=>setDemo(true)}/>
  return <Workspace key={demo?'demo':userId} repository={repository} demo={demo} email={session?.user.email} onExit={async()=>{
    if(demo)setDemo(false)
    else if(supabase){const {error}=await supabase.auth.signOut();if(error)throw error}
  }}/>
}

function Workspace({ repository, demo, email, onExit }: { repository:Repository; demo:boolean; email?:string; onExit:()=>Promise<void> }) {
  const [data,setData]=useState<Data|null>(null)
  const [page,setPage]=useState<Page>('building')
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
  function navigate(next:Page){setPage(next);setRoom(null);setFloor(null);window.scrollTo({top:0})}
  function openRoom(unit:string){setPage('building');setFloor(floorOf(unit));setRoom(unit);window.scrollTo({top:0})}
  function back(){setRoom(null);window.scrollTo({top:0})}
  function chooseFloor(value:number|null){setFloor(value);window.scrollTo({top:0})}
  return <div className="app-shell">
    <header className="topbar">
      <div className="topbar-inner"><button className="brand" aria-label="Ir al edificio" onClick={()=>navigate('building')}><span className="brand-mark"><Building2 size={23}/></span><span><strong>Vidrios</strong><small>Control de limpieza</small></span></button>
      <div className="topbar-right"><span className="connection">{demo?<CloudOff size={17}/>:<Cloud size={17}/>}<span>{demo?'Local':'Nube'}</span></span><button className="header-button" disabled={busy||loading} aria-label="Recargar datos" onClick={()=>void refresh()}><RefreshCw size={20} className={loading?'spin':''}/></button></div></div>
    </header>
    {demo&&<div className="demo-notice">Modo de prueba · los datos se guardan solo en este navegador</div>}
    <main className="main-area">
      {error&&<div className="error-message top-error" role="alert"><span>{error}</span><button onClick={()=>setError('')} aria-label="Cerrar error"><X size={17}/></button></div>}
      {!data ? <div className="empty-state loading"><Building2 size={29}/><p>{loading?'Cargando edificio…':'No se pudo cargar el edificio.'}</p>{!loading&&<button className="primary" onClick={()=>void refresh()}>Reintentar</button>}{!loading&&!demo&&<button className="secondary" onClick={()=>void onExit()}>Cerrar sesión</button>}</div>
      : current ? <ApartmentDetail key={current.unit} apartment={current} state={states.get(current.unit)!} history={historyFor(data.cleanings,current.unit)} housekeepers={data.housekeepers} busy={busy||loading}
        onBack={back} onOccupancy={value=>act(()=>repository.setOccupancy(current.unit,value),'Ocupación actualizada')}
        onAdd={input=>act(()=>repository.addCleaning(input),'Limpieza registrada')}
        onEdit={(id,input)=>act(()=>repository.editCleaning(id,input),'Limpieza actualizada')}
        onDelete={id=>act(()=>repository.deleteCleaning(id),'Limpieza eliminada')}
        onPostpone={()=>act(()=>repository.postpone(current.unit),'Limpieza aplazada 3 días')}
        onHousekeepers={names=>act(()=>repository.setHousekeepers(current.unit,names),'Responsables actualizados')}/>
      : page==='building'?<Building data={data} states={states} selectedFloor={floor} onFloor={chooseFloor} onRoom={openRoom}/>
      :page==='history'?<History cleanings={data.cleanings} onRoom={openRoom}/>
      :<Settings data={data} demo={demo} email={email} busy={busy||loading} onExit={()=>void onExit().catch(e=>setError(messageOf(e)))} onImport={records=>act(()=>repository.importHistory(records),'Historial importado')}/>}
    </main>
    {notice&&<div className="toast" role="status"><CheckCircle2 size={20}/>{notice}</div>}
    <nav className="bottom-nav" aria-label="Navegación principal">
      {([{page:'building',label:'Edificio',Icon:Building2},{page:'history',label:'Historial',Icon:CalendarDays},{page:'settings',label:'Datos',Icon:SettingsIcon}] as const).map(({page:target,label,Icon})=>
        <button key={target} className={page===target?'active':''} aria-current={page===target?'page':undefined} onClick={()=>navigate(target)}><Icon size={22}/><span>{label}</span></button>)}
    </nav>
  </div>
}
