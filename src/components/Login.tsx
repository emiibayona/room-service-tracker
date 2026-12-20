import { useState } from 'react'
import { LockKeyhole, ArrowRight, UserPlus } from 'lucide-react'
import { supabase, authRedirect } from '../data/supabase.ts'
import { Brand } from './Brand.tsx'

export function Login({onDemo}:{onDemo:()=>void}) {
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [mode,setMode]=useState<'login'|'signup'>('login')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  async function google(){
    if(!supabase)return
    setBusy(true);setError('');setNotice('')
    try{const {error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:authRedirect()}});if(error)throw error}
    catch(e){setError(e instanceof Error?e.message:'No se pudo conectar con Google.');setBusy(false)}
  }
  return <main className="auth-page">
    <div className="auth-identity night-sky"><Brand/><div className="auth-intro"><h1>Tu torre,<br/>al día.</h1><p>Gestioná las limpiezas de vidrios del edificio.</p></div></div>
    <div className="auth-card">
      <h2>{mode==='login'?'Bienvenido':'Crear cuenta'}</h2><p>{mode==='login'?'Ingresá con tu cuenta de trabajo.':'El administrador deberá aprobar tu acceso al edificio.'}</p>
      {supabase ? <>
        <button className="secondary full-width google-button" onClick={()=>void google()} disabled={busy}><span className="google-mark" aria-hidden="true">G</span> Continuar con Google</button>
        <div className="auth-divider"><span/>o con correo<span/></div>
        <form onSubmit={async e=>{
          e.preventDefault();setBusy(true);setError('');setNotice('')
          try{
            if(mode==='signup'){
              const {data,error}=await supabase!.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:authRedirect()}})
              if(error)throw error
              if(!data.session){setNotice('Revisá tu correo para confirmar la cuenta. Después podrás solicitar acceso al edificio.');setMode('login')}
            }else{const {error}=await supabase!.auth.signInWithPassword({email:email.trim(),password});if(error)throw error}
          }catch(e){setError(e instanceof Error?e.message:'No se pudo completar el acceso.')}finally{setBusy(false)}
        }}>
          <label>Correo electrónico<input autoComplete="email" type="email" required value={email} onChange={e=>setEmail(e.target.value)} disabled={busy}/></label>
          <label>Contraseña<input autoComplete={mode==='signup'?'new-password':'current-password'} type="password" minLength={mode==='signup'?8:undefined} required value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/></label>
          {error&&<p className="error-message" role="alert">{error}</p>}
          {notice&&<p className="notice" role="status">{notice}</p>}
          <button className="primary full-width" disabled={busy}>{busy?'Procesando…':mode==='login'?'Iniciar sesión':'Crear cuenta'}{mode==='login'?<ArrowRight size={18}/>:<UserPlus size={18}/>}</button>
          <button type="button" className="auth-switch" disabled={busy} onClick={()=>{setMode(mode==='login'?'signup':'login');setNotice('');setError('');setPassword('')}}>{mode==='login'?'¿No tenés cuenta? Crear cuenta':'¿Ya tenés cuenta? Iniciar sesión'}</button>
          <span className="auth-note"><LockKeyhole size={15}/> Acceso privado sujeto a aprobación</span>
        </form>
      </>:<div className="notice">Faltan las variables de Supabase. Podés probar la interfaz con datos locales.</div>}
      {!supabase&&<button className="secondary full-width" onClick={onDemo}>Probar interfaz local</button>}
    </div>
  </main>
}
