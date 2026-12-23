'use strict';

const {state,api,day,rate,hours,durationHours,numericId,mapAreas,mapSpots,mapVehicles,mapReservations,mapPayments,mapUsers,mapActivity} = ParkwiseStore;
let loading=true, redirecting=false, fatalError='', availabilityLoading=false, availabilityError='', availabilityRevision=0, busy=false;
const {page, base} = document.body.dataset;
const params = new URLSearchParams(location.search);
const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const $ = (selector, root = document) => root.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const money = value => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(value);
const dateText = value => new Date(value + 'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
const paths = {
  home:'M3 10l9-7 9 7v10h-6v-6H9v6H3z', search:'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0', calendar:'M3 5h18v16H3z M7 2v6m10-6v6M3 10h18',
  car:'M3 16v4m18-4v4M3 16h18v-5l-3-6H6l-3 6v5Zm0-5h18m-15 2h2m8 0h2', card:'M2 5h20v14H2z M2 10h20m-16 5h4',
  grid:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z', parking:'M3 3h18v18H3z M9 17V7h4a3 3 0 0 1 0 6H9',
  camera:'M2 6h14v12H2z M16 10l6-4v12l-6-4', chart:'M4 20V12m5 8V8m5 12V4m5 16V2', settings:'M3 5h18M3 12h18M3 19h18M8 2v6m8 1v6m-6 1v6',
  bell:'M5 17h14l-2-4V9a5 5 0 0 0-10 0v4z M10 21h4', plus:'M12 4v16M4 12h16', menu:'M3 6h18M3 12h18M3 18h18',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 6v6l4 2', pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  download:'M12 2v13m-5-5 5 5 5-5M3 15v6h18v-6', check:'m4 12 5 5L20 6', bolt:'M13 2 4 14h7l-1 8 10-13h-7z', user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21v-2a8 8 0 0 1 16 0v2z'
};
const icon = name => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name] || paths.grid}"/></svg>`;
const img = (name, alt, classes='photo') => `<img class="${classes}" src="${base}../images/${esc(name)}.webp" alt="${esc(alt)}">`;
const link = (path, label, classes='btn', glyph='') => `<a class="${classes}" href="${base}${path}">${glyph ? icon(glyph) : ''}${label}</a>`;
const btn = (label, action, classes='btn', glyph='') => `<button type="button" class="${classes}" data-action="${esc(action)}" ${action==='menu'?'aria-controls="sidebar" aria-expanded="false"':''}>${glyph ? icon(glyph) : ''}${label}</button>`;
const brand = (subtitle=false) => `<a class="brand" href="${base}index.html"><span class="logo">P</span><span>parkwise${subtitle ? '<small>Smart Parking</small>' : ''}</span></a>`;
const heading = (title, description, action='') => `<header class="heading"><div><h1>${title}</h1><p>${description}</p></div>${action}</header>`;
const badge = status => `<span class="badge ${status === 'Active' ? 'active-status' : esc(status.toLowerCase())}">${esc(status)}</span>`;
const metric = ([glyph,label,value]) => `<div class="card metric"><span class="tile">${icon(glyph)}</span><div><small>${label}</small><strong>${value}</strong></div></div>`;
const metrics = items => `<div class="metrics" style="--count:${items.length}">${items.map(metric).join('')}</div>`;
const table = (headers, rows, empty='No matching records.') => rows.length ?
  `<div class="table-scroll" tabindex="0" aria-label="Scrollable data table"><table><thead><tr>${headers.map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` :
  `<p class="empty">${empty}</p>`;
const field = (label, name, type='text', value='', attrs='required') => `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
const select = (label, name, options, selected='') => `<label>${label}<select name="${name}">${options.map(option=>{
  const [value,title] = Array.isArray(option) ? option : [option,option];
  return `<option value="${esc(value)}" ${String(value)===String(selected)?'selected':''}>${esc(title)}</option>`;
}).join('')}</select></label>`;
const formData = form => Object.fromEntries(new FormData(form));
const areaFor = key => state.areas.find(area=>area.id===key);
const spotFor = key => state.spots.find(spot=>spot.id===key);
const areaName = key => esc(areaFor(key)?.name || 'Archived location');
const vehicleFor = key => state.vehicles.find(vehicle=>vehicle.id===key);
const areaOptions = () => state.areas.map(area=>[area.id,area.name]);
const categories = ['Standard','Electric','Accessible'];
const spotStatuses = ['Available','Occupied','Reserved'];
const reservationStatuses = ['Upcoming','Active','Completed','Cancelled'];
const areaPhoto = area => area?.image || 'garage';
const floorName = floor => Number(floor) ? 'Floor ' + floor : 'Ground floor';
const match = (query,...values) => values.join(' ').toLowerCase().includes(String(query || '').trim().toLowerCase());
const effective = spot=>spot.status;
const windowText=item=>esc(item.start+' – '+(item.endDate!==item.date?item.endDate+' ':'')+item.end);
const slotValid=()=>Boolean(bookingDate&&bookingStart&&bookingEnd&&bookingEnd>bookingStart);
const availabilityPages=()=>['parking','reservation'].includes(page);
const loginRedirect=()=>{redirecting=true;location.href=base+'login.html';};
const errorText=error=>error?.message||'Something went wrong.';
const sessionFailure=error=>{if(error?.status===401){state.profile=null;loginRedirect();return true;}return false;};
const sums = () => {
  const available = state.spots.filter(spot=>effective(spot)==='Available').length;
  const occupied = state.spots.filter(spot=>effective(spot)==='Occupied').length;
  const total = state.spots.length;
  return {available,occupied,total,reserved:total-available-occupied,percent:total?Math.round((total-available)*100/total):0};
};
const toast = message => {
  const node=$('#toast');
  if(!node){console.warn(message);return;}
  node.textContent=message;
  clearTimeout(toast.timer);
  toast.timer=setTimeout(()=>node.textContent='',5500);
};
const modal = (title, content, onSubmit) => {
  dialog.innerHTML=`<h2 id="dialog-title">${title}</h2><form class="stack">${content}<div class="inline"><button class="btn primary" type="submit">Confirm</button><button class="btn" type="button" id="close-dialog">Cancel</button></div><p class="muted" aria-live="polite" id="dialog-error"></p></form>`;
  dialog.setAttribute('aria-labelledby','dialog-title');
  $('#close-dialog').onclick=()=>dialog.close();
  $('form',dialog).onsubmit=async event=>{
    event.preventDefault();
    if(busy)return;
    const form=event.currentTarget, button=$('button[type=submit]',form);
    busy=true; button.disabled=true; $('#close-dialog').disabled=true; $('#dialog-error').textContent='';
    try {
      await onSubmit(formData(form));
      dialog.close();
    } catch(error) {
      if(!sessionFailure(error)) $('#dialog-error').textContent=errorText(error);
    } finally {
      busy=false;
      button.disabled=false;
      $('#close-dialog').disabled=false;
    }
  };
  dialog.showModal();
};
async function mutate(path,method,body,message) {
  await api(path,method,body);
  try { await refreshData(); render(); toast(message); }
  catch (error) {
    if(!sessionFailure(error)) {fatalError='Change saved, but data could not be refreshed. Reload the page. '+errorText(error);render();}
  }
}
const reservationPath=(item,action)=>'/reservations/'+numericId(item.id)+'/'+action;
const driverNav=[['dashboard','Overview','home'],['parking','Find Parking','search'],['reservations','Reservations','calendar'],['vehicles','My Vehicles','car'],['payments','Payments','card']];
const adminNav=[['admin/dashboard','Admin Dashboard','grid'],['admin/parking-spots','Parking Management','parking'],['admin/plates','Plate Recognition','camera'],['admin/analytics','Analytics','chart'],['admin/users','Users','user'],['admin/areas','Parking Areas','pin'],['admin/reservations','Manage Reservations','calendar'],['admin/payments','Payment Management','card'],['admin/pricing','Pricing & Tariffs','card']];
const isAdmin = () => state.profile?.role==='ADMIN';
const adminPage=()=>page.startsWith('admin/');
const navItem = ([path,title,glyph]) => {
  const active=page===path || (page==='reservation' && path==='reservations');
  return `<a href="${base}${path}.html" class="${active?'active':''}" ${active?'aria-current="page"':''}>${icon(glyph)}${title}</a>`;
};
function shell(content) {
  const initials=esc((state.profile?.name||'Guest').split(/\s+/).slice(0,2).map(part=>part[0]?.toUpperCase()).join('') || 'PW');
  return `<aside class="sidebar" id="sidebar">${brand(true)}<nav aria-label="Main navigation">${driverNav.map(navItem).join('')}
  ${isAdmin()?`<div class="nav-label">Management</div>${adminNav.map(navItem).join('')}`:''}</nav>
  <div class="side-bottom"><nav aria-label="Account">${navItem(['settings','Settings','settings'])}</nav><div class="inline" style="margin:12px 8px"><span class="avatar">${initials}</span><div class="profile-details"><strong>${esc(state.profile?.name||'Guest')}</strong><br><small style="color:#b9c6d5">${isAdmin()?'Administrator':state.profile?'Driver':'Not signed in'}</small></div></div>
  ${state.profile?btn('Sign out','sign-out','btn block'):link('login.html','Sign in','btn block')}</div></aside>
  <div class="shell"><header class="topbar">${btn('<span class="visually-hidden">Toggle navigation</span>','menu','btn icon-button desktop-hide','menu')}
  <div class="top-search">${icon('search')}<input id="global-search" type="search" aria-label="Search Parkwise" placeholder="Search locations, reservations, vehicles…"><div id="global-results" class="search-results" hidden></div></div>
  <span class="top-date">${icon('calendar')} &nbsp;${dateText(day())}</span>${btn('<span class="visually-hidden">Notifications</span>','notifications','btn icon-button','bell')}
  <a href="${base}settings.html" class="avatar" aria-label="Account settings">${initials}</a></header><main class="content">${content}</main></div>`;
}

function landing() {
  const {available}=sums();
  return `<header class="public-nav">${brand()}<nav class="inline desktop-nav"><a href="#how">How it works</a><a href="${base}parking.html">Features</a><a href="${base}admin/dashboard.html">For operators</a></nav><div class="inline">${state.profile?link(isAdmin()?'admin/dashboard.html':'dashboard.html','My dashboard','btn primary'):link('login.html','Log in')+link('register.html','Get started','btn primary')}</div></header>
  <main><section class="hero"><div class="hero-copy"><h1>Your city. Your space.<br><span class="accent">Park smarter.</span></h1><p>Find, reserve and access parking across your city. Parkwise makes parking simpler for drivers and operators alike.</p>
  <form action="${base}parking.html"><input name="location" aria-label="Location" placeholder="Enter a location, address or landmark"><button class="btn primary">${icon('search')} Find parking</button></form>
  <div class="inline" style="margin-top:10px"><small>Popular</small>${state.areas.slice(0,3).map(area=>link('parking.html?area='+encodeURIComponent(area.id),esc(area.name),'badge')).join('')}</div></div>
  ${img('hero','Illustration of a Parkwise parking garage; live counts are below','')}</section>
  <section class="public-section">${metrics([['car','Available spaces',available],['pin','Parking locations',state.areas.length],['parking','Total parking spaces',state.spots.length]])}</section>
  <section class="public-section" id="how"><h2>A better journey, in three simple steps</h2><div class="grid three">${[['search','Find','Compare nearby parking and check availability.'],['calendar','Reserve','Pick a space and book the time you need.'],['car','Drive in','Manage your vehicle and parking session in one place.']].map(([glyph,title,copy])=>`<div class="card metric"><span class="tile">${icon(glyph)}</span><div><h3>${title}</h3><p>${copy}</p></div></div>`).join('')}</div></section>
  <section class="public-cta"><h2>Ready to park smarter?</h2><p>Manage your real parking reservations.</p>${link(state.profile?'dashboard.html':'register.html','Get started','btn primary')}</section></main>
  <footer class="public-footer">${brand()}<small>Smart Parking Management System</small><a href="#how">How it works</a><a href="${base}payments.html">Pricing</a></footer>`;
}
function auth() {
  const register=page==='register', forgot=page==='forgot';
  const password=(name,label)=>`<label>${label}<span class="password"><input name="${name}" type="password" autocomplete="${register?'new-password':'current-password'}" required minlength="12" maxlength="128" placeholder="At least 12 characters"><button type="button" class="btn icon-button" data-action="password:${name}">Show</button></span></label>`;
  return `<main class="auth"><section class="auth-art">${brand()}<h2>${register?'Your next chapter.<br><span class="accent">A smarter space.</span>':'A better journey<br>starts <span class="accent">here.</span>'}</h2><p>Smart parking for modern cities. Find a space, reserve ahead, and enjoy a smoother drive.</p>${img(register?'register':'login','Parkwise smart parking entrance','')}<div class="inline">${icon('parking')} Availability &nbsp; ${icon('car')} Easy entry &nbsp; ${icon('card')} Parking payments</div></section>
  <section class="auth-panel"><h1>${register?'Create your account':forgot?'Reset your password':'Welcome back'}</h1><p class="muted">${register?'Create your Parkwise driver account.':forgot?'Password recovery is not available yet.':'Sign in to your Parkwise account.'}</p>
  ${forgot?'<p class="notice">Password reset is not implemented by the backend. Contact your project administrator.</p>':`<form id="auth-form" class="stack">
  ${register?field('Full name','name','text','','required maxlength="100" autocomplete="name"'):''}
  ${field('Email address','email','email','','required maxlength="254" autocomplete="email"')}
  ${password('password','Password')}
  ${register?password('confirm','Confirm password'):''}
  <button type="submit" class="btn primary">${register?'Create account':'Sign in'}</button><p id="auth-message" role="alert"></p></form>`}
  ${register||forgot?link('login.html','Back to sign in'):link('register.html','Create an account')}
  ${link('index.html','Back to homepage')}</section></main>`;
}

let filters={};
let localPage=1;
let selected=params.get('spot') || '';
let areaId=areaFor(params.get('area'))?.id || state.areas.find(area=>params.get('location')&&match(params.get('location'),area.name,area.address))?.id || state.areas[0]?.id;
let floor=Number(spotFor(selected)?.floor || 0);
let gridMode=false;
let bookingDate=/^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '') ? params.get('date') : day(1);
let bookingStart=/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(params.get('start') || '') ? params.get('start') : '10:00';
let bookingEnd=/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(params.get('end') || '') ? params.get('end') : '14:00';
let bookingVehicle=state.vehicles[0]?.id || '';

function filteredMap(spots, statusOf, query='', category='', descending=false) {
  if(!spots.length) return '<p class="empty">No parking spaces on this floor.</p>';
  const sorted=[...spots].sort((a,b)=>a.label.localeCompare(b.label,undefined,{numeric:true})*(descending?-1:1));
  const count=Math.ceil(sorted.length/2);
  const row = items => `<div class="map-row">${items.map(spot=>{
    const status=statusOf(spot), active=spot.id===selected;
    return `<button class="spot ${status.toLowerCase()}" aria-label="${esc(spot.label)}, ${status}, ${spot.category}" aria-pressed="${active}" type="button" data-action="select-spot:${esc(spot.id)}" ${status!=='Available'?'disabled':''} ${(!match(query,spot.label)||category&&category!==spot.category)?'hidden':''}>${esc(spot.label)}${icon(active?'check':spot.category==='Electric'?'bolt':'car')}</button>`;
  }).join('')}</div>`;
  return `<div class="map-scroll" style="--slots:${count}" tabindex="0" aria-label="Scrollable parking map">${row(sorted.slice(0,count))}<div class="lane"><span>→</span> ONE WAY <span>→</span></div>${row(sorted.slice(count))}</div>`;
}
const legend = (spots,statusOf) => `<div class="legend">${spotStatuses.map((status,i)=>`<span><i class="dot" style="color:${['var(--green)','var(--red)','var(--amber)'][i]}"></i>${status} (${spots.filter(spot=>statusOf(spot)===status).length})</span>`).join('')}</div>`;
const floorTabs = area => `<div class="pillbar" aria-label="Parking floors">${Array.from({length:area?.floors||1},(_,i)=>btn(floorName(i),'floor:'+i,'btn '+(floor===i?'primary':''))).join('')}</div>`;
const floorspots = () => state.spots.filter(spot=>spot.area===areaId && Number(spot.floor)===floor);
const mapCard = (title,spots,statusOf) => `<section class="card"><div class="inline between"><h2>${title}</h2>${floorTabs(areaFor(areaId))}</div>${legend(spots,statusOf)}${filteredMap(spots,statusOf,filters.query,filters.category,filters.sort==='Descending')}</section>`;
function parking() {
  const spots=floorspots(), area=areaFor(areaId);
  const statusOf=spot=>spot.status;
  const matching=spots.filter(spot=>statusOf(spot)==='Available' && match(filters.query,spot.label) && (!filters.category||spot.category===filters.category));
  const current=matching.find(spot=>spot.id===selected)||matching[0];
  if(current) selected=current.id;
  const bookingLink=current?`reservation.html?${new URLSearchParams({spot:current.id,date:bookingDate,start:bookingStart,end:bookingEnd})}`:'';
  return heading('Find your perfect space','Check availability for the selected date and time, compare rates, and reserve a space.','<small>Live inventory</small>')+
  `<div class="card filter" id="parking-filter">${select('Location','area',areaOptions(),areaId)}${field('Date','date','date',bookingDate,'min="'+day()+'" required')}${field('Arrival','start','time',bookingStart)}${field('Departure','end','time',bookingEnd)}
  ${select('Category','category',[['','All categories'],...categories],filters.category)}${field('Space','query','search',filters.query,'placeholder="e.g. A-07"')}${select('Sort','sort',['Ascending','Descending'],filters.sort)}</div>
  ${params.get('location')&&!state.areas.some(item=>match(params.get('location'),item.name,item.address))?`<p class="notice">No location matched “${esc(params.get('location'))}”. Browse the available locations below.</p>`:''}
  ${availabilityLoading?'<p class="notice">Checking availability…</p>':availabilityError?`<p class="notice error">${esc(availabilityError)}</p>`:''}
  ${!slotValid()?'<p class="notice error">Departure must be later than arrival.</p>':''}
  <div class="grid map-split">${mapCard('Parking availability',spots,statusOf)}<section class="card stack">${current?`<div class="inline between"><h2>Space ${esc(current.label)}</h2>${badge('Available')}</div>${img(areaPhoto(area),'Parking facility')}
  <div class="rows"><div><span>Location</span><b>${areaName(current.area)}</b></div><div><span>Category</span><b>${esc(current.category)}</b></div><div><span>Level</span><b>${floorName(current.floor)}</b></div></div><strong>${money(rate(current))} / hour</strong>${slotValid()&&!availabilityLoading&&!availabilityError?link(state.profile?bookingLink:'login.html',state.profile?'Reserve this space':'Sign in to reserve','btn primary block','calendar'):''}`:'<p class="empty">Select a green space on the map to see its details.</p>'}</section></div>
  <h2 style="margin-bottom:12px">Nearby parking locations</h2><div class="grid three">${state.areas.map(item=>{
    const inventory=state.spots.filter(spot=>spot.area===item.id);
    return `<article class="card location">${img(areaPhoto(item),item.name)}<div><h3>${esc(item.name)}</h3><small>${esc(item.address)}</small><p><b>${inventory.filter(spot=>statusOf(spot)==='Available').length}</b> / ${inventory.length} available</p>${btn('Select location','area:'+item.id,'btn block')}</div></article>`;
  }).join('')}</div>`;
}
function chart(values, labels, title, bars=false) {
  const high=Math.max(...values,1);
  const points=values.map((value,i)=>[45+i*(510/Math.max(1,values.length-1)),146-value/high*116]);
  const line=points.map(p=>p.join(',')).join(' ');
  return `<svg class="chart" viewBox="0 0 600 176" role="img" aria-label="${esc(title)}"><title>${esc(title)}. ${values.map((value,i)=>labels[i]+': '+value).join(', ')}</title>
  ${[0,1,2,3,4].map(i=>`<line x1="42" y1="${26+i*30}" x2="567" y2="${26+i*30}" stroke="#dce5ec"/><text x="36" y="${30+i*30}" text-anchor="end">${Math.round(high*(1-i/4))}</text>`).join('')}
  ${bars?points.map(([x,y])=>`<rect x="${x - 10}" y="${y}" width="20" height="${146-y}" rx="3" fill="#009d66"/>`).join(''):`<polygon points="45,146 ${line} ${points.at(-1)[0]},146" fill="#d4f3e4"/><polyline points="${line}" fill="none" stroke="#00a66c" stroke-width="3"/>${points.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="4" fill="white" stroke="#00a66c" stroke-width="2"/>`).join('')}`}
  ${points.map(([x],i)=>`<text x="${x}" y="165" text-anchor="middle">${esc(labels[i])}</text>`).join('')}</svg>`;
}
function reservationTable(items, admin=false, actions=true) {
  return table(['Reservation','Location','Space','Vehicle plate','Date','Time','Amount','Status',...(actions?['Actions']:[])],items.map(item=>{
    const spot=spotFor(item.spot);
    return [esc(item.id),esc(item.areaName||areaFor(spot?.area)?.name||'Archived'),esc(item.label||spot?.label||'Archived'),esc(item.plate),dateText(item.date),windowText(item),money(item.amount),badge(item.status),
      ...(actions?[`<div class="inline">${!admin&&item.status==='Upcoming'?btn('Check in','entry:'+item.id)+btn('Cancel','cancel:'+item.id,'btn danger'):''}${!admin&&item.status==='Active'?btn('Extend','extend:'+item.id)+btn('Check out','exit:'+item.id):''}${admin?btn('Details','details:'+item.id):''}</div>`]:[])];
  }));
}
function dashboard() {
  const active=state.reservations.filter(item=>item.status==='Active');
  const upcoming=state.reservations.filter(item=>item.status==='Upcoming').sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))[0];
  const current=active[0];
  const completed=state.reservations.filter(item=>item.status==='Completed');
  const reservationCard=(title,item,actions)=>`<section class="card"><div class="inline between"><h2>${icon('calendar')} ${title}</h2>${item?badge(item.status):''}</div>${item?`<div class="location" style="margin-top:8px">${img(areaPhoto(areaFor(spotFor(item.spot)?.area)),'Parking location')}<div><h3>${areaName(spotFor(item.spot)?.area)}</h3><small>${dateText(item.date)}</small><p><span class="plate">${esc(spotFor(item.spot)?.label||'Archived')}</span> &nbsp; ${esc(item.plate)}</p></div></div><div class="rows"><div><span>Parking window</span><b>${windowText(item)}</b></div><div><span>Estimated price</span><b>${money(item.amount)}</b></div></div>${actions}`: '<p class="empty">No reservation in this category.</p>'}</section>`;
  return heading('Welcome back, '+esc(state.profile.name.split(' ')[0]),'Manage your parking, reservations, and vehicles in one place.',link('parking.html','Reserve a space','btn primary','calendar'))+
  metrics([['car','Available spaces',sums().available],['calendar','Active reservations',active.length],['clock','Booked hours (completed)',completed.reduce((sum,item)=>sum+durationHours(item.startAt,item.endAt),0).toFixed(1)],['card','Total spent',money(paidTotal())]])+
  `<div class="grid split">${mapCard('Parking availability',floorspots(),spot=>effective(spot))}${reservationCard('Active reservation',current,current?btn('Extend time','extend:'+current.id,'btn primary','clock')+' '+btn('Check out','exit:'+current.id):'')}</div>
  <div class="grid split"><section class="card"><h2>${icon('chart')} Parking activity</h2><small>Your reservations by status</small>${chart(reservationStatuses.map(status=>state.reservations.filter(r=>r.status===status).length),reservationStatuses,'Your reservation counts',true)}</section>
  ${reservationCard('Upcoming reservation',upcoming,link('reservations.html','View reservations'))}</div><section class="card"><h2>Recent activity</h2>${reservationTable(state.reservations.slice(0,6),false,false)}</section>`;
}
function booking() {
  const initial=spotFor(selected);
  const area=areaFor(areaId || initial?.area);
  const options=state.spots.filter(spot=>spot.area===area?.id && effective(spot,bookingDate,bookingStart,bookingEnd)==='Available');
  const spot=options.find(item=>item.id===selected)||options[0];
  if(spot) selected=spot.id;
  const duration=Math.max(0,hours(bookingStart,bookingEnd))||0;
  const quote=duration*(spot?rate(spot):0);
  return heading('Reserve your parking space','Book ahead and see your estimated parking cost before confirming.')+
  `<div class="steps"><b>1 &nbsp; Choose a space</b><span>2 &nbsp; Reservation details</span><span>3 &nbsp; Confirmation</span></div>
  <div class="grid split"><form class="card stack" id="booking-form"><h2>${icon('calendar')} Reservation details</h2>
  <div class="form-grid">${field('Reservation date','date','date',bookingDate,'required min="'+day()+'"')}${select('Parking location','area',areaOptions(),area?.id)}</div>
  <div class="form-grid">${field('Arrival time','start','time',bookingStart)}${field('Departure time','end','time',bookingEnd)}</div>
  ${availabilityLoading?'<p class="notice">Checking availability…</p>':availabilityError?`<p class="notice error">${esc(availabilityError)}</p>`:''}
  ${!slotValid()?'<p class="notice error">Departure must be later than arrival.</p>':''}
  ${select('Select vehicle','vehicle',state.vehicles.map(item=>[item.id,item.name+' — '+item.plate]),bookingVehicle)}
  ${state.vehicles.length?'':link('vehicles.html','Add a vehicle')}
  ${select('Choose an available space','spot',options.map(item=>[item.id,item.label+' · '+item.category+' · '+money(rate(item))+'/hr']),spot?.id)}
  ${options.length?'':'<p class="empty">No spaces available for these details.</p>'}<p id="booking-error" role="alert"></p></form>
  <section class="card">${img(area?.id==='central'?'garage':areaPhoto(area),'Parking facility')}<h2>${esc(area?.name || 'Choose a location')}</h2><p class="muted">${esc(area?.address)}</p>
  <div class="rows"><div><span>Parking space</span><strong>${esc(spot?.label||'—')}</strong></div><div><span>Date</span><strong>${dateText(bookingDate)}</strong></div><div><span>Duration</span><strong>${Number(duration.toFixed(2))} hr</strong></div><div><span>Hourly rate</span><strong>${spot?money(rate(spot)):'—'}</strong></div></div>
  <div class="total"><span>Estimated total</span><span>${money(quote)}</span></div>
  <button type="submit" form="booking-form" class="btn primary block" ${!spot||!state.vehicles.length||duration<=0||availabilityLoading||availabilityError?'disabled':''}>Confirm reservation</button><p class="muted" style="margin-top:10px">Your reservation is saved by the server. Pay at the parking facility after check-out. No online payment is taken.</p></section></div>`;
}
function reservations(admin=false) {
  const items=state.reservations.filter(item=>(!filters.status||filters.status===item.status) && match(filters.query,item.id,item.plate,areaFor(spotFor(item.spot)?.area)?.name,spotFor(item.spot)?.label));
  return heading(admin?'Manage reservations':'Your parking reservations','Review upcoming bookings, active sessions, and completed visits.',link('parking.html','Find parking','btn primary','search'))+
  metrics([['calendar','Upcoming',state.reservations.filter(x=>x.status==='Upcoming').length],['clock','Active',state.reservations.filter(x=>x.status==='Active').length],['check','Completed',state.reservations.filter(x=>x.status==='Completed').length]])+
  `<section class="card"><h2>Reservation history</h2><div class="filter" id="list-filter">${field('Search reservations','query','search',filters.query,'placeholder="Reservation, location or plate"')}${select('Status','status',[['','All statuses'],...reservationStatuses],filters.status)}</div>${reservationTable(items,admin)}</section>`;
}
function vehicles() {
  return heading('Your garage, connected.','Manage the vehicles and plates linked to your parking.',btn('Add vehicle','vehicle-new','btn primary','plus'))+
  `<div class="notice"><strong>Your license plate is your parking pass.</strong><p>Add the plate you plan to use when booking a space.</p></div>
  <div class="grid three">${state.vehicles.map((item,i)=>`<article class="card stack">${item.image?img(item.image,item.name,'photo vehicle-photo'):`<div class="photo vehicle-photo" style="display:grid;place-items:center"><span class="tile">${icon('car')}</span></div>`}
  <div class="inline between"><h2>${esc(item.name)}</h2>${i===0?'<span class="badge available">Default vehicle</span>':''}</div><p class="muted">${esc(item.color)} · ${esc(item.category)}</p><div><span class="plate">${esc(item.plate)}</span></div><div class="inline">${btn('Edit details','vehicle-edit:'+item.id)}${btn('Delete','vehicle-delete:'+item.id,'btn danger')}</div></article>`).join('')}
  <div class="card" style="border-style:dashed;display:grid;place-items:center;min-height:180px">${btn('Add another vehicle','vehicle-new','btn','plus')}</div></div>
  <section class="card"><h2>Seamless entry, every time.</h2><div class="grid three" style="margin:14px 0 0"><p><b>1. Add your vehicle</b><br>Enter your model and license plate.</p><p><b>2. Reserve with your plate</b><br>Select the vehicle when you book.</p><p><b>3. Manage your session</b><br>Check in or out through Reservations.</p></div></section>`;
}
const paidTotal=()=>state.payments.filter(item=>item.status==='Paid').reduce((sum,item)=>sum+item.amount,0);
function payments() {
  const paid=state.payments.filter(item=>item.status==='Paid');
  const monthly=paid.filter(item=>item.date.slice(0,7)===day().slice(0,7));
  const items=state.payments.filter(item=>(!filters.status||item.status===filters.status)&&match(filters.query,item.id,item.areaName));
  const average=monthly.reduce((sum,item)=>sum+item.amount,0);
  const last=paid.slice(0,5).reverse();
  return heading('Every payment, crystal clear.','Review parking rates, receipts and payment records. Cash is recorded by administrators; no online charges are made.',btn('Export history','export-payments','btn','download'))+
  metrics([['card','Total spent',money(paidTotal())],['chart','This month',money(average)],['check','Successful payments',paid.length]])+
  `<div class="grid split"><section class="card"><h2>Payment history</h2><div class="filter" id="list-filter">${field('Search transactions','query','search',filters.query,'placeholder="Location or transaction ID"')}${select('Status','status',[['','All statuses'],'Paid','Pending','Refunded'],filters.status)}</div>
  ${table(['Transaction ID','Location','Date','Amount','Status','Payment record'],items.map(item=>[esc(item.id),esc(item.areaName),dateText(item.date),money(item.amount),badge(item.status),btn(item.status==='Paid'?'Receipt':'Record','receipt:'+item.id,'btn','download')]))}</section>
  <div class="stack"><section class="card"><h2>Recent spending</h2>${last.length?chart(last.map(x=>x.amount),last.map(x=>x.date.slice(5)),'Recent paid transactions in USD',true):'<p class="empty">No paid transactions yet.</p>'}</section>
  <section class="card"><h2>Hourly pricing</h2>${table(['Location','Category','Rate'],state.spots.map(item=>[areaName(item.area),esc(item.label+' · '+item.category),money(rate(item))]))}</section></div></div>`;
}
function settings() {
  const p=state.profile;
  const passwordField=(label,name)=>field(label,name,'password','','required minlength="12" maxlength="128" autocomplete="'+(name==='currentPassword'?'current-password':'new-password')+'"');
  return heading('Your account','Manage your real Parkwise account.')+
    `<div class="grid split"><section class="card"><form id="profile-form" class="stack"><h2>Personal information</h2>
      ${field('Full name','name','text',p.name,'required maxlength="100" autocomplete="name"')}
      ${field('Email','email','email',p.email,'required maxlength="254" autocomplete="email"')}
      <p>Role: <b>${isAdmin()?'Administrator':'Driver'}</b></p>
      ${passwordField('Current password','currentPassword')}
      <button type="submit" class="btn primary">Save profile</button><p id="profile-error" role="alert"></p>
    </form></section><section class="card"><form id="password-form" class="stack"><h2>Change password</h2>
      ${passwordField('Current password','currentPassword')}${passwordField('New password','newPassword')}${passwordField('Confirm new password','confirm')}
      <button type="submit" class="btn primary">Change password</button><p id="password-error" role="alert"></p>
      <p class="muted">Use a unique password of 12–128 characters. Changing it signs you out of the current session.</p>
    </form></section></div><section class="card"><p class="muted">Email-based password recovery and notification delivery are not configured.</p>${btn('Sign out','sign-out','btn')}</section>`;
}

function parkingAdmin() {
  const items=state.spots.filter(spot=>(!filters.area||spot.area===filters.area)&&(!filters.status||effective(spot)===filters.status)&&(!filters.category||spot.category===filters.category)&&match(filters.query,spot.label,areaFor(spot.area)?.name));
  const pageCount=Math.max(1,Math.ceil(items.length/10));
  localPage=Math.min(localPage,pageCount);
  const visible=items.slice((localPage-1)*10,localPage*10);
  const edit=spotFor(filters.edit);
  const inventory=`<div class="card"><div class="inline between"><h2>Parking space inventory</h2><div class="pillbar">${btn('Table','inventory-table','btn '+(!gridMode?'primary':''))}${btn('Grid','inventory-grid','btn '+(gridMode?'primary':''))}</div></div>
  <div class="filter" id="list-filter">${select('Location','area',[['','All locations'],...areaOptions()],filters.area)}${field('Search spaces','query','search',filters.query,'placeholder="Space number"')}${select('Status','status',[['','All statuses'],...spotStatuses],filters.status)}${select('Category','category',[['','All categories'],...categories],filters.category)}</div>
  ${gridMode&&visible.length?`<div class="grid three">${visible.map(spot=>`<div class="card stack"><b>${esc(spot.label)} · ${areaName(spot.area)}</b><span>${badge(effective(spot))}</span><small>${esc(spot.category)} · ${money(rate(spot))}/hr</small>${btn('Edit','spot-edit:'+spot.id)}</div>`).join('')}</div>`:table(['Space ID','Location','Floor','Category','Status','Hourly rate','Actions'],visible.map(spot=>[esc(spot.label),areaName(spot.area),floorName(spot.floor),esc(spot.category),badge(effective(spot)),money(rate(spot)),btn('Edit','spot-edit:'+spot.id)+' '+btn('Delete','spot-delete:'+spot.id,'btn danger')]))}
  <div class="inline between" style="margin-top:11px"><small>${items.length} matching spaces · Page ${localPage} of ${pageCount}</small><div class="inline">${localPage>1?btn('Previous','inventory-page:'+(localPage-1)):''}${localPage<pageCount?btn('Next','inventory-page:'+(localPage+1)):''}</div></div></div>`;
  return heading('Every space, under control.','Manage parking spaces, availability, categories, and rates across your facilities.',btn('Add parking space','spot-new','btn primary','plus'))+
  metrics([['parking','Total spaces',state.spots.length],...categories.map((category,i)=>[[ 'car','bolt','parking'][i],category,state.spots.filter(spot=>spot.category===category).length])])+
  (edit?`<div class="grid map-split">${inventory}<section class="card"><h2>Edit space ${esc(edit.label)}</h2><form id="spot-edit-form" class="stack">${spotFields(edit)}<button type="submit" class="btn primary">Save changes</button>${btn('Cancel','spot-close')}</form></section></div>`:inventory);
}
function spotFields(spot={}) {
  const fixed=Boolean(spot.id);
  return `${fixed?'<p class="muted">Location and floor cannot be changed on an existing space.</p>':select('Location','area',areaOptions(),spot.area)}${field('Space number','label','text',spot.label,'required maxlength="16"')}
  ${fixed?'':field('Floor number','floor','number',0,'required min="0" max="19" step="1"')}${select('Category','category',categories,spot.category)}
  ${fixed?select('Base status','status',spotStatuses,spot.baseStatus):'<p class="muted">New spaces start as Available.</p>'}
  ${field('Hourly rate (USD)','hourlyRate','number',fixed?rate(spot):3,'required min="0" max="999999.99" step="0.01"')}`;
}

function adminList(kind) {
  const definitions={
    users:{title:'Manage users',description:'Review registered accounts and manage their access roles. Accounts are created through registration.',headers:['Name','Email','Role','Actions'],rows:state.users.map(x=>[x,[esc(x.name),esc(x.email),esc(x.role)]])},
    areas:{title:'Parking areas',description:'Manage locations, addresses and floors.',newLabel:'Add location',headers:['Location','Address','Floors','Spaces','Actions'],rows:state.areas.map(x=>[x,[esc(x.name),esc(x.address),esc(x.floors),state.spots.filter(s=>s.area===x.id).length]])},
    pricing:{title:'Pricing and tariffs',description:'The backend sets each parking space’s hourly rate individually.',headers:['Location','Space','Category','Hourly rate','Actions'],rows:state.spots.map(x=>[x,[areaName(x.area),esc(x.label),esc(x.category),money(rate(x))]])}
  };
  const config=definitions[kind];
  return heading(config.title,config.description,config.newLabel?btn(config.newLabel,'record-new:'+kind,'btn primary','plus'):'')+
  `<section class="card"><div class="filter" id="list-filter">${field('Search records','query','search',filters.query,'placeholder="Search this list"')}</div>
  ${table(config.headers,config.rows.filter(([,cells])=>match(filters.query,...cells)).map(([item,cells])=>kind==='users'?[...cells,String(state.profile.id)===item.id?'Your account':btn('Edit role','user-role:'+item.id)]:[...cells,kind==='pricing'?btn('Edit rate','record-edit:pricing:'+item.id):btn('Edit','record-edit:areas:'+item.id)+' '+btn('Delete','record-delete:areas:'+item.id,'btn danger')]))}</section>`;
}

function adminPayments() {
  const items=state.adminPayments.filter(item=>(!filters.status||filters.status===item.status)&&match(filters.query,item.id,item.userName,item.userEmail,item.areaName));
  return heading('Payment management','Record cash collected by an administrator, or record an already-completed external refund.')+
    `<div class="notice">This page records manual payments only. It does not charge a card or transfer money.</div>`+
    metrics([['card','Paid revenue',money(Number(state.summary.paidRevenue))],['clock','Pending amount',money(Number(state.summary.pendingAmount))]])+
    `<section class="card"><h2>All payment records</h2><div class="filter" id="list-filter">${field('Search records','query','search',filters.query,'placeholder="User, parking or payment ID"')}${select('Status','status',[['','All statuses'],'Pending','Paid','Refunded'],filters.status)}</div>${table(['Payment','Driver','Location','Amount','Status','Last update','Actions'],items.map(item=>[esc(item.id),esc(item.userName)+'<br><small>'+esc(item.userEmail)+'</small>',esc(item.areaName),money(item.amount),badge(item.status),esc(item.lastEventAt||item.createdAt||'—'),`<div class="inline">${item.status==='Pending'?btn('Confirm cash','payment-confirm:'+item.id,'btn primary'):item.status==='Paid'?btn('Record refund','payment-refund:'+item.id,'btn danger'):''}${btn('History','payment-history:'+item.id)}</div>`]))}</section>`;
}
function editUserRole(key) {
  const user=state.users.find(u=>u.id===key);
  if(!user||String(state.profile.id)===key)return;
  modal('Change account role',`<p>${esc(user.name)} · ${esc(user.email)}</p>`+select('Role','role',[['USER','Driver'],['ADMIN','Administrator']],user.role),
    data=>mutate('/admin/users/'+numericId(key)+'/role','PUT',{role:data.role},'Role updated.'));
}
function paymentAction(key,action) {
  const payment=state.adminPayments.find(p=>p.id===key);if(!payment)return;
  const confirm=action==='confirm-cash';
  modal(confirm?'Confirm cash received':'Record completed refund',
    `<p>Payment <b>#${esc(key)}</b> · ${money(payment.amount)}. ${confirm?'Only confirm after receiving the full cash amount.':'Only record after returning the full amount outside Parkwise.'}</p><label class="check"><input type="checkbox" name="acknowledge" required> I confirm that this transaction has actually taken place.</label>`,
    async data=>{if(!data.acknowledge)throw new Error('Please confirm the transaction first.');await mutate('/admin/payments/'+numericId(key)+'/'+action,'POST',{},confirm?'Cash payment recorded.':'Refund recorded.');});
}
async function paymentHistory(key) {
  const events=await api('/admin/payments/'+numericId(key)+'/events');
  modal('Payment history #'+esc(key),table(['Action','Administrator','Date'],events.map(e=>[esc(e.action),esc(e.adminName),esc(e.recordedAt)]),'No manual transactions recorded.'),async()=>{});
}
function adminDashboard(analytics=false) {
  const totals=sums(), summary=state.summary;
  const counts=reservationStatuses.map(status=>state.reservations.filter(r=>r.status===status).length);
  const occupancy=`<section class="card"><h2>Current occupancy</h2><div class="inline" style="gap:20px;margin:14px 0"><div class="donut" style="--free:${totals.total?totals.available/totals.total*100:0}%;--used:${totals.total?(totals.available+totals.occupied)/totals.total*100:0}%"><strong>${totals.percent}%<small style="font-size:.72rem">In use</small></strong></div><div class="stack">${badge('Available')} ${totals.available}${badge('Occupied')} ${totals.occupied}${badge('Reserved')} ${totals.reserved}</div></div></section>`;
  return heading(analytics?'Turn parking data into better decisions.':'Your parking. Working smarter.', 'Live data from the parking management system.',`<div class="inline">${btn('Export report','export-report','btn','download')}${analytics?'':link('admin/parking-spots.html','Manage parking','btn primary','parking')}</div>`)+
  metrics([['parking','Total spaces',totals.total],['car','Available now',totals.available],['car','Occupied now',totals.occupied],['calendar','Total reservations',state.reservations.length],['card','Paid revenue',money(Number(summary.paidRevenue))],['clock','Pending amount',money(Number(summary.pendingAmount))]])+
  `<div class="grid split"><section class="card"><h2>Reservations by status</h2>${chart(counts,reservationStatuses,'Live reservation counts',true)}</section>${occupancy}</div>
  <div class="grid split"><section class="card"><h2>Recent reservations</h2>${reservationTable(state.reservations.slice(0,5),true,false)}</section><section class="card"><h2>Recent vehicle activity</h2>${activityTable(state.activity.slice(0,5),true)}</section></div>`;
}
const activityTable=(items,compact=false)=>table(compact?['Plate','Direction','Time']:['Timestamp','Reservation','Plate','Direction'],items.map(item=>compact?[esc(item.plate),esc(item.direction),esc(item.timestamp.replace('T',' '))]:[esc(item.timestamp.replace('T',' ')),esc(item.reservationId),esc(item.plate),esc(item.direction)]));

// PARKWISE_AI_GATEWAY_V1
let aiResult = null;
let aiBusy = false;
function aiResultPanel() {
  if (!aiResult) return '';
  if (aiResult.error) return `<p class="notice error">${esc(aiResult.error)}</p>`;
  const result = aiResult, b = result.backend, d = b?.data;
  const decision = b?.sent && typeof d?.authorized === 'boolean';
  const label = decision ? (d.authorized ? 'Access granted' : 'Access denied') :
    (!result.success ? 'No plate detected' : 'Manual verification required');
  const message = d?.message || d?.error || b?.message || b?.error || result.message;
  const confidence = typeof result.detection_confidence === 'number' ?
    (100 * result.detection_confidence).toFixed(2) + '%' : '—';
  return `<div class="card stack" role="status">
    <h3>${esc(label)}</h3>
    <p><strong>Entered plate:</strong> ${esc(result.plate || '—')}</p>
    <p><strong>YOLO detection confidence:</strong> ${esc(confidence)}</p>
    ${d?.parkingSpot ? `<p><strong>Parking spot:</strong> ${esc(d.parkingSpot)}</p>` : ''}
    <p>${esc(message || '')}</p>
  </div>`;
}
function plates() {
  return heading('Plate recognition','Upload a vehicle image and verify the reservation.')+
    `<section class="card stack"><h2>check-in</h2>
      <form id="ai-upload-form" class="stack">
        <label>Vehicle image (JPG or PNG, max 5 MB)
          <input name="image" type="file" accept="image/jpeg,image/png" required>
        </label>
        <label>License plate <input name="plate" type="text" required minlength="2" maxlength="20" placeholder="TN3266"></label>
        <label><input name="verified" type="checkbox" required> I verified the plate on this image.</label>
        <button type="submit" class="btn primary" ${aiBusy?'disabled':''}>${aiBusy?'Analyzing…':'Detect plate and check in'}</button>
      </form>
      <div id="ai-result" aria-live="polite">${aiResultPanel()}</div>
    </section>
    <section class="card"><h2>Recorded events</h2><div class="filter" id="list-filter">${field('Search plates','query','search',filters.query,'placeholder="Plate or direction"')}</div>${activityTable(state.activity.filter(item=>match(filters.query,item.plate,item.direction)))}</section>`;
}

async function submitAiUpload(event) {
  event.preventDefault();
  if (aiBusy) return;
  const form = event.target;
  const file = form.elements.image.files[0];
  const plate = form.elements.plate.value.trim().toUpperCase();
  aiResult = null;
  try {
    if (!isAdmin()) throw new Error('Administrator access is required.');
    if (!file || !['image/jpeg','image/png'].includes(file.type) || file.size > 5*1024*1024)
      throw new Error('Select a JPG or PNG image under 5 MB.');
    if (!/^[A-Z0-9]{2,20}$/.test(plate)) throw new Error('Enter 2–20 letters or digits.');
    if (!form.elements.verified.checked) throw new Error('Verify the plate manually.');
    aiBusy = true;
    form.querySelector('button').disabled = true;
    form.querySelector('button').textContent = 'Analyzing…';
    const encoded = await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result).split(',')[1]);
      reader.onerror=()=>reject(new Error('Could not read the file.'));
      reader.readAsDataURL(file);
    });
    aiResult = await api('/admin/ai/recognize','POST',{image:encoded,mime:file.type,plateNumber:plate});
    try { await refreshData(); } catch(error) {
      if (!sessionFailure(error)) toast('AI response received. Refresh to update history.');
    }
  } catch(error) {
    if (!sessionFailure(error)) aiResult = {error:errorText(error)};
  } finally { aiBusy = false; render(); }
}

function editVehicle(key) {
  const vehicle=vehicleFor(key);
  modal(vehicle?'Edit vehicle':'Add a vehicle',
    field('Vehicle model','name','text',vehicle?.name,'required maxlength="100"')+
    field('Color','color','text',vehicle?.color,'required maxlength="60"')+
    field('License plate','plate','text',vehicle?.plate,'required minlength="2" maxlength="20"')+
    select('Category','category',categories,vehicle?.category), async data=>{
      const payload={name:data.name.trim(),color:data.color.trim(),plate:data.plate.trim(),category:data.category};
      const endpoint=vehicle?'/vehicles/'+numericId(key):'/vehicles';
      await mutate(endpoint,vehicle?'PUT':'POST',payload,vehicle?'Vehicle updated.':'Vehicle added.');
    });
}
async function saveSpot(data,spot) {
  const payload={label:data.label.trim(),category:data.category,hourlyRate:Number(data.hourlyRate)};
  if(spot) {
    if(!spot.baseStatus) throw new Error('Update ParkingResource.java and rebuild the backend before editing spaces.');
    payload.status=data.status;
    await mutate('/admin/spots/'+numericId(spot.id),'PUT',payload,'Parking space updated.');
  } else {
    payload.areaId=numericId(data.area); payload.floor=Number(data.floor);
    await mutate('/admin/spots','POST',payload,'Parking space added.');
  }
}
function editRecord(kind,key) {
  if(kind==='pricing'){
    const spot=spotFor(key);
    if(!spot)return;
    modal('Edit hourly rate',`<p>${areaName(spot.area)} · ${esc(spot.label)}</p>`+field('Hourly rate (USD)','hourlyRate','number',rate(spot),'required min="0" max="999999.99" step="0.01"'),
      data=>saveSpot({label:spot.label,category:spot.category,status:spot.baseStatus,hourlyRate:data.hourlyRate},spot));
    return;
  }
  if(kind!=='areas')return;
  const area=areaFor(key);
  const content=field('Location name','name','text',area?.name,'required maxlength="100"')+field('Street address','address','text',area?.address,'required maxlength="180"')+
    field('Floors (including ground floor)','floors','number',area?.floors??1,'required min="1" max="20" step="1"');
  modal(area?'Edit parking area':'Add parking area',content,async data=>{
    await mutate(area?'/admin/areas/'+numericId(key):'/admin/areas',area?'PUT':'POST',{name:data.name.trim(),address:data.address.trim(),floors:Number(data.floors)},'Parking area saved.');
  });
}

function download(filename, rows) {
  const cell=value=>{
    const raw=String(value??'');
    const safe=/^[=+\-@\t\r]/.test(raw)?"'"+raw:raw;
    return '"'+safe.replace(/"/g,'""')+'"';
  };
  const blob=new Blob([rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const anchor=document.createElement('a');
  anchor.href=url;
  anchor.download=filename;
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function changeReservation(action,key) {
  const item=state.reservations.find(record=>record.id===key);
  if(!item)return;
  if(action==='details') {
    modal('Reservation '+esc(item.id),`<div class="rows"><div><span>Location</span><b>${esc(item.areaName)}</b></div><div><span>Plate</span><b>${esc(item.plate)}</b></div><div><span>Status</span>${badge(item.status)}</div><div><span>Amount</span><b>${money(item.amount)}</b></div></div>`,async()=>{});
    return;
  }
  if(adminPage())return;
  const actions={cancel:'cancel',entry:'check-in',exit:'check-out',extend:'extend'};
  const titles={cancel:'Cancel reservation',entry:'Check in',exit:'Check out',extend:'Extend parking time'};
  const content=action==='extend'?field('New departure date and time','endAt','datetime-local',item.endAt):`<p>Confirm ${titles[action].toLowerCase()} for reservation <strong>${esc(item.id)}</strong>.</p>`;
  modal(titles[action],content,async data=>{
    await mutate(reservationPath(item,actions[action]),'POST',action==='extend'?{endAt:data.endAt}:undefined,
      {cancel:'Reservation cancelled.',entry:'Checked in.',exit:'Session completed. Payment record created (pending).',extend:'Parking time extended.'}[action]);
  });
}
function deleteRecord(kind,key) {
  if(!['vehicles','spots','areas'].includes(kind))return;
  const record=state[kind].find(item=>item.id===key);
  if(!record)return;
  modal('Delete '+esc(record.name||record.label),'<p>Remove this record from the database? Linked reservations may prevent deletion.</p>',async()=>{
    const endpoint=(kind==='vehicles'?'/vehicles/':'/admin/'+kind+'/')+numericId(key);
    await mutate(endpoint,'DELETE',undefined,'Record deleted.');
    if(filters.edit===key){delete filters.edit;render();}
  });
}

function actionHandler(event) {
  const control=event.target.closest('[data-action]');
  if(!control) return;
  const [action,key,extra]=control.dataset.action.split(':');
  const handlers={
    menu:()=>{ const open=$('#sidebar').classList.toggle('open'); control.setAttribute('aria-expanded',open); },
    notifications:()=>modal('Notifications','<p>Notification delivery is not implemented in the backend.</p>',async()=>{}),
    'sign-out':async()=>{await api('/auth/logout','POST',{});state.profile=null;loginRedirect();},

    password:()=>{const input=$(`[name="${key}"]`);input.type=input.type==='password'?'text':'password';control.textContent=input.type==='password'?'Show':'Hide';},
    floor:()=>{floor=Number(key);selected='';render();},
    area:()=>{areaId=key;floor=0;selected='';render();},
    'select-spot':()=>{
      if(page==='dashboard') location.href=base+'parking.html?'+new URLSearchParams({area:spotFor(key).area,spot:key});
      else { selected=key;render(); }
    },
    'vehicle-new':()=>editVehicle(),
    'vehicle-edit':()=>editVehicle(key),
    'vehicle-delete':()=>deleteRecord('vehicles',key),
    'spot-new':()=>modal('Add parking space',spotFields(),data=>saveSpot(data)),
    'spot-edit':()=>{filters.edit=key;render();},
    'spot-close':()=>{delete filters.edit;render();},
    'spot-delete':()=>deleteRecord('spots',key),
    'inventory-page':()=>{localPage=Number(key);render();},
    'inventory-table':()=>{gridMode=false;render();},
    'inventory-grid':()=>{gridMode=true;render();},
    'user-role':()=>editUserRole(key),
    'payment-confirm':()=>paymentAction(key,'confirm-cash'),
    'payment-refund':()=>paymentAction(key,'record-refund'),
    'payment-history':()=>paymentHistory(key),
    'record-new':()=>editRecord(key),
    'record-edit':()=>editRecord(key,extra),
    'record-delete':()=>deleteRecord(key,extra),

    'export-payments':()=>download('parkwise-payments.csv',[['Transaction','Location','Date','Amount USD','Status'],...state.payments.map(p=>[p.id,p.areaName,p.date,p.amount,p.status])]),
    'export-report':()=>{const stats=sums();download('parkwise-report.csv',[['Metric','Value'],['Total spaces',stats.total],['Available',stats.available],['Occupied',stats.occupied],['Reserved',stats.reserved],['Reservations',state.reservations.length],['Revenue USD',Number(state.summary?.paidRevenue??paidTotal())]]);},
    receipt:async()=>{const p=await api('/payments/'+numericId(key)+'/receipt');download('parkwise-receipt-'+p.id+'.csv',[['Parking payment record','Reservation','Location','Plate','Space','Amount','Currency','Status','Date'],[p.id,p.reservationId,p.areaName,p.plate,p.label,p.amount,p.currency,p.status,p.createdAt]]);}

  };
  if(['cancel','entry','exit','extend','details'].includes(action)) changeReservation(action,key);
  else { const handler=handlers[action];if(handler) Promise.resolve().then(handler).catch(error=>{if(!sessionFailure(error))toast(errorText(error));}); }
}
function changeFilters(event) {
  const target=event.target;
  if(!target.name) return;
  if(target.closest('#parking-filter,#booking-form')) {
    if(target.type==='search'||!target.checkValidity()) return;
    const value=target.value;
    switch(target.name) {
      case 'area': areaId=value; floor=0; selected=page==='reservation'?(state.spots.find(spot=>spot.area===value)?.id||''):'';break;
      case 'date': bookingDate=value;break;
      case 'start': bookingStart=value;break;
      case 'end': bookingEnd=value;break;
      case 'spot': selected=value;break;
      case 'vehicle': bookingVehicle=value;break;
      default: filters[target.name]=value;
    }
    if(['date','start','end'].includes(target.name)) {selected='';refreshAvailability();}
    else render();
  } else if(target.closest('#list-filter')&&target.type!=='search') {
    filters[target.name]=target.value;
    localPage=1;
    render();
  }
}
async function submitHandler(event) {
  if(event.target.id==='ai-upload-form') return submitAiUpload(event);
  const form=event.target;
  if(!['auth-form','booking-form','spot-edit-form','profile-form','password-form'].includes(form.id))return;
  event.preventDefault();
  if(busy)return;
  const data=formData(form);
  const button=$('button[type=submit]',form)||$('button[form=booking-form]');
  if(button)button.disabled=true;
  busy=true;
  try {
    if(form.id==='auth-form') {
      if(page==='register'&&data.password!==data.confirm) throw new Error('Passwords do not match.');
      if(data.password.length<12||data.password.length>128)throw new Error('Use 12 to 128 characters.');
      const payload={email:data.email.trim(),password:data.password};
      if(page==='register')payload.name=data.name.trim();
      const profile=await api('/auth/'+(page==='register'?'register':'login'),'POST',payload);
      state.profile=profile;
      location.href=base+(profile.role==='ADMIN'?'admin/dashboard.html':'dashboard.html');
    }
    if(form.id==='booking-form') {
      if(availabilityLoading||availabilityError||!slotValid())throw new Error('Check the availability and reservation dates first.');
      const spot=spotFor(data.spot);
      if(!spot||spot.area!==data.area||spot.status!=='Available'||!vehicleFor(data.vehicle))throw new Error('Choose an available space and a registered vehicle.');
      await api('/reservations','POST',{spotId:numericId(data.spot),vehicleId:numericId(data.vehicle),startAt:data.date+'T'+data.start,endAt:data.date+'T'+data.end});
      location.href=base+'reservations.html';
    }
    if(form.id==='spot-edit-form') {await saveSpot(data,spotFor(filters.edit));}
    if(form.id==='profile-form') {
      state.profile=await api('/auth/me','PUT',{name:data.name.trim(),email:data.email.trim(),currentPassword:data.currentPassword});
      render();toast('Profile saved.');
    }
    if(form.id==='password-form') {
      if(data.newPassword!==data.confirm)throw new Error('New passwords do not match.');
      await api('/auth/password','POST',{currentPassword:data.currentPassword,newPassword:data.newPassword});
      state.profile=null;loginRedirect();
    }
  } catch(error) {
    if(form.id==='auth-form') {$('#auth-message').textContent=errorText(error);}
    else if(!sessionFailure(error)) {
      if(form.id==='booking-form')$('#booking-error').textContent=errorText(error);
      else if(form.id==='profile-form')$('#profile-error').textContent=errorText(error);
      else if(form.id==='password-form')$('#password-error').textContent=errorText(error);
      else toast(errorText(error));
    }
  } finally {busy=false;if(button)button.disabled=false;}
}

function globalSearch(event) {
  const input=event.target;
  if(input.type==='search'&&input.name==='query'&&input.closest('#list-filter,#parking-filter')) {
    filters.query=input.value;
    localPage=1;
    const position=input.selectionStart;
    render();
    const replacement=$('input[name=query]');
    replacement.focus({preventScroll:true});
    replacement.setSelectionRange(position,position);
    return;
  }
  if(input.id!=='global-search') return;
  const box=$('#global-results');
  const query=input.value.trim();
  if(!query) { box.hidden=true; return; }
  const results=[
    ...[...driverNav,...(isAdmin()?adminNav:[])].map(([path,title])=>[path+'.html',title]),
    ...state.areas.map(area=>['parking.html?area='+encodeURIComponent(area.id),area.name,area.address]),
    ...state.vehicles.map(v=>['vehicles.html',v.name+' · '+v.plate]),
    ...state.reservations.map(r=>['reservations.html',r.id+' · '+r.plate])
  ].filter(([,title,address])=>match(query,title,address)).slice(0,8);
  box.innerHTML=results.length?results.map(([path,title])=>link(path,esc(title),'')).join(''):'<p class="empty">No matching results.</p>';
  box.hidden=false;
}
const views={
  index:landing,login:auth,register:auth,forgot:auth,dashboard,parking,reservation:booking,reservations:()=>reservations(),vehicles,payments,settings,
  'admin/dashboard':()=>adminDashboard(),'admin/parking-spots':parkingAdmin,'admin/users':()=>adminList('users'),'admin/areas':()=>adminList('areas'),
  'admin/reservations':()=>reservations(true),'admin/payments':adminPayments,'admin/pricing':()=>adminList('pricing'),'admin/plates':plates,'admin/analytics':()=>adminDashboard(true)
};
function render() {
  if(redirecting)return;
  const oldSidebar=$('#sidebar')?.classList.contains('open');
  const mapScroll=$('.map-scroll')?.scrollLeft || 0;
  if(loading){app.innerHTML='<section class="card" style="margin:24px"><h2>Connecting to Parkwise…</h2></section>';return;}
  if(fatalError){app.innerHTML=`<section class="card stack" style="margin:24px"><h2>Parkwise could not load</h2><p class="notice error">${esc(fatalError)}</p>${link('index.html','Home')}${link('login.html','Sign in')}</section>`;return;}
  const view=views[page]||landing;
  const publicPage=['index','login','register','forgot'].includes(page);
  app.innerHTML=publicPage?view():shell(view());
  if(oldSidebar) {
    $('#sidebar')?.classList.add('open');
    $('[data-action=menu]')?.setAttribute('aria-expanded','true');
  }
  if($('.map-scroll')) $('.map-scroll').scrollLeft=mapScroll;
}
app.addEventListener('click',actionHandler);
app.addEventListener('change',changeFilters);
app.addEventListener('submit',submitHandler);
app.addEventListener('input',globalSearch);
document.addEventListener('click',event=>{if(!event.target.closest('.top-search')&&$('#global-results')) $('#global-results').hidden=true;});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape') {
    $('#sidebar')?.classList.remove('open');
    $('[data-action=menu]')?.setAttribute('aria-expanded','false');
    if($('#global-results')) $('#global-results').hidden=true;
  }
});


function syncSelection(){
  if(!areaFor(areaId))areaId=state.areas[0]?.id;
  if(!spotFor(selected)||spotFor(selected)?.area!==areaId)selected='';
  if(floor>=(areaFor(areaId)?.floors??1))floor=0;
  if(!vehicleFor(bookingVehicle))bookingVehicle=state.vehicles[0]?.id||'';
}
function spotQuery(){
  if(!availabilityPages())return '/spots';
  if(!slotValid())return null;
  return '/spots?'+new URLSearchParams({startAt:bookingDate+'T'+bookingStart,endAt:bookingDate+'T'+bookingEnd});
}
async function refreshAvailability(){
  const revision=++availabilityRevision;
  availabilityError='';
  const query=spotQuery();
  if(!query){state.spots=[];availabilityLoading=false;render();return;}
  availabilityLoading=true;state.spots=[];render();
  try{
    const rows=await api(query);
    if(revision!==availabilityRevision)return;
    state.spots=mapSpots(rows);
    syncSelection();
  }catch(error){
    if(revision!==availabilityRevision)return;
    availabilityError=errorText(error);
  }finally{
    if(revision===availabilityRevision){availabilityLoading=false;render();}
  }
}
async function refreshData(){
  // Request only data permitted for this view and account.
  const query=spotQuery();
  const work=[api('/areas'),query?api(query):Promise.resolve([])];
  if(adminPage()){
    work.push(api('/admin/reservations'),api('/admin/users'),api('/admin/dashboard'),api('/admin/activity'),api('/admin/payments'));
  } else if(state.profile){
    work.push(api('/vehicles'),api('/reservations'),api('/payments'));
  }
  const values=await Promise.all(work);
  state.areas=mapAreas(values[0]);state.spots=mapSpots(values[1]);
  if(adminPage()){
    state.reservations=mapReservations(values[2]);state.users=mapUsers(values[3]);state.summary=values[4];state.activity=mapActivity(values[5]);state.adminPayments=mapPayments(values[6]);
  }else if(state.profile){
    state.vehicles=mapVehicles(values[2]);state.reservations=mapReservations(values[3]);state.payments=mapPayments(values[4]);
  }
  syncSelection();
}
async function boot(){
  render();
  try{
    if(!['login','register','forgot'].includes(page)){
      try{state.profile=await api('/auth/me');}
      catch(error){if(error.status!==401)throw error;}
      const publicPage=['index','parking'].includes(page);
      if(!publicPage&&!state.profile){loginRedirect();return;}
      if(adminPage()&&!isAdmin()){fatalError='Administrator access is required.';return;}
      await refreshData();
      if(page==='parking'||page==='reservation'){
        const requested=spotFor(params.get('spot'));
        const area=areaFor(params.get('area'))||areaFor(requested?.area)||state.areas.find(a=>params.get('location')&&match(params.get('location'),a.name,a.address));
        if(area)areaId=area.id;
        if(requested&&requested.area===areaId){selected=requested.id;floor=requested.floor;}
        syncSelection();
      }
    }
  }catch(error){
    if(!sessionFailure(error))fatalError=errorText(error);
  }finally{loading=false;render();}
}
boot();
