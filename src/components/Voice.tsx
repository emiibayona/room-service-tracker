import { useEffect,useRef,useState } from 'react'
import { Mic, X } from 'lucide-react'
import { apply,review } from '../data/voice.ts'
import type { Proposal } from '../data/voice.ts'
import { interpret,mode } from '../data/interpret.ts'
import type { Data,Repository,CleaningInput } from '../data/repository.ts'
import { formatDate } from '../data/model.ts'

type Speech={
  lang:string
  start():void
  abort():void
  onresult:(e:{results:{0:{0:{transcript:string}}}})=>void
  onerror:()=>void
  onend:()=>void
}
function describe(r:CleaningInput){
  return r.kind+' · Apto '+r.unit+' · '+formatDate(r.date)+' · '+(r.time||'Sin hora')+(r.note?' · '+r.note:'')
}
export function Voice({data,repository,busy,act}:{
  data:Data;repository:Repository;busy:boolean
  act:(fn:()=>Promise<void>,message:string)=>Promise<boolean>
}){
  const [open,setOpen]=useState(false)
  const [text,setText]=useState('')
  const [options,setOptions]=useState<Proposal[]>([])
  const [choice,setChoice]=useState<Proposal>()
  const [error,setError]=useState('')
  const [waiting,setWaiting]=useState(false)
  const [listening,setListening]=useState(false)
  const mic=useRef<Speech|undefined>(undefined)
  const lock=useRef(false)
  const generation=useRef(0)
  useEffect(()=>()=>{generation.current++;const m=mic.current;mic.current=undefined;m?.abort()},[])
  function reset(){
    generation.current++
    const m=mic.current
    mic.current=undefined
    m?.abort()
    setListening(false);setWaiting(false);setOptions([]);setChoice(undefined);setError('')
  }
  async function preview(value:string){
    reset()
    const id=generation.current
    setText(value);setWaiting(true)
    try{
      const result=review(await interpret(value),data)
      if(id!==generation.current)return
      setOptions(result)
      if(result.length===1)setChoice(result[0])
    }catch(e){if(id===generation.current)setError(e instanceof Error?e.message:'No entendí la frase.')}
    finally{if(id===generation.current)setWaiting(false)}
  }
  function listen(){
    reset()
    const w=window as Window&{SpeechRecognition?:new()=>Speech;webkitSpeechRecognition?:new()=>Speech}
    const Recognition=w.SpeechRecognition??w.webkitSpeechRecognition
    const fallback='Usá el micrófono del teclado en el campo de texto y tocá Revisar.'
    if(!Recognition){setError(fallback);return}
    try{
      const m=new Recognition()
      mic.current=m;m.lang='es-UY'
      m.onresult=e=>{if(mic.current===m)void preview(e.results[0][0].transcript)}
      m.onerror=()=>{if(mic.current===m){reset();setError(fallback)}}
      m.onend=()=>{if(mic.current===m){mic.current=undefined;setListening(false)}}
      setListening(true);m.start()
    }catch{reset();setError(fallback)}
  }
  async function confirm(p:Proposal){
    if(busy||lock.current)return
    lock.current=true
    try{
      if(await act(()=>apply(repository,p),'Cambio confirmado en la prueba local')){
        reset();setText('');setOpen(false)
      }
    }finally{lock.current=false}
  }
  if(!open)return <button className="secondary full-width" style={{marginBottom:12}} onClick={()=>{setOpen(true);listen()}}><Mic size={18}/> Dictar cambio · Prueba local</button>
  return <section className="inline-editor" style={{marginBottom:16,overflowWrap:'anywhere'}} aria-label="Dictado">
    <div className="editor-heading"><h2>{mode}</h2><button className="icon-button" aria-label="Cerrar dictado" disabled={busy} onClick={()=>{reset();setText('');setOpen(false)}}><X/></button></div>
    <label>Tu indicación<textarea maxLength={300} rows={3} disabled={busy} placeholder="Programá un ingreso en el 303 mañana a las 10:30" value={text} onChange={e=>{reset();setText(e.target.value)}}/></label>
    <div className="schedule-actions">
      <button className="secondary" disabled={busy} onClick={listening?reset:listen}><Mic size={18}/>{listening?'Detener':'Dictar'}</button>
      <button className="primary" disabled={busy||waiting||listening||!text.trim()} onClick={()=>void preview(text)}>{waiting?'Interpretando…':'Revisar'}</button>
    </div>
    {error&&<p role="alert">{error}</p>}
    {options.length>1&&<label>Elegí el registro original<select disabled={busy} value={choice?.old?.id??''} onChange={e=>setChoice(options.find(o=>o.old?.id===e.target.value))}><option value="">Seleccionar</option>{options.map((p,i)=><option key={p.old!.id} value={p.old!.id}>{i+1}. {describe(p.old!)}</option>)}</select></label>}
    {choice&&<article className="schedule-card" aria-live="polite">
      <h3>{{crear:'Agregar',editar:'Modificar',quitar:choice.scope==='agenda'?'Cancelar reserva':'Eliminar registro'}[choice.action]} · {choice.scope}</h3>
      {choice.old&&<p>Actual · {describe(choice.old)}</p>}
      {choice.action!=='quitar'&&<strong>{describe(choice.next)}</strong>}
      <button className="primary" disabled={busy} onClick={()=>void confirm(choice)}>{choice.action==='quitar'?'Confirmar que quiero quitarlo':'Confirmar cambio'}</button>
      <button className="secondary" disabled={busy} onClick={reset}>Descartar</button>
    </article>}
  </section>
}
