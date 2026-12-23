export function toCsv(headers,rows,{bom=true,delimiter=',',protectFormulas=false}={}) {
  const line = row => row.map(v=>{
    let s = String(v ?? '');
    if (protectFormulas && /^\s*[=+@-]/.test(s)) s = "'" + s;
    return s.includes(delimiter) || /["\r\n]/.test(s) ? '"'+s.replaceAll('"','""')+'"' : s;
  }).join(delimiter);
  return (bom ? '\uFEFF':'')+[line(headers),...rows.map(line)].join('\r\n');
}
export function toMarkdown(headers,rows) {
  const line = row => '| '+row.map(v=>String(v ?? '').replaceAll('\\','\\\\')
    .replaceAll('|','\\|').replace(/\r\n?|\n/g,'<br>')).join(' | ')+' |';
  return [line(headers),line(headers.map(()=>'---')),...rows.map(line)].join('\n');
}

export function toSql(tableName,headers,rows,{dialect='postgresql',batchSize=100}={}) {
  if (!['postgresql','mysql','sqlite'].includes(dialect) || !Number.isSafeInteger(batchSize) ||
      batchSize < 1 || !headers.length) throw RangeError('Invalid SQL options');
  const mysql = dialect === 'mysql', sqlite = dialect === 'sqlite';
  const q = mysql ? '`':'"';
  const ident = s=>q+String(s).replaceAll('\0','').replaceAll(q,q+q)+q;
  const table = ident(tableName);
  const used = new Set();
  const names = headers.map((h,i)=>{
    const base = String(h ?? '').replaceAll('\0','').trim() || 'column_'+(i+1);
    let name = base, n=2;
    while (used.has(name.toLowerCase())) name = base+'_'+n++;
    used.add(name.toLowerCase());
    return ident(name);
  });
  const empty = v=>v == null || v === '';
  const types = headers.map((_,i)=>{
    const values = rows.map(r=>r[i]).filter(v=>!empty(v)).map(String);
    if (!values.length) return 'TEXT';
    if (values.every(s=>/^(true|false)$/i.test(s))) return 'BOOLEAN';
    if (values.every(s=>/^-?(0|[1-9]\d{0,10})$/.test(s))) {
      return values.every(s=>+s>=-2147483648 && +s<=2147483647) ? 'INTEGER' : 'BIGINT';
    }
    if (values.every(s=>/^-?(0|[1-9]\d{0,10})(\.\d+)?([Ee][+-]?\d+)?$/.test(s) && Number.isFinite(+s)))
      return mysql ? 'DOUBLE' : sqlite ? 'REAL':'DOUBLE PRECISION';
    if (!sqlite && values.every(s=>/^\d{4}-\d\d-\d\d(?:[ T]\d\d:\d\d(?::\d\d(?:\.\d+)?)?Z?)?$/.test(s)
      && Number.isFinite(Date.parse(s)))) return 'TIMESTAMP';
    return 'TEXT';
  });
  function literal(value,type) {
    if (empty(value)) return 'NULL';
    if (type === 'BOOLEAN') return String(value).toUpperCase();
    if (type !== 'TEXT' && type !== 'TIMESTAMP') return String(value);
    let s = String(value).replaceAll('\0','').replaceAll("'","''");
    const prefix = dialect==='postgresql' && s.includes('\\') ? 'E':'';
    if (!sqlite) s=s.replaceAll('\\','\\\\');
    return prefix+"'"+s+"'";
  }
  const out = ['CREATE TABLE '+table+' (\n  '+names.map((n,i)=>n+' '+types[i]).join(',\n  ')+'\n);'];
  for (let i=0;i<rows.length;i+=batchSize) {
    const tuples = rows.slice(i,i+batchSize).map(row=>'('+types.map((t,j)=>literal(row[j],t)).join(', ')+')');
    out.push('INSERT INTO '+table+' ('+names.join(', ')+') VALUES\n'+tuples.join(',\n')+';');
  }
  return out.join('\n\n');
}
