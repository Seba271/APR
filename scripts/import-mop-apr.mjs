import {writeFile} from 'node:fs/promises';

const endpoint='https://rest-sit.mop.gob.cl/arcgis/rest/services/DOH/APR/MapServer/0/query';
const params=new URLSearchParams({where:"REGION='COQUIMBO'",outFields:'ID_IDE,NOMBRE_SSR,REGION,PROVINCIA,COMUNA,LATITUD,LONGITUD,CANT_CAPT',returnGeometry:'true',f:'json'});
const response=await fetch(`${endpoint}?${params}`);
if(!response.ok)throw new Error(`MOP API respondió ${response.status}`);
const payload=await response.json();
const esc=value=>String(value??'').replaceAll("'","''");
const num=value=>value===null||value===undefined||value===''||value==='-99'?'null':String(Number(value));
const rows=(payload.features||[]).map(feature=>feature.attributes).filter(row=>row.LATITUD!==null&&row.LONGITUD!==null);
const values=rows.map(row=>`('${esc(row.ID_IDE)}','${esc(row.NOMBRE_SSR)}','${esc(row.REGION)}','${esc(row.PROVINCIA)}','${esc(row.COMUNA)}',${num(row.LATITUD)},${num(row.LONGITUD)},${num(row.CANT_CAPT)},'${esc(endpoint)}')`).join(',\n');
const sql=`-- Puntos oficiales de sistemas APR de la Región de Coquimbo.
-- Fuente: Dirección de Obras Hidráulicas, MOP.
-- Generado automáticamente desde el servicio ArcGIS REST.

create table if not exists public.apr_ubicaciones (
  id uuid primary key default gen_random_uuid(),
  source_id text not null unique,
  nombre text not null,
  region text,
  provincia text,
  comuna text,
  latitud double precision not null,
  longitud double precision not null,
  cantidad_captaciones integer,
  fuente text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.apr_ubicaciones enable row level security;
drop policy if exists "authenticated can read APR locations" on public.apr_ubicaciones;
create policy "authenticated can read APR locations" on public.apr_ubicaciones for select to authenticated using (true);

insert into public.apr_ubicaciones (source_id,nombre,region,provincia,comuna,latitud,longitud,cantidad_captaciones,fuente)
values
${values}
on conflict (source_id) do update set
  nombre=excluded.nombre, region=excluded.region, provincia=excluded.provincia,
  comuna=excluded.comuna, latitud=excluded.latitud, longitud=excluded.longitud,
  cantidad_captaciones=excluded.cantidad_captaciones, fuente=excluded.fuente,
  updated_at=now();

select count(*) as puntos_importados from public.apr_ubicaciones;
`;
await writeFile(new URL('../docs/mop-apr-coquimbo.sql',import.meta.url),sql,'utf8');
console.log(`Generado docs/mop-apr-coquimbo.sql con ${rows.length} puntos.`);
