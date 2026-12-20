begin;

-- The current owner_id remains the stable workspace key; no historical data is moved.
create schema if not exists glass_private;
revoke all on schema glass_private from public, anon, authenticated;
grant usage on schema glass_private to authenticated;

create table public.glass_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','vidriero','mucama')),
  housekeeper text,
  created_at timestamptz not null default now(),
  check ((role='mucama' and housekeeper is not null) or (role<>'mucama' and housekeeper is null)),
  check (role<>'admin' or user_id=owner_id),
  foreign key (owner_id,housekeeper) references public.glass_housekeepers(owner_id,name)
);
create index glass_members_owner_idx on public.glass_members(owner_id,role);
create index glass_members_housekeeper_idx on public.glass_members(owner_id,housekeeper);

create table public.glass_access_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null check (length(email) between 3 and 320),
  requested_role text not null check (requested_role in ('vidriero','mucama')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create index glass_access_requests_status_idx on public.glass_access_requests(status,created_at);

create table public.glass_schedules (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  unit text not null,
  kind text not null check (kind in ('Ingreso','Servicio')),
  scheduled_on date not null,
  note text not null default '' check (length(note)<=500),
  status text not null default 'scheduled' check (status in ('scheduled','completed','cancelled')),
  requested_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  completed_cleaning_id uuid,
  foreign key (owner_id,unit) references public.glass_apartments(owner_id,unit) on delete cascade,
  foreign key (owner_id,completed_cleaning_id) references public.glass_cleanings(owner_id,id) on delete set null (completed_cleaning_id),
  check (status='completed' or completed_cleaning_id is null)
);
create unique index glass_schedules_open_unique on public.glass_schedules(owner_id,unit,kind,scheduled_on) where status='scheduled';
create index glass_schedules_day_idx on public.glass_schedules(owner_id,scheduled_on,status);
create index glass_schedules_unit_idx on public.glass_schedules(owner_id,unit);
create index glass_schedules_requester_idx on public.glass_schedules(requested_by);
create unique index glass_schedules_completed_idx on public.glass_schedules(owner_id,completed_cleaning_id) where completed_cleaning_id is not null;
create index glass_assignments_housekeeper_idx on public.glass_assignments(owner_id,housekeeper);

-- Helpers are intentionally in a non-exposed schema and only look at auth.uid().
-- Definer is required for membership/assignment lookups without recursive RLS.
create function glass_private.current_workspace() returns uuid
language sql stable security definer set search_path='' as $$
  select owner_id from public.glass_members where user_id=(select auth.uid());
$$;
create function glass_private.role_for(p_owner uuid) returns text
language sql stable security definer set search_path='' as $$
  select role from public.glass_members where user_id=(select auth.uid()) and owner_id=p_owner;
$$;
create function glass_private.can_read_unit(p_owner uuid,p_unit text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.glass_members m where m.user_id=(select auth.uid()) and m.owner_id=p_owner
    and (m.role in ('admin','vidriero') or (m.role='mucama' and exists(
      select 1 from public.glass_assignments a where a.owner_id=p_owner and a.unit=p_unit and a.housekeeper=m.housekeeper))));
$$;
create function glass_private.current_is_admin() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.glass_members where user_id=(select auth.uid()) and role='admin');
$$;
create function glass_private.own_housekeeper(p_owner uuid) returns text
language sql stable security definer set search_path='' as $$
  select housekeeper from public.glass_members where user_id=(select auth.uid()) and owner_id=p_owner and role='mucama';
$$;
revoke all on all functions in schema glass_private from public,anon,authenticated;
grant execute on all functions in schema glass_private to authenticated;

alter table public.glass_members enable row level security;
alter table public.glass_access_requests enable row level security;
alter table public.glass_schedules enable row level security;
revoke all on public.glass_members,public.glass_access_requests,public.glass_schedules from public,anon,authenticated;
grant select,insert,delete on public.glass_members to authenticated;
grant select,insert on public.glass_access_requests to authenticated;
grant update(status) on public.glass_access_requests to authenticated;
grant select,insert on public.glass_schedules to authenticated;
grant update(scheduled_on,note,status,completed_cleaning_id) on public.glass_schedules to authenticated;

create policy members_read on public.glass_members for select to authenticated
using (user_id=(select auth.uid()) or glass_private.role_for(owner_id)='admin');
create policy members_approve on public.glass_members for insert to authenticated
with check (glass_private.role_for(owner_id)='admin' and role in ('vidriero','mucama') and user_id<>owner_id
  and exists(select 1 from public.glass_access_requests r where r.user_id=glass_members.user_id and r.status='pending'));
create policy members_revoke on public.glass_members for delete to authenticated
using (glass_private.role_for(owner_id)='admin' and role<>'admin');

create policy access_read on public.glass_access_requests for select to authenticated
using (user_id=(select auth.uid()) or (select glass_private.current_is_admin()));
create policy access_request on public.glass_access_requests for insert to authenticated
with check (user_id=(select auth.uid()) and email=(select auth.jwt()->>'email') and status='pending' and (select glass_private.current_workspace()) is null);
create policy access_resubmit on public.glass_access_requests for update to authenticated
using (user_id=(select auth.uid()) and status='rejected' and (select glass_private.current_workspace()) is null)
with check (user_id=(select auth.uid()) and status='pending' and (select glass_private.current_workspace()) is null);
create policy access_review on public.glass_access_requests for update to authenticated
using ((select glass_private.current_is_admin())) with check ((select glass_private.current_is_admin()) and status in ('approved','rejected'));

-- Replace the previous per-account policies while retaining owner compatibility.
do $$
declare t text;
begin
  foreach t in array array['glass_apartments','glass_housekeepers','glass_assignments','glass_cleanings','glass_catalog_state'] loop
    execute format('drop policy own_rows on public.%I', t);
    execute format('create policy staff_read on public.%I for select to authenticated using (glass_private.role_for(owner_id) in (''admin'',''vidriero''))', t);
    -- Only the actual workspace administrator can initialize the catalog.
    if t='glass_catalog_state' then
      execute format('create policy staff_insert on public.%I for insert to authenticated with check (glass_private.role_for(owner_id)=''admin'')', t);
    else
      if t='glass_apartments' then
        execute format('create policy staff_insert on public.%I for insert to authenticated with check (glass_private.role_for(owner_id)=''admin'')', t);
      else
        execute format('create policy staff_insert on public.%I for insert to authenticated with check (glass_private.role_for(owner_id) in (''admin'',''vidriero''))', t);
      end if;
      execute format('create policy staff_update on public.%I for update to authenticated using (glass_private.role_for(owner_id) in (''admin'',''vidriero'')) with check (glass_private.role_for(owner_id) in (''admin'',''vidriero''))', t);
      execute format('create policy staff_delete on public.%I for delete to authenticated using (glass_private.role_for(owner_id) in (''admin'',''vidriero''))', t);
    end if;
  end loop;
end $$;
create policy maid_read on public.glass_apartments for select to authenticated using (glass_private.can_read_unit(owner_id,unit));
create policy maid_read on public.glass_cleanings for select to authenticated using (glass_private.can_read_unit(owner_id,unit));
create policy maid_read on public.glass_assignments for select to authenticated using (glass_private.can_read_unit(owner_id,unit));
create policy maid_read on public.glass_housekeepers for select to authenticated using (name=glass_private.own_housekeeper(owner_id));

create policy schedules_read on public.glass_schedules for select to authenticated
using (glass_private.can_read_unit(owner_id,unit));
create policy schedules_request on public.glass_schedules for insert to authenticated
with check (glass_private.can_read_unit(owner_id,unit) and requested_by=(select auth.uid()) and status='scheduled'
  and completed_cleaning_id is null and scheduled_on >= (now() at time zone 'America/Montevideo')::date);
create policy schedules_staff_update on public.glass_schedules for update to authenticated
using (glass_private.role_for(owner_id) in ('admin','vidriero') and status='scheduled')
with check (glass_private.role_for(owner_id) in ('admin','vidriero')
  and (status in ('scheduled','cancelled') or (status='completed' and completed_cleaning_id is not null)));
create policy schedules_maid_update on public.glass_schedules for update to authenticated
using (glass_private.role_for(owner_id)='mucama' and glass_private.can_read_unit(owner_id,unit) and requested_by=(select auth.uid()) and status='scheduled')
with check (glass_private.role_for(owner_id)='mucama' and glass_private.can_read_unit(owner_id,unit) and requested_by=(select auth.uid())
  and completed_cleaning_id is null and status in ('scheduled','cancelled')
  and (status='cancelled' or scheduled_on >= (now() at time zone 'America/Montevideo')::date));

-- Only expose controlled mutation columns to clients; do not allow staff to
-- transfer/delete catalog units or change primary keys or membership identities.
revoke update,delete on public.glass_apartments from authenticated;
grant update(occupancy,deferred_until,deferred_for_id) on public.glass_apartments to authenticated;
revoke update,delete on public.glass_housekeepers from authenticated;
revoke update on public.glass_assignments from authenticated;
revoke update on public.glass_cleanings from authenticated;
grant update(kind,cleaned_on,note) on public.glass_cleanings to authenticated;

-- Approval is an atomic operation; role selection by the requester is only a proposal.
create function public.glass_review_access(p_user uuid,p_approve boolean,p_role text default null,p_housekeeper text default null)
returns void language plpgsql security invoker set search_path='' as $$
declare w uuid:=glass_private.current_workspace(); r public.glass_access_requests%rowtype;
begin
  if glass_private.role_for(w) is distinct from 'admin' then raise exception 'Solo el administrador puede aprobar'; end if;
  select * into r from public.glass_access_requests where user_id=p_user and status='pending' for update;
  if not found then raise exception 'Solicitud pendiente no encontrada'; end if;
  if p_approve then
    if p_role is null or p_role not in ('vidriero','mucama') then raise exception 'Rol inválido'; end if;
    if p_role='mucama' and not exists(select 1 from public.glass_housekeepers where owner_id=w and name=p_housekeeper) then raise exception 'Elegí una mucama del catálogo'; end if;
    insert into public.glass_members(user_id,owner_id,role,housekeeper) values (p_user,w,p_role,case when p_role='mucama' then p_housekeeper else null end);
  end if;
  update public.glass_access_requests set status=case when p_approve then 'approved' else 'rejected' end where user_id=p_user;
end $$;

create function public.glass_revoke_access(p_user uuid) returns void language plpgsql security invoker set search_path='' as $$
declare w uuid:=glass_private.current_workspace();
begin
  if glass_private.role_for(w) is distinct from 'admin' then raise exception 'Solo el administrador puede revocar'; end if;
  delete from public.glass_members where user_id=p_user and owner_id=w and role<>'admin';
  if not found then raise exception 'Miembro no encontrado'; end if;
  update public.glass_access_requests set status='rejected' where user_id=p_user;
end $$;

-- Use the membership's workspace instead of the current user's UUID.
create or replace function public.glass_set_housekeepers(p_unit text,p_names text[]) returns void
language plpgsql security invoker set search_path='' as $$
declare person text; w uuid:=glass_private.current_workspace();
begin
  if coalesce(glass_private.role_for(w),'') not in ('admin','vidriero') then raise exception 'Acceso denegado'; end if;
  perform 1 from public.glass_apartments where owner_id=w and unit=p_unit for update;
  if not found then raise exception 'Apartamento no encontrado'; end if;
  if cardinality(p_names)>20 then raise exception 'Demasiados responsables'; end if;
  delete from public.glass_assignments where owner_id=w and unit=p_unit;
  foreach person in array coalesce(p_names,array[]::text[]) loop
    person:=trim(person);
    if length(person)>0 then
      insert into public.glass_housekeepers(owner_id,name) values (w,person) on conflict do nothing;
      insert into public.glass_assignments(owner_id,unit,housekeeper) values (w,p_unit,person) on conflict do nothing;
    end if;
  end loop;
end $$;

create or replace function public.glass_postpone(p_unit text) returns date
language plpgsql security invoker set search_path='' as $$
declare w uuid:=glass_private.current_workspace(); apt public.glass_apartments%rowtype; last_clean public.glass_cleanings%rowtype; current_due date; next_due date;
begin
  if coalesce(glass_private.role_for(w),'') not in ('admin','vidriero') then raise exception 'Acceso denegado'; end if;
  select * into apt from public.glass_apartments where owner_id=w and unit=p_unit for update;
  if not found or apt.occupancy<>'occupied' then raise exception 'El apartamento debe estar ocupado'; end if;
  select * into last_clean from public.glass_cleanings where owner_id=w and unit=p_unit order by cleaned_on desc,created_at desc,id desc limit 1;
  if not found then raise exception 'No hay una limpieza previa'; end if;
  current_due:=last_clean.cleaned_on+7;
  if apt.deferred_for_id=last_clean.id then current_due:=greatest(current_due,apt.deferred_until); end if;
  next_due:=greatest(current_due,(now() at time zone 'America/Montevideo')::date)+3;
  update public.glass_apartments set deferred_until=next_due,deferred_for_id=last_clean.id where owner_id=w and unit=p_unit;
  return next_due;
end $$;

create function public.glass_verify_schedule_completion() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.status='completed' and (old.status is distinct from new.status or new.completed_cleaning_id is not null) then
    if not exists(select 1 from public.glass_cleanings c where c.owner_id=new.owner_id and c.id=new.completed_cleaning_id and c.unit=new.unit and c.kind=new.kind) then
      raise exception 'La limpieza debe corresponder al servicio programado';
    end if;
  end if;
  return new;
end $$;
create trigger glass_schedule_completion_guard before update on public.glass_schedules
for each row execute function public.glass_verify_schedule_completion();
revoke all on function public.glass_verify_schedule_completion() from public,anon;
grant execute on function public.glass_verify_schedule_completion() to authenticated;

-- Row lock + transaction ensures one cleaning per completed appointment, even
-- when two vidrieros click at the same time. The real cleaning date starts its cycle.
create function public.glass_complete_schedule(p_id uuid,p_cleaned_on date) returns uuid
language plpgsql security invoker set search_path='' as $$
declare w uuid:=glass_private.current_workspace(); s public.glass_schedules%rowtype; cleaning_id uuid;
begin
  if coalesce(glass_private.role_for(w),'') not in ('admin','vidriero') then raise exception 'Solo el vidriero puede completar'; end if;
  if p_cleaned_on is null or p_cleaned_on>(now() at time zone 'America/Montevideo')::date then raise exception 'Fecha de limpieza inválida'; end if;
  select * into s from public.glass_schedules where id=p_id and owner_id=w and status='scheduled' for update;
  if not found then raise exception 'La limpieza ya no está pendiente'; end if;
  insert into public.glass_cleanings(owner_id,unit,kind,cleaned_on,note) values (w,s.unit,s.kind,p_cleaned_on,s.note) returning id into cleaning_id;
  update public.glass_schedules set status='completed',completed_cleaning_id=cleaning_id where id=p_id;
  return cleaning_id;
end $$;

revoke all on function public.glass_review_access(uuid,boolean,text,text),public.glass_revoke_access(uuid),public.glass_complete_schedule(uuid,date) from public,anon;
grant execute on function public.glass_review_access(uuid,boolean,text,text),public.glass_revoke_access(uuid),public.glass_complete_schedule(uuid,date) to authenticated;

-- The single account already provisioned for the original private MVP becomes
-- the owner of this tower. If a fresh/multi-user DB has no unambiguous owner,
-- provision the intended administrator explicitly in the SQL Editor instead.
insert into public.glass_members(user_id,owner_id,role)
select id,id,'admin' from auth.users where (select count(*) from auth.users)=1
  and email_confirmed_at is not null;

commit;
