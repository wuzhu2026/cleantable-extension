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
  function content(el, skipSr = true) {
    if (!el.childNodes) return el.textContent ?? el.innerText ?? '';
    return Array.from(el.childNodes, n => {
      if (n.nodeType === 3) return n.nodeValue;
      const tag = n.tagName?.toUpperCase();
      if (n.nodeType !== 1 || !visible(n) || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|TABLE)$/.test(tag)) return '';
      if (skipSr && isSrOnly(n.ownerDocument?.defaultView?.getComputedStyle(n) ?? n.style)) return '';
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
      return /^(DIV|P|LI)$/.test(tag) ? ' '+content(n, skipSr)+' ' : content(n, skipSr);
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
        grid[r][c] = clean(content(cell, true)) || clean(content(cell, false));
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
    result.push({id,sourceType:table.tagName?.toUpperCase()==='TABLE' || table.rows ? 'table':'aria',
      title,rowCount:rows.length,colCount:width,headers,rows,merges});
  }
  return result;
}
