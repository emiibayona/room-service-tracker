-- Keep the existing owner_id as the permanent building key.
alter table public.glass_members drop constraint glass_members_check1;
alter table public.glass_apartments add column declined_on date;
alter table public.glass_schedules drop constraint glass_schedules_status_check,
 add column work_on date, add column weekly boolean not null default false,
 add constraint weekly_service check (not weekly or kind='Servicio'),
 add constraint valid_state check(status in ('scheduled','completed','cancelled','requested','declined','refused'));
create unique index glass_one_request on public.glass_schedules(owner_id,unit) where status='requested';
create unique index glass_one_weekly on public.glass_schedules(owner_id,unit) where weekly and status='scheduled';
grant update(work_on,weekly) on public.glass_schedules to authenticated;
grant update(declined_on) on public.glass_apartments to authenticated;
create policy building_overview on public.glass_apartments for select to authenticated
 using (glass_private.role_for(owner_id)='mucama');
create policy own_requests on public.glass_schedules for select to authenticated
 using (glass_private.role_for(owner_id)='mucama' and requested_by=auth.uid());
drop policy schedules_maid_update on public.glass_schedules;
alter policy schedules_request on public.glass_schedules with check (
 requested_by=auth.uid() and completed_cleaning_id is null and scheduled_on >= (now() at time zone 'America/Montevideo')::date
 and ((glass_private.role_for(owner_id)='vidriero' and status='scheduled')
 or (glass_private.role_for(owner_id)='mucama' and status='requested' and kind='Servicio' and not weekly and work_on is null)));
alter policy schedules_staff_update on public.glass_schedules
 using (glass_private.role_for(owner_id)='vidriero' and status in ('scheduled','requested'))
 with check (glass_private.role_for(owner_id)='vidriero' and
 (status in ('scheduled','cancelled','declined','refused') or (status='completed' and completed_cleaning_id is not null)));
alter policy admin_contacts on public.glass_contacts using (glass_private.role_for(owner_id)='vidriero') with check (glass_private.role_for(owner_id)='vidriero');
-- Keep administrators read-only for operational records.
do $$ declare t text; begin
 foreach t in array array['glass_apartments','glass_cleanings','glass_assignments','glass_housekeepers'] loop
 execute format('alter policy staff_update on public.%I using (glass_private.role_for(owner_id)=''vidriero'') with check (glass_private.role_for(owner_id)=''vidriero'')',t);
 execute format('alter policy staff_delete on public.%I using (glass_private.role_for(owner_id)=''vidriero'')',t);
 if t <> 'glass_apartments' then
 execute format('alter policy staff_insert on public.%I with check (glass_private.role_for(owner_id)=''vidriero'')',t);
 end if;
 end loop;
end $$;

create function public.glass_refuse(p_unit text,p_id uuid) returns void language plpgsql security invoker set search_path='' as $$
declare w uuid:=glass_private.current_workspace();
begin
 if glass_private.role_for(w) is distinct from 'vidriero' then raise exception 'Acceso denegado'; end if;
 update public.glass_apartments set declined_on=(now() at time zone 'America/Montevideo')::date,
 deferred_until=null,deferred_for_id=null where owner_id=w and unit=p_unit and occupancy='occupied';
 if not found then raise exception 'Se requiere un apartamento ocupado'; end if;
 if p_id is not null then
 update public.glass_schedules set status='refused' where owner_id=w and unit=p_unit and id=p_id and kind='Servicio' and status='scheduled';
 if not found then raise exception 'Servicio no disponible'; end if;
 end if;
end $$;
revoke all on function public.glass_refuse(text,uuid) from public,anon;
grant execute on function public.glass_refuse(text,uuid) to authenticated;

create function glass_private.repeat_service() returns trigger language plpgsql security invoker set search_path='' as $$
declare d date:=(now() at time zone 'America/Montevideo')::date;
begin
 if old.weekly and old.status='scheduled' and new.status in ('completed','refused') then
 insert into public.glass_schedules(owner_id,unit,kind,scheduled_on,scheduled_time,weekly,note)
 values(new.owner_id,new.unit,'Servicio',case when new.status='refused' then d+7
 else new.scheduled_on+7*greatest(1,((d-new.scheduled_on)/7)+1) end,new.scheduled_time,true,new.note)
 on conflict(owner_id,unit,kind,scheduled_on) where status='scheduled' do update set weekly=true;
 end if;
 return new;
end $$;
create trigger repeat_service after update of status on public.glass_schedules for each row execute function glass_private.repeat_service();

create table public.glass_events(
 id bigint generated always as identity primary key, owner_id uuid not null, actor uuid,
 happened_at timestamptz default now(), entity text, operation text, unit text, detail text);
alter table public.glass_events enable row level security;
revoke all on public.glass_events from public,anon,authenticated;
grant select on public.glass_events to authenticated;
create policy admin_log on public.glass_events for select to authenticated using(glass_private.role_for(owner_id)='admin');
-- Only triggers can append the audit log. Clients cannot edit or forge entries.
create function glass_private.record_event() returns trigger language plpgsql security definer set search_path='' as $$
declare r jsonb:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
 insert into public.glass_events(owner_id,actor,entity,operation,unit,detail)
 values((r->>'owner_id')::uuid,auth.uid(),tg_table_name,tg_op,r->>'unit',
 concat_ws(' · ',r->>'kind',r->>'status',r->>'role',r->>'occupancy',r->>'work_on',r->>'scheduled_on',r->>'cleaned_on',r->>'declined_on'));
 return null;
end $$;
revoke all on function glass_private.record_event() from public,anon,authenticated;
do $$ declare t text; begin
 foreach t in array array['glass_members','glass_schedules','glass_cleanings','glass_apartments','glass_assignments'] loop
 execute format('create trigger log_activity after insert or update or delete on public.%I for each row execute function glass_private.record_event()',t);
 end loop;
end $$;

-- Not granted to browser roles. Run after verifying both new Auth logins.
create function public.glass_provision_team(w uuid,a uuid,m uuid,n text)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if w=a or a=m or w=m or not exists(select 1 from public.glass_members where owner_id=w and user_id=w and role in ('admin','vidriero')) then
   raise exception 'Edificio o cuentas inválidas';
 end if;
 if exists(select 1 from public.glass_members where user_id in (a,m) and owner_id<>w) then raise exception 'Cuenta de otro edificio'; end if;
 insert into public.glass_members(user_id,owner_id,role,housekeeper)
 values(a,w,'admin',null),(m,w,'mucama',n)
 on conflict(user_id) do update set role=excluded.role,housekeeper=excluded.housekeeper;
 update public.glass_members set role='vidriero' where user_id=w and owner_id=w;
end $$;
revoke all on function public.glass_provision_team(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.glass_provision_team(uuid,uuid,uuid,text) to service_role;
grant select,insert,update on public.glass_members to service_role;
