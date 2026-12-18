import { readFileSync, readdirSync, mkdirSync, writeFileSync, lstatSync } from 'node:fs';
import { zipStore } from '../src/core/zip.js';

const files=[];
function collect(path) {
  const stat=lstatSync(path);
  if (stat.isDirectory()) {
    for (const name of readdirSync(path).sort()) {
      if (!name.startsWith('.') && !['tests','tools','scripts','dist'].includes(name)) collect(path+'/'+name);
    }
    return;
  }
  if (!stat.isFile() || !/^(manifest\.json|icons\/icon(16|32|48|128)\.png|_locales\/(en|zh_CN)\/messages\.json|src\/(core|popup|content)\/[\w-]+\.(js|css|html))$/.test(path))
    throw Error('Unexpected package file '+path);
  const data=readFileSync(path);
  const text=data.toString('utf8');
  if (/-----BEGIN [^-]*PRIVATE KEY-----|\beval\s*\(|\bnew\s+Function\b/i.test(text))
    throw Error('Unsafe code or key in '+path);
  if (!path.endsWith('.png')) {
    const stripped=text.replace(/http:\/\/schemas\.openxmlformats\.org\/(?:spreadsheetml\/2006\/main|officeDocument\/2006\/relationships|package\/2006)(?=['"])/g,'');
    if (/\b(?:https?|ftp|data|javascript|wss?):|(?:["'\x60(=]\s*)\/\//i.test(stripped) ||
        /<script\b(?![^>]*\bsrc=["'][\w./-]+["'])/i.test(text)) throw Error('Remote or inline code in '+path);
    if (path.endsWith('.json')) JSON.parse(text);
  }
  files.push([path,data]);
}
for (const path of ['manifest.json','icons','_locales','src']) collect(path);
const manifest=JSON.parse(files[0][1]);
const allowed=['activeTab','scripting','storage','downloads'];
if (manifest.manifest_version!==3 || manifest.permissions?.length!==allowed.length ||
    !allowed.every(p=>manifest.permissions.includes(p)) ||
    /<all_urls>|"(tabs|cookies|webRequest|host_permissions|optional_permissions|optional_host_permissions|content_scripts)"/i.test(JSON.stringify(manifest)))
  throw Error('Permission audit failed');
for (const path of [manifest.action.default_popup,...[16,32,48,128].map(n=>manifest.icons[n]),
  '_locales/en/messages.json','_locales/zh_CN/messages.json','src/content/scanner.js','src/popup/popup.js','src/popup/popup.css'])
  if (!files.some(([file])=>file===path)) throw Error('Missing '+path);
const zip=zipStore(files);
mkdirSync('dist',{recursive:true});
writeFileSync('dist/cleantable-mv3.zip',zip);
console.log('MV3 audit: 0 violations,',files.length,'files,',zip.length,'bytes -> dist/cleantable-mv3.zip');
