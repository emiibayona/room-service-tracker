import { useEffect, useState } from 'react'
import { CheckCircle2, Clock3, LogOut, ShieldCheck, UserRound } from 'lucide-react'
import type { AccessRequest, Membership, WorkerRole } from '../data/team.ts'
import { roleLabel } from '../data/team.ts'
import { listTeam, reviewAccess, revokeAccess } from '../data/supabase.ts'
import { Brand } from './Brand.tsx'

export function AccessGate({ request,email,busy,error,onRequest,onResubmit,onRefresh,onExit }:{request:AccessRequest|null;email?:string;busy:boolean;error:string;onRequest:(role:WorkerRole)=>void;onResubmit:()=>void;onRefresh:()=>void;onExit:()=>void}) {
  const [role,setRole]=useState<WorkerRole>('mucama')
  return <main className="auth-page">
    <div className="auth-identity night-sky"><Brand/><div className="auth-intro"><h1>Tu equipo.</h1><p>Acceso privado de Torre Van Gogh.</p></div></div>
    <div className="auth-card">
      <ShieldCheck size={29}/>
      <h2>{request?.status==='pending'?'Solicitud pendiente':request?.status==='rejected'?'Acceso no aprobado':'Solicitar acceso'}</h2>
      <p>{email}</p>
      {request?<p className="muted">{request.status==='pending'?'El administrador debe confirmar tu rol y, si corresponde, asignarte una mucama. Tus datos de trabajo aparecerán cuando apruebe tu cuenta.':'Podés solicitar una nueva revisión al administrador.'}</p>:<>
        <label>¿Cuál es tu función?<select value={role} onChange={e=>setRole(e.target.value as WorkerRole)} disabled={busy}><option value="mucama">Mucama</option><option value="vidriero">Vidriero</option></select></label>
        <button className="primary full-width" disabled={busy} onClick={()=>onRequest(role)}>Solicitar acceso</button></>}
      {request?.status==='rejected'&&<button className="primary full-width" disabled={busy} onClick={onResubmit}>Solicitar nuevamente</button>}
      {error&&<p className="error-message" role="alert">{error}</p>}
      <button className="secondary full-width" disabled={busy} onClick={onRefresh}>Actualizar estado</button>
      <button className="secondary full-width" onClick={onExit}><LogOut size={18}/> Cerrar sesión</button>
    </div>
  </main>
}

function RequestCard({request:r,housekeepers,busy,onReview}:{request:AccessRequest;housekeepers:string[];busy:boolean;onReview:(id:string,approve:boolean,role?:WorkerRole,keeper?:string)=>void}) {
  const [role,setRole]=useState<WorkerRole>(r.requestedRole)
  const [keeper,setKeeper]=useState('')
  return <article className="detail-card team-request">
    <div className="card-heading"><Clock3 size={19}/><h2>{r.email}</h2></div>
    <p className="muted">Solicita acceso como {roleLabel(r.requestedRole).toLowerCase()}</p>
    <label>Rol aprobado<select value={role} onChange={e=>setRole(e.target.value as WorkerRole)} disabled={busy}><option value="mucama">Mucama</option><option value="vidriero">Vidriero</option></select></label>
    {role==='mucama'&&<label>Mucama responsable<select value={keeper} onChange={e=>setKeeper(e.target.value)} disabled={busy}><option value="">Seleccionar responsable</option>{housekeepers.map(n=><option key={n}>{n}</option>)}</select></label>}
    <div className="schedule-actions"><button className="primary small-button" disabled={busy||(role==='mucama'&&!keeper)} onClick={()=>onReview(r.userId,true,role,keeper)}><CheckCircle2 size={16}/> Aprobar</button><button className="secondary small-button" disabled={busy} onClick={()=>onReview(r.userId,false)}>Rechazar</button></div>
  </article>
}

export function TeamPanel({housekeepers}:{housekeepers:string[]}) {
  const [team,setTeam]=useState<{members:Membership[];requests:AccessRequest[]}|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function refresh(){setBusy(true);setError('');try{setTeam(await listTeam())}catch(e){setError(e instanceof Error?e.message:'Error al cargar el equipo.')}finally{setBusy(false)}}
  useEffect(()=>{void refresh()},[])
  async function act(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn();setTeam(await listTeam())}catch(e){setError(e instanceof Error?e.message:'No se pudo guardar.')}finally{setBusy(false)}}
  const pending=team?.requests.filter(r=>r.status==='pending')??[]
  return <section className="content-section team-panel">
    <div className="section-heading"><div><h2 className="page-title">Equipo</h2><p>{pending.length} solicitudes pendientes</p></div><button className="secondary small-button" onClick={()=>void refresh()} disabled={busy}>Actualizar</button></div>
    {error&&<p className="error-message" role="alert">{error}</p>}
    {team&&!pending.length&&<div className="empty-state">No hay solicitudes nuevas.</div>}
    {pending.map(r=><RequestCard key={r.userId} request={r} housekeepers={housekeepers} busy={busy} onReview={(id,approve,role,keeper)=>void act(()=>reviewAccess(id,approve,role,keeper))}/>)}
    <h2>Accesos aprobados</h2>
    {team?.members.map(m=><article className="history-item" key={m.userId}><span className="history-icon entry"><UserRound size={20}/></span><span className="history-text"><strong>{m.housekeeper??roleLabel(m.role)}</strong><span>{team.requests.find(r=>r.userId===m.userId)?.email??(m.role==='admin'?'Cuenta administradora':'Vidriero')}</span></span>{m.role!=='admin'&&<button className="secondary small-button" disabled={busy} onClick={()=>{if(window.confirm('¿Revocar el acceso a esta cuenta?'))void act(()=>revokeAccess(m.userId))}}>Revocar</button>}</article>)}
  </section>
}
