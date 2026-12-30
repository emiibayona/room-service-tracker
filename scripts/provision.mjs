// Run only from a trusted terminal with a private environment file.
import { env } from 'node:process'
import { createClient } from '@supabase/supabase-js'
const required = ['SUPABASE_URL','SUPABASE_SECRET_KEY','WORKER_EMAIL','ADMIN_EMAIL','MAID_EMAIL','ADMIN_PASSWORD','MAID_PASSWORD','MAID_NAME']
for (const key of required) if (!env[key]) throw Error('Falta '+key)
const options={auth:{autoRefreshToken:false,persistSession:false}}
const api=createClient(env.SUPABASE_URL,env.SUPABASE_SECRET_KEY,options)
const {data,error}=await api.auth.admin.listUsers({perPage:1000})
if(error)throw error
const worker=data.users.find(u=>u.email===env.WORKER_EMAIL)
if(!worker)throw Error('No se encontró al titular del edificio')
const {error:check}=await api.from('glass_members').select('user_id').eq('user_id',worker.id).eq('owner_id',worker.id).single()
if(check)throw check
async function account(email,password){
  const previous=data.users.find(u=>u.email===email)
  if(!previous){
    const {error}=await api.auth.admin.createUser({email,password,email_confirm:true})
    if(error)throw error
  }
  const client=createClient(env.SUPABASE_URL,env.SUPABASE_PUBLISHABLE_KEY,options)
  const {data:session,error}=await client.auth.signInWithPassword({email,password})
  if(error)throw error
  if(previous&&previous.id!==session.user.id)throw Error('Identidad incorrecta')
  await client.auth.signOut({scope:'local'})
  return session.user.id
}
if(!env.SUPABASE_PUBLISHABLE_KEY)throw Error('Falta SUPABASE_PUBLISHABLE_KEY')
const admin=await account(env.ADMIN_EMAIL,env.ADMIN_PASSWORD)
const maid=await account(env.MAID_EMAIL,env.MAID_PASSWORD)
const {error:failure}=await api.rpc('glass_provision_team',{w:worker.id,a:admin,m:maid,n:env.MAID_NAME})
if(failure)throw failure
