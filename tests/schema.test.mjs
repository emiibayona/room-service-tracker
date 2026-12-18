import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

test('schema PostgreSQL: catálogo, aplazamientos, políticas RLS y asignaciones', async () => {
const db = new PGlite()
const basedir=fileURLToPath(new URL('..', import.meta.url))
try {
await db.exec(`create schema auth;
create table auth.users(id uuid primary key);
create role authenticated;
create role anon;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
grant usage on schema auth to authenticated, anon;
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');`)
await db.exec(readFileSync(basedir+'/supabase/migrations/202612180001_glass_cleaning.sql','utf8'))
const catalog=JSON.parse(readFileSync(basedir+'/src/data/catalog.ts','utf8').match(/export const catalog = (\[[\s\S]*?\]) as const/)[1])
const first='00000000-0000-4000-8000-000000000001'
const second='00000000-0000-4000-8000-000000000002'
await db.exec(`set role authenticated; set request.jwt.claim.sub='${first}';`)
await db.query('select public.glass_initialize_catalog($1::jsonb)',[JSON.stringify(catalog)])
const one=async(sql,params=[]) => (await db.query(sql,params)).rows[0]
assert.equal(Number((await one('select count(*) from public.glass_apartments')).count),92)
assert.equal(Number((await one('select count(*) from public.glass_assignments')).count),94)
assert.equal(Number((await one('select count(*) from public.glass_housekeepers')).count),7)
await db.query('select public.glass_initialize_catalog($1::jsonb)',[JSON.stringify(catalog)])
assert.equal(Number((await one('select count(*) from public.glass_apartments')).count),92)
await db.exec("update public.glass_apartments set occupancy='occupied' where unit='105'")
await db.exec("insert into public.glass_cleanings(unit,kind,cleaned_on) values ('105','Ingreso',current_date - 10)")
const due=(await one('select public.glass_postpone($1)::text as due',['105'])).due
assert.equal(due,(await one("select ((now() at time zone 'America/Montevideo')::date + 3)::text as due")).due)
await db.exec("insert into public.glass_cleanings(unit,kind,cleaned_on) values ('105','Servicio',current_date - 2)")
assert.equal((await one("select deferred_until from public.glass_apartments where unit='105'")).deferred_until,null)
await db.query('select public.glass_set_housekeepers($1,$2::text[])',['105',['Julia','Fabiana','Test']])
assert.equal(Number((await one("select count(*) from public.glass_assignments where unit='105'")).count),3)
await db.exec("update public.glass_apartments set occupancy='free' where unit='105'")
await assert.rejects(db.query("select public.glass_postpone('105')"))
await db.exec(`set request.jwt.claim.sub='${second}'`)
assert.equal(Number((await one('select count(*) from public.glass_apartments')).count),0)
assert.equal(Number((await one('select count(*) from public.glass_cleanings')).count),0)
await assert.rejects(db.query("insert into public.glass_apartments(owner_id,unit) values ($1,'303')",[first]))
await db.query('select public.glass_initialize_catalog($1::jsonb)',[JSON.stringify(catalog)])
assert.equal(Number((await one('select count(*) from public.glass_apartments')).count),92)
assert.equal(Number((await one('select count(*) from public.glass_cleanings')).count),0)
await db.exec('reset role; set role anon')
await assert.rejects(db.query("select * from public.glass_apartments"))
} finally { await db.close() }
})
