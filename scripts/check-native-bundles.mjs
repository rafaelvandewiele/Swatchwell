import assert from 'node:assert/strict';
import {readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';

const [platform,directory]=process.argv.slice(2);
assert.ok(['ios','android'].includes(platform),'Expected ios or android');
assert.ok(directory,'Expected Expo export directory');
function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(join(dir,entry.name)):[join(dir,entry.name)]);}
const files=walk(directory);
const bundles=files.filter(path=>path.includes('/'+platform+'/')&&/\.(?:hbc|js|jsbundle)$/.test(path)&&statSync(path).size>0);
assert.ok(bundles.length,'No nonempty '+platform+' production JS/Hermes bundle in '+directory);
const bytes=bundles.reduce((size,path)=>size+statSync(path).size,0);
console.log('PASS '+platform+' Expo production bundle: '+bundles.length+' file(s), '+bytes+' bytes');
