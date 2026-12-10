-- CazaEstafas · Radar de estafas en vivo
-- Pega todo este archivo en Supabase -> SQL Editor -> Run (se puede ejecutar varias veces).

-- 1) DATABASE: tabla de reportes ------------------------------------------
create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  image_path  text,
  message     text check (char_length(message) <= 1000),
  sender      text check (char_length(sender) <= 200),
  channel     text not null check (channel in ('sms','whatsapp','email','llamada','redes','web')),
  category    text not null check (category in ('banco','paquete','familiar','premio','trabajo','inversion','gobierno','romance','soporte','otro')),
  country     text not null check (country ~ '^[A-Z]{2}$'),
  hits        integer not null default 1,
  constraint has_content check (image_path is not null or char_length(coalesce(message, '')) > 0)
);

create index if not exists reports_created_at_idx on public.reports (created_at desc);

alter table public.reports enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert on public.reports to anon, authenticated;

drop policy if exists "Todos pueden ver los reportes" on public.reports;
create policy "Todos pueden ver los reportes" on public.reports
  for select to anon, authenticated using (true);

drop policy if exists "Cualquiera puede reportar" on public.reports;
create policy "Cualquiera puede reportar" on public.reports
  for insert to anon, authenticated with check (hits = 1);

-- "A mí también me llegó": solo se puede sumar de 1 en 1 mediante esta función
create or replace function public.me_too(report_id uuid)
returns integer
language sql
security definer
set search_path = ''
as $$
  update public.reports set hits = hits + 1 where id = report_id returning hits;
$$;

revoke all on function public.me_too(uuid) from public;
grant execute on function public.me_too(uuid) to anon, authenticated;

-- 2) REALTIME: emitir inserts/updates de reportes a todos los navegadores ------
do $$
begin
  alter publication supabase_realtime add table public.reports;
exception when duplicate_object then null;
end $$;

-- 3) STORAGE: bucket público para las capturas ---------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('screenshots', 'screenshots', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true;

drop policy if exists "Subir capturas" on storage.objects;
create policy "Subir capturas" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'screenshots');

drop policy if exists "Ver capturas" on storage.objects;
create policy "Ver capturas" on storage.objects
  for select to anon, authenticated using (bucket_id = 'screenshots');
