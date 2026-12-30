import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { catalog } from '../src/data/catalog.ts'
const base=fileURLToPath(new URL('..',import.meta.url))
const admin='00000000-0000-4000-8000-000000000001'
const maid='00000000-0000-4000-8000-000000000002'
const worker='00000000-0000-4000-8000-000000000003'
const stranger='00000000-0000-4000-8000-000000000004'

test('equipo compartido: aprobación, aislamiento RLS, agenda y finalización atómica',async()=>{
  const db=new PGlite()
  const one=async(sql,params=[]) => (await db.query(sql,params)).rows[0]
  const count=async(table,where='')=>Number((await one('select count(*) from public.'+table+' '+where)).count)
  async function as(id,email){await db.exec(`reset role; set role authenticated; set request.jwt.claim.sub='${id}'; set request.jwt.claim.email='${email}'`)}
  try{
    await db.exec(`create schema auth;
      create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
      create role authenticated; create role anon; create role service_role bypassrls;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email',current_setting('request.jwt.claim.email',true))$$;
      grant usage on schema auth to authenticated,anon;
      insert into auth.users values ('${admin}',now());`)
    await db.exec(readFileSync(base+'/supabase/migrations/202612180001_glass_cleaning.sql','utf8'))
    await db.exec(readFileSync(base+'/supabase/migrations/20261220003058_shared_team_and_workday.sql','utf8'))
    await db.exec(readFileSync(base+'/supabase/migrations/20261220123809_event_times_and_contacts.sql','utf8'))
    await db.exec(`insert into auth.users values ('${maid}',now()),('${worker}',now()),('${stranger}',now())`)
    await as(admin,'admin@example.test')
    assert.equal((await one('select role from public.glass_members')).role,'admin')
    await db.query('select public.glass_initialize_catalog($1::jsonb)',[JSON.stringify(catalog)])
    assert.equal(await count('glass_apartments'),92)
    await db.query("insert into public.glass_contacts values ($1,'Julia','59899000000')",[admin])
    await as(maid,'maid@example.test')
    assert.equal(await count('glass_contacts'),0)
    assert.equal(await count('glass_apartments'),0)
    await assert.rejects(db.query('select public.glass_initialize_catalog($1::jsonb)',[JSON.stringify(catalog)]))
    await assert.rejects(db.query("insert into public.glass_access_requests(user_id,email,requested_role) values ($1,'fake@example.test','admin')",[maid]))
    await db.query("insert into public.glass_access_requests(user_id,email,requested_role) values ($1,'maid@example.test','mucama')",[maid])
    await assert.rejects(db.query("insert into public.glass_members(user_id,owner_id,role) values ($1,$2,'vidriero')",[maid,admin]))
    await as(worker,'worker@example.test')
    await db.query("insert into public.glass_access_requests(user_id,email,requested_role) values ($1,'worker@example.test','vidriero')",[worker])
    await as(admin,'admin@example.test')
    assert.equal(await count('glass_access_requests'),2)
    await db.query("select public.glass_review_access($1,true,'mucama','Julia')",[maid])
    await db.query("select public.glass_review_access($1,true,'vidriero',null)",[worker])
    await as(maid,'maid@example.test')
    assert.equal(await count('glass_apartments'),catalog.filter(a=>a.housekeepers.includes('Julia')).length)
    assert.equal(await count('glass_apartments',"where unit='803'"),1)
    assert.equal(await count('glass_apartments',"where unit='101'"),0)
    const today=(await one("select ((now() at time zone 'America/Montevideo')::date)::text as day")).day
    // Assigned apartment is visible and schedulable. Unassigned unit is denied.
    const s=await one("insert into public.glass_schedules(owner_id,unit,kind,scheduled_on,note) values ($1,'803','Servicio',$2,'Ventanas') returning id",[admin,today])
    await assert.rejects(db.query("insert into public.glass_schedules(owner_id,unit,kind,scheduled_on) values ($1,'101','Servicio',$2)",[admin,today]))
    await assert.rejects(db.query("insert into public.glass_schedules(owner_id,unit,kind,scheduled_on) values ($1,'803','Servicio',$2)",[admin,today]))
    await assert.rejects(db.query("insert into public.glass_cleanings(owner_id,unit,kind,cleaned_on) values ($1,'803','Servicio',$2)",[admin,today]))
    await assert.rejects(db.query("select public.glass_complete_schedule($1,$2)",[s.id,today]))
    assert.equal((await db.query("update public.glass_apartments set occupancy='occupied' where unit='803' returning unit")).rows.length,0)
    await as(worker,'worker@example.test')
    assert.equal(await count('glass_apartments'),92)
    assert.equal(await count('glass_schedules'),1)
    await db.query("update public.glass_apartments set occupancy='occupied' where unit='803'")
    assert.equal(await count('glass_contacts'),1)
    await db.query("update public.glass_schedules set scheduled_time='08:00' where id=$1",[s.id])
    const completion=await one("select public.glass_complete_timed($1,$2,'09:15') as id",[s.id,today])
    assert.equal((await one('select cleaned_time::text as t from public.glass_cleanings')).t,'09:15:00')
    assert.ok(completion.id)
    assert.equal(await count('glass_cleanings'),1)
    assert.equal((await one('select status from public.glass_schedules where id=$1',[s.id])).status,'completed')
    await assert.rejects(db.query("select public.glass_complete_schedule($1,$2)",[s.id,today]))
    assert.equal(await count('glass_cleanings'),1)
    await db.query("select public.glass_postpone('803')")
    assert.ok((await one("select deferred_until from public.glass_apartments where unit='803'")).deferred_until)
    await db.exec('reset role')
    await db.exec(readFileSync(base+'/supabase/migrations/20261230013712_work_orders.sql','utf8'))
    await as(maid,'maid@example.test')
    assert.equal(await count('glass_apartments'),92)
    const req=await one("insert into glass_schedules(owner_id,unit,kind,scheduled_on,status) values ($1,'101','Servicio',$2,'requested') returning id",[admin,today])
    assert.equal((await db.query("update glass_schedules set status='scheduled' where id=$1 returning id",[req.id])).rows.length,0)
    await as(worker,'worker@example.test')
    await db.query("update glass_schedules set status='scheduled', weekly=true where id=$1",[req.id])
    await db.query("select public.glass_complete_timed($1,$2,'09:15')",[req.id,today])
    assert.equal(await count('glass_schedules',"where weekly and status='scheduled' and scheduled_on=(now() at time zone 'America/Montevideo')::date+7"),1)
    await db.query("select public.glass_refuse('803',null)")
    assert.equal(await count('glass_apartments',"where declined_on is not null"),1)
    assert.equal(await count('glass_events'),0)
    await as(admin,'admin@example.test')
    assert.ok(await count('glass_events')>0)
    await as(stranger,'stranger@example.test')
    assert.equal(await count('glass_schedules'),0)
    assert.equal(await count('glass_cleanings'),0)
    await as(admin,'admin@example.test')
    await db.query('select public.glass_revoke_access($1)',[maid])
    await as(maid,'maid@example.test')
    assert.equal(await count('glass_apartments'),0)
    assert.equal(await count('glass_schedules'),0)
    await db.exec('reset role; set role anon')
    await assert.rejects(db.query('select * from public.glass_schedules'))
  } finally { await db.close() }
})
