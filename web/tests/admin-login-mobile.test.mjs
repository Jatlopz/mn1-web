import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {showAdminLogin} from '../public/cloud-workspace.js';

test('el acceso administrador muestra el login antes de esperar la comprobación remota',async()=>{
 const calls=[];
 const account={open:true,close(){calls.push('close account');this.open=false;}};
 const settings={open:true,close(){calls.push('close settings');this.open=false;}};
 const login={open:false,showModal(){calls.push('show login');this.open=true;}};
 const focus={focus(){calls.push('focus email');}};
 const status={textContent:''};
 showAdminLogin({login,account,settings,syncViewport:()=>calls.push('measure viewport'),focus,status});
 assert.deepEqual(calls,['measure viewport','close account','close settings','show login','focus email']);
 assert.equal(login.open,true);
 assert.equal(status.textContent,'Verificando acceso…');
 const source=await readFile(new URL('../public/cloud-workspace.js',import.meta.url),'utf8');
 const entry=source.slice(source.indexOf('async function openAdmin()'),source.indexOf("$('site-admin-close')"));
 assert.ok(entry.indexOf('showAdminLogin({')<entry.indexOf('await siteAdmin.status()'));
});

test('el login administrador mantiene altura visible en WebView con viewport defectuoso',async()=>{
 const css=await readFile(new URL('../public/premium.css',import.meta.url),'utf8');
 assert.match(css,/\.site-admin-dialog\{[^}]*min-height:380px/);
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/window\.screen\?\.availHeight,window\.screen\?\.height/);
});
