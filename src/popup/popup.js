import { extractTables, withLinkColumns } from '../core/table_extractor.js';
import { flattenJson } from '../core/json_flattener.js';
import { scanPiiColumns, maskTable } from '../core/pii_masker.js';
import { toCsv, toSql, toMarkdown } from '../core/exporters.js';
import { writeXlsx } from '../core/xlsx_writer.js';
import { verifyLicenseKey } from '../core/license.js';

const api = globalThis.browser ?? globalThis.chrome;

// browser.* takes no callback. Chrome may deliver the result either way.
async function call(receiver, method, arg) {
  if (globalThis.browser) return receiver[method](arg);
  return new Promise((resolve,reject)=>{
    const result=receiver[method](arg,value=>{
      const error=api.runtime?.lastError;
      if (error) reject(new Error(error.message));
      else resolve(value);
    });
    result?.then(resolve,reject);
  });
}

const $ = selector=>document.querySelector(selector);
const zh = navigator.language.startsWith('zh');
document.documentElement.lang = zh ? 'zh-CN':'en';
const t = (en,cn)=>zh ? cn:en;
const words = {
  activate:t('Activate Pro offline','离线激活 Pro'), verify:t('Activate','激活'),
  links:t('Include link URLs','附带链接列'),
  mask:t('Mask sensitive data','敏感信息脱敏'), local:t('On device only · No uploads','仅在本机处理 · 不上传数据'),
  copy:t('Copy','复制'), preview:t('Preview','预览'), refresh:t('Scan again','重新扫描'),
  empty:t('No visible tables or JSON found.','未找到可见表格或 JSON。'),
  blocked:t('Cannot read this page. Try a regular webpage.','无法读取此页，请在普通网页上重试。'),
  choose:t('Select a table','请选择表格'), failed:t('Export failed. Try again.','导出失败，请重试。')
};
document.querySelectorAll('[data-t]').forEach(el=>el.textContent=words[el.dataset.t]);
$('[data-act="copyMd"]').textContent=words.copy+' Markdown';
$('[data-act="copyTsv"]').textContent=words.copy+' TSV';
$('[data-act="copySql"] span').textContent=words.copy;
$('#refresh').title=words.refresh;
const state = text=>$('#state').textContent=text;
let sources=[], tables=[], current, port, pro=false, sqlView=false;
const selected = ()=>tables.filter(table=>table.checked);
function element(tag,text) {
  const el=document.createElement(tag);
  if (text !== undefined) el.textContent=text;
  return el;
}
function activate() {
  pro=true;
  $('#panel').hidden=true;
  $('#license').textContent='PRO ✓';
  $('#key').value='';
}
$('#license').onclick=()=>{ if (!pro) $('#panel').hidden=!$('#panel').hidden; };
$('form').onsubmit=async event=>{
  event.preventDefault();
  const key=$('#key').value.trim();
  if (!await verifyLicenseKey(key)) {
    $('#feedback').textContent=t('Invalid key. Check the complete code.','激活码无效，请检查是否完整。');
    return;
  }
  try {
    await call(api.storage.local,'set',{key});
  } catch {
    $('#feedback').textContent=t('Could not save key. Try again.','激活码保存失败，请重试。');
    return;
  }
  activate();
};
function highlight(id) {
  try { port?.postMessage({id}); } catch { state(words.blocked); }
}
function preview() {
  const chosen=selected();
  if (!chosen.includes(current)) current=chosen[0];
  document.querySelectorAll('[data-act]').forEach(b=>b.disabled=!current);
  const sample=$('#sample');
  sample.replaceChildren();
  $('#pii').textContent='';
  $('#preview').textContent=current ? current.title+' · '+words.preview+' '+Math.min(5,current.rows.length) : words.choose;
  $('#view').textContent=sqlView ? t('Table','表格'):'SQL';
  if (!current) return;
  const {headers,rows,title}=current;
  const slice=rows.slice(0,5);
  const data=$('#mask').checked ? maskTable(headers,slice) : slice;
  if (sqlView) sample.append(element('pre',toSql(title,headers,data,{dialect:$('#dialect').value})));
  else {
    const table=element('table');
    [headers,...data].forEach((row,i)=>{
      const tr=element('tr');
      for (const value of row) tr.append(element(i?'td':'th',value ?? ''));
      table.append(tr);
    });
    sample.append(table);
  }
  const notes=chosen.flatMap(tab=>tab.pii.filter(c=>c.count).map(c=>
    (chosen.length>1 ? tab.title+' / ':'')+(c.header || '#'+(c.index+1))+' × '+c.count));
  $('#pii').textContent=notes.length ? t('Sensitive columns · ','敏感列 · ')+notes.join(', ') : '';
}
function renderList(reset=false) {
  const previous=current?.id;
  const checked=new Set(selected().map(tab=>tab.id));
  tables=$('#links').checked ? sources.map(withLinkColumns) : sources;

  const list=$('#list');
  list.replaceChildren();
  const primary=tables.reduce((best,tab)=>
    (!best || tab.rows.length*tab.headers.length > best.rows.length*best.headers.length) ? tab : best, null);
  current=reset ? primary : tables.find(tab=>tab.id===previous);
  tables.forEach(tab=>{
    tab.checked=reset ? tab===primary : checked.has(tab.id);
    tab.pii=scanPiiColumns(tab.headers,tab.rows);
    const item=element('div'), label=element('label'), input=element('input');
    item.className='item';
    input.type='checkbox';
    input.checked=tab.checked;
    input.onchange=()=>{
      tab.checked=input.checked;
      if (tab.checked) current=tab;
      preview();
      highlight(current?.id);
    };
    const focus=element('button',words.preview);
    focus.onclick=()=>{
      input.checked=tab.checked=true;
      current=tab;
      preview();
      highlight(tab.id);
    };
    label.append(input,element('span',tab.title));
    item.append(label,element('small',tab.rows.length+' × '+tab.headers.length),focus);
    item.onmouseenter=()=>highlight(tab.id);
    item.onmouseleave=()=>highlight(null);
    list.append(item);
  });
  preview();
}
async function scan() {
  $('#refresh').disabled=true;
  $('main').hidden=true;
  state(t('Scanning…','扫描中…'));
  try {
    port?.disconnect();
    const [tab]=await call(api.tabs,'query',{active:true,currentWindow:true});
    const target={tabId:tab.id};
    const [raw]=await call(api.scripting,'executeScript',{target,files:['src/content/scanner.js']});
    if (raw.error) throw raw.error;
    const [found]=await call(api.scripting,'executeScript',{target,func:extractTables});
    if (found.error) throw found.error;
    sources=found.result;
    if (raw.result) {
      try {
        const data=flattenJson(raw.result);
        if (data.headers.length) sources.push({...data,id:'json'});
      } catch { /* A plain text response can also use pre. */ }
    }
    port=api.tabs.connect(tab.id,{name:'cleantable'});
    state(sources.length ? t('Sources · ','数据源 · ')+sources.length : words.empty);
    $('main').hidden=!sources.length;
    renderList(true);
  } catch { state(words.blocked); }
  finally { $('#refresh').disabled=false; }
}
$('#refresh').onclick=scan;
$('#view').onclick=()=>{sqlView=!sqlView;preview();};
$('#dialect').onchange=()=>{sqlView=true;preview();};
$('#mask').onchange=preview;
$('#links').onchange=()=>renderList();

// Match repeated labels by occurrence so duplicate headers never discard values.
function combine(sheets) {
  const headers=[], keys=new Map(), rows=[];
  const indices=sheets.map(sheet=>{
    const seen=new Map(), columns=[], urls=new Set(sheet.urlColumns);
    sheet.headers.forEach((h,i)=>{
      if (urls.has(i)) {
        const parent=columns.at(-1);
        parent.url ??= {name:h};
        columns.push(parent.url);
        return;
      }
      const nth=seen.get(h) || 0;
      seen.set(h,nth+1);
      const key=JSON.stringify([h,nth]);
      if (!keys.has(key)) keys.set(key,{name:h});
      columns.push(keys.get(key));
    });
    return columns;
  });
  // A later sheet may be the first to supply links for a shared column.
  for (const column of keys.values()) {
    column.index=headers.push(column.name)-1;
    if (column.url) column.url.index=headers.push(column.url.name)-1;
  }
  sheets.forEach((sheet,i)=>{
    for (const row of sheet.rows) {
      const values=Array(headers.length).fill('');
      row.forEach((v,j)=>values[indices[i][j].index]=v);
      rows.push(values);
    }
  });
  return {headers,rows};
}
async function output(action) {
  const mask=$('#mask').checked;
  if (!pro && (mask || ['xlsx','sql','copySql'].includes(action))) {
    $('#panel').hidden=false;
    $('#key').focus();
    return;
  }
  const names=new Set();
  const sheets=selected().map(tab=>{
    let name=tab.title, n=2;
    while (names.has(name.toLowerCase())) name=tab.title+'_'+n++;
    names.add(name.toLowerCase());
    return {...tab,name,rows:mask ? maskTable(tab.headers,tab.rows) : tab.rows};
  });
  let data;
  if (action==='xlsx') data=writeXlsx(sheets);
  else if (action==='sql' || action==='copySql') data=sheets.map(s=>
    toSql(s.name,s.headers,s.rows,{dialect:$('#dialect').value})).join('\n\n');
  else if (action==='md' || action==='copyMd') data=sheets.map(s=>
    toMarkdown(s.headers,s.rows)).join('\n\n');
  else {
    const {headers,rows}=combine(sheets);
    // A matrix preserves duplicate and blank header labels.
    data=action==='json' ? JSON.stringify({headers,rows},null,2) :
      toCsv(headers,rows,{protectFormulas:$('#links').checked,bom:action==='csv',
        delimiter:action==='csv' ? ',' : '\t'});
  }
  if (action.startsWith('copy')) {
    await navigator.clipboard.writeText(data);
    state(t('Copied','已复制'));
  } else {
    const url=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}));
    try {
      await call(api.downloads,'download',{url,filename:'CleanTable.'+action});
      state(t('Download started','已开始下载'));
    } finally { setTimeout(()=>URL.revokeObjectURL(url),30000); }
  }
}
document.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>output(b.dataset.act).catch(()=>state(words.failed)));
call(api.storage.local,'get','key').then(async ({key})=>{
  if (key && await verifyLicenseKey(key)) activate();
}).catch(()=>{ /* Scanning remains available without local storage. */ });
scan();
