import {createHash} from 'node:crypto';
import {readFile, mkdir, writeFile, lstat, realpath} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build as bundle} from 'esbuild';
const INSFORGE_SDK_PATH=fileURLToPath(import.meta.resolve('@insforge/sdk'));
const XLSX_PATH=fileURLToPath(import.meta.resolve('xlsx'));

const MODULES = ['production-report-history.js','production-settings.js','insforge-admin.js','theme-bootstrap.js','team-carousel.js','corporate-board.js','creator-info.js','idea-attachment.js','desktop-install.js','loom-photos.js','looms-model.js','loom-target-import.js','looms-studio.js','shift-logbook-model.js','shift-logbook-image.js','shift-logbook.js','document-checklist.js','tool-icons.js','lamination-model.js','lamination-studio.js','registry-model.js','registry-admin.js','staff-admin.js','iso-calendar.js','team-tool-library.js','plant-catalog.js','production-model.js','report-brand.js','production-pdf.js','production-studio.js','themes.js','cloud-client.js','cloud-model.js','cloud-workspace.js','app.js','meeting-report.js','bridge.js','profiles.js','renderer.js','starter-templates.js','storage.js','voice.js'];
const LOCAL_IMPORT = /from\s+(['"])\.\/([A-Za-z0-9_-]+\.js)\1/g;
const MAX_STARTER_IMAGE_BYTES = 4 * 1024 * 1024;
const THEME_TEXTURES = Object.freeze([
  'themes/texture-ice.svg',
  'themes/texture-violet.svg',
  'themes/texture-amber.svg',
  'themes/texture-lime.svg',
  'themes/texture-halloween.svg',
  'themes/texture-winter.svg',
  'themes/grinch-christmas.svg',
]);
// Entry points todavía referenciados por instalaciones que conservaron el HTML de
// la publicación anterior. Se publican con su contenido original y hash válido.
const COMPAT_0523 = Object.freeze([
  'app.594db2dba0e3e28e.js',
  'bridge.92ca74bf0a6a638f.js',
  'cloud-client.231cbe08af71266e.js',
  'cloud-model.7873bc983eea57ad.js',
  'cloud-workspace.ae30ff3f10b1b36a.js',
  'corporate-board.1162a85fe26fd97b.js',
  'creator-info.11b0d50880797f89.js',
  'desktop-install.1c8d79aebd9ca98f.js',
  'desktop-install.7e7c0e296f4f01dd.css',
  'idea-attachment.1d2e391d015a1017.js',
  'insforge-admin.da29b7b59f332a1f.js',
  'iso-calendar.52f5e7405ef404af.js',
  'lamination-model.2f8b315457a15585.js',
  'lamination-studio.e5d8e0a64886b2fd.js',
  'loom-photos.e902dcf55723d68a.js',
  'looms-model.6f1d1ef25725ce86.js',
  'looms-studio.eb43f0b1fe9af1eb.js',
  'meeting-report.967f6279070f3457.js',
  'plant-catalog.7263f1a68c274196.js',
  'production-model.a8df6ec89935a188.js',
  'production-pdf.7e1f04f41ead758e.js',
  'production-settings.f1c8e2168069ae7b.js',
  'production-studio.4fd7260d373aff18.js',
  'profiles.0d98753c86bc1cc5.js',
  'registry-admin.f3ddc355c75b50bb.js',
  'registry-model.c13318b941cd5f12.js',
  'renderer.e2fafda1ff80dc86.js',
  'staff-admin.81c4f1cd3a7457a8.js',
  'starter-templates.d03dc478c8d5b392.js',
  'storage.dc78a91c1c3fce31.js',
  'styles.d3eb58864adb08b5.css',
  'team-carousel.2fc61ce1693d34b9.js',
  'team-tool-library.c3a3b932deb04382.js',
  'theme-bootstrap.732c8caad1af83aa.js',
  'themes.057c3281d3f250cb.js',
  'voice.c5f45f4fbd998063.js',
]);
const COMPAT_0524 = Object.freeze([
  'app.205b4e1e158dcda2.js',
  'cloud-workspace.1cb65c35653993c4.js',
  'production-model.71d98738b3bea55f.js',
  'production-pdf.144e82b600bb5fa8.js',
  'production-settings.0252eb2b52c242d8.js',
  'production-studio.767c0883a1bdd866.js',
  'team-tool-library.79eed6bb344d14b0.js',
]);
const COMPAT_0525 = Object.freeze([
  'app.100d8fc20d1333f8.js',
  'cloud-workspace.cc0e3613e54cab89.js',
  'looms-studio.83e56ab1297196e9.js',
  'production-settings.68033d26e922e43c.js',
]);
const COMPAT_0526 = Object.freeze([
  'app.ff7dc7202487bef6.js',
  'cloud-client.74f7e01dbda7417c.js',
  'cloud-model.283101700a6b22d2.js',
  'cloud-workspace.58b82bac1d65c47c.js',
  'idea-attachment.a05db8db03a86375.js',
  'meeting-report.897cacb0652470ba.js',
  'profiles.d1d469dad6300b70.js',
  'registry-admin.c0b38119f98708a6.js',
  'renderer.f1b7461d7ff9bef5.js',
  'starter-templates.476dc1889e0232a3.js',
  'storage.55093e59df793d98.js',
  'team-tool-library.f9f04b537e2d340f.js',
  'voice.f0c3b712cf4514f3.js',
]);
const COMPAT_0527 = Object.freeze([
  'app.565cd14902246eaf.js',
  'cloud-client.1efec46d7659f811.js',
  'cloud-model.329872d7fe2ae6d7.js',
  'cloud-workspace.a85bfc5660e3f9a1.js',
  'idea-attachment.21575abd52e16a3b.js',
  'meeting-report.a8f43dfd7b534d17.js',
  'profiles.e473523d7a286c3b.js',
  'registry-admin.ddb62353f722558e.js',
  'renderer.c0860f0051ccff9a.js',
  'starter-templates.13f97fbcbf2dd2c8.js',
  'storage.f0ec82ed01d441a6.js',
  'team-tool-library.9dc463539d57f6d9.js',
  'voice.80ae552e671e0039.js',
]);
const COMPAT_0528 = Object.freeze([
  'app.f2d4b4827578a05b.js',
  'loom-target-import.73da5b0fe62af477.js',
  'looms-studio.5af059b890460ee7.js',
  'styles.3e6cc9fbe28fc7a4.css',
]);
const COMPAT_0529 = Object.freeze([
  'app.ee1a12689cba43ed.js',
  'styles.107790e6d490e028.css',
]);
const COMPAT_0530 = Object.freeze([
  'app.560f1c3e83408678.js',
  'shift-logbook.4f493b871b44b69b.js',
  'styles.b88a80a4c56af570.css',
]);
const COMPAT_0531 = Object.freeze([
  'app.c029fa550e6e3710.js',
  'shift-logbook.2211ae7015b08d6f.js',
  'styles.e1671a76073e3306.css',
]);
const COMPAT_0532 = Object.freeze([
  'app.d6ece2d05db34ee3.js',
]);
const COMPAT_0533 = Object.freeze([
  'app.fe4f5a59a3e9d0b4.js',
  'styles.412882ce923dc754.css',
  'tool-icons.d481797e612c890e.js',
]);
const COMPAT_0534 = Object.freeze([
  'styles.5b3aab5a54de6deb.css',
]);
const COMPAT_0535 = Object.freeze([
  'styles.43407ba9e3faabd8.css',
]);
const COMPAT_0536 = Object.freeze([
  'app.ecea4176386891b5.js',
  'styles.c74c87f4d98e8e82.css',
  'tool-icons.e5a121f07eeca143.js',
]);
const COMPAT_0537 = Object.freeze([
  'app.ffd4a074209d54bc.js',
  'styles.16288992594fd3f3.css',
  'tool-icons.8311053a7f1d9689.js',
]);
const COMPAT_0538 = Object.freeze([
  'app.946426703d30f276.js',
  'shift-logbook.1578c400bdfe6a0f.js',
  'shift-logbook-model.1d6fc59c17d921a1.js',
  'styles.10a149e02607a8f8.css',
]);
const COMPAT_0539 = Object.freeze([
  'app.940c2bb54f0c0001.js',
  'cloud-workspace.22090eb6e9607d68.js',
  'insforge-admin.a65b85d41a8f8b73.js',
  'shift-logbook.e974eaff9a49bf59.js',
]);
const COMPAT_0540 = Object.freeze([
  'app.3d0adfd2023f9144.js',
  'insforge-admin.5601007ee11f7d38.js',
  'cloud-workspace.d093157aaafc0053.js',
  'styles.27cd994429106ab5.css',
]);
const COMPAT_0541 = Object.freeze([
  'app.bedaa4b2bdac3379.js',
  'cloud-workspace.2ef829bf83d2119e.js',
  'document-checklist.6aeab40fa977b722.js',
  'insforge-admin.3fe7b0737f41bd31.js',
  'styles.e14818a6732bc485.css',
  'tool-icons.b19ec69a22216078.js',
]);
const COMPAT_0542 = Object.freeze([
  'app.2f658004b4169533.js',
  'cloud-workspace.6ebf52c62db210ea.js',
  'styles.8f575857588bfdac.css',
]);
const COMPAT_0543 = Object.freeze([
  'app.dbeb631d57a983a3.js',
  'shift-logbook.102c003f1c86f327.js',
  'styles.63b1a84fe172aa4f.css',
]);
const COMPAT_0544 = Object.freeze([
  'app.0e6b80235818144c.js',
  'cloud-workspace.a5f0bbedf2f454b6.js',
  'insforge-admin.fa38a52a987b212a.js',
]);
const COMPAT_0545 = Object.freeze([
  'app.6a532f4fc357ceb6.js',
  'shift-logbook.8fd1c6f3f9c6d756.js',
  'styles.fb5875647302d4b3.css',
]);
const COMPAT_0546 = Object.freeze([
  'app.82eea7c966046777.js',
  'shift-logbook.4207576c25db04f8.js',
  'styles.75799c9391507e28.css',
]);
const COMPAT_0547 = Object.freeze([
  'app.9ac84862c1daab40.js',
  'shift-logbook.60c7a6363d5e273e.js',
  'styles.a43e3f7bb1c36b65.css',
]);
const COMPAT_0548 = Object.freeze([
  'app.3b4327b9c344e1bb.js',
  'document-checklist.a008e5132f5a39b0.js',
  'shift-logbook.cdf76593c9040928.js',
  'styles.2ea5b14bbfb1fab9.css',
]);
const COMPAT_0549 = Object.freeze([
  'app.bc60ee4828c1694c.js',
  'document-checklist.fdb4a6da3cd61b9f.js',
  'tool-icons.f0a7340acc8a3710.js',
  'styles.6872fb67a62bc872.css',
]);
const COMPAT_0550 = Object.freeze([
  'app.381d92606e1d9de6.js',
  'insforge-admin.96091c970cf6e94b.js',
  'cloud-workspace.c9d15239d203042c.js',
]);
const COMPAT_0551 = Object.freeze([
  'app.b1ccc0f32f803cc2.js',
  'team-tool-library.a57f116126905137.js',
  'cloud-workspace.2bd24b85a2d195c7.js',
]);
const COMPAT_0552 = Object.freeze([
  'app.45fea248a61bf000.js',
  'shift-logbook-model.60bb984f2c577241.js',
  'styles.61dc65ff28f72cc8.css',
]);
export const COMPAT_ASSETS = Object.freeze([...COMPAT_0523,...COMPAT_0524,...COMPAT_0525,...COMPAT_0526,...COMPAT_0527,...COMPAT_0528,...COMPAT_0529,...COMPAT_0530,...COMPAT_0531,...COMPAT_0532,...COMPAT_0533,...COMPAT_0534,...COMPAT_0535,...COMPAT_0536,...COMPAT_0537,...COMPAT_0538,...COMPAT_0539,...COMPAT_0540,...COMPAT_0541,...COMPAT_0542,...COMPAT_0543,...COMPAT_0544,...COMPAT_0545,...COMPAT_0546,...COMPAT_0547,...COMPAT_0548,...COMPAT_0549,...COMPAT_0550,...COMPAT_0551,...COMPAT_0552]);
const COMPAT_0524_SET = new Set(COMPAT_0524);
const COMPAT_0525_SET = new Set(COMPAT_0525);
const COMPAT_0526_SET = new Set(COMPAT_0526);
const COMPAT_0527_SET = new Set(COMPAT_0527);
const COMPAT_0528_SET = new Set(COMPAT_0528);
const COMPAT_0529_SET = new Set(COMPAT_0529);
const COMPAT_0530_SET = new Set(COMPAT_0530);
const COMPAT_0531_SET = new Set(COMPAT_0531);
const COMPAT_0532_SET = new Set(COMPAT_0532);
const COMPAT_0533_SET = new Set(COMPAT_0533);
const COMPAT_0534_SET = new Set(COMPAT_0534);
const COMPAT_0535_SET = new Set(COMPAT_0535);
const COMPAT_0536_SET = new Set(COMPAT_0536);
const COMPAT_0537_SET = new Set(COMPAT_0537);
const COMPAT_0538_SET = new Set(COMPAT_0538);
const COMPAT_0539_SET = new Set(COMPAT_0539);
const COMPAT_0540_SET = new Set(COMPAT_0540);
const COMPAT_0541_SET = new Set(COMPAT_0541);
const COMPAT_0542_SET = new Set(COMPAT_0542);
const COMPAT_0543_SET = new Set(COMPAT_0543);
const COMPAT_0544_SET = new Set(COMPAT_0544);
const COMPAT_0545_SET = new Set(COMPAT_0545);
const COMPAT_0546_SET = new Set(COMPAT_0546);
const COMPAT_0547_SET = new Set(COMPAT_0547);
const COMPAT_0548_SET = new Set(COMPAT_0548);
const COMPAT_0549_SET = new Set(COMPAT_0549);
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const TOOL_ART = Object.freeze([
  {path:'tool-art/announcement.png',size:1610184,sha256:'92cad31503120f134b6c2eafdde3ae9e2fb41f8e56b94da61236ef1158f6de98'},
  {path:'tool-art/report.png',size:1987086,sha256:'c12287a43ae16e97bcf369973c996ff0e75c7707f50d538bea800eaf590423cd'},
  {path:'tool-art/production.png',size:1006360,sha256:'ced35010c1362fe8dab1437cea2f943fc329eca5e7661538ace1a19e3db2afe8'},
  {path:'tool-art/logbook.png',size:1785967,sha256:'a41af37848fa3fffb66e07d44b93f3ab59d9a23c92a18d6a1e808123b685eccf'},
  {path:'tool-art/lamination.png',size:1500151,sha256:'ae72206dd8afd18d767070d4e0730948fec89dbdd351018f62b7cc3920b60849'},
  {path:'tool-art/looms.png',size:1677596,sha256:'1b931bc9432988d111db3c2404c0e39cd13c0fda3e23645de9b79bea7cd0ebd3'},
]);
// Metadatos aprobados en docs/STARTER-IMAGES.json. Se fijan aquí para que el empaquetado
// no dependa de un JSON móvil y sólo pueda publicar estas dos imágenes.
export const STARTER_IMAGES = Object.freeze([
  Object.freeze({
    path: 'templates/indestructibles.c9e3d4ac8d3d6f3f.png',
    sha256: 'c9e3d4ac8d3d6f3f3594e4883c4d1f9c3daeb7b4dbf4055a8225a1a90ab6c203',
    size: 2168242,
    width: 1254,
    height: 1254,
  }),
  Object.freeze({
    path: 'templates/super-guerreros.8200d4c6f9ede505.png',
    sha256: '8200d4c6f9ede50597c078bbb5ad7192fc9879dde83d7bd6fc8ef98ad8795a5a',
    size: 2378319,
    width: 1254,
    height: 1254,
  }),
]);

export const BRAND_SYMBOL=Object.freeze({"path":"brand/supertools-symbol.dde519ee1d6b5bbf.png","sha256":"dde519ee1d6b5bbfcc0c70332c81d3beb6f0af39c1d270219b6300d9a59fa6e3","size":586169});
export const CREATOR_PHOTO=Object.freeze({"path":"about/joel-triminio.2b1337ff184694b0.jpg","sha256":"2b1337ff184694b09ae27fb0a015ec32cdd3979aec1f157af0011841a33955b5","size":83059});
export const THEME_ART = Object.freeze([
  {"id":"ice-aurora","path":"themes/ice-aurora.1f8a7f5195899fec.webp","sha256":"1f8a7f5195899fec30bd51e55aa3dbfab68da2193a7a8ed09917b7cc5e2e4d9b","size":62192,"width":1672,"height":941},
  {"id":"lime-forest","path":"themes/lime-forest.171611d1d7ec124f.webp","sha256":"171611d1d7ec124fca35e04e2d52ce188618334fcb79ef9e73a543409855d587","size":96584,"width":1672,"height":941},
  {"id":"night-neural","path":"themes/night-neural.a240614da278ac75.webp","sha256":"a240614da278ac75a3b54fe1757099f319f7d8ad2ea144312f2a129a6094f592","size":63854,"width":1672,"height":941},
  {"id":"violet-eclipse","path":"themes/violet-eclipse.fcaf7e41bdd1727b.webp","sha256":"fcaf7e41bdd1727ba9649ababb77a78afef5d32131b1ef7f4505abbf5739bb65","size":34034,"width":1672,"height":941},
  {"id":"amber-topology","path":"themes/amber-topology.1d1bbae34676b97f.webp","sha256":"1d1bbae34676b97f2fe3680b7b32998e98e57fafbb2068cd1c74df98befd39a3","size":118390,"width":1672,"height":941},
  {"id":"halloween-desktop","path":"themes/halloween-desktop-4k.344a5f1d7bd0d7c3.webp","sha256":"344a5f1d7bd0d7c32e9ab25fa83de4a71214c690f1eecda2da79afc8cebbc9fd","size":665704,"width":3840,"height":2160,"desktop":true},
  {"id":"halloween-moon-desktop","path":"themes/halloween-moon-desktop-4k.02f9bd8c5ac84c40.webp","sha256":"02f9bd8c5ac84c40ae4f04d338eca77bd89b193ae20e65a4044986fd719794a6","size":994814,"width":3840,"height":2160,"desktop":true},
  {"id":"winter-desktop","path":"themes/winter-desktop-4k.b0c5d358abef9729.webp","sha256":"b0c5d358abef972935016638e51536a0c0c685f71627b2b8c587fdf3a89c5ce5","size":684908,"width":3840,"height":2160,"desktop":true},
  {"id":"winter-gold-desktop","path":"themes/winter-gold-desktop-4k.f5ad8a1f634c4a28.webp","sha256":"f5ad8a1f634c4a284dcbba3d92a181013afdd1132bedb294e19194f6a1e5f598","size":1153160,"width":3840,"height":2160,"desktop":true},
  {"id":"winter-snow-desktop","path":"themes/winter-snow-desktop-4k.73c847bbb35b189b.webp","sha256":"73c847bbb35b189bd7fa9d8e1d885f196ae5c07d23d3f7dfaa8aa250939124b7","size":997980,"width":3840,"height":2160,"desktop":true},
  {"id":"winter-gold","path":"themes/winter-gold.5ddd3ec92bde6765.webp","sha256":"5ddd3ec92bde6765c5c7d095e93fff7202aa2943a9b6b5ae42e59843bfaa090f","size":359112,"width":1024,"height":1536},
  {"id":"winter-snow","path":"themes/winter-snow.42fca70e703ce4c0.webp","sha256":"42fca70e703ce4c054c1a6cf684390a8ffd2860d241402895063926ea131ffb8","size":299506,"width":1024,"height":1536},
  {
    "id": "halloween-moon",
    "path": "themes/halloween-moon.8fbffa02c070af42.webp",
    "sha256": "8fbffa02c070af42c3659edbd2b45de13ba923050b1ba59d3fc2207209c68fdf",
    "size": 312308,
    "width": 1024,
    "height": 1536
  },
  {
    "id": "halloween",
    "path": "themes/halloween.270bd76a04c0f76c.webp",
    "sha256": "270bd76a04c0f76cff9b44f8b9522f4b57a71a886b2e221e15a0765b7435e894",
    "size": 152984,
    "width": 1024,
    "height": 1536
  },
  {
    "id": "winter",
    "path": "themes/winter.2b84eaa69482468d.webp",
    "sha256": "2b84eaa69482468d01e2cb3f72aa3d67daae471d7413ccca6ff2144e4ae7185a",
    "size": 145940,
    "width": 1024,
    "height": 1536
  }
]);

async function readThemeArt(source, sourceReal, art) {
  const file=path.join(source,art.path),info=await lstat(file);
  const maximum=art.desktop?2*1024*1024:512*1024;
  if(art.desktop&&(art.width!==3840||art.height!==2160))throw Error('Desktop artwork must be UHD');
  if(!info.isFile()||info.isSymbolicLink()||info.size>maximum)throw Error('Invalid theme artwork: '+art.path);
  if(!isWithin(await realpath(file),sourceReal))throw Error('Theme artwork outside source');
  const bytes=await readFile(file);
  if(bytes.length!==art.size||createHash('sha256').update(bytes).digest('hex')!==art.sha256)throw Error('Theme artwork integrity mismatch');
  if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')throw Error('Invalid WebP artwork');
  const dimensions=webpDimensions(bytes);
  if(dimensions.width!==art.width||dimensions.height!==art.height)throw Error('Theme artwork dimensions mismatch');
  return bytes;
}

export function webpDimensions(bytes){
  if(bytes.length<30||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'||bytes.readUInt32LE(4)+8!==bytes.length)throw Error('Invalid WebP dimensions');
  for(let offset=12;offset+8<=bytes.length;){const type=bytes.toString('ascii',offset,offset+4),size=bytes.readUInt32LE(offset+4),data=offset+8;if(data+size>bytes.length)throw Error('Truncated WebP');
    if(type==='VP8X'&&size>=10){if(bytes[data]&2)throw Error('Animated theme artwork is not supported');return {width:bytes.readUIntLE(data+4,3)+1,height:bytes.readUIntLE(data+7,3)+1};}
    if(type==='VP8 '&&size>=10&&bytes[data+3]===0x9d&&bytes[data+4]===1&&bytes[data+5]===0x2a)return {width:bytes.readUInt16LE(data+6)&0x3fff,height:bytes.readUInt16LE(data+8)&0x3fff};
    if(type==='VP8L'&&size>=5&&bytes[data]===0x2f){const bits=bytes.readUInt32LE(data+1);return {width:(bits&0x3fff)+1,height:((bits>>>14)&0x3fff)+1};}
    offset=data+size+(size%2);
  }throw Error('Missing WebP dimensions');
}

function shortHash(value) {
  return createHash('sha256').update(value).digest('hex').slice(0, 16);
}

function hashedName(name, hash) {
  return name.replace(/\.js$/, `.${hash}.js`);
}

function isWithin(file, directory) {
  return file.startsWith(directory + path.sep);
}

async function readStarterImage(source, sourceReal, image) {
  const file = path.join(source, image.path);
  const info = await lstat(file);
  if (!info.isFile() || info.isSymbolicLink()) throw new Error(`Invalid starter image: ${image.path}`);
  if (info.size > MAX_STARTER_IMAGE_BYTES) throw new Error(`Starter image exceeds 4 MiB: ${image.path}`);
  const resolved = await realpath(file);
  if (!isWithin(resolved, sourceReal)) throw new Error(`Starter image outside source: ${image.path}`);
  const data = await readFile(resolved);
  if (data.length !== image.size) throw new Error(`Starter image size mismatch: ${image.path}`);
  if (createHash('sha256').update(data).digest('hex') !== image.sha256) throw new Error(`Starter image hash mismatch: ${image.path}`);
  if (data.length < 33 || !data.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error(`Invalid PNG signature: ${image.path}`);
  if (data.readUInt32BE(8) !== 13 || data.toString('ascii', 12, 16) !== 'IHDR') throw new Error(`Invalid PNG IHDR: ${image.path}`);
  if (data.readUInt32BE(16) !== image.width || data.readUInt32BE(20) !== image.height) throw new Error(`Starter image dimensions mismatch: ${image.path}`);
  return data;
}

/**
 * Empaqueta los módulos JS con nombres hasheados. Los imports locales se reescriben en
 * orden topológico para que cada archivo apunte al hash real de su dependencia.
 * No usa bundler ni red; sólo lee los archivos del directorio public.
 */
export async function buildSite(source, destination) {
  if (path.resolve(source) === path.resolve(destination)) throw new Error('Use a separate output directory');
  const sourceFiles = Object.fromEntries(await Promise.all(MODULES.map(async name => [name, await readFile(path.join(source, name), 'utf8')])));
  const config = JSON.parse(await readFile(new URL('../admin-config.json', import.meta.url), 'utf8'));
  if (!/^https:\/\/[a-z0-9-]+\.us-east\.insforge\.app$/.test(config.baseUrl) || typeof config.anonKey !== 'string' || !config.anonKey) throw new Error('Invalid InsForge public configuration');
  const sdkBundle = await bundle({entryPoints:[path.join(source,'insforge-admin.js')],bundle:true,write:false,format:'esm',platform:'browser',target:'es2020',minify:true,external:['crypto'],alias:{'@insforge/sdk':INSFORGE_SDK_PATH},define:{INSFORGE_BASE_URL:JSON.stringify(config.baseUrl),INSFORGE_ANON_KEY:JSON.stringify(config.anonKey)}});
  sourceFiles['insforge-admin.js'] = sdkBundle.outputFiles[0].text;
  const workbookBundle = await bundle({entryPoints:[path.join(source,'loom-target-import.js')],bundle:true,write:false,format:'esm',platform:'browser',target:'es2020',minify:true,alias:{xlsx:XLSX_PATH}});
  sourceFiles['loom-target-import.js'] = workbookBundle.outputFiles[0].text;
  const htmlSource = await readFile(path.join(source, 'index.html'), 'utf8');
  const css = await readFile(path.join(source, 'styles.css'), 'utf8')+'\n'+await readFile(path.join(source, 'production.css'), 'utf8')+'\n'+await readFile(path.join(source, 'looms.css'), 'utf8')+'\n'+await readFile(path.join(source, 'shift-logbook.css'), 'utf8')+'\n'+await readFile(path.join(source, 'document-checklist.css'), 'utf8')+'\n'+await readFile(path.join(source, 'premium.css'), 'utf8')+'\n'+await readFile(path.join(source, 'corporate-board.css'), 'utf8')+'\n'+await readFile(path.join(source, 'team-carousel.css'), 'utf8');
  const version = JSON.parse(await readFile(path.join(source, 'version.json'), 'utf8'));
  if (version.protocol !== 1 || !/^\d+\.\d+\.\d+$/.test(version.version)) throw new Error('Invalid version/protocol');

  const dependencies = new Map();
  for (const [name, content] of Object.entries(sourceFiles)) {
    LOCAL_IMPORT.lastIndex = 0;
    const found = [...content.matchAll(LOCAL_IMPORT)].map(match => match[2]);
    for (const dependency of found) {
      if (!MODULES.includes(dependency)) throw new Error(`Unknown module imported by ${name}: ${dependency}`);
    }
    dependencies.set(name, found);
  }

  const ordered = [];
  const visiting = new Set();
  const visited = new Set();
  const visit = name => {
    if (visited.has(name)) return;
    if (visiting.has(name)) throw new Error(`Circular import at ${name}`);
    visiting.add(name);
    for (const dependency of dependencies.get(name) ?? []) visit(dependency);
    visiting.delete(name);
    visited.add(name);
    ordered.push(name);
  };
  for (const name of MODULES) visit(name);

  const outputNames = new Map();
  const output = {};
  for (const name of ordered) {
    const original = sourceFiles[name];
    const rewritten = original.replace(LOCAL_IMPORT, (match, quote, dependency) => {
      const outputName = outputNames.get(dependency);
      if (!outputName) throw new Error(`Dependency ${dependency} of ${name} was not built first`);
      return `from ${quote}./${outputName}${quote}`;
    });
    const outputName = hashedName(name, shortHash(rewritten));
    outputNames.set(name, outputName);
    output[outputName] = rewritten;
  }

  const cssName = `styles.${shortHash(css)}.css`;
  const appName = outputNames.get('app.js');
  if (!appName) throw new Error('app.js was not built');
  const html = htmlSource.replace(/\s*<link rel="stylesheet" href="\.\/team-carousel\.css">/,'').replace(/\s*<link rel="stylesheet" href="\.\/corporate-board\.css">/,'').replace(/\s*<link rel="stylesheet" href="\.\/looms\.css">/,'').replace(/\s*<link rel="stylesheet" href="\.\/production\.css">/,'')
    .replace(/\s*<link rel="stylesheet" href="\.\/premium\.css">/,'').replace(/\s*<link rel="stylesheet" href="\.\/document-checklist\.css">/,'')
    .replace('./theme-bootstrap.js', `./${outputNames.get('theme-bootstrap.js')}`)
    .replace(/\.\/app\.js(?:\?v=[\d.]+)?/, `./${appName}`)
    .replace(/\.\/styles\.css(?:\?v=[\d.]+)?/, `./${cssName}`);
  if (html === htmlSource || html.includes('./app.js?') || html.includes('./styles.css?')) {
    throw new Error('HTML assets missing');
  }

  const sourceReal = await realpath(source);
  for (const image of STARTER_IMAGES) output[image.path] = await readStarterImage(source, sourceReal, image);
  for (const art of TOOL_ART) {
    const file=path.join(source,art.path),info=await lstat(file);
    if(!info.isFile()||info.isSymbolicLink()||info.size!==art.size||info.size>2*1024*1024||!isWithin(await realpath(file),sourceReal))throw Error('Invalid tool art: '+art.path);
    const bytes=await readFile(file);
    if(!bytes.subarray(0,8).equals(PNG_SIGNATURE)||createHash('sha256').update(bytes).digest('hex')!==art.sha256)throw Error('Tool art integrity mismatch: '+art.path);
    output[art.path]=bytes;
  }

  for (const art of THEME_ART) output[art.path] = await readThemeArt(source, sourceReal, art);
  for (const texture of THEME_TEXTURES) {
    const file = path.join(source, texture), info = await lstat(file);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 32 * 1024 || !isWithin(await realpath(file), sourceReal)) throw Error('Invalid theme texture: ' + texture);
    const svg = await readFile(file, 'utf8');
    if (!/^<svg\s/.test(svg) || !svg.includes('</svg>') || /<script\b|\son\w+\s*=|(?:href|src)\s*=\s*["'](?:https?:|\/\/|javascript:)/i.test(svg)) throw Error('Unsafe theme texture: ' + texture);
    output[texture] = svg;
  }
  const creatorFile=path.join(source,CREATOR_PHOTO.path),creatorStat=await lstat(creatorFile);
  if(!creatorStat.isFile()||creatorStat.isSymbolicLink()||creatorStat.size>512*1024||!isWithin(await realpath(creatorFile),sourceReal))throw Error('Invalid creator photo');
  const creatorBytes=await readFile(creatorFile);
  if(creatorBytes.length!==CREATOR_PHOTO.size||createHash('sha256').update(creatorBytes).digest('hex')!==CREATOR_PHOTO.sha256||creatorBytes[0]!==255||creatorBytes[1]!==216)throw Error('Creator photo integrity mismatch');
  output[CREATOR_PHOTO.path]=creatorBytes;
  const brandFile=path.join(source,BRAND_SYMBOL.path),brandStat=await lstat(brandFile);
  if(!brandStat.isFile()||brandStat.isSymbolicLink()||!isWithin(await realpath(brandFile),sourceReal))throw Error('Invalid brand symbol');
  const brandBytes=await readFile(brandFile);
  if(brandBytes.length!==BRAND_SYMBOL.size||createHash('sha256').update(brandBytes).digest('hex')!==BRAND_SYMBOL.sha256||!brandBytes.subarray(0,8).equals(PNG_SIGNATURE))throw Error('Brand symbol integrity mismatch');
  output[BRAND_SYMBOL.path]=brandBytes;
  const reportLogoPath='plasti-nova-logo.png',reportLogoFile=path.join(source,reportLogoPath),reportLogoStat=await lstat(reportLogoFile);
  if(!reportLogoStat.isFile()||reportLogoStat.isSymbolicLink()||reportLogoStat.size!==21111||!isWithin(await realpath(reportLogoFile),sourceReal))throw Error('Invalid report logo');
  const reportLogoBytes=await readFile(reportLogoFile);
  if(!reportLogoBytes.subarray(0,8).equals(PNG_SIGNATURE)||createHash('sha256').update(reportLogoBytes).digest('hex')!=='d07beb9c10ff8afba003a41e31448aecc5788128ca88f5b2a88ace1109b1678a')throw Error('Report logo integrity mismatch');
  output[reportLogoPath]=reportLogoBytes;


  await mkdir(destination, {recursive:true});
  const installerCss=await readFile(path.join(source,'desktop-install.css'),'utf8');
  const installerCssName='desktop-install.'+shortHash(installerCss)+'.css';
  output[installerCssName]=installerCss;
  output['install.html']=(await readFile(path.join(source,'install.html'),'utf8')).replace('./desktop-install.js','./'+outputNames.get('desktop-install.js')).replace('./desktop-install.css','./'+installerCssName);
  output['app.webmanifest']=await readFile(path.join(source,'app.webmanifest'),'utf8');
  for(const size of [192,512]) {
    const name='brand/desktop-clear-'+size+'.png',bytes=await readFile(path.join(source,name));
    if(!bytes.subarray(0,8).equals(PNG_SIGNATURE)||bytes.readUInt32BE(16)!==size||bytes.readUInt32BE(20)!==size||bytes.length>512*1024)throw Error('Invalid desktop icon');
    output[name]=bytes;
  }
  output['index.html'] = html;
  output[cssName] = css;
  for (const name of COMPAT_ASSETS) {
    const release = COMPAT_0552.includes(name)
      ? '0.5.52'
      : COMPAT_0551.includes(name)
      ? '0.5.51'
      : COMPAT_0550.includes(name)
      ? '0.5.50'
      : COMPAT_0549_SET.has(name)
      ? '0.5.49'
      : COMPAT_0548_SET.has(name)
      ? '0.5.48'
      : COMPAT_0547_SET.has(name)
      ? '0.5.47'
      : COMPAT_0546_SET.has(name)
      ? '0.5.46'
      : COMPAT_0545_SET.has(name)
      ? '0.5.45'
      : COMPAT_0544_SET.has(name)
      ? '0.5.44'
      : COMPAT_0543_SET.has(name)
      ? '0.5.43'
      : COMPAT_0542_SET.has(name)
      ? '0.5.42'
      : COMPAT_0541_SET.has(name)
      ? '0.5.41'
      : COMPAT_0540_SET.has(name)
      ? '0.5.40'
      : COMPAT_0539_SET.has(name)
      ? '0.5.39'
      : COMPAT_0538_SET.has(name)
      ? '0.5.38'
      : COMPAT_0537_SET.has(name)
      ? '0.5.37'
      : COMPAT_0536_SET.has(name)
      ? '0.5.36'
      : COMPAT_0535_SET.has(name)
      ? '0.5.35'
      : COMPAT_0534_SET.has(name)
      ? '0.5.34'
      : COMPAT_0533_SET.has(name)
      ? '0.5.33'
      : COMPAT_0532_SET.has(name)
      ? '0.5.32'
      : COMPAT_0531_SET.has(name)
      ? '0.5.31'
      : COMPAT_0530_SET.has(name)
      ? '0.5.30'
      : COMPAT_0529_SET.has(name)
      ? '0.5.29'
      : COMPAT_0528_SET.has(name)
      ? '0.5.28'
      : COMPAT_0527_SET.has(name) ? '0.5.27'
      : COMPAT_0526_SET.has(name) ? '0.5.26'
      : COMPAT_0525_SET.has(name) ? '0.5.25'
      : COMPAT_0524_SET.has(name) ? '0.5.24' : '0.5.23';
    const content = await readFile(new URL(`../compat-assets/${release}/${name}`, import.meta.url));
    const expected = name.match(/\.([a-f0-9]{16})\.(?:js|css)$/)?.[1];
    if (!expected || shortHash(content) !== expected) throw Error('Invalid compatibility asset: ' + name);
    if (output[name] && !Buffer.from(output[name]).equals(content)) throw Error('Compatibility asset collision: ' + name);
    output[name] ??= content;
  }
  output['version.json'] = JSON.stringify(version, null, 2);
  output['.nojekyll'] = '';
  for (const [name, content] of Object.entries(output)) {
    const target = path.join(destination, name);
    await mkdir(path.dirname(target), {recursive:true});
    await writeFile(target, content);
  }
  return Object.keys(output);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const destination = path.resolve(process.argv[2] || path.join(web, 'dist'));
  console.log(`Built ${(await buildSite(path.join(web,'public'), destination)).length} public files in ${destination}`);
}
