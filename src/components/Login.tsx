import { useState } from 'react'
import { LockKeyhole, ArrowRight } from 'lucide-react'
import { supabase } from '../data/supabase.ts'
import { Brand } from './Brand.tsx'

export function Login({ onDemo }: { onDemo:()=>void }) {
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  return <main className="auth-page">
    <div className="auth-identity night-sky"><Brand/><div className="auth-intro"><h1>Tu torre,<br/>al día.</h1><p>Gestioná las limpiezas de vidrios del edificio.</p></div></div>
    <div className="auth-card">
      <h2>Bienvenido</h2><p>Ingresá con tu cuenta de trabajo.</p>
      {supabase ? <form onSubmit={async(e)=>{
        e.preventDefault();setBusy(true);setError('')
        try {
          const {error:authError}=await supabase!.auth.signInWithPassword({email:email.trim(),password})
          if(authError) throw authError
        }catch(e){setError(e instanceof Error?e.message:'No se pudo iniciar sesión.')}finally{setBusy(false)}
      }}>
        <label>Correo electrónico<input autoComplete="email" type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <label>Contraseña<input autoComplete="current-password" type="password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
        {error&&<p className="error-message" role="alert">{error}</p>}
        <button className="primary full-width" disabled={busy}>{busy?'Entrando…':'Iniciar sesión'}<ArrowRight size={18}/></button>
        <span className="auth-note"><LockKeyhole size={15}/> Acceso privado con tu cuenta de Supabase</span>
      </form>:<div className="notice">Falta configurar Supabase en este despliegue. Podés probar la interfaz con datos locales.</div>}
      {!supabase&&<button className="secondary full-width" onClick={onDemo}>Probar interfaz local</button>}
    </div>
  </main>
}
