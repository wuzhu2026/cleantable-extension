import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,cpSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {extractTables,withLinkColumns} from '../src/core/table_extractor.js';
import {flattenJson} from '../src/core/json_flattener.js';
import {scanPiiColumns,maskTable} from '../src/core/pii_masker.js';
import {toCsv,toMarkdown,toSql} from '../src/core/exporters.js';
import {verifyLicenseKey} from '../src/core/license.js';
import {mock,row,cell,financial,workbook} from './workbook.mjs';

function temp(t) {
  const dir=mkdtempSync(join(tmpdir(),'ct-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
const th=textContent=>({tagName:'TH',textContent});
const anchor=(href,textContent='')=>({nodeType:1,tagName:'A',textContent,
  baseURI:'https://site.test/list/index',getAttribute:key=>key==='href'?href:null});

test('link columns retain sparse rows, order, URL components and v1.0.1 bytes',()=>{
  const first='https://site.test/item?a=1#frag', second='http://other.test/a,b|c';
  const links={childNodes:[anchor('../item?a=1#frag','=A'),anchor(first),anchor(second),
    {...anchor('/secret'),hidden:true}]};
  const invalid={childNodes:['javascript:1','mailto:a','tel:1','data:,a','ftp://x','http://[',' ']
    .map(href=>anchor(href))};
  const [raw]=extractTables(mock({rows:[
    row(th('Name'),th('Other'),th('')),row(),row(links,invalid,cell('x')),
    row(cell('B'),cell('y'),{childNodes:[anchor('#end','Z')]}),row(cell(''))]}));
  const {headers,rows}=withLinkColumns(raw);
  assert.deepEqual(headers,['Name','Name (URL)','Other','','3 (URL)']);
  const blank=['','','','',''];
  assert.deepEqual(rows,[blank,['=A',first+'\n'+second,'','x',''],
    ['B','','y','Z','https://site.test/list/index#end'],blank]);
  assert.equal(toCsv(headers,rows,{protectFormulas:true}),
    `\ufeffName,Name (URL),Other,,3 (URL)\r\n,,,,\r\n'=A,"${first}\n${second}",,x,\r\nB,,y,Z,https://site.test/list/index#end\r\n,,,,`);
  assert.ok(toCsv(headers,rows,{delimiter:'\t',protectFormulas:true}).includes(`'=A\t"${first}\n${second}"\t\tx\t`));
  assert.ok(toMarkdown(headers,rows).includes(first+'<br>http://other.test/a,b\\|c'));
  assert.equal(toCsv(raw.headers,raw.rows),'\ufeffName,Other,\r\n,,\r\n=A,,x\r\nB,y,Z\r\n,,');
  assert.equal(toCsv(raw.headers,raw.rows,{delimiter:'\t',bom:false}),'Name\tOther\t\r\n\t\t\r\n=A\t\tx\r\nB\ty\tZ\r\n\t\t');
  assert.equal(toMarkdown(raw.headers,raw.rows),'| Name | Other |  |\n| --- | --- | --- |\n|  |  |  |\n| =A |  | x |\n| B | y | Z |\n|  |  |  |');
});

test('headerless links retain first row and shift rowspan coordinates',()=>{
  const [raw]=extractTables(mock({rows:[row({...cell('',1,2),childNodes:[anchor('./a','A')]},cell('1')),row(cell('2'))]}));
  const table=withLinkColumns(raw);
  assert.deepEqual(table.headers,['1','1 (URL)','2']);
  assert.deepEqual(table.rows,[['A','https://site.test/list/a','1'],['','','2']]);
  assert.deepEqual(table.merges,[{r1:1,r2:2,c1:0,c2:0}]);
});

test('financial matrix, multiple headers, offsets and rectangular rows',()=>{
  const [table]=extractTables(mock(financial));
  assert.deepEqual(table.headers,['部门','收入','','总额']);
  assert.deepEqual(table.rows,[['','一季度','二季度',''],['研 发','15','20','35'],['','调整','','12.50']]);
  assert.deepEqual(table.merges,[[0,0,1,0],[0,1,0,2],[0,3,1,3],[2,0,3,0],[3,1,3,2]]
    .map(([r1,c1,r2,c2])=>({r1,c1,r2,c2})));
  assert.deepEqual([table.rowCount,table.colCount],[3,4]);
});
test('hidden ancestors, rows, cells, text nodes and rowspan zero',()=>{
  const invisible={style:{display:'none'}};
  const header={childNodes:[{nodeType:3,nodeValue:'item'},{nodeType:1,...invisible,textContent:'sort'}]};
  const table={rows:[row(header,{...cell('x'),style:{visibility:'hidden'}},cell('price')),
    row(cell('a',1,0),cell('1')),{...row(cell('z')),getAttribute:k=>k==='aria-hidden'?'true':null},row(cell('2'))]};
  const targets=[];
  const [data]=extractTables(mock({...table,parentElement:invisible},table),targets);
  assert.deepEqual(data.headers,['item','price']);
  assert.deepEqual(data.rows,[['a','1'],['','2']]);
  assert.deepEqual(targets,[table]);
});
test('ARIA and split header/body pairs',()=>{
  const aria={querySelectorAll:()=>['H','A'].map(x=>({querySelectorAll:()=>[cell(x)]}))};
  const parentElement={};
  const part=(name,s)=>({rows:[row(cell(s))],closest:sel=>sel.includes(name)?{parentElement}:null});
  for (const family of [['ant-table-header','ant-table-body'],['el-table__header-wrapper','el-table__body-wrapper']]) {
    const tables=extractTables(mock(aria,part(family[0],'name'),part(family[1],'value')));
    assert.equal(tables.length,2);
    assert.equal(tables[0].sourceType,'aria');
    assert.deepEqual(tables[0].rows,[['A']]);
    assert.deepEqual(tables[1].headers,['name']);
    assert.deepEqual(tables[1].rows,[['value']]);
  }
});
test('JSON envelope, sparse keys, arrays, single objects and deep paths',()=>{
  const obj={code:0,meta:[{x:1}],data:{items:[{a:{b:{c:1}},tags:['a','b']},{ok:false}]}};
  const data=flattenJson(JSON.stringify(obj));
  assert.equal(data.title,'data.items');
  assert.deepEqual(data.headers,['a.b.c','tags','ok']);
  assert.deepEqual(data.rows,[[1,'["a","b"]',null],[null,null,false]]);
  assert.deepEqual(flattenJson({a:1,b:null}).rows,[[1,null]]);
  assert.deepEqual(flattenJson([1,2]).rows,[[1],[2]]);
  let deep=1;
  for(let i=0;i<2000;i++) deep={x:deep};
  assert.equal(flattenJson(deep).headers[0].split('.').length,2000);
  assert.deepEqual(flattenJson('{"order":1234567890123456789}').rows,[['1234567890123456789']]);
  assert.throws(()=>flattenJson('oops'));
});
test('PII counts by type, embedded values, selected columns and immutability',()=>{
  const headers=['phone','email','id','bank','token','other'];
  const rows=[['13812341234 / 13900002222','alice@example.com','110101199001011234','6222021234567890123',
    'Bearer abc.def.ghi ghp_xxxx sk-test_123',42]];
  const original=structuredClone(rows);
  const scan=scanPiiColumns(headers,rows);
  assert.deepEqual(scan.map(c=>c.count),[2,1,1,1,3,0]);
  assert.deepEqual(scan[2].types,{idCard:1});
  assert.deepEqual(maskTable(headers,rows)[0],['138****1234 / 139****2222','a***@example.com',
    '110101********1234','6222***********0123','Bearer **** ghp_**** sk-****',42]);
  assert.equal(maskTable(headers,rows,[1])[0][0],rows[0][0]);
  assert.deepEqual(rows,original);
});
test('CSV BOM, RFC 4180, TSV and Markdown',()=>{
  assert.equal(toCsv(['中文','b'],[['a,b','"c"'],['x\ny',null]]),'\ufeff中文,b\r\n"a,b","""c"""\r\n"x\ny",');
  assert.equal(toCsv(['a','b'],[['a\tb',2]],{bom:false,delimiter:'\t'}),'a\tb\r\n"a\tb"\t2');
  assert.equal(toMarkdown(['a|b'],[['x\r\ny|z']]),'| a\\|b |\n| --- |\n| x<br>y\\|z |');
});
test('SQL dialects, batching, quoted identifiers, strings, nulls and long IDs',()=>{
  for (const [dialect,real] of Object.entries({mysql:'DOUBLE',postgresql:'DOUBLE PRECISION',sqlite:'REAL'})) {
    const q=dialect==='mysql'?'`':'"';
    const row=[1,'2.5','false','2025-12-31','000012345678',"O'Brien",null];
    const sql=toSql('a'+q+'b',['n','f','ok','date','id','x'+q,'n'],[row,row],{dialect,batchSize:1});
    assert.ok(sql.includes(q+'a'+q+q+'b'+q));
    assert.ok(sql.includes(q+'x'+q+q+q));
    for (const type of ['INTEGER',real,'BOOLEAN',dialect==='sqlite'?'TEXT':'TIMESTAMP']) assert.ok(sql.includes(type));
    assert.ok(sql.includes("'000012345678', 'O''Brien', NULL"));
    assert.equal(sql.match(/INSERT INTO/g).length,2);
  }
  assert.throws(()=>toSql('x',['a'],[],{batchSize:0}));
});
test('SQLite executes adversarial values as data',()=>{
  const payload="x\\'); DROP TABLE t; --";
  const sql=toSql('t',['name'],[[payload]],{dialect:'sqlite'});
  const code="import sqlite3,sys; db=sqlite3.connect(':memory:'); db.executescript(sys.stdin.read()); print(db.execute('select name from t').fetchone()[0])";
  assert.equal(execFileSync('python3',['-c',code],{input:sql,encoding:'utf8'}).trim(),payload);
});
test('XLSX ZIP CRC, all XML parts, styles, merges and exact values',t=>{
  const file=join(temp(t),'test.xlsx'), data=workbook();
  assert.ok(data instanceof Uint8Array);
  writeFileSync(file,data);
  t.diagnostic(execFileSync('python3',['tests/verify_xlsx.py',file],{encoding:'utf8'}).trim());
});
test('Ed25519 authentic, tampered, incorrect product and malformed keys',async()=>{
  const subtle=crypto.subtle;
  const pair=await subtle.generateKey('Ed25519',true,['sign','verify']);
  const pub=Buffer.from(await subtle.exportKey('spki',pair.publicKey)).toString('base64');
  const payload={v:1,product:'cleantable',tier:'pro',orderId:'order',issuedAt:Date.now()};
  async function sign(p) {
    const bytes=Buffer.from(JSON.stringify(p));
    const sig=Buffer.from(await subtle.sign('Ed25519',pair.privateKey,bytes));
    return 'CT1.'+bytes.toString('base64url')+'.'+sig.toString('base64url');
  }
  const key=await sign(payload);
  assert.equal(await verifyLicenseKey(key,pub),true);
  const other=await sign({...payload,orderId:'changed'});
  assert.equal(await verifyLicenseKey(other.split('.').slice(0,2).join('.')+'.'+key.split('.')[2],pub),false);
  assert.equal(await verifyLicenseKey(await sign({...payload,product:'other'}),pub),false);
  assert.equal(await verifyLicenseKey(key),false);
  assert.equal(await verifyLicenseKey('CT1.?.!',pub),false);
});
test('build rejects unsafe scripts, private keys and excessive permissions',t=>{
  const cwd=temp(t);
  for (const path of ['scripts','src','manifest.json','icons','_locales']) cpSync(path,join(cwd,path),{recursive:true});
  const run=()=>spawnSync(process.execPath,['scripts/build.mjs'],{cwd,encoding:'utf8'});
  assert.equal(run().status,0);
  const file=join(cwd,'src/core/probe.js');
  for (const bad of ['eval (x)','new Function("x")','import("https://example.com/code.js")',
    '<script src="//example.com/x"></script>','-----BEGIN PRIVATE KEY-----']) {
    writeFileSync(file,bad);
    assert.notEqual(run().status,0,bad);
  }
  writeFileSync(file,'');
  const manifest=JSON.parse(readFileSync('manifest.json'));
  for (const bad of ['tabs','cookies','webRequest','<all_urls>']) {
    writeFileSync(join(cwd,'manifest.json'),JSON.stringify({...manifest,permissions:[...manifest.permissions,bad]}));
    assert.notEqual(run().status,0);
  }
});
test('Firefox and default builds differ only in Gecko settings',t=>{
  const cwd=temp(t);
  for (const path of ['scripts','src','manifest.json','icons','_locales']) cpSync(path,join(cwd,path),{recursive:true});
  for (const args of [[],['--firefox']]) execFileSync(process.execPath,['scripts/build.mjs',...args],{cwd});
  assert.deepEqual(readFileSync(join(cwd,'manifest.json')),readFileSync('manifest.json'));
  execFileSync('python3',['-c',`
from zipfile import ZipFile
from pathlib import Path
import json
files = ['manifest.json', 'icons/icon128.png', 'icons/icon16.png', 'icons/icon32.png', 'icons/icon48.png',
         '_locales/en/messages.json', '_locales/zh_CN/messages.json', 'src/content/scanner.js',
         'src/core/exporters.js', 'src/core/json_flattener.js', 'src/core/license.js', 'src/core/pii_masker.js',
         'src/core/table_extractor.js', 'src/core/xlsx_writer.js', 'src/core/zip.js',
         'src/popup/popup.css', 'src/popup/popup.html', 'src/popup/popup.js']
with ZipFile('dist/cleantable-mv3.zip') as default, ZipFile('dist/cleantable-firefox.zip') as firefox:
    assert default.namelist() == firefox.namelist() == files
    for name in files[1:]:
        assert default.read(name) == firefox.read(name) == Path(name).read_bytes()
    assert default.read('manifest.json') == Path('manifest.json').read_bytes()
    manifest = json.loads(default.read('manifest.json'))
    assert manifest['version'] == '1.1.0' and manifest['manifest_version'] == 3
    assert manifest['permissions'] == ['activeTab','scripting','storage','downloads']
    assert 'browser_specific_settings' not in manifest
    manifest['browser_specific_settings'] = {'gecko': {
        'id':'cleantable@wuzhu.dev', 'strict_min_version':'140.0',
        'data_collection_permissions':{'required':['none']}},
        'gecko_android':{'strict_min_version':'142.0'}}
    assert json.loads(firefox.read('manifest.json')) == manifest
`],{cwd});
});

test('injected scanner, JSON visibility, highlight and disconnect cleanup',async t=>{
  const listeners={};
  const pre={textContent:'{"data":[{"x":1}]}',closest:()=>null,getClientRects:()=>[{}]};
  const globals={document:{querySelector:()=>pre,contentType:'application/json'},
    getComputedStyle:()=>({visibility:'visible'}),
    chrome:{runtime:{onConnect:{addListener:fn=>listeners.connect=fn}}}};
  const {runInNewContext}=await import('node:vm');
  const code=readFileSync('src/content/scanner.js','utf8');
  assert.equal(runInNewContext(code,globals),pre.textContent);
  const listener=listeners.connect;
  runInNewContext(code,globals);
  assert.equal(listeners.connect,listener);
  listener({name:'cleantable',onMessage:{addListener:fn=>listeners.message=fn},
    onDisconnect:{addListener:fn=>listeners.disconnect=fn}});
  let highlighted=0;
  Object.assign(pre,{isConnected:true,scrollIntoView(){},animate(){highlighted++;return {cancel(){highlighted--;}};}});
  listeners.message({id:'json'});
  assert.equal(highlighted,1);
  listeners.message({id:null});
  assert.equal(highlighted,0);
  listeners.message({id:'json'});
  listeners.disconnect();
  assert.equal(highlighted,0);
  pre.closest=()=>pre;
  assert.equal(runInNewContext(code,globals),null);
});
for (const mode of ['chrome','browser','callback'])
test(mode+' popup scans, copies, combines, gates Pro, activates and exports masked data',async t=>{
  class Element {
    constructor() { this.children=[]; this.dataset={}; this.hidden=true; }
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) { this.children=nodes; }
    focus() { this.focused=true; }
  }
  const els=new Map();
  const get=s=>{
    if (!els.has(s)) els.set(s,new Element());
    return els.get(s);
  };
  const actions=['csv','md','copyMd','copyTsv','sql','copySql','xlsx','json'].map(act=>{
    const button=get('[data-act="'+act+'"]');
    button.dataset.act=act;
    return button;
  });
  const saved=[],copied=[],downloads=[];
  const source=readFileSync('src/core/license.js','utf8');
  const dir=temp(t);
  cpSync('src',join(dir,'src'),{recursive:true});
  writeFileSync(join(dir,'package.json'),'{"type":"module"}');
  const pair=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
  const pub=Buffer.from(await crypto.subtle.exportKey('spki',pair.publicKey)).toString('base64');
  writeFileSync(join(dir,'src/core/license.js'),source.replace(/const PUBLIC_KEY = '[^']+';/,
    "const PUBLIC_KEY = '"+pub+"';"));
  const page=mock({rows:[row(cell('phone')),row(cell('13812341234'))]},
    {rows:[row(th('name')),row({childNodes:[anchor('/ada','Ada')]})]});
  let reads=0, disconnects=0, injectionError=false;
  const messages=[];
  function asyncApi(fn) {
    return (...args)=>{
      if (mode==='callback') {
        const callback=args.pop();
        Promise.resolve(fn(...args)).then(callback);
        return;
      }
      if (mode==='browser') assert.equal(args.length,1);
      return Promise.resolve(fn(...args));
    };
  }
  const globals={
    document:{querySelector:get,querySelectorAll:s=>s==='[data-act]'?actions:[],
      createElement:()=>new Element(),documentElement:{}},
    chrome:{},
    [mode==='browser'?'browser':'chrome']:{
      storage:{local:{get:asyncApi(key=>{assert.equal(key,'key');reads++;return {};}),
        set:asyncApi(v=>saved.push(v))}},
      tabs:{query:asyncApi(()=>[{id:1}]),connect:()=>({
        postMessage:m=>messages.push(m),disconnect:()=>disconnects++
      })},
      scripting:{executeScript:asyncApi(({func})=>injectionError ? [{error:'restricted'}] : [{result:func?func(page):null}])},
      downloads:{download:asyncApi(async({url,filename})=>downloads.push([filename,await (await fetch(url)).text()]))}
    },
    navigator:{language:'zh-CN',clipboard:{writeText:async data=>copied.push(data)}},
    setTimeout:(fn,ms)=>{const handle=setTimeoutOriginal(fn,ms);handle.unref();return handle;}
  };
  const setTimeoutOriginal=globalThis.setTimeout;
  for(const [key,value] of Object.entries(globals)) {
    const before=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>{if(before) Object.defineProperty(globalThis,key,before); else delete globalThis[key];});
    Object.defineProperty(globalThis,key,{configurable:true,value});
  }
  get('#dialect').value='sqlite';
  await import(join(dir,'src/popup/popup.js'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(get('#list').children.length,2);
  assert.equal(reads,1);
  get('#list').children[0].onmouseenter();
  assert.equal(messages.length,1);
  injectionError=true;
  await get('#refresh').onclick();
  assert.equal(disconnects,1);
  assert.equal(get('main').hidden,true);
  assert.equal(get('#refresh').disabled,false);
  injectionError=false;
  await get('#refresh').onclick();
  assert.equal(get('main').hidden,false);
  const second=get('#list').children[1].children[0].children[0];
  second.checked=true;
  second.onchange();
  await actions[3].onclick();
  assert.equal(copied[0],'phone\tname\r\n13812341234\t\r\n\tAda');
  await actions[6].onclick();
  assert.equal(get('#panel').hidden,false);
  assert.equal(downloads.length,0);
  get('#mask').checked=true;
  await actions[0].onclick();
  assert.equal(downloads.length,0);
  const bytes=Buffer.from(JSON.stringify({product:'cleantable',v:1,orderId:'abc',tier:'pro',issuedAt:Date.now()}));
  const sig=Buffer.from(await crypto.subtle.sign('Ed25519',pair.privateKey,bytes));
  get('#key').value='CT1.'+bytes.toString('base64url')+'.'+sig.toString('base64url');
  await get('form').onsubmit({preventDefault(){}});
  assert.equal(saved.length,1);
  await actions[0].onclick();
  assert.equal(downloads[0][0],'CleanTable.csv');
  assert.ok(downloads[0][1].includes('138****1234'));
  await actions[5].onclick();
  assert.ok(copied[1].includes('138****1234'));
  await actions[6].onclick();
  assert.equal(downloads[1][0],'CleanTable.xlsx');
  assert.ok(downloads[1][1].includes('xl/worksheets/sheet2.xml'));
  get('#mask').checked=false;
  get('#links').checked=true;
  get('#links').onchange();
  const sample=get('#sample').children[0].children.map(tr=>tr.children.map(td=>td.textContent));
  assert.deepEqual(sample,[['name','name (URL)'],['Ada','https://site.test/ada']]);
  await actions[7].onclick();
  assert.deepEqual(JSON.parse(downloads[2][1]),{headers:['phone',...sample[0]],
    rows:[['13812341234','',''],['',...sample[1]]]});
  await actions[3].onclick();
  assert.equal(copied.at(-1),'phone\tname\tname (URL)\r\n13812341234\t\t\r\n\tAda\thttps://site.test/ada');
  get('#links').checked=false;
  get('#links').onchange();
  await actions[3].onclick();
  assert.equal(copied.at(-1),copied[0]);
});

test('Shadow DOM traversal, sr-only/noscript/svg filtering and form controls',()=>{
  const shadowTable={id:'inside-shadow',rows:[row(cell('SCol')),row(cell('SVal'))]};
  const hiddenHost={style:{display:'none'}};
  const hiddenShadowTable={id:'hidden-shadow',parentNode:{host:hiddenHost},rows:[row(cell('X'))]};
  const hostVisible={shadowRoot:{querySelectorAll:sel=>sel==='*'?[]:[shadowTable]}};
  const hostHidden={...hiddenHost,shadowRoot:{querySelectorAll:sel=>sel==='*'?[]:[hiddenShadowTable]}};
  const root={querySelectorAll:sel=>sel==='*'?[hostVisible,hostHidden]:[]};
  const found=extractTables(root);
  assert.equal(found.length,1);
  assert.equal(found[0].title,'inside-shadow');
  assert.deepEqual(found[0].rows,[['SVal']]);

  const srSpan={nodeType:1,tagName:'SPAN',style:{clip:'rect(0px, 0px, 0px, 0px)'},childNodes:[{nodeType:3,nodeValue:'Sort'}]};
  const svgIcon={nodeType:1,tagName:'SVG',childNodes:[{nodeType:1,tagName:'TITLE',childNodes:[{nodeType:3,nodeValue:'Icon'}]}]};
  const noscript={nodeType:1,tagName:'NOSCRIPT',childNodes:[{nodeType:3,nodeValue:'No JS'}]};
  const inpText={nodeType:1,tagName:'INPUT',type:'text',value:'42.5'};
  const inpHidden={nodeType:1,tagName:'INPUT',type:'hidden',value:'secret'};
  const inpCheck={nodeType:1,tagName:'INPUT',type:'checkbox',checked:true};
  const sel={nodeType:1,tagName:'SELECT',selectedOptions:[{textContent:'High'}],
    childNodes:[{nodeType:1,tagName:'OPTION',childNodes:[{nodeType:3,nodeValue:'Low'}]}]};
  const srOnlyHeader={childNodes:[{nodeType:1,tagName:'SPAN',style:{clip:'rect(0px, 0px, 0px, 0px)'},childNodes:[{nodeType:3,nodeValue:'Last commit'}]}]};
  const tricky={rows:[
    row({childNodes:[{nodeType:3,nodeValue:'Metric'},srSpan,svgIcon]},srOnlyHeader,cell('Editable')),
    row({childNodes:[{nodeType:3,nodeValue:'Revenue'},noscript]},cell('feat'),{childNodes:[inpText,inpHidden,inpCheck,sel]})
  ]};
  const [clean]=extractTables(mock(tricky));
  assert.deepEqual(clean.headers,['Metric','Last commit','Editable']);
  assert.deepEqual(clean.rows,[['Revenue','feat','42.5 ✓ High']]);
});
