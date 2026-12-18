const patterns = [
  ['token', /\b(?:sk-|ghp_|Bearer\s+)[\w.~+/-]+=*/gi, s=>s.match(/^(sk-|ghp_|Bearer\s+)/i)[0]+'****'],
  ['email', /[\w.%+-]+@[\w.-]+\.[a-z]{2,}/gi, s=>s[0]+'***'+s.slice(s.indexOf('@'))],
  ['idCard', /(?<!\d)[1-9]\d{5}(?:18|19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/g,
    s=>s.slice(0,6)+'********'+s.slice(-4)],
  ['bankCard', /(?<!\d)\d{16,19}(?!\d)/g,s=>s.slice(0,4)+'*'.repeat(s.length-8)+s.slice(-4)],
  ['phone', /(?<!\d)1[3-9]\d{9}(?!\d)/g,s=>s.slice(0,3)+'****'+s.slice(-4)]
];
function processCell(value, counts) {
  let text = String(value ?? ''), changed = false;
  for (const [type,re,mask] of patterns) text = text.replace(re,s=>{
    changed = true;
    if (counts) counts[type] = (counts[type] || 0)+1;
    return mask(s);
  });
  return changed ? text : value;
}
export function scanPiiColumns(headers,rows) {
  return headers.map((header,index)=>{
    const types = {};
    for (const row of rows) processCell(row[index],types);
    return {index,header,types,count:Object.values(types).reduce((a,b)=>a+b,0)};
  });
}
export function maskTable(headers,rows,columnIndices) {
  const selected = new Set(columnIndices ?? headers.keys());
  return rows.map(row=>row.map((v,i)=>selected.has(i) ? processCell(v) : v));
}
