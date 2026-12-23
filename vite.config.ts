import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

import type { Plugin } from 'vite'

function localVoice():Plugin{
  return {
    name:'local-voice',
    apply:'serve',
    configureServer(server){
      server.middlewares.use('/voice-interpret',async(req,res)=>{
        const origin=req.headers.origin
        if(req.method!=='POST'||!origin||!['http://'+req.headers.host,'https://'+req.headers.host].includes(origin)||
           req.headers['x-local-voice']!=='1'||(!/^localhost(:\d+)?$|^127\.0\.0\.1(:\d+)?$/.test(req.headers.host??'')&&origin!==process.env.VOICE_ORIGIN)){
          res.statusCode=403;res.end();return
        }
        try{
          let body=''
          for await(const part of req){body+=part;if(body.length>2048)throw Error()}
          const {text,today}=JSON.parse(body)
          if(typeof text!=='string'||text.length>300||!/^\d{4}-\d\d-\d\d$/.test(today))throw Error()
          const response=await fetch('http://127.0.0.1:11434/api/chat',{
            method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(45000),
            body:JSON.stringify({
              model:'qwen2.5:3b',stream:false,options:{temperature:0},
              messages:[
                {role:'system',content:'Hoy es '+today+'. Extraé una sola orden de limpieza en español. Si falta tipo, apartamento o acción, hay negación, varias órdenes o ambigüedad devolvé action invalida. No inventes. Historial para limpiezas hechas. Agenda para programar, reagendar o cancelar. Para editar extraé el nuevo horario. date YYYY-MM-DD y time HH:mm de 24 horas, null si se omiten. unit es una cadena de cifras.'},
                {role:'user',content:text}
              ],
              format:{type:'object',additionalProperties:false,required:['action','scope','unit','kind','date','time'],properties:{
                action:{type:'string',enum:['crear','editar','quitar','invalida']},
                scope:{type:'string',enum:['agenda','historial']},unit:{type:'string'},
                kind:{type:'string',enum:['Servicio','Ingreso']},date:{type:['string','null']},time:{type:['string','null']}
              }}
            })
          })
          if(!response.ok)throw Error()
          const answer=await response.json()
          res.setHeader('Content-Type','application/json')
          res.end(JSON.stringify(JSON.parse(answer.message.content)))
        }catch{res.statusCode=502;res.end()}
      })
    }
  }
}

export default defineConfig({
  plugins: [react(),localVoice()],
  build: {
    target: 'safari14',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if(id.includes('/node_modules/@supabase/'))return 'supabase'
          if(id.includes('/node_modules/react/')||id.includes('/node_modules/react-dom/')||id.includes('/node_modules/scheduler/'))return 'react'
        },
      },
    },
  },
})
