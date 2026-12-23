// Kept self-contained so scripting.executeScript can serialize this function.
export function extractTables(root = document, targets = globalThis.__ctTargets ?? []) {
  const selector = 'table,[role="table"],[role="grid"],[role="treegrid"]';
  const all = (el, sel, deep = false) => {
    const out = [];
    const seen = deep ? new Set() : null;
    const walk = node => {
      if (!node?.querySelectorAll) return;
      for (const hit of node.querySelectorAll(sel)) {
        if (!seen) out.push(hit);
        else if (!seen.has(hit)) { seen.add(hit); out.push(hit); }
      }
      if (deep) {
        for (const child of node.querySelectorAll('*')) {
          if (child?.shadowRoot) walk(child.shadowRoot);
        }
      }
    };
    walk(el);
    return out;
  };
  const attr = (el, key) => el.getAttribute?.(key);
  const clean = str => (str ?? '').replace(/\s+/g, ' ').trim();
  const visibility = new WeakMap();
  const isSrOnly = style => {
    if (!style) return false;
    if (style.clip === 'rect(0px, 0px, 0px, 0px)' || style.clip === 'rect(0, 0, 0, 0)' ||
        style.clipPath === 'inset(50%)') return true;
    if (style.overflow === 'hidden' && parseFloat(style.width) <= 1 && parseFloat(style.height) <= 1) return true;
    return false;
  };
  const visible = el => {
    const path = [];
    let shown = true;
    for (let n = el; n && n.nodeType !== 9; n = n.parentElement || n.parentNode?.host) {
      if (visibility.has(n)) { shown=visibility.get(n); break; }
      path.push(n);
      const style = n.ownerDocument?.defaultView?.getComputedStyle(n) ?? n.style;
      if (n.hidden || attr(n,'aria-hidden') === 'true' || style?.display === 'none' ||
          ['hidden','collapse'].includes(style?.visibility)) { shown=false; break; }
    }
    for (const node of path) visibility.set(node,shown);
    return shown;
  };
  function content(el, skipSr = true, links) {
    if (!el.childNodes) return el.textContent ?? el.innerText ?? '';
    return Array.from(el.childNodes, n => {
      if (n.nodeType === 3) return n.nodeValue;
      const tag = n.tagName?.toUpperCase();
      if (n.nodeType !== 1 || !visible(n) || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|TABLE)$/.test(tag)) return '';
      if (skipSr && isSrOnly(n.ownerDocument?.defaultView?.getComputedStyle(n) ?? n.style)) return '';
      if (links && tag === 'A') {
        const href = attr(n,'href');
        if (href?.trim()) {
          try {
            const url = new URL(href,n.baseURI ?? root.baseURI);
            if (/^https?:$/.test(url.protocol)) links.add(url.href);
          } catch { /* Ignore malformed links, keep their text. */ }
        }
      }
      if (tag === 'BR') return ' ';
      if (tag === 'INPUT') {
        const type = (n.type ?? '').toLowerCase();
        if (type === 'hidden') return '';
        if (type === 'checkbox' || type === 'radio') return n.checked ? ' ✓ ' : '';
        return n.value ? ' '+n.value+' ' : '';
      }
      if (tag === 'TEXTAREA') return n.value ? ' '+n.value+' ' : '';
      if (tag === 'SELECT') {
        const opts = n.selectedOptions ? Array.from(n.selectedOptions, o => o.textContent?.trim() ?? '').filter(Boolean) : [];
        const val = opts.length ? opts.join(', ') : (n.value ?? '');
        return val ? ' '+val+' ' : '';
      }
      return /^(DIV|P|LI)$/.test(tag) ? ' '+content(n, skipSr, links)+' ' : content(n, skipSr, links);
    }).join('');
  }
  const tables = all(root, selector, true).filter(visible);
  const pairs = new Map(), used = new Set();
  for (const head of tables) {
    const wrapper = head.closest?.('.ant-table-header,.el-table__header-wrapper');
    if (!wrapper) continue;
    const body = tables.find(t => {
      const box = t.closest?.('.ant-table-body,.el-table__body-wrapper');
      return box && box !== wrapper && (box.parentElement === wrapper.parentElement ||
        (wrapper.closest?.('.el-table,.ant-table-container') &&
         wrapper.closest?.('.el-table,.ant-table-container') === box.closest?.('.el-table,.ant-table-container')));
    });
    if (body) { pairs.set(head,body); used.add(body); }
  }
  const result = [];
  for (const table of tables) {
    if (used.has(table)) continue;
    function getRows(t) {
      const native = t.tagName?.toUpperCase() === 'TABLE' || !!t.rows;
      const rows = t.rows ? Array.from(t.rows) : all(t,native ? 'tr' : '[role="row"]');
      return rows.filter(row => visible(row) && (!row.closest || row.closest(selector) === t))
        .map(row => {
          const cells = row.cells ? Array.from(row.cells) : all(row,native ? 'th,td' :
            '[role="columnheader"],[role="gridcell"],[role="cell"],[role="rowheader"]');
          return {row, cells:cells.filter(cell => visible(cell) &&
            (!cell.closest || cell.closest('tr,[role="row"]') === row))};
        });
    }
    const isHead = ({row}) => row.parentElement?.tagName === 'THEAD' || row.closest?.('thead');
    const source = getRows(table);
    const head = source.filter(isHead);
    const lines = head.length ? [...head,...source.filter(line=>!isHead(line))] : source;
    if (pairs.has(table)) lines.push(...getRows(pairs.get(table)).filter(x => !isHead(x)));
    if (!lines.length) continue;
    const grid = lines.map(() => []), merges = [];
    const links = {};
    let width = 0;
    lines.forEach(({row,cells},r) => {
      let c = 0;
      for (const cell of cells) {
        const span = key => Math.trunc(Number(attr(cell,'aria-'+key) ?? attr(cell,key) ??
          cell[key === 'rowspan' ? 'rowSpan':'colSpan'] ?? 1));
        const w = Math.min(1000, Math.max(1,span('colspan') || 1));
        let h = span('rowspan');
        if (h === 0) {
          h = 1;
          while (lines[r+h] && lines[r+h].row.parentElement === row.parentElement) h++;
        }
        h = Math.min(lines.length-r,Math.max(1,h || 1));
        while (grid[r].slice(c,c+w).some(value=>value !== undefined)) c++;
        for (let i=r;i<r+h;i++) for (let j=c;j<c+w;j++) grid[i][j]='';
        const urls = new Set();
        grid[r][c] = clean(content(cell, true, urls)) || clean(content(cell, false, urls));
        if (urls.size) (links[c] ??= {})[r] = [...urls].join('\n');
        if (w*h > 1) merges.push({r1:r,c1:c,r2:r+h-1,c2:c+w-1});
        c += w;
        width = Math.max(width,c);
      }
    });
    if (!width) continue;
    // HTMLTableElement.rows puts thead first. Keep extra header levels in the grid.
    const [headers,...rows] = grid.map(line => Array.from({length:width},(_,c)=>line[c] ?? ''));
    const id = result.length;
    targets[id] = table;
    const title = clean(attr(table,'aria-label') || (table.caption && content(table.caption)) || table.id) || 'Table '+(id+1);
    const hasHeader = head.length || pairs.has(table) || lines[0].cells.some(cell =>
      cell.tagName === 'TH' || attr(cell,'role') === 'columnheader');
    result.push({id,...(Object.keys(links).length ? {links,hasHeader:!!hasHeader} : {}),
      sourceType:table.tagName?.toUpperCase()==='TABLE' || table.rows ? 'table':'aria',
      title,rowCount:rows.length,colCount:width,headers,rows,merges});
  }
  return result;
}

// Project the same scan for preview and export. Link coordinates include row zero.
export function withLinkColumns(table) {
  const {links,hasHeader,headers,rows,merges} = table;
  if (!links) return table;
  const columns = new Set(Object.keys(links).map(Number).filter(c=>
    !hasHeader || Object.keys(links[c]).some(r=>r !== '0')));
  if (!columns.size) return table;

  const names = [], positions = [], urlColumns = [];
  headers.forEach((name,c)=>{
    positions[c] = names.length;
    const label = hasHeader ? name : String(c+1);
    names.push(label);
    if (columns.has(c)) {
      urlColumns.push(names.length);
      names.push((label || c+1)+' (URL)');
    }
  });
  const expand = (row,r) => {
    const values = Array(names.length).fill('');
    row.forEach((value,c)=>values[positions[c]]=value);
    for (const c of columns) values[positions[c]+1]=links[c][r] ?? '';
    return values;
  };
  const data = rows.map((row,i)=>expand(row,i+1));
  if (!hasHeader) data.unshift(expand(headers,0));
  const offset = hasHeader ? 0 : 1;
  // A horizontal merge crossing an inserted URL would hide that value.
  const spans = merges.filter(m=>positions[m.c2]-positions[m.c1] === m.c2-m.c1)
    .map(m=>({r1:m.r1+offset,r2:m.r2+offset,c1:positions[m.c1],c2:positions[m.c2]}));
  return {...table,headers:names,rows:data,colCount:names.length,rowCount:data.length,merges:spans,urlColumns};
}
