export function flattenJson(input) {
  // Preserve integer identifiers before conversion to an imprecise JS number.
  const root = typeof input === 'string' ? JSON.parse(input, (_,value,context) =>
    typeof value === 'number' && /^-?\d{12,}$/.test(context?.source) ? context.source : value) : input;
  const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  if (!object(root) && !Array.isArray(root)) throw TypeError('Expected object or array');
  let records = Array.isArray(root) ? root : [root], title = 'JSON', best = -1;
  const stack = object(root) ? [[root,'']] : [];
  while (stack.length) {
    const [item,path] = stack.pop();
    for (const [key,v] of Object.entries(item)) {
      const name = path ? path+'.'+key : key;
      if (object(v)) stack.push([v,name]);
      if (Array.isArray(v) && v.length && v.every(object)) {
        const score = (/^(items|records|rows|data|results|list)$/i.test(key) ? 100 : 0) + Math.log2(v.length);
        if (score > best) { best=score; records=v; title=name; }
      }
    }
  }
  const columns = new Set();
  const flat = records.map(record => {
    const map = new Map(), pending = [['',record]];
    while (pending.length) {
      const [path,v] = pending.pop();
      if (object(v) && Object.keys(v).length) {
        for (const [k,x] of Object.entries(v).reverse()) pending.push([path ? path+'.'+k : k,x]);
      } else {
        const key = path || 'value';
        columns.add(key);
        map.set(key, typeof v === 'object' && v !== null ? JSON.stringify(v) : v);
      }
    }
    return map;
  });
  const headers = [...columns];
  return {sourceType:'json',title,headers,rows:flat.map(m=>headers.map(k=>m.get(k) ?? null)),merges:[]};
}
