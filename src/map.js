import {provinces} from './quality.js';
import {repository} from './data.js';
import {PageHeader,StatusBadge,EmptyState} from './components.js';
import {escape,Icon,normalize,toolbar,select,action,searchInput,filterChange} from './module-ui.js';
const state={query:'',expanded:false,filters:{province:'',commune:'',status:''},selected:null,zoom:1,x:0,y:0};
let drag=null,suppressClick=false;
let arcgisView=null;
const MOP_LAYER='https://rest-sit.mop.gob.cl/arcgis/rest/services/DOH/APR/MapServer/0';
// La proyección usa exactamente el mismo bbox que la imagen cartográfica.
// Así cada marcador cae sobre su coordenada real, sin desplazamientos manuales.
const projection=w=>({x:(Number(w.lng)+71.95)/2.5*1000,y:(-29.35-Number(w.lat))/3*720});
const mapPoints=()=>repository.getWells().length?repository.getWells():repository.getAprLocations();
function markerPositions(){
  const placed=new Map();
  for(const well of mapPoints()){
    const origin=projection(well);
    let point=origin;
    for(let step=0;step<200;step++){
      if([...placed.values()].every(p=>Math.hypot(p.x-point.x,p.y-point.y)>=32))break;
      const angle=step*2.39996,radius=20+Math.sqrt(step)*12;
      point={x:Math.max(20,Math.min(975,origin.x+Math.cos(angle)*radius)),y:Math.max(25,Math.min(690,origin.y+Math.sin(angle)*radius))};
    }
    placed.set(well.id,point);
  }
  return placed;
}
function rows(){return mapPoints().filter(w=>(!state.filters.province||w.province===state.filters.province)&&(!state.filters.commune||w.commune===state.filters.commune)&&(!state.filters.status||w.status===state.filters.status)&&normalize([w.id,w.name,w.locality,w.commune,repository.getAprs().find(a=>a.id===w.aprId)?.name].join(' ')).includes(normalize(state.query)));}
function mapSvg(wells){
  if(!repository.getWells().length)return '<div id="arcgis-map" class="arcgis-map" aria-label="Mapa interactivo oficial de APR"></div>';
  const positions=markerPositions(),selected=wells.find(w=>w.id===state.selected),officialPoints=!repository.getWells().length;
  const towns=[...new Map(wells.map(w=>[w.commune,w])).values()];
  const grouped=new Map();
  wells.forEach(w=>{const p=positions.get(w.id),key=`${Math.round(p.x/58)}:${Math.round(p.y/58)}`;grouped.set(key,[...(grouped.get(key)||[]),w]);});
  const markers=officialPoints?'':[...grouped.values()].map(group=>{const p=positions.get(group[0].id);if(group.length>1)return `<g class="map-cluster" transform="translate(${p.x} ${p.y})"><circle r="18"/><text y="5">${group.length}</text><title>${group.length} sistemas APR cercanos</title></g>`;const w=group[0],color=w.status==='Crítico'?'#ec6373':w.status==='En observación'?'#e2aa39':'#17af8d';return `<g class="map-marker" data-map-well="${w.id}" tabindex="0" role="button" aria-label="${escape(w.name)}, ${w.status}" transform="translate(${p.x} ${p.y})"><title>${escape(w.name)} · ${w.id}</title>${state.selected===w.id?'<circle r="21" fill="#088dcc22" stroke="#008dcd"/>':''}<path d="M0 16C-4 10-11 2-11-5a11 11 0 0 1 22 0C11 2 4 10 0 16Z" fill="${color}" stroke="white" stroke-width="2.5"/><circle cy="-5" r="3" fill="white"/></g>`;}).join('');
  const basemap='https://rest-sit.mop.gob.cl/arcgis/rest/services/DOH/APR/MapServer/export?bbox=-71.95,-32.35,-69.45,-29.35&bboxSR=4326&imageSR=4326&size=1000,720&format=png32&transparent=false&layers=show:0&f=image';
  return `<svg class="geo-map" data-map-canvas="true" viewBox="0 0 1000 720" role="group" aria-label="Mapa cartográfico de la Región de Coquimbo con ${wells.length} sistemas APR"><g transform="translate(${500-500*state.zoom+state.x} ${360-360*state.zoom+state.y}) scale(${state.zoom})"><image href="${basemap}" x="0" y="0" width="1000" height="720" preserveAspectRatio="none"/><rect x="0" y="0" width="1000" height="720" fill="#dceef322"/>${towns.map(w=>{const p=projection(w);return `<text x="${p.x+12}" y="${p.y-18}" fill="#294e63" font-size="11" stroke="white" stroke-width="3" paint-order="stroke">${escape(w.commune)}</text>`;}).join('')}${markers}${selected?(()=>{const p=positions.get(selected.id),x=Math.max(15,Math.min(775,p.x-105)),y=Math.max(10,p.y-106);return `<g class="map-popup" transform="translate(${x} ${y})"><rect width="220" height="65" rx="8" fill="white" stroke="#c6dce7"/><text x="12" y="24" font-size="12" fill="#12345a">${escape(selected.name)}</text><text x="12" y="45" font-size="11" fill="#71869e">${selected.id} · ${selected.status}</text></g>`;})():''}</g></svg>`;
}
export async function mapMount(){const container=document.querySelector('#arcgis-map');if(!container)return;try{const [{default:ArcGISMap},{default:MapView},{default:FeatureLayer}]=await Promise.all([import('https://js.arcgis.com/4.31/@arcgis/core/Map.js'),import('https://js.arcgis.com/4.31/@arcgis/core/views/MapView.js'),import('https://js.arcgis.com/4.31/@arcgis/core/layers/FeatureLayer.js')]);arcgisView?.destroy();const layer=new FeatureLayer({url:MOP_LAYER,outFields:['*'],title:'APR · Dirección de Obras Hidráulicas',popupTemplate:{title:'{NOMBRE_SSR}',content:'<b>Comuna:</b> {COMUNA}<br><b>Provincia:</b> {PROVINCIA}<br><b>Captaciones:</b> {CANT_CAPT}'}});const map=new ArcGISMap({basemap:'topo-vector',layers:[layer]});arcgisView=new MapView({container,map,center:[-71.1,-30.8],zoom:8,ui:{components:['zoom','compass','attribution']},constraints:{minZoom:7,maxZoom:17}});layer.when(()=>arcgisView.goTo(layer.fullExtent,{duration:700}));}catch(error){console.error('No se pudo cargar el mapa ArcGIS',error);container.innerHTML='<div class="map-no-results">No se pudo cargar la cartografía oficial. Revisa tu conexión.</div>';}}
export function mapPage(){const wells=rows(),w=wells.find(w=>w.id===state.selected),hasWells=repository.getWells().length>0;return `<section class="module-page map-page">${PageHeader('Mapa de APR y pozos',hasWells?'Ubicación geográfica de los pozos y su estado sanitario':'Ubicación oficial de los sistemas APR del MOP')}${toolbar(state,'pozos en el mapa',select('province','Provincia',provinces,state.filters.province)+select('commune','Comuna',[...new Set(mapPoints().map(w=>w.commune))],state.filters.commune)+select('status','Estado sanitario',['Conforme','En observación','Crítico'],state.filters.status))}<div id="module-results"><div class="map-layout ${w?'has-selection':''}"><div class="map-surface">${mapSvg(wells)}<div class="map-count">${wells.length} ${hasWells?'pozos':'sistemas APR'} visibles</div><div class="map-controls">${[['+','map-in','Acercar'],['−','map-out','Alejar'],['↺','map-reset','Restablecer mapa']].map(([label,key,title])=>`<button data-module-action="${key}" aria-label="${title}" title="${title}">${label}</button>`).join('')}</div><div class="map-help">Arrastra para mover <span>·</span> Rueda para zoom <span>·</span> Clic en un marcador</div><div class="map-legend">${['Conforme','En observación','Crítico'].map(StatusBadge).join('')}</div><span class="map-credit">${hasWells?'Coordenadas de pozos':'Puntos oficiales MOP/DOH · Ubicación del sistema APR'}</span>${!wells.length?'<div class="map-no-results">No hay puntos para estos filtros.</div>':''}</div>${w?`<aside class="map-selection"><div class="map-selection-heading"><h2>${hasWells?'Pozo seleccionado':'APR seleccionado'}</h2>${action('×','map-close')}</div><span class="eyebrow">${w.id}</span><h3>${escape(w.name)}</h3>${StatusBadge(w.status)}<dl class="detail-list">${[['Provincia',w.province],['Comuna',w.commune],['Coordenadas',`${w.lat}, ${w.lng}`],['Última muestra',w.lastSample]].map(([k,v])=>`<div><dt>${k}</dt><dd>${escape(v)}</dd></div>`).join('')}</dl>${hasWells?`<button class="button primary" data-well="${w.id}">${Icon('pin')}Ver detalle del pozo</button>`:'<p class="form-help">Punto oficial del sistema APR. La ubicación exacta de cada pozo se incorporará cuando estén disponibles sus coordenadas.</p>'}</aside>`:''}</div></section>`;}
export function mapClick(el,ctx){if(el.dataset.mapWell){state.selected=el.dataset.mapWell;ctx.render();return true;}if(el.dataset.mapCanvas){if(suppressClick){suppressClick=false;return true;}const box=el.getBoundingClientRect(),event=ctx.event;if(!event)return false;const sx=(event.clientX-box.left)/box.width*1000,sy=(event.clientY-box.top)/box.height*720,worldX=(sx-(500-500*state.zoom+state.x))/state.zoom,worldY=(sy-(360-360*state.zoom+state.y))/state.zoom;const positions=markerPositions(),nearest=rows().map(w=>({w,p:positions.get(w.id)})).filter(item=>item.p).sort((a,b)=>Math.hypot(a.p.x-worldX,a.p.y-worldY)-Math.hypot(b.p.x-worldX,b.p.y-worldY))[0];if(nearest&&Math.hypot(nearest.p.x-worldX,nearest.p.y-worldY)<28){state.selected=nearest.w.id;ctx.render();return true;}state.x+=500-(event.clientX-box.left)/box.width*1000;state.y+=360-(event.clientY-box.top)/box.height*720;ctx.render();return true;}if(el.dataset.action==='filters'){state.expanded=!state.expanded;ctx.render();return true;}const key=el.dataset.moduleAction;if(!key)return false;if(key==='reset'){state.query='';state.filters={province:'',commune:'',status:''};state.selected=null;}else if(key==='map-close')state.selected=null;else if(key==='map-in')state.zoom=Math.min(4,state.zoom+.4);else if(key==='map-out')state.zoom=Math.max(1,state.zoom-.4);else if(key==='map-reset'){state.zoom=1;state.x=state.y=0;}else return false;ctx.render();return true;}
export const mapInput=(target,render)=>searchInput(target,state,render);
export const mapChange=(target,render)=>filterChange(target,state,render);


const transform=()=>`translate(${500-500*state.zoom+state.x} ${360-360*state.zoom+state.y}) scale(${state.zoom})`;
function applyTransform(svg=document.querySelector('.geo-map')){svg?.querySelector(':scope > g')?.setAttribute('transform',transform());}
export function mapPointerDown(event){
  const svg=event.target.closest?.('[data-map-canvas]');
  if(!svg||event.button!==0||event.target.closest?.('[data-map-well]'))return false;
  drag={pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,x:state.x,y:state.y,moved:false,svg};
  svg.setPointerCapture?.(event.pointerId);
  svg.classList.add('is-dragging');
  return true;
}
export function mapPointerMove(event){
  if(!drag||event.pointerId!==drag.pointerId)return false;
  const box=drag.svg.getBoundingClientRect(),dx=event.clientX-drag.startX,dy=event.clientY-drag.startY;
  state.x=drag.x+dx/box.width*1000;
  state.y=drag.y+dy/box.height*720;
  drag.moved=drag.moved||Math.hypot(dx,dy)>4;
  applyTransform(drag.svg);
  return true;
}
export function mapPointerUp(event){
  if(!drag||event.pointerId!==drag.pointerId)return false;
  suppressClick=drag.moved;
  drag.svg.classList.remove('is-dragging');
  drag.svg.releasePointerCapture?.(event.pointerId);
  drag=null;
  return true;
}
export function mapWheel(event){
  const svg=event.target.closest?.('[data-map-canvas]');
  if(!svg)return false;
  event.preventDefault();
  const box=svg.getBoundingClientRect(),sx=(event.clientX-box.left)/box.width*1000,sy=(event.clientY-box.top)/box.height*720;
  const oldZoom=state.zoom,newZoom=Math.max(1,Math.min(4,oldZoom+(event.deltaY<0?.2:-.2)));
  if(newZoom===oldZoom)return true;
  const worldX=(sx-(500-500*oldZoom+state.x))/oldZoom,worldY=(sy-(360-360*oldZoom+state.y))/oldZoom;
  state.zoom=newZoom;
  state.x=sx-(500-500*newZoom)-newZoom*worldX;
  state.y=sy-(360-360*newZoom)-newZoom*worldY;
  applyTransform(svg);
  return true;
}
