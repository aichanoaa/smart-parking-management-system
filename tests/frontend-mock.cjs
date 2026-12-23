const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const store=fs.readFileSync('frontend/js/store.js','utf8'),main=fs.readFileSync('frontend/js/main.js','utf8');
const defaultAreas=[{id:1,name:'Central Plaza',address:'Market Street',floors:2},{id:2,name:'Riverside Towers',address:'River Road',floors:1}];
const defaultSpots=[{id:11,areaId:1,label:'A-01',floor:0,category:'Standard',status:'Available',baseStatus:'Available',hourlyRate:3},{id:12,areaId:1,label:'A-02',floor:0,category:'Electric',status:'Reserved',baseStatus:'Available',hourlyRate:4.5},{id:21,areaId:2,label:'B-01',floor:0,category:'Accessible',status:'Occupied',baseStatus:'Occupied',hourlyRate:2}];
const user={id:7,name:'Test Driver',email:'driver@example.test',role:'USER'};
const admin={id:9,name:'Test Admin',email:'admin@example.test',role:'ADMIN'};
const reservation={id:77,userId:7,spotId:11,vehicleId:14,areaId:1,areaName:'Central Plaza',label:'A-01',plate:'TEST 123',startAt:'2027-01-02T10:00:00',endAt:'2027-01-02T12:00:00',status:'Upcoming',rate:3,amount:6};
const initialVehicle={id:14,name:'Test Car',color:'Green',plate:'TEST 123',category:'Standard'};
const payment={id:91,reservationId:77,areaName:'Central Plaza',amount:6,status:'Pending',createdAt:'2027-01-02 12:00:00'};
function response(status,payload){return{status,ok:status<300,json:async()=>payload};}
async function execute(page,{profile=null,search='',failed=false,failPath='',active=false}={}){
 const app={innerHTML:'',addEventListener(){}},toast={textContent:''},errors={'#auth-message':{textContent:''},'#booking-error':{textContent:''},'#dialog-error':{textContent:''},'#profile-error':{textContent:''},'#password-error':{textContent:''}};
 const close={disabled:false}, submit={disabled:false}, modalForm={querySelector:()=>submit};
 const dialog={innerHTML:'',open:false,setAttribute(){},querySelector(sel){return sel==='form'?modalForm:submit;},showModal(){this.open=true;},close(){this.open=false;}};
 const document={body:{dataset:{page,base:page.startsWith('admin/')?'../':''}},querySelector(sel){if(sel==='#app')return app;if(sel==='#dialog')return dialog;if(sel==='#toast')return toast;if(sel==='#close-dialog')return close;if(sel==='button[form=booking-form]')return submit;return errors[sel]||null;},addEventListener(){}};
 const calls=[];let adminPayment={...payment,userName:user.name,userEmail:user.email},users=[{...user},{...admin}],vehicles=[{...initialVehicle}],reservations=[{...reservation,status:active?'Active':'Upcoming'}],areas=structuredClone(defaultAreas),spots=structuredClone(defaultSpots);
 const loc={search,href:''};
 const context=vm.createContext({console,URLSearchParams,URL,document,location:loc,setTimeout:()=>0,clearTimeout:()=>{},FormData:class {constructor(form){return Object.entries(form.data||{});}},
    fetch:async(url,opts)=>{
      const u=new URL(url),path=u.pathname.replace('/parkwise/api',''),method=opts.method,body=opts.body&&JSON.parse(opts.body);
      calls.push({path,method,body,query:u.search,opts});assert.equal(u.origin,'http://127.0.0.1:8081');assert.equal(opts.credentials,'include');
      if(method!=='GET')assert.equal(opts.headers['X-Parkwise-Request'],'1');
      if(failed||path===failPath)throw Error('network');
      if(path==='/auth/me'&&method==='GET')return profile?response(200,profile):response(401,{error:'Sign in'});
      if(path==='/auth/me'&&method==='PUT'){assert.equal(body.currentPassword,'strong-password-123');profile={...profile,name:body.name,email:body.email};return response(200,profile);}
      if(path==='/auth/password'&&method==='POST'){assert.equal(body.newPassword,'new-password-long-123');profile=null;return response(204,null);}
      if(path==='/auth/register'||path==='/auth/login'){if(body.password==='bad-password-123')return response(401,{error:'Identifiants invalides.'});profile=user;return response(path.endsWith('register')?201:200,user);}
      if(path==='/auth/logout'){profile=null;return response(204,null);}
      if(path==='/areas')return response(200,areas);
      if(path==='/spots')return response(200,spots);
      if(!profile)return response(401,{error:'Sign in'});
      if(path.startsWith('/admin/')&&profile.role!=='ADMIN')return response(403,{error:'Forbidden'});
      if(path==='/vehicles'&&method==='GET')return response(200,vehicles);
      if(path==='/vehicles'&&method==='POST'){vehicles.push({id:22,...body});return response(201,vehicles.at(-1));}
      if(path==='/vehicles/14'&&method==='PUT'){vehicles[0]={...vehicles[0],...body};return response(200,vehicles[0]);}
      if(path==='/vehicles/14'&&method==='DELETE'){vehicles=vehicles.filter(v=>v.id!==14);return response(204,null);}
      if((path==='/reservations'||path==='/admin/reservations')&&method==='GET')return response(200,reservations);
      if(path==='/reservations'&&method==='POST'){assert.equal(typeof body.spotId,'number');assert.equal(typeof body.vehicleId,'number');return response(201,{...reservation,id:78,...body});}
      if(path.startsWith('/reservations/77/')){const action=path.split('/').at(-1);reservations[0].status={cancel:'Cancelled','check-in':'Active','check-out':'Completed',extend:'Active'}[action];return response(200,reservations[0]);}
      if(path==='/payments')return response(200,[payment]);
      if(path==='/admin/users')return response(200,users);
      if(path==='/admin/users/7/role'&&method==='PUT'){users[0].role=body.role;return response(200,users[0]);}
      if(path==='/admin/payments'&&method==='GET')return response(200,[adminPayment]);
      if(path==='/admin/payments/91/confirm-cash'&&method==='POST'){adminPayment.status='Paid';return response(200,adminPayment);}
      if(path==='/admin/payments/91/record-refund'&&method==='POST'){adminPayment.status='Refunded';return response(200,adminPayment);}
      if(path==='/admin/payments/91/events')return response(200,[{id:1,action:'CashConfirmed',adminName:admin.name,recordedAt:'2027-01-02T12:00'}]);
      if(path==='/admin/dashboard')return response(200,{totalSpaces:3,paidRevenue:adminPayment.status==='Paid'?6:0,pendingAmount:adminPayment.status==='Pending'?6:0,activeSessions:0,upcomingReservations:1});
      if(path==='/admin/activity')return response(200,[{id:32,reservationId:77,plate:'TEST 123',direction:'Entry',recordedAt:'2027-01-02T10:00:00'}]);
      if(path==='/admin/areas'&&method==='POST'){areas.push({id:3,...body});return response(201,{id:3});}
      if(path==='/admin/areas/3'&&method==='PUT'){areas[2]={id:3,...body};return response(204,null);}
      if(path==='/admin/areas/3'&&method==='DELETE'){areas=areas.filter(a=>a.id!==3);return response(204,null);}
      if(path==='/admin/spots'&&method==='POST'){assert.equal(typeof body.areaId,'number');assert.equal(typeof body.floor,'number');spots.push({id:42,...body,status:'Available',baseStatus:'Available'});return response(201,{id:42});}
      if(path==='/admin/spots/42'&&method==='DELETE'){spots=spots.filter(v=>v.id!==42);return response(204,null);}
      if(path==='/admin/spots/12'&&method==='PUT'){assert.equal(body.status,'Available');spots[1]={...spots[1],baseStatus:body.status,hourlyRate:body.hourlyRate};return response(204,null);}
      throw new Error('Unexpected mock '+method+' '+path);
    }});
 vm.runInContext(store,context);vm.runInContext(main,context);
 await new Promise(r=>setImmediate(r));
 const evaluate=source=>vm.runInContext(source,context);
 const formSubmit=async(id,data)=>{context.testData=data;await evaluate('submitHandler({target:{id:'+JSON.stringify(id)+',data:testData,querySelector:()=>null},preventDefault(){}})');};
 const modalSubmit=async(data)=>{await modalForm.onsubmit({preventDefault(){},currentTarget:{data,querySelector:()=>submit}});};
 return {app,calls,loc,errors,eval:evaluate,formSubmit,modalSubmit,dialog,toast};
}
(async()=>{
 let n=0;
 function ok(name){n++;console.log('PASS '+name);}
 let r=await execute('index');assert(r.app.innerHTML.includes('Available spaces</small><strong>1'));assert(r.app.innerHTML.includes('Total parking spaces</small><strong>3'));ok('public homepage reads database counts');
 r=await execute('parking',{search:'?area=1&date=2027-01-02'});assert(r.app.innerHTML.includes('A-01'));assert(r.app.innerHTML.includes('Sign in to reserve'));assert(r.calls.find(c=>c.path==='/spots').query.includes('startAt='));ok('guest parking queries requested slot');
 r=await execute('dashboard');assert.equal(r.loc.href,'login.html');ok('guest cannot open dashboard');
 r=await execute('admin/dashboard',{profile:user});assert(r.app.innerHTML.includes('Administrator access is required'));assert(!r.calls.some(c=>c.path.startsWith('/admin/')));ok('driver cannot open admin');
 r=await execute('login');assert(r.app.innerHTML.includes('minlength="12"'));assert(!r.app.innerHTML.includes('demo'));await r.formSubmit('auth-form',{email:user.email,password:'strong-password-123'});assert.equal(r.loc.href,'dashboard.html');assert.equal(r.calls.at(-1).body.password,'strong-password-123');ok('login request and redirect');
 r=await execute('login');await r.formSubmit('auth-form',{email:user.email,password:'bad-password-123'});assert.equal(r.errors['#auth-message'].textContent,'Identifiants invalides.');ok('login failure displayed');
 r=await execute('register');await r.formSubmit('auth-form',{name:user.name,email:user.email,password:'strong-password-123',confirm:'different-123'});assert.equal(r.calls.length,0);await r.formSubmit('auth-form',{name:user.name,email:user.email,password:'strong-password-123',confirm:'strong-password-123'});assert.equal(r.calls.at(-1).path,'/auth/register');assert.equal(r.calls.at(-1).body.name,user.name);assert(!('confirm' in r.calls.at(-1).body));ok('register and password confirmation');
 for(const page of ['dashboard','parking','reservation','reservations','vehicles','payments','settings']){
   r=await execute(page,{profile:user,search:'?area=1&spot=11&date=2027-01-02'});assert(!r.app.innerHTML.includes('could not load'),page);assert(r.app.innerHTML.includes('Test Driver'),page);assert(!r.app.innerHTML.includes('Alex Carter'),page);
 }
 ok('all seven signed-in views render without demo account');
 r=await execute('vehicles',{profile:user});r.eval('editVehicle()');await r.modalSubmit({name:'New Car',color:'Red',plate:'NEW 456',category:'Electric'});assert(r.app.innerHTML.includes('NEW 456'));assert(r.calls.some(c=>c.path==='/vehicles'&&c.method==='POST'));ok('create vehicle and refresh');
 r.eval('editVehicle("14")');await r.modalSubmit({name:'Edited Car',color:'Red',plate:'TEST 123',category:'Standard'});assert(r.app.innerHTML.includes('Edited Car'));ok('edit vehicle');
 r.eval('deleteRecord("vehicles","14")');await r.modalSubmit({});assert(!r.app.innerHTML.includes('TEST 123'));ok('delete vehicle');
 r=await execute('reservation',{profile:user,search:'?spot=11&date=2027-01-02&start=10:00&end=12:00'});await r.formSubmit('booking-form',{spot:'11',vehicle:'14',area:'1',date:'2027-01-02',start:'10:00',end:'12:00'});assert.equal(r.loc.href,'reservations.html');assert.deepEqual(r.calls.at(-1).body,{spotId:11,vehicleId:14,startAt:'2027-01-02T10:00',endAt:'2027-01-02T12:00'});ok('create reservation numeric IDs + ISO slot');
 for(const action of ['cancel','entry','exit','extend']){
  r=await execute('reservations',{profile:user,active:['exit','extend'].includes(action)});r.eval('changeReservation('+JSON.stringify(action)+',"77")');await r.modalSubmit(action==='extend'?{endAt:'2027-01-02T13:00'}:{});const req=r.calls.find(c=>c.method==='POST');assert(req.path.endsWith('/'+({cancel:'cancel',entry:'check-in',exit:'check-out',extend:'extend'}[action])));ok('reservation '+action);
 }
 r=await execute('payments',{profile:user});assert(r.app.innerHTML.includes('Pending'));assert(r.app.innerHTML.includes('Central Plaza'));assert(r.app.innerHTML.includes('no online charges are made'));ok('payment record status remains pending');
 for(const page of ['admin/dashboard','admin/parking-spots','admin/users','admin/areas','admin/reservations','admin/payments','admin/pricing','admin/plates','admin/analytics']){
  r=await execute(page,{profile:admin});assert(!r.app.innerHTML.includes('could not load'),page);assert(r.app.innerHTML.includes('Test Admin'),page);assert(!r.calls.some(c=>c.path==='/payments'),page);
  if(page==='admin/reservations')assert(!r.app.innerHTML.includes('Check in'));
  if(page==='admin/users')assert(!r.app.innerHTML.includes('Add user'));
 }
 ok('nine admin views render and unavailable operations hidden');
 r=await execute('admin/areas',{profile:admin});r.eval('editRecord("areas")');await r.modalSubmit({name:'New parking',address:'Test street',floors:'2'});assert(r.app.innerHTML.includes('New parking'));ok('create admin parking area');
 r.eval('editRecord("areas","3")');await r.modalSubmit({name:'Edited parking',address:'Test street',floors:'3'});assert(r.app.innerHTML.includes('Edited parking'));ok('update admin parking area');
 r.eval('deleteRecord("areas","3")');await r.modalSubmit({});assert(!r.app.innerHTML.includes('Edited parking'));ok('delete admin parking area');
 r=await execute('admin/parking-spots',{profile:admin});r.eval('actionHandler({target:{closest:()=>({dataset:{action:"spot-new"}})}})');await new Promise(resolve=>setImmediate(resolve));await r.modalSubmit({area:'1',label:'A-03',floor:'0',category:'Electric',hourlyRate:'3.75'});assert(r.app.innerHTML.includes('A-03'));ok('create admin parking spot');
 r.eval('deleteRecord("spots","42")');await r.modalSubmit({});assert(!r.app.innerHTML.includes('A-03'));ok('delete admin parking spot');
 r=await execute('admin/pricing',{profile:admin});r.eval('editRecord("pricing","12")');await r.modalSubmit({hourlyRate:'9.00'});assert(r.app.innerHTML.includes('$9.00'));ok('admin rate update preserves underlying status');
 r=await execute('settings',{profile:user});await r.formSubmit('profile-form',{name:'Updated Driver',email:'changed@example.test',currentPassword:'strong-password-123'});assert(r.app.innerHTML.includes('Updated Driver'));ok('update profile with current password');
 r=await execute('settings',{profile:user});await r.formSubmit('password-form',{currentPassword:'strong-password-123',newPassword:'new-password-long-123',confirm:'new-password-long-123'});assert.equal(r.loc.href,'login.html');ok('change password and logout');
 r=await execute('admin/users',{profile:admin});r.eval('editUserRole("7")');await r.modalSubmit({role:'ADMIN'});assert(r.calls.some(c=>c.path==='/admin/users/7/role'&&c.body.role==='ADMIN'));ok('admin role update');
 r=await execute('admin/payments',{profile:admin});r.eval('paymentAction("91","confirm-cash")');await r.modalSubmit({});assert(!r.calls.some(c=>c.path.includes('confirm-cash')));await r.modalSubmit({acknowledge:'on'});assert(r.app.innerHTML.includes('Record refund'));ok('cash confirmation requires acknowledgement');
 r.eval('paymentAction("91","record-refund")');await r.modalSubmit({acknowledge:'on'});assert(r.app.innerHTML.includes('Refunded'));assert(!r.app.innerHTML.includes('Record refund'));ok('record completed refund');
 await r.eval('paymentHistory("91")');assert(r.dialog.innerHTML.includes('CashConfirmed'));ok('payment audit history');
 r=await execute('dashboard',{profile:user});await r.eval('actionHandler({target:{closest:()=>({dataset:{action:"sign-out"}})}})');await new Promise(resolve=>setImmediate(resolve));assert.equal(r.loc.href,'login.html');assert(r.calls.some(c=>c.path==='/auth/logout'&&c.method==='POST'));ok('server logout');
 r=await execute('index',{failed:true});assert(r.app.innerHTML.includes('could not load'));assert(!r.app.innerHTML.includes('166'));ok('API outage does not show fabricated fallback');
 console.log(n+' scenarios passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
