'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('app/styles/boot-36-v6494-aviation-final.css','utf8');
const radio=css.match(/\.v6494Nav button\[data-v6494-key="radio"\][^{}]*\{[^}]*\}/g)||[];
assert.equal(radio.filter(x=>!x.includes(' i')).length>=1,true,'Radio navigation styling exists');
assert(!radio.some(x=>/\[data-v6494-key="radio"\]\s*\{/.test(x)&&/background:|border-color:/.test(x)),
 'Radio tile must not carry a permanent border or background');
assert(css.includes('.v6494Nav button[data-v6494-key="radio"]:is(:hover,:focus-visible,.active){'),
 'PC radio highlight must follow hover or keyboard focus and preserve active section');
assert(css.includes('.v6494Nav:has(button:hover) button[data-v6494-key="radio"].active:not(:hover){'),
 'Moving across PC nav tiles must de-emphasize the old active radio tile');
assert(css.includes('#v157Drawer .v157MenuItem[data-sags-radio-shortcut]:is(:hover,:focus-visible,.active){'),
 'Mobile drawer radio shortcut must not be permanently highlighted');
assert(css.includes('.v6494Nav button:hover{border-color:var(--a-border);background:#0a2233'),
 'Hover emphasis on other nav items must remain available');
assert(!css.includes('#v157Drawer .v157MenuItem[data-sags-radio-shortcut]{border:1px solid'),
 'Drawer radio shortcut permanent border must be removed');
console.log('Radio navigation hover v1.15 PASS: no pinned frame, pointer follows other tiles, active and keyboard focus maintained');
