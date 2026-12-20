alter table public.glass_cleanings add column cleaned_time time(0);
alter table public.glass_schedules add column scheduled_time time(0);
grant update(cleaned_time) on public.glass_cleanings to authenticated;
grant update(scheduled_time) on public.glass_schedules to authenticated;

-- Keep the previous RPC usable during deployment.
create function public.glass_complete_timed(p_id uuid,p_cleaned_on date,p_time time)
returns uuid language plpgsql security invoker set search_path='' as $$
declare cid uuid;
begin
  cid := public.glass_complete_schedule(p_id,p_cleaned_on);
  update public.glass_cleanings set cleaned_time=p_time where id=cid;
  if not found then raise exception 'No se pudo guardar la hora'; end if;
  return cid;
end $$;
revoke all on function public.glass_complete_timed(uuid,date,time) from public,anon;
grant execute on function public.glass_complete_timed(uuid,date,time) to authenticated;

create table public.glass_contacts (
  owner_id uuid not null, name text not null,
  phone text not null check (phone ~ '^[1-9][0-9]{7,14}$'),
  primary key(owner_id,name),
  foreign key(owner_id,name) references public.glass_housekeepers(owner_id,name) on delete cascade
);
alter table public.glass_contacts enable row level security;
revoke all on public.glass_contacts from public,anon,authenticated;
grant select,insert,delete,update on public.glass_contacts to authenticated;
create policy staff_contacts on public.glass_contacts for select to authenticated
using (glass_private.role_for(owner_id) in ('admin','vidriero'));
create policy admin_contacts on public.glass_contacts for all to authenticated
using (glass_private.role_for(owner_id)='admin') with check (glass_private.role_for(owner_id)='admin');
