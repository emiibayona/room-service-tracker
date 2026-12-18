-- Independent namespace (glass_*) to avoid interfering with existing projects.
-- One private building dataset per authenticated account.
begin;

create table public.glass_apartments (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  unit text not null check (unit ~ '^[1-9][0-9]{2,3}$'),
  occupancy text not null default 'unknown' check (occupancy in ('unknown','occupied','free')),
  deferred_until date,
  deferred_for_id uuid,
  primary key (owner_id, unit),
  check ((deferred_until is null) = (deferred_for_id is null))
);

create table public.glass_housekeepers (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  primary key (owner_id, name)
);

create table public.glass_assignments (
  owner_id uuid not null default auth.uid(),
  unit text not null,
  housekeeper text not null,
  primary key (owner_id, unit, housekeeper),
  foreign key (owner_id, unit) references public.glass_apartments(owner_id, unit) on delete cascade,
  foreign key (owner_id, housekeeper) references public.glass_housekeepers(owner_id, name) on delete cascade
);

create table public.glass_cleanings (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  unit text not null,
  kind text not null check (kind in ('Ingreso','Servicio')),
  cleaned_on date not null check (cleaned_on <= (now() at time zone 'America/Montevideo')::date),
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now(),
  source_id text,
  primary key (owner_id, id),
  unique (owner_id, source_id),
  foreign key (owner_id, unit) references public.glass_apartments(owner_id, unit) on delete cascade
);
create index glass_cleanings_recent_idx on public.glass_cleanings(owner_id, unit, cleaned_on desc, created_at desc, id desc);

create table public.glass_catalog_state (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  initialized_at timestamptz not null default now()
);

-- Fail closed for anonymous access; every relation is scoped to auth.uid().
do $$
declare t text;
begin
  foreach t in array array['glass_apartments','glass_housekeepers','glass_assignments','glass_cleanings','glass_catalog_state'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('create policy own_rows on public.%I for all to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id)', t);
  end loop;
end $$;

-- Idempotent, atomic catalog initialization. No account can seed another account.
create function public.glass_initialize_catalog(p_catalog jsonb)
returns void language plpgsql security invoker set search_path = ''
as $$
declare item jsonb; person text; new_unit text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if jsonb_typeof(p_catalog) <> 'array' or jsonb_array_length(p_catalog) > 200 then
    raise exception 'Invalid catalog';
  end if;
  insert into public.glass_catalog_state(owner_id) values (auth.uid()) on conflict do nothing;
  if not found then return; end if;
  for item in select value from jsonb_array_elements(p_catalog) loop
    new_unit := item->>'unit';
    insert into public.glass_apartments(owner_id, unit) values (auth.uid(), new_unit)
      on conflict do nothing;
    -- Respect existing apartment assignments.
    if found then
      for person in select value from jsonb_array_elements_text(item->'housekeepers') loop
        insert into public.glass_housekeepers(owner_id, name) values (auth.uid(), person) on conflict do nothing;
        insert into public.glass_assignments(owner_id, unit, housekeeper) values (auth.uid(), new_unit, person) on conflict do nothing;
      end loop;
    end if;
  end loop;
end;
$$;

-- Replace assignments atomically; shared responsibility is stored as separate rows.
create function public.glass_set_housekeepers(p_unit text, p_names text[])
returns void language plpgsql security invoker set search_path = ''
as $$
declare person text;
begin
  perform 1 from public.glass_apartments where owner_id = auth.uid() and unit = p_unit for update;
  if not found then raise exception 'Apartamento no encontrado'; end if;
  if cardinality(p_names) > 20 then raise exception 'Demasiados responsables'; end if;
  delete from public.glass_assignments where owner_id = auth.uid() and unit = p_unit;
  foreach person in array coalesce(p_names, array[]::text[]) loop
    person := trim(person);
    if length(person) > 0 then
      insert into public.glass_housekeepers(owner_id, name) values (auth.uid(), person) on conflict do nothing;
      insert into public.glass_assignments(owner_id, unit, housekeeper) values (auth.uid(), p_unit, person) on conflict do nothing;
    end if;
  end loop;
end;
$$;

-- Serialize occupancy and postponements with a row lock.
-- The override is linked to the latest cleaning so that a new cleaning starts a new cycle.
create function public.glass_postpone(p_unit text)
returns date language plpgsql security invoker set search_path = ''
as $$
declare apt public.glass_apartments%rowtype; last_clean public.glass_cleanings%rowtype; current_due date; next_due date;
begin
  select * into apt from public.glass_apartments where owner_id = auth.uid() and unit = p_unit for update;
  if not found or apt.occupancy <> 'occupied' then raise exception 'El apartamento debe estar ocupado'; end if;
  select * into last_clean from public.glass_cleanings where owner_id = auth.uid() and unit = p_unit
    order by cleaned_on desc, created_at desc, id desc limit 1;
  if not found then raise exception 'No hay una limpieza previa'; end if;
  current_due := last_clean.cleaned_on + 7;
  if apt.deferred_for_id = last_clean.id then current_due := greatest(current_due, apt.deferred_until); end if;
  next_due := greatest(current_due, (now() at time zone 'America/Montevideo')::date) + 3;
  update public.glass_apartments set deferred_until = next_due, deferred_for_id = last_clean.id
    where owner_id = auth.uid() and unit = p_unit;
  return next_due;
end;
$$;

-- Removing/changing the latest cleanup invalidates any previous postponement.
create function public.glass_reset_deferral()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare affected_owner uuid; affected_unit text; newest uuid;
begin
  if tg_op = 'DELETE' then affected_owner := old.owner_id; affected_unit := old.unit;
  else affected_owner := new.owner_id; affected_unit := new.unit; end if;
  select id into newest from public.glass_cleanings where owner_id = affected_owner and unit = affected_unit
    order by cleaned_on desc, created_at desc, id desc limit 1;
  update public.glass_apartments set deferred_until = null, deferred_for_id = null
    where owner_id = affected_owner and unit = affected_unit and deferred_for_id is not null
      and deferred_for_id is distinct from newest;
  -- Editing the date of the same latest record must also invalidate the override.
  if tg_op = 'UPDATE' then
    if old.cleaned_on is distinct from new.cleaned_on then
      update public.glass_apartments set deferred_until = null, deferred_for_id = null
        where owner_id = affected_owner and unit = affected_unit and deferred_for_id = new.id;
    end if;
  end if;
  return null;
end;
$$;
create trigger glass_cleanings_deferral after insert or update or delete on public.glass_cleanings
  for each row execute function public.glass_reset_deferral();

revoke all on function public.glass_initialize_catalog(jsonb) from public, anon;
revoke all on function public.glass_set_housekeepers(text, text[]) from public, anon;
revoke all on function public.glass_postpone(text) from public, anon;
revoke all on function public.glass_reset_deferral() from public, anon;
grant execute on function public.glass_initialize_catalog(jsonb) to authenticated;
grant execute on function public.glass_set_housekeepers(text, text[]) to authenticated;
grant execute on function public.glass_postpone(text) to authenticated;
commit;
