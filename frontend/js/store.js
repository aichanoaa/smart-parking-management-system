'use strict';

// The backend is the source of truth. No demo data or credentials are persisted.
const ParkwiseStore = (() => {
  const API_BASE = 'http://127.0.0.1:8081/parkwise/api';
  const state = {areas:[],spots:[],vehicles:[],reservations:[],payments:[],adminPayments:[],users:[],tariffs:[],activity:[],profile:null,summary:null};
  class ApiError extends Error {
    constructor(status,message) { super(message); this.name='ApiError'; this.status=status; }
  }
  async function api(path, method='GET', body) {
    const headers = {'Accept':'application/json'};
    if (method !== 'GET') headers['X-Parkwise-Request']='1';
    if (body !== undefined) headers['Content-Type']='application/json';
    let response;
    try {
      response = await fetch(API_BASE+path,{method,credentials:'include',headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
    } catch (e) {
      throw new ApiError(0,'Could not reach the Parkwise API. Check Payara, port 8081, and the approved frontend origin.');
    }
    if (response.status===204) return null;
    let payload;
    try { payload=await response.json(); } catch { payload=null; }
    if (!response.ok) throw new ApiError(response.status,payload?.error||'Request failed (HTTP '+response.status+').');
    if (payload===null) throw new ApiError(response.status,'The API returned an unexpected response.');
    return payload;
  }
  function day(offset=0) {
    const parts = new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Africa/Casablanca'}).formatToParts(new Date());
    const part = name=>Number(parts.find(p=>p.type===name).value);
    const date=new Date(Date.UTC(part('year'),part('month')-1,part('day')+offset));
    return date.toISOString().slice(0,10);
  }
  const ids = value=>String(value);
  const numericId = value=>{
    const n=Number(value);
    if (!Number.isSafeInteger(n)||n<1) throw new Error('Invalid record ID.');
    return n;
  };
  const timestamp=value=>String(value??'').replace(' ','T').slice(0,16);
  const areaImage=name=>({'Central Plaza':'central','Riverside Towers':'riverside','City Mall':'mall'}[name]||'central');
  const mapAreas=rows=>rows.map(a=>({...a,id:ids(a.id),floors:Number(a.floors),image:areaImage(a.name)}));
  const mapSpots=rows=>rows.map(s=>({...s,id:ids(s.id),area:ids(s.areaId),floor:Number(s.floor),hourlyRate:Number(s.hourlyRate)}));
  const mapVehicles=rows=>rows.map(v=>({...v,id:ids(v.id)}));
  const mapReservations=rows=>rows.map(r=>{
    const startAt=timestamp(r.startAt),endAt=timestamp(r.endAt);
    return {...r,id:ids(r.id),spot:ids(r.spotId),vehicle:ids(r.vehicleId),area:ids(r.areaId),userId:ids(r.userId),
      date:startAt.slice(0,10),start:startAt.slice(11,16),end:endAt.slice(11,16),endDate:endAt.slice(0,10),startAt,endAt,
      rate:Number(r.rate),amount:Number(r.amount)};
  });
  const mapPayments=rows=>rows.map(p=>({...p,id:ids(p.id),date:timestamp(p.createdAt).slice(0,10),amount:Number(p.amount)}));
  const mapUsers=rows=>rows.map(u=>({...u,id:ids(u.id)}));
  const mapActivity=rows=>rows.map(a=>({...a,id:ids(a.id),timestamp:timestamp(a.recordedAt),reservationId:ids(a.reservationId)}));
  const rate=spot=>Number(spot?.hourlyRate??0);
  const hours=(start,end)=> {
    const minutes=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
    return (minutes(end)-minutes(start))/60;
  };
  const durationHours=(startAt,endAt)=>(Date.parse(endAt+'Z')-Date.parse(startAt+'Z'))/3600000;
  return {state,api,day,rate,hours,durationHours,numericId,mapAreas,mapSpots,mapVehicles,mapReservations,mapPayments,mapUsers,mapActivity};
})();
