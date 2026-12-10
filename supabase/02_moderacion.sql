-- CazaEstafas · 02 Moderación por la comunidad
-- Ejecutar DESPUÉS de schema.sql en Supabase -> SQL Editor -> Run (se puede ejecutar varias veces).
-- Si 3 personas marcan un reporte como "no es estafa / inapropiado", deja de ser visible para todos.

alter table public.reports add column if not exists flags integer not null default 0;

-- Solo se ven los reportes con menos de 3 marcas
drop policy if exists "Todos pueden ver los reportes" on public.reports;
create policy "Todos pueden ver los reportes" on public.reports
  for select to anon, authenticated using (flags < 3);

-- Al crear un reporte no se pueden inventar ni hits ni marcas
drop policy if exists "Cualquiera puede reportar" on public.reports;
create policy "Cualquiera puede reportar" on public.reports
  for insert to anon, authenticated with check (hits = 1 and flags = 0);

-- Marcar un reporte: solo suma de 1 en 1 y devuelve el total de marcas
create or replace function public.flag_report(report_id uuid)
returns integer
language sql
security definer
set search_path = ''
as $$
  update public.reports set flags = flags + 1 where id = report_id returning flags;
$$;

revoke all on function public.flag_report(uuid) from public;
grant execute on function public.flag_report(uuid) to anon, authenticated;
