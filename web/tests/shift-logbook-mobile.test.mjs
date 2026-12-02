import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('la bitácora móvil usa la altura medida y permanece visible en Android WebView',async()=>{
 const css=await readFile(new URL('../public/shift-logbook.css',import.meta.url),'utf8');
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/if\(id==='logbook'\)\{syncEditorViewport\(\);void app\.shiftLogbook\?\.open/);
 const mobile=[...css.matchAll(/@media\(max-width:760px\)\{\.shift-logbook-dialog\{([^}]+)\}/g)].at(-1)?.[1]||'';
 assert.match(mobile,/height:\s*var\(--mn1-editor-height,\s*100vh\)/);
 assert.doesNotMatch(mobile,/\d+dvh/);
 const image=[...css.matchAll(/\.shift-logbook-image-dialog,\.shift-logbook-preview-dialog\{([^}]+)\}/g)].map(match=>match[1]);
 assert.ok(image.some(rule=>/max-height:\s*calc\(var\(--mn1-editor-height,\s*100vh\) - 28px\)/.test(rule)));
 assert.match(image.at(-1)||'',/max-height:\s*var\(--mn1-editor-height,\s*100vh\)/);
});
