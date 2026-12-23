import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {TOOL_ICON_IDS,TOOL_ICON_PARTS} from '../public/tool-icons.js';

test('cada herramienta tiene una ilustración isométrica detallada y propia',()=>{
 assert.deepEqual(TOOL_ICON_IDS,['announcement','report','production','logbook','lamination','looms','checklist']);
 for(const id of TOOL_ICON_IDS){
  assert.ok(TOOL_ICON_PARTS[id].length>=12,`${id} necesita al menos doce capas visuales`);
  assert.ok(TOOL_ICON_PARTS[id].some(([,attributes])=>attributes.class==='tool-icon__shadow'));
  assert.ok(TOOL_ICON_PARTS[id].some(([,attributes])=>attributes.class==='tool-icon__platform-top'));
  assert.ok(TOOL_ICON_PARTS[id].some(([,attributes])=>attributes.class==='tool-icon__solid'));
  assert.ok(TOOL_ICON_PARTS[id].some(([,attributes])=>attributes.class==='tool-icon__detail'));
 }
});

test('cada ilustración vectorial usa los colores y reflejos del tema activo',async()=>{
 const css=await readFile(new URL('../public/premium.css',import.meta.url),'utf8');
 assert.match(css,/tool-icon__gradient-white/);
 assert.match(css,/tool-icon__gradient-deep/);
 assert.match(css,/--tool-a:/);
 assert.match(css,/--tool-b:/);
 assert.match(css,/--tool-c:/);
 assert.match(css,/--tool-a:var\(--lime\)/);
 assert.match(css,/\.tool-icon\{border:1px solid color-mix/);
 assert.match(css,/\.tool-icon svg\{width:94%/);
 assert.doesNotMatch(css,/filter:grayscale\(1\)/);
 const implementation=await readFile(new URL('../public/tool-icons.js',import.meta.url),'utf8');
 assert.match(implementation,/announcement:'open-announcement'/);
 assert.match(implementation,/looms:'open-looms'/);
 assert.match(implementation,/wrap\.append\(svg\)/);
 assert.doesNotMatch(implementation,/createElement\('img'\)/);
 assert.doesNotMatch(css,/\.tool-icon--\w+\{--tool-a:rgb\(/);
 const iconCss=css.slice(css.indexOf('Tool illustrations share'),css.indexOf('/* Airier interface'));
 assert.doesNotMatch(iconCss,/#[0-9a-f]{6}\b/i);
});
