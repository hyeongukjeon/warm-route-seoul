-- Shelters, their opening periods and public holidays: public reference data that
-- anyone may read and nobody may change through the Data API.

create table public.shelters (
  id          integer primary key,          -- 순번 in the city file
  name        text not null,
  kind        text not null,
  gu          text not null,
  address     text not null,
  lat         double precision not null,
  lon         double precision not null,
  use         text not null check (use in ('ok', 'check', 'restricted')),
  closed_nth  smallint[] not null default '{}',  -- weekday * 10 + n: 12 = second Monday
  remark      text,
  fix_source  text,                         -- official notice that overrides the file
  received_at timestamptz not null
);

create table public.shelter_hours (
  id            bigint generated always as identity primary key,
  shelter_id    integer not null references public.shelters (id) on delete cascade,
  days          smallint[] not null default '{}',   -- 1 = Monday … 7 = Sunday
  open_min      smallint not null check (open_min between 0 and 1439),
  close_min     smallint not null check (close_min > open_min and close_min <= 2880),
  advisory_only boolean not null default false,     -- only while a cold-wave advisory is in force
  holiday_only  boolean not null default false      -- applies on public holidays, and only then
);
create index shelter_hours_shelter_idx on public.shelter_hours (shelter_id);

create table public.holidays (
  day  date primary key,
  name text not null
);

alter table public.shelters      enable row level security;
alter table public.shelter_hours enable row level security;
alter table public.holidays      enable row level security;
create policy "anyone reads shelters" on public.shelters      for select to anon, authenticated using (true);
create policy "anyone reads hours"    on public.shelter_hours for select to anon, authenticated using (true);
create policy "anyone reads holidays" on public.holidays      for select to anon, authenticated using (true);
grant select on public.shelters, public.shelter_hours, public.holidays to anon, authenticated;

-- The one rule for "is it open?". p_at is Seoul local time. The answer maps the id
-- of every open shelter to the time it closes, in minutes since 1970-01-01 Seoul
-- time, as one JSON value because a read returns at most 1,000 rows.
-- src/core/hours.ts is the browser copy; scripts/check_db_parity.ts compares them.
create function public.open_shelters(p_at timestamp, p_advisory boolean default false)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with days as (
    select g.day,
           extract(isodow from g.day)::int as dow,
           ceil(extract(day from g.day) / 7.0)::int as nth,
           exists (select 1 from public.holidays x where x.day = g.day::date) as holiday
      from generate_series(p_at::date - 1, p_at::date + 1, interval '1 day') as g (day)
  ),
  spans as (
    select h.shelter_id,
           range_agg(tsrange(d.day::timestamp + h.open_min * interval '1 minute',
                             d.day::timestamp + h.close_min * interval '1 minute')) as opened
      from public.shelter_hours h
      join public.shelters s on s.id = h.shelter_id
      join days d
        on case when d.holiday then h.holiday_only
                else not h.holiday_only
                     and d.dow = any (h.days)
                     and not (d.dow * 10 + d.nth) = any (s.closed_nth)
           end
     where not h.advisory_only or p_advisory
     group by h.shelter_id
  )
  select coalesce(jsonb_object_agg(spans.shelter_id, (extract(epoch from upper(r.span)) / 60)::int), '{}'::jsonb)
    from spans
   cross join lateral unnest(spans.opened) as r (span)
   where p_at <@ r.span;
$$;

grant execute on function public.open_shelters(timestamp, boolean) to anon, authenticated;
