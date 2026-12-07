import test from 'node:test';
import assert from 'node:assert/strict';
import {collectProductionSettings,publishProductionSettings,productionSettingsStorage} from '../public/production-settings.js';
import {laminationKey,createLaminationDraft} from '../public/lamination-model.js';
import {loomConfigKey,createLoomConfig} from '../public/looms-model.js';
const vault=()=>{const data=new Map();return {getText:async k=>data.get(k)??null,putText:async(k,v)=>data.set(k,v)};};
test('una publicación se aplica en otro equipo, conserva capturas y solo envía cambios de configuración',async()=>{
  const owner=vault(),other=vault();let item=null,writes=0;
  const api={read:async()=>({canPublish:true,item:structuredClone(item)}),publish:async(plant,team,rev,settings)=>{
    assert.equal(rev,item?.revision??0);writes++;item={revision:rev+1,team,settings:structuredClone(settings)};return item.revision;
  }};
  const source=createLaminationDraft();source.settings.normal='22';source.rows[0].reportedPounds='12345';
  await owner.putText(laminationKey('origin'),JSON.stringify(source));
  const cfg=createLoomConfig();cfg.people.push({id:'operator',name:'Ejemplo',enabled:true,photoKey:'mn1.loom.pic.'+'a'.repeat(32)});
  await owner.putText(loomConfigKey('origin'),JSON.stringify(cfg));
  const packet=await collectProductionSettings(owner,'sacos','origin');
  assert.equal(packet.looms.machines.length,23);assert.doesNotMatch(JSON.stringify(packet),/reportedPounds|photoKey|12345/);
  await publishProductionSettings(owner,api,'sacos','origin',0);
  const recipient=productionSettingsStorage(other,{read:async()=>({item,canPublish:false})});
  await recipient.prepare('sacos','second');
  assert.equal(recipient.canPublishSettings,false);
  const localRow=createLaminationDraft();localRow.rows[0].reportedPounds='90';
  await other.putText(laminationKey('second'),JSON.stringify(localRow));
  const view=JSON.parse(await recipient.getText(laminationKey('second')));
  assert.equal(view.settings.normal,'22');assert.equal(view.rows[0].reportedPounds,'90');
  view.rows[0].reportedPounds='99';await recipient.putText(laminationKey('second'),JSON.stringify(view));
  assert.equal(JSON.parse(await other.getText(laminationKey('second'))).settings.normal,'17');
  view.settings.normal='30';await assert.rejects(recipient.putText(laminationKey('second'),JSON.stringify(view)),/administradora/);
  const editor=productionSettingsStorage(owner,api);await editor.prepare('sacos','origin');assert.equal(editor.canPublishSettings,true);
  source.rows[0].reportedPounds='9000';await editor.putText(laminationKey('origin'),JSON.stringify(source));assert.equal(writes,1);
  source.settings.normal='25';await editor.putText(laminationKey('origin'),JSON.stringify(source));assert.equal(writes,2);
  await recipient.prepare('sacos','second');assert.equal(JSON.parse(await recipient.getText(laminationKey('second'))).settings.normal,'25');
  assert.equal(JSON.parse(await recipient.getText(laminationKey('second'))).rows[0].reportedPounds,'99');
});

test('administración actualiza el catálogo compartido desde otro equipo sin abrir edición a supervisores',async()=>{
  const original=vault(),device=vault(),supervisor=vault();
  let item={revision:4,team:'origin',settings:await collectProductionSettings(original,'sacos','origin')};
  const adminApi={read:async()=>({canPublish:true,item:structuredClone(item)}),publish:async(plant,team,expected,settings)=>{
    assert.equal(plant,'sacos');assert.equal(team,'second');assert.equal(expected,item.revision);
    item={revision:expected+1,team,settings:structuredClone(settings)};return item.revision;
  }};
  const admin=productionSettingsStorage(device,adminApi);await admin.prepare('sacos','second');
  assert.equal(admin.canPublishSettings,true);assert.equal(admin.receivesSettings,true);
  const key='mn1.catalog.plant.sacos',catalog=JSON.parse(await admin.getText(key));
  catalog.processes.push({id:'test-process',name:'Proceso ficticio',unit:'kg',efficiency:false,products:[],actions:[],enabled:true});
  await admin.putText(key,JSON.stringify(catalog));
  assert.equal(item.revision,5);assert.equal(item.settings.catalog.processes.at(-1).name,'Proceso ficticio');
  assert.equal(JSON.parse(await device.getText(key)).processes.at(-1).id,'test-process');
  const readOnly=productionSettingsStorage(supervisor,{read:async()=>({canPublish:false,item:structuredClone(item)})});
  await readOnly.prepare('sacos','third');assert.equal(readOnly.canPublishSettings,false);
  await assert.rejects(readOnly.putText(key,JSON.stringify({...catalog,processes:catalog.processes.filter(p=>p.id!=='test-process')})),/administradora/);
});
