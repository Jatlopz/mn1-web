import test from 'node:test';
import assert from 'node:assert/strict';
import {createLoomConfig,normalizeLoomConfig,createLoomWeek,normalizeLoomWeek,saveLoomShift,loomMetric,loomDashboard,loomDailyBreakdown,loomDashboardPayload,sharedLoomView,loomWeekKey,loomDays,isLoomPhotoKey,isLoomPhoto} from '../public/looms-model.js';
const config=()=>normalizeLoomConfig({version:1,people:[{id:'person-a',name:'Persona de prueba',enabled:true}],benches:[{id:'bench-a',name:'Bancada ficticia',enabled:true}],machines:[{id:'loom-a',name:'Telar ficticio',enabled:true,benchId:'bench-a',baseTarget:'1200'}]});
const entry=(overrides={})=>({machineId:'loom-a',benchId:'bench-a',personId:'person-a',baseTarget:'1200',actual:'600',hours:'6',state:'recorded',note:'',...overrides});
test('12 horas predeterminadas, metas proporcionales y cero real distinto de pendiente',()=>{
 assert.equal(loomMetric(entry()).efficiency,100);assert.equal(loomMetric(entry({hours:'12'})).efficiency,50);assert.equal(loomMetric(entry({actual:'0'})).efficiency,0);assert.equal(loomMetric(entry({state:'pending'})),null);assert.throws(()=>loomMetric(entry({hours:'0'})));assert.throws(()=>loomMetric(entry({actual:'-1'})));
});
test('semana ISO y claves de almacén respetan cambios de año y límite Android',()=>{
 assert.equal(createLoomWeek('2027-01-01').week,'2026-W53');assert.equal(loomDays('2026-11-04')[0],'2026-11-02');assert.equal(loomDays('2026-11-04').length,7);assert.ok(loomWeekKey('custom-11111111-1111-4111-8111-111111111111','2026-11-04').length<=64);assert.ok(loomWeekKey('a'.repeat(48),'2026-11-04').length<=64);assert.throws(()=>loomWeekKey('../','2026-11-04'));
});
test('configuración rechaza duplicados, metas inválidas y bancadas inexistentes',()=>{
 assert.deepEqual(createLoomConfig().machines,[]);const c=config();assert.throws(()=>normalizeLoomConfig({...c,machines:[...c.machines,c.machines[0]]}));assert.throws(()=>normalizeLoomConfig({...c,machines:[{...c.machines[0],baseTarget:'0'}]}));assert.throws(()=>normalizeLoomConfig({...c,machines:[{...c.machines[0],benchId:'missing'}]}));
});
test('captura guarda responsable histórico, mantiene otros días y no muta el original',()=>{
 const c=config(),w=createLoomWeek('2026-11-04');const a=saveLoomShift(w,c,'2026-11-04','TA',[entry()]);assert.equal(w.captures.length,0);c.people[0].name='Nombre cambiado';const b=saveLoomShift(a,c,'2026-11-05','TC',[entry({actual:'1200',hours:'12'})]);assert.equal(b.captures[0].personName,'Persona de prueba');assert.equal(b.captures[1].personName,'Nombre cambiado');assert.equal(a.captures.length,1);const pending=saveLoomShift(a,c,'2026-11-04','TA',[entry({state:'pending',actual:'',hours:'7',note:'Nota pendiente'})]);assert.equal(pending.captures[0].hours,'7');assert.equal(pending.captures[0].note,'Nota pendiente');assert.equal(loomDashboard(pending).efficiency,null);const corrected=saveLoomShift(a,c,'2026-11-04','TA',[entry({actual:'700'})]);assert.equal(corrected.captures[0].personName,'Persona de prueba');
});
test('dashboard pondera producción y metas, no promedia porcentajes ni inventa pendientes',()=>{
 const c=config(),a=saveLoomShift(createLoomWeek('2026-11-04'),c,'2026-11-04','TA',[entry({hours:'12',actual:'600'})]);const b=saveLoomShift(a,c,'2026-11-05','TC',[entry({hours:'6',actual:'600'})]);const d=loomDashboard(b);assert.equal(d.efficiency,66.666666);assert.equal(d.actual,1200);assert.equal(d.target,1800);assert.equal(d.recorded,2);assert.equal(d.people[0].efficiency,d.efficiency);assert.equal(loomDashboard(b,{shift:'TA'}).efficiency,50);assert.equal(loomDashboard(b,{personId:'missing'}).efficiency,null);
});
test('desglose diario conserva meta y presenta producción y eficiencia por telar y turno',()=>{
 const c=config();c.people.push({id:'person-b',name:'Otra persona',enabled:true,photoKey:''});const w=createLoomWeek('2026-11-04');w.schedule=[{benchId:'bench-a',shift:'TA',personId:'person-a'},{benchId:'bench-a',shift:'TC',personId:'person-b'}];
 const ta=saveLoomShift(w,c,'2026-11-04','TA',[entry({hours:'12',actual:'1080'})]),both=saveLoomShift(ta,c,'2026-11-04','TC',[entry({personId:'person-b',hours:'6',actual:'600'})]);
 const rows=loomDailyBreakdown(both,c,'2026-11-04');
 assert.equal(rows.length,1);assert.equal(rows[0].target,1200);assert.equal(rows[0].TA.personName,'Persona de prueba');assert.equal(rows[0].TA.actual,1080);assert.equal(rows[0].TA.efficiency,90);assert.equal(rows[0].TC.personName,'Otra persona');assert.equal(rows[0].TC.efficiency,100);
 const filtered=loomDailyBreakdown(both,c,'2026-11-04',{personId:'person-a'})[0];assert.equal(filtered.TA.personName,'Persona de prueba');assert.equal(filtered.TC,null);
 assert.equal(loomDailyBreakdown(both,c,'2026-11-05')[0].TA.state,'missing');
 c.machines[0].enabled=false;const historical=loomDailyBreakdown(both,c,'2026-11-04')[0];assert.equal(historical.machineName,'Telar ficticio');assert.equal(historical.target,1200);assert.equal(historical.TA.actual,1080);
});
test('capturas duplicadas, semana incorrecta e inactivo con producción se rechazan',()=>{
 const c=config(),w=saveLoomShift(createLoomWeek('2026-11-04'),c,'2026-11-04','TA',[entry()]);assert.throws(()=>normalizeLoomWeek({...w,captures:[...w.captures,...w.captures]},'2026-11-04'));assert.throws(()=>normalizeLoomWeek(w,'2026-12-01'));assert.throws(()=>saveLoomShift(w,c,'2026-11-04','TA',[entry({state:'inactive'})]));
 const inactive=saveLoomShift(w,c,'2026-11-04','TA',[entry({state:'inactive',actual:'',personId:''})]);assert.equal(loomDashboard(inactive).inactive,1);assert.equal(loomDashboard(inactive).efficiency,null);
});

test('fotos de operador conservan referencias locales y rechazan URL externas',()=>{
 const c=config();assert.equal(c.people[0].photoKey,'');const photoKey='mn1.loom.pic.'+'a'.repeat(32);assert.equal(isLoomPhotoKey(photoKey),true);c.people[0].photoKey=photoKey;assert.equal(normalizeLoomConfig(c).people[0].photoKey,photoKey);
 for(const value of ['https://example.com/photo.jpg','javascript:alert(1)','mn1.loom.pic.../file',123]){c.people[0].photoKey=value;assert.throws(()=>normalizeLoomConfig(c));}
 assert.equal(isLoomPhoto('data:image/jpeg;base64,/9j/2Q=='),true);assert.equal(isLoomPhoto('https://example.com/photo.jpg'),false);assert.equal(isLoomPhoto('data:image/svg+xml;base64,AAAA'),false);assert.equal(isLoomPhoto('data:image/jpeg;base64,/9j/'+'a'.repeat(150000)),false);
});

test('usa personal activo de Telares y conserva los registros locales',async()=>{
 const {applyLoomRoster}=await import('../public/looms-model.js');
 const workers=[
  {id:'operator-1',name:'Operador de prueba',active:true,processes:['telares']},
  {id:'other',name:'Otro',active:true,processes:['laminado']}
 ];
 const next=applyLoomRoster(config(),workers);
 assert.deepEqual(next.people.map(p=>p.id),['person-a','operator-1']);
 assert.deepEqual(applyLoomRoster(next,workers),next);
 workers[0].active=false;
 assert.equal(applyLoomRoster(next,workers).people[1].enabled,false);
 assert.deepEqual(next.machines,config().machines);
});

test('el dashboard compartido reconstruye una semana editable desde cualquier equipo',()=>{
 const c=config();
 const captured=saveLoomShift(createLoomWeek('2026-11-04'),c,'2026-11-04','TA',[entry()]);
 captured.schedule=[{benchId:'bench-a',shift:'TA',personId:'person-a'}];
 captured.targets={'loom-a':'1200'};
 const shared=sharedLoomView(loomDashboardPayload(c,captured),'2026-11-02');
 assert.deepEqual(normalizeLoomConfig(shared.config),shared.config);
 assert.deepEqual(normalizeLoomWeek(shared.week,'2026-11-02'),shared.week);
 assert.equal(shared.week.captures[0].machineName,'Telar ficticio');
 assert.equal(shared.week.captures[0].benchName,'Bancada ficticia');
 assert.equal(loomDashboard(shared.week).efficiency,100);
});
