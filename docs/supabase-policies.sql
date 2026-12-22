-- Políticas mínimas para el dashboard APR.
-- Ejecutar una sola vez en Supabase > SQL Editor.
-- La aplicación usa únicamente la clave pública y usuarios autenticados.

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() limit 1;
$$;

grant execute on function public.current_app_role() to authenticated;

drop policy if exists "authenticated can read comunas" on public.comunas;
create policy "authenticated can read comunas" on public.comunas for select to authenticated using (true);

drop policy if exists "authenticated can read apr" on public.apr;
create policy "authenticated can read apr" on public.apr for select to authenticated using (true);
drop policy if exists "admins can manage apr" on public.apr;
create policy "admins can manage apr" on public.apr for all to authenticated using (public.current_app_role() = 'admin') with check (public.current_app_role() = 'admin');

drop policy if exists "authenticated can read apr aliases" on public.apr_aliases;
create policy "authenticated can read apr aliases" on public.apr_aliases for select to authenticated using (true);
drop policy if exists "admins can manage apr aliases" on public.apr_aliases;
create policy "admins can manage apr aliases" on public.apr_aliases for all to authenticated using (public.current_app_role() = 'admin') with check (public.current_app_role() = 'admin');

drop policy if exists "authenticated can read pozos" on public.pozos;
create policy "authenticated can read pozos" on public.pozos for select to authenticated using (true);
drop policy if exists "admins can manage pozos" on public.pozos;
create policy "admins can manage pozos" on public.pozos for all to authenticated using (public.current_app_role() = 'admin') with check (public.current_app_role() = 'admin');

drop policy if exists "authenticated can read import sources" on public.fuentes_importacion;
create policy "authenticated can read import sources" on public.fuentes_importacion for select to authenticated using (true);
drop policy if exists "admins can manage import sources" on public.fuentes_importacion;
create policy "admins can manage import sources" on public.fuentes_importacion for all to authenticated using (public.current_app_role() = 'admin') with check (public.current_app_role() = 'admin');

drop policy if exists "authenticated can read samples" on public.muestras;
create policy "authenticated can read samples" on public.muestras for select to authenticated using (true);
drop policy if exists "operators can create samples" on public.muestras;
create policy "operators can create samples" on public.muestras for insert to authenticated with check (public.current_app_role() in ('admin','operador') and (created_by is null or created_by = auth.uid()));
drop policy if exists "admins and operators can update samples" on public.muestras;
create policy "admins and operators can update samples" on public.muestras for update to authenticated using (public.current_app_role() in ('admin','operador')) with check (public.current_app_role() in ('admin','operador'));
drop policy if exists "admins can delete samples" on public.muestras;
create policy "admins can delete samples" on public.muestras for delete to authenticated using (public.current_app_role() = 'admin');

drop policy if exists "authenticated can read analyses" on public.analisis_muestra;
create policy "authenticated can read analyses" on public.analisis_muestra for select to authenticated using (true);
drop policy if exists "operators can create analyses" on public.analisis_muestra;
create policy "operators can create analyses" on public.analisis_muestra for insert to authenticated with check (public.current_app_role() in ('admin','operador'));
drop policy if exists "operators can update analyses" on public.analisis_muestra;
create policy "operators can update analyses" on public.analisis_muestra for update to authenticated using (public.current_app_role() in ('admin','operador')) with check (public.current_app_role() in ('admin','operador'));

drop policy if exists "authenticated can read parameters" on public.parametros;
create policy "authenticated can read parameters" on public.parametros for select to authenticated using (true);
drop policy if exists "admins can manage parameters" on public.parametros;
create policy "admins can manage parameters" on public.parametros for all to authenticated using (public.current_app_role() = 'admin') with check (public.current_app_role() = 'admin');

drop policy if exists "authenticated can read results" on public.resultados;
create policy "authenticated can read results" on public.resultados for select to authenticated using (true);
drop policy if exists "operators can create results" on public.resultados;
create policy "operators can create results" on public.resultados for insert to authenticated with check (public.current_app_role() in ('admin','operador'));
drop policy if exists "operators can update results" on public.resultados;
create policy "operators can update results" on public.resultados for update to authenticated using (public.current_app_role() in ('admin','operador')) with check (public.current_app_role() in ('admin','operador'));

drop policy if exists "authenticated can read alert rules" on public.reglas_alerta_parametro;
create policy "authenticated can read alert rules" on public.reglas_alerta_parametro for select to authenticated using (true);
drop policy if exists "admins can manage alert rules" on public.reglas_alerta_parametro;
create policy "admins can manage alert rules" on public.reglas_alerta_parametro for all to authenticated using (public.current_app_role() = 'admin') with check (public.current_app_role() = 'admin');

drop policy if exists "authenticated can read data issues" on public.incidencias_calidad_dato;
create policy "authenticated can read data issues" on public.incidencias_calidad_dato for select to authenticated using (true);
drop policy if exists "operators can create data issues" on public.incidencias_calidad_dato;
create policy "operators can create data issues" on public.incidencias_calidad_dato for insert to authenticated with check (public.current_app_role() in ('admin','operador'));
drop policy if exists "operators can update data issues" on public.incidencias_calidad_dato;
create policy "operators can update data issues" on public.incidencias_calidad_dato for update to authenticated using (public.current_app_role() in ('admin','operador')) with check (public.current_app_role() in ('admin','operador'));

drop policy if exists "users can read their profile" on public.profiles;
create policy "users can read their profile" on public.profiles for select to authenticated using (id = auth.uid() or public.current_app_role() = 'admin');
drop policy if exists "users can update their profile" on public.profiles;
create policy "users can update their profile" on public.profiles for update to authenticated using (id = auth.uid() or public.current_app_role() = 'admin') with check (id = auth.uid() or public.current_app_role() = 'admin');
drop policy if exists "admins can create profiles" on public.profiles;
create policy "admins can create profiles" on public.profiles for insert to authenticated with check (public.current_app_role() = 'admin');
