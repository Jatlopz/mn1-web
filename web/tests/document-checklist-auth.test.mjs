import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {checklistDeliveryMonday} from '../public/document-checklist.js';

test('abre la semana ISO anterior incluso al cruzar de año',()=>{
 assert.equal(checklistDeliveryMonday(new Date(2026,11,2,16)),'2026-11-23');
 assert.equal(checklistDeliveryMonday(new Date(2027,0,4,9)),'2026-12-28');
});

test('el checklist exige administración y equipo Espartanos antes de leer datos privados',async()=>{
 const [ui,api,app,icons]=await Promise.all([
  readFile(new URL('../public/document-checklist.js',import.meta.url),'utf8'),
  readFile(new URL('../public/insforge-admin.js',import.meta.url),'utf8'),
  readFile(new URL('../public/app.js',import.meta.url),'utf8'),
  readFile(new URL('../public/tool-icons.js',import.meta.url),'utf8'),
 ]);
 assert.match(api,/documentChecklistApi=Object\.freeze\(\{\s*async identity\(\)\{return assignmentBoard\.identity\(\);\}/);
 assert.match(api,/async authorized\(\)\{return \(await siteAdmin\.status\(\)\)\.authorized;\}/);
 assert.match(ui,/await api\.identity\(\)/);
 assert.match(ui,/await api\.authorized\(\)/);
 assert.match(ui,/getTeamId\(\)!=='espartanos'/);
 assert.match(app,/checklistEntry\.hidden=id!=='espartanos'/);
 assert.match(app,/createToolIcon\('checklist',document\)/);
 assert.match(icons,/checklist:Object\.freeze\(\[/);
 assert.match(ui,/workspace\.hidden=true/);
});
