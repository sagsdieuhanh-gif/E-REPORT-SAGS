const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const css=fs.readFileSync(__dirname+'/../app/styles/boot-36-v6494-aviation-final.css','utf8');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const normalize=s=>s.replace(/(?<=[{;])(\s*)(color|font-size|font-weight|letter-spacing)\s*:\s*([^;}]+)/g,'$1$2:__TEXT__');
const radioOriginal=[
 '.v6494Nav button[data-v6494-key="radio"]{background:#103849;border-color:#3c7b8d;color:#ecfbff}',
 '.v6494Nav button[data-v6494-key="radio"] i{background:#125069;color:#8df5e2}',
 '#v157Drawer .v157MenuItem[data-sags-radio-shortcut]{border:1px solid #4c8497!important;background:#12364b!important;color:#e7fbff!important}'
].join('\n');
const pinnedStart=css.indexOf('/* Radio is a normal navigation item, not an always-selected tile.');
const pinnedEnd=css.indexOf('@media(min-width:768px) and (max-width:1150px)',pinnedStart);
assert(pinnedStart>=0&&pinnedEnd>pinnedStart,'Radio nav hover correction must be present');
const priorStructure=css.slice(0,pinnedStart)+radioOriginal+'\n'+css.slice(pinnedEnd);
const baselineCss=priorStructure.split('/* RADIO_MANAGER:')[0].trimEnd()+'\n';
const structuralHash=crypto.createHash('sha256').update(normalize(baselineCss)).digest('hex');
assert.match(css,/body\.sags-radio-manager #v6494AviationHome \[data-v6494-key="myflight"\]/,'Radio-only role must hide My Flight');
assert.equal(structuralHash,'389b3b8388550efde748667496b04e488107b724fd6e891583c70acc2e0582d6','Typography update changed CSS properties other than existing color/font-size/font-weight/letter-spacing');
assert.match(css,/\.v6494Nav button span small\{[^}]*font-size:9px/);
assert.match(css,/\.v6494MobileBrand small\{[^}]*font-size:8px/);
assert.match(css,/#fwcModal\.show \.fwcSub\{color:#b9ced9/);
assert(!css.includes('@import'),'No third-party font requests');
assert.equal([...html.matchAll(/<link[^>]+rel="stylesheet"/g)].length,6,'Do not add an extra CSS request');
assert(!html.includes('ui-readable-flight360.v1.css'),'Do not restore failed V2.5.14 extra CSS');
console.log('Typography V2.5.15: original layout-rule digest and stylesheet count preserved.');
