import { useRef, useState } from 'react'
import { Cloud, Download, HardDrive, LogOut, Upload } from 'lucide-react'
import type { Data, LegacyCleaning } from '../data/model.ts'
import { TeamPanel } from './Access.tsx'
import { roleLabel } from '../data/team.ts'
import type { Role } from '../data/team.ts'
import { parseLegacy } from '../data/model.ts'

export function Settings({ onPhone,data, demo, email, busy, role, onExit, onImport }: {
  onPhone:(name:string,phone:string)=>Promise<boolean>; data:Data; demo:boolean; email?:string; busy:boolean; role:Role; onExit:()=>void; onImport:(records:LegacyCleaning[])=>Promise<boolean>
}) {
  const file=useRef<HTMLInputElement>(null)
  const [message,setMessage]=useState('')
  const [pending,setPending]=useState<LegacyCleaning[]>([])
  function prepare(raw:unknown) {
    try{
      const records=parseLegacy(raw,new Set(data.apartments.map(x=>x.unit)))
      const existing=new Set(data.cleanings.map(x=>x.sourceId))
      const unique=records.filter(x=>!existing.has(x.sourceId))
      setPending(unique);setMessage(unique.length?`${unique.length} limpiezas disponibles para importar. Los ingresos agendados no se importan.`:'No se encontraron limpiezas nuevas para importar.')
    }catch(e){setPending([]);setMessage(e instanceof Error?e.message:'No se pudo leer el respaldo.')}
  }
  function download() {
    const blob = new Blob([JSON.stringify({...data,phones:undefined},null,2)],{type:'application/json'})
    const url=URL.createObjectURL(blob),a=document.createElement('a')
    a.href=url;a.download='vidrios-respaldo-'+new Date().toISOString().slice(0,10)+'.json';a.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  return <section className="content-section settings-screen">
    <div className="section-heading"><div><h1>Datos y cuenta</h1><p>{demo?'Modo de prueba local':roleLabel(role)}</p></div></div>
    <section className="detail-card"><div className="card-heading">{demo?<HardDrive size={21}/>:<Cloud size={21}/>}<h2>{demo?'Datos locales':'Cuenta de trabajo'}</h2></div>
      <p className="muted">{demo?'Las pruebas permanecen en este navegador. No se envían a Supabase.':email||'Sesión privada'}</p>
      <button className="secondary full-width" onClick={onExit} disabled={busy}><LogOut size={18}/>{demo?'Salir del modo de prueba':'Cerrar sesión'}</button>
    </section>
    {!demo&&role==='vidriero'&&<section className="inline-editor">
      <h2>WhatsApp de las mucamas</h2>
      <p className="muted">Incluí el código de país. Dejá vacío para quitar el número.</p>
      {data.housekeepers.map(name=><form className="schedule-actions" key={name} onSubmit={e=>{
        e.preventDefault()
        const value=String(new FormData(e.currentTarget).get('phone')).replace(/[^0-9]/g,'')
        void onPhone(name,value)
      }}>
        <label style={{flex:1,minWidth:140}}>{name}<input name="phone" type="tel" pattern="[+]?[1-9][0-9]{7,14}" title="Código de país y número sin espacios" placeholder="+598…" defaultValue={data.phones?.[name]||''}/></label>
        <button disabled={busy} className="secondary small-button">Guardar</button>
      </form>)}
    </section>}
    {!demo&&role==='admin'&&<TeamPanel housekeepers={data.housekeepers}/>}
    {role==='vidriero'&&<><section className="detail-card"><div className="card-heading"><Download size={21}/><h2>Exportar datos</h2></div>
      <p className="muted">Descargá una copia del historial, apartamentos y responsables.</p>
      <button className="secondary full-width" disabled={busy} onClick={download}><Download size={18}/> Exportar JSON</button>
    </section>
    <section className="detail-card"><div className="card-heading"><Upload size={21}/><h2>Importar historial anterior</h2></div>
      <p className="muted">Recuperá las visitas registradas en la versión anterior, verificando los apartamentos existentes. No se duplican los registros importados.</p>
      <button className="secondary full-width" disabled={busy} onClick={()=>{
        try { const raw=localStorage.getItem('room-service-tracker-v1'); if(!raw){setMessage('No hay un historial anterior en este navegador.');setPending([])}else prepare(JSON.parse(raw)) } catch{setMessage('No se pudo leer el historial anterior.')}
      }}>Buscar en este dispositivo</button>
      <button className="secondary full-width" disabled={busy} onClick={()=>file.current?.click()}>Seleccionar respaldo anterior (.json)</button>
      <input ref={file} hidden type="file" accept=".json,application/json" onChange={async e=>{const f=e.target.files?.[0];if(f)try{prepare(JSON.parse(await f.text()))}catch{setMessage('El archivo JSON no es válido.');setPending([])}e.target.value=''}}/>
      {message&&<p className="notice" role="status">{message}</p>}
      {!!pending.length&&<button className="primary full-width" disabled={busy} onClick={async()=>{if(await onImport(pending)){setMessage('Historial importado.');setPending([])}}}>Importar {pending.length} limpiezas</button>}
    </section></>}
  </section>
}
