import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';

export const SUPABASE_URL = 'https://ckusccwdawmalbzhthka.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_f1vs8XupYx2f5MtsxucRYQ_YjjW9FQL';
export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}
});

const rows = (result,label) => {
  if(result.error) throw new Error(`${label}: ${result.error.message}`);
  return result.data || [];
};
const province = commune => commune?.provincia || '';
const number = value => value === null || value === undefined || value === '' ? 0 : Number(value);
const statusForSample = row => {
  const values = row._results || [];
  if(values.some(value => ['critica','no conforme','fuera_de_rango','fuera de rango'].includes(String(value.estado || value.calificacion_normalizada || '').toLowerCase()))) return 'No conforme';
  if(values.some(value => value.estado && String(value.estado).toLowerCase() !== 'conforme')) return 'No conforme';
  return 'Conforme';
};

export async function loadRemoteData(){
  const [communes, aprRows, wellRows, sampleRows, analysisRows, resultRows, parameterRows, ruleRows, profileRows] = await Promise.all([
    supabase.from('comunas').select('id,nombre,provincia,activo'),
    supabase.from('apr').select('id,nombre,comuna_id,tipo,activo,observacion'),
    supabase.from('pozos').select('id,apr_id,codigo,nombre,descripcion,latitud,longitud,activo'),
    supabase.from('muestras').select('id,apr_id,pozo_id,comuna_id,fecha_muestreo,acta,numero_informe,observacion,origen,created_by,created_at'),
    supabase.from('analisis_muestra').select('id,muestra_id,tipo_analisis,fecha_analisis,calificacion_original,calificacion_normalizada,observacion'),
    supabase.from('resultados').select('id,analisis_id,parametro_id,valor_original,estado,operador,valor_numero,valor_texto,detalle,calificacion_normalizada'),
    supabase.from('parametros').select('id,codigo,nombre,tipo_dato,unidad,activo,orden'),
    supabase.from('reglas_alerta_parametro').select('id,parametro_id,nombre,tipo_regla,operador,valor_referencia,valor_min,valor_max,valor_texto,nivel,mensaje,activo'),
    supabase.from('profiles').select('id,email,nombre,role,activo,created_at,updated_at')
  ]);
  const comunas = rows(communes,'comunas'), aprsRemote = rows(aprRows,'apr'), wellsRemote = rows(wellRows,'pozos');
  const samplesRemote = rows(sampleRows,'muestras'), analysis = rows(analysisRows,'analisis_muestra');
  const results = rows(resultRows,'resultados'), parameters = rows(parameterRows,'parametros'), rules = rows(ruleRows,'reglas_alerta_parametro'), profiles = rows(profileRows,'profiles');
  const communeById = new Map(comunas.map(row => [row.id,row]));
  const aprById = new Map(aprsRemote.map(row => [row.id,row]));
  const wellById = new Map(wellsRemote.map(row => [row.id,row]));
  const parameterById = new Map(parameters.map(row => [row.id,row]));
  const analysisBySample = new Map();
  analysis.forEach(row => analysisBySample.set(row.muestra_id,[...(analysisBySample.get(row.muestra_id)||[]),row]));
  const resultByAnalysis = new Map();
  results.forEach(row => resultByAnalysis.set(row.analisis_id,[...(resultByAnalysis.get(row.analisis_id)||[]),{...row,parameter:parameterById.get(row.parametro_id)}]));
  const aprs = aprsRemote.map(row => { const commune=communeById.get(row.comuna_id)||{}; return {id:row.id,name:row.nombre,commune:commune.nombre||'Sin comuna',province:province(commune),manager:row.observacion||'Responsable APR',type:row.tipo||'APR'}; });
  const wells = wellsRemote.map(row => { const apr=aprById.get(row.apr_id)||{}; const commune=communeById.get(apr.comuna_id)||{}; return {id:row.codigo||row.id,name:row.nombre,remoteId:row.id,aprId:row.apr_id,commune:commune.nombre||'Sin comuna',province:province(commune),locality:row.descripcion||'Sin localidad',operational:row.activo===false?'Fuera de servicio':'Operativo',status:'Conforme',lastSample:'Sin muestras',lat:row.latitud??'',lng:row.longitud??'',capture:'Sistema APR',flow:'0'}; });
  const samples = samplesRemote.map(row => {
    const well=wellById.get(row.pozo_id)||{}, apr=aprById.get(row.apr_id)||{}, commune=communeById.get(row.comuna_id)||communeById.get(apr.comuna_id)||{};
    const rowAnalysis=(analysisBySample.get(row.id)||[]).flatMap(item=>(resultByAnalysis.get(item.id)||[]));
    const values=Object.fromEntries(rowAnalysis.map(item=>[item.parameter?.codigo||item.parameter?.nombre||item.id,item]));
    const value=(...keys)=>{const item=keys.map(key=>values[key]).find(Boolean);return item?(item.valor_numero??item.valor_texto??item.valor_original??''):'';};
    const sample={id:row.id,wellId:row.pozo_id||well.id,aprId:row.apr_id||apr.id,apr:apr.nombre||'Sin APR',well:well.nombre||'Sin pozo',commune:commune.nombre||'Sin comuna',locality:well.descripcion||'',province:province(commune),date:row.fecha_muestreo||row.created_at?.slice(0,10)||'',time:'',type:rowAnalysis.some(item=>item.parameter?.aplica_bacteriologico)?'Bacteriológico':'Fisicoquímico',ph:number(value('ph','pH')),chlorine:number(value('cloro_libre_residual','cloro','chlorine')),turbidity:number(value('turbiedad','turbidity')),coliforms:number(value('coliformes_totales','coliformes')),ecoli:number(value('e_coli','e.coli','ecoli')),temperature:number(value('temperatura')),conductivity:number(value('conductividad')),status:'Conforme',collector:row.created_by||'Sin responsable',source:row.origen==='historico'?'Registro histórico':'Aplicación móvil',note:row.observacion||'',remoteId:row.id,_results:rowAnalysis};
    sample.status=statusForSample(sample); return sample;
  });
  const byWell=new Map(); samples.forEach(sample=>{if(sample.wellId)byWell.set(sample.wellId,[...(byWell.get(sample.wellId)||[]),sample]);});
  wells.forEach(well=>{const latest=(byWell.get(well.remoteId)||[]).sort((a,b)=>b.date.localeCompare(a.date))[0];if(latest){well.lastSample=latest.date.split('-').reverse().join('-');well.status=latest.status;}});
  const alerts=samples.filter(sample=>sample.status==='No conforme').map(sample=>{const critical=sample.ecoli>0||sample.coliforms>0,chlorineLow=sample.chlorine>0&&sample.chlorine<.2;return {id:`AL-${sample.id}`,sampleId:sample.id,wellId:sample.wellId,date:sample.date,type:critical?'Alerta bacteriológica':chlorineLow?'Cloro bajo':'Resultado observado',parameter:critical?'Coliformes':chlorineLow?'Cloro libre residual':'Resultado de muestra',value:critical?`${sample.coliforms||sample.ecoli}`:chlorineLow?`${sample.chlorine} mg/L`:'Revisar muestra',risk:critical?'Crítico':'Alto',status:'Pendiente',resample:true,observations:[],resampleDate:''};});
  let aprLocations=[];
  const locationsResult=await supabase.from('apr_ubicaciones').select('source_id,nombre,region,provincia,comuna,latitud,longitud,cantidad_captaciones');
  if(!locationsResult.error) aprLocations=(locationsResult.data||[]).map(row=>({id:`MOP-${row.source_id}`,sourceId:row.source_id,name:row.nombre,region:row.region,province:row.provincia,commune:row.comuna,lat:row.latitud,lng:row.longitud,captures:row.cantidad_captaciones,status:'Sin muestras',operational:'Operativo',lastSample:'Sin muestras'}));
  const users = profiles.map(profile => ({id:profile.id,name:profile.nombre || profile.email || 'Usuario',email:profile.email || '',role:profile.role === 'admin' ? 'Administrador' : profile.role === 'operador' ? 'Operador' : 'Solo lectura',status:profile.activo === false ? 'Inactivo' : 'Activo',lastAccess:'Sin datos'}));
  return {aprs,wells,samples,alerts,users,aprLocations,preferences:{},meta:{parameters,rules,comunas}};
}
