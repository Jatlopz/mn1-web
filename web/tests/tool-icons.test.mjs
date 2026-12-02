import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {TOOL_ICON_IDS,TOOL_ICON_PARTS} from '../public/tool-icons.js';

test('cada herramienta tiene una ilustración isométrica detallada y propia',()=>{
 assert.deepEqual(TOOL_ICON_IDS,['announcement','report','production','logbook','lamination','looms']);
 for(const id of TOOL_ICON_IDS){
  assert.ok(TOOL_ICON_PARTS[id].length>=12,`${id} necesita al menos doce capas visuales`);
  assert.ok(TOOL_ICON_PARTS[id].some(([,attributes])=>attributes.class==='tool-icon__shadow'));
  assert.ok(TOOL_ICON_PARTS[id].some(([,attributes])=>attributes.class==='tool-icon__platform-top'));
  assert.ok(TOOL_ICON_PARTS[id].some(([,attributes])=>attributes.class==='tool-icon__solid'));
  assert.ok(TOOL_ICON_PARTS[id].some(([,attributes])=>attributes.class==='tool-icon__detail'));
 }
});

test('los colores de las insignias dependen de la paleta activa',async()=>{
 const css=await readFile(new URL('../public/premium.css',import.meta.url),'utf8');
 assert.match(css,/\.tool-icon--announcement/);
 assert.match(css,/\.tool-icon--looms/);
 assert.match(css,/--tool-color:var\(--lime\)/);
 assert.match(css,/color-mix\(in srgb,var\(--lime\)/);
 const iconCss=css.slice(css.indexOf('Tool illustrations share'),css.indexOf('/* Airier interface'));
 assert.doesNotMatch(iconCss,/#[0-9a-f]{6}\b/i);
});
