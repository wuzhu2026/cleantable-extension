import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const EXT_DIR = path.resolve(import.meta.dirname, '..');
const CHROME_BIN = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9239;

const { extractTables, withLinkColumns } = await import(path.join(EXT_DIR, 'src/core/table_extractor.js'));
const { flattenJson } = await import(path.join(EXT_DIR, 'src/core/json_flattener.js'));
const { toCsv, toSql, toMarkdown } = await import(path.join(EXT_DIR, 'src/core/exporters.js'));
const { writeXlsx } = await import(path.join(EXT_DIR, 'src/core/xlsx_writer.js'));
const { scanPiiColumns, maskTable } = await import(path.join(EXT_DIR, 'src/core/pii_masker.js'));
const scannerSrc = fs.readFileSync(path.join(EXT_DIR, 'src/content/scanner.js'), 'utf8');

// Strip chrome.runtime listener installation for direct CDP evaluation, keeping exact DOM JSON detection logic
const scannerEvalSrc = `(() => {
  globalThis.__ctTargets = [];
  const pre = document.querySelector('pre');
  const diag = {
    contentType: document.contentType,
    hasPre: !!pre,
    preVisible: pre ? (!pre.closest('[aria-hidden="true"]') && pre.getClientRects().length > 0 && getComputedStyle(pre).visibility === 'visible') : false,
    bodyEqualsPre: pre ? (document.body.innerText.trim() === pre.innerText.trim()) : false,
    bodyLen: document.body?.innerText?.length ?? 0,
    preLen: pre?.innerText?.length ?? 0,
    hasJsonFormatter: !!document.querySelector('.json-formatter-container')
  };
  if (pre && !pre.closest('[aria-hidden="true"]') && pre.getClientRects().length && getComputedStyle(pre).visibility === 'visible' &&
      (document.contentType.includes('json') || document.body.innerText.trim() === pre.innerText.trim())) {
    globalThis.__ctTargets.json = pre;
    return { raw: pre.textContent, diag };
  }
  return { raw: null, diag };
})()`;

const extractEvalSrc = `(() => {
  const fn = ${extractTables.toString()};
  return fn(document, globalThis.__ctTargets ?? []);
})()`;

// Local torture test HTML page rendered in real Chrome
const tortureHtml = `<!doctype html>
<html><head><meta charset="utf-8"><title>CleanTable Torture Page</title>
<style>
  .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
  .hidden-col { display: none; }
  .vis-collapse { visibility: collapse; }
</style>
</head><body>
  <table id="links"><tr><th>Name</th></tr>
    <tr><td><a href="/item?a=1#frag">Item</a><a hidden href="/hidden">Hidden</a></td></tr>
    <tr><td></td></tr>
  </table>
  <h2>1. Shadow DOM Table</h2>
  <div id="shadow-host"></div>

  <h2>2. Table with sr-only, SVG title, form inputs, noscript, template</h2>
  <table id="tricky-dom">
    <thead>
      <tr>
        <th>Metric <span class="sr-only">Sort ascending</span><svg width="10" height="10"><title>Info Icon</title></svg></th>
        <th class="hidden-col">Secret Hidden Col</th>
        <th>Value</th>
        <th>Editable</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Revenue<noscript>No JS</noscript><template>TplText</template></td>
        <td class="hidden-col">DO_NOT_EXPORT</td>
        <td>$1,200<span style="opacity:0">invisible?</span></td>
        <td><input value="42.5" /><select><option>Low</option><option selected>High</option></select></td>
      </tr>
      <tr class="vis-collapse">
        <td>Collapsed Row</td><td>X</td><td>0</td><td>None</td>
      </tr>
    </tbody>
  </table>

  <h2>3. Nested Layout Table</h2>
  <table id="outer-layout">
    <tr>
      <td>Sidebar Nav</td>
      <td>
        <table id="inner-data">
          <thead><tr><th>Quarter</th><th>ARR</th></tr></thead>
          <tbody><tr><td>Q1</td><td>100k</td></tr><tr><td>Q2</td><td>150k</td></tr></tbody>
        </table>
      </td>
    </tr>
  </table>

  <h2>4. Plain Text JSON via text/plain? (tested on /plain.json)</h2>

  <script>
    const host = document.getElementById('shadow-host');
    const sr = host.attachShadow({ mode: 'open' });
    sr.innerHTML = '<table id="inside-shadow"><thead><tr><th>ShadowColA</th><th>ShadowColB</th></tr></thead><tbody><tr><td>S1</td><td>S2</td></tr></tbody></table>';
  </script>
</body></html>`;

const server = http.createServer((req, res) => {
  if (req.url === '/torture.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(tortureHtml);
  } else if (req.url === '/plain.json') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(JSON.stringify([{ id: 1, name: 'Alpha', meta: { score: 99 } }, { id: 2, name: 'Beta', meta: { score: 88 } }]));
  } else if (req.url === '/app.json') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify([{ id: 1, name: 'Alpha', meta: { score: 99 } }, { id: 2, name: 'Beta', meta: { score: 88 } }]));
  } else {
    res.writeHead(404); res.end('Not found');
  }
});

await new Promise(r => server.listen(0, '127.0.0.1', r));
const localPort = server.address().port;

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-e2e-'));
const chrome = spawn(CHROME_BIN, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  '--remote-debugging-address=127.0.0.1',
  `--user-data-dir=${userDataDir}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  '--window-size=1280,900',
  'about:blank'
], { stdio: 'ignore' });

async function waitForCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      const page = list.find(t => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('CDP timeout');
}

class CDP {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((res, rej) => {
      this.ws.onopen = res;
      this.ws.onerror = rej;
    });
    this.ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    };
  }
  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.pending.set(id, { res, rej }));
  }
  close() { this.ws.close(); }
}

const targets = [
  { name: 'Local Torture DOM (Shadow/sr-only/SVG/inputs/nested)', url: `http://127.0.0.1:${localPort}/torture.html` },
  { name: 'Local application/json (Chrome JSON viewer)', url: `http://127.0.0.1:${localPort}/app.json` },
  { name: 'Local text/plain JSON', url: `http://127.0.0.1:${localPort}/plain.json` },
  { name: 'Real JSON API (GitHub API wuzhu2026 repos)', url: 'https://api.github.com/users/wuzhu2026/repos' },
  { name: 'Real ARIA Data Grid (W3C APG)', url: 'https://www.w3.org/WAI/ARIA/apg/patterns/grid/examples/data-grids/' },
  { name: 'Real Wikipedia Complex Merged Tables (GDP)', url: 'https://en.wikipedia.org/wiki/List_of_countries_by_GDP_(nominal)' },
  { name: 'Real Wikipedia Heavy Rowspan/Colspan (Web Browsers)', url: 'https://en.wikipedia.org/wiki/Comparison_of_web_browsers' },
  { name: 'Real GitHub Markdown Table (mdpress)', url: 'https://github.com/wuzhu2026/mdpress' },
];

const results = [];
let cdp;
try {
  const wsUrl = await waitForCdp();
  cdp = new CDP(wsUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  for (const t of targets) {
    const t0 = Date.now();
    const entry = { name: t.name, url: t.url };
    try {
      await cdp.send('Page.navigate', { url: t.url });
      // wait for load + small settle
      for (let i = 0; i < 40; i++) {
        await new Promise(r => setTimeout(r, 300));
        const st = await cdp.send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
        if (st.result?.value === 'complete') break;
      }
      await new Promise(r => setTimeout(r, 800));

      const scanRes = await cdp.send('Runtime.evaluate', { expression: scannerEvalSrc, returnByValue: true });
      const { raw, diag } = scanRes.result?.value ?? {};
      const extRes = await cdp.send('Runtime.evaluate', { expression: extractEvalSrc, returnByValue: true });
      const tables = (extRes.result?.value ?? []).map(withLinkColumns);
      if (t.url.endsWith('/torture.html')) {
        const links = tables.find(table=>table.title==='links');
        if (links?.headers[1] !== 'Name (URL)' || links.rows[0][1] !== new URL('/item?a=1#frag',t.url).href ||
            links.rows[1][1] !== '') throw Error('Link column mismatch');
      }

      let jsonTable = null;
      let jsonError = null;
      if (raw) {
        try {
          const flat = flattenJson(raw);
          if (flat.headers.length) jsonTable = { ...flat, id: 'json' };
        } catch (err) {
          jsonError = String(err.message || err);
        }
      }
      const allTables = jsonTable ? [...tables, jsonTable] : tables;

      // Test exporters on all extracted tables
      let exportOk = true;
      let exportErr = null;
      let xlsxBytes = 0;
      try {
        if (allTables.length > 0) {
          const first = allTables.reduce((a, b) => (b.rows.length * b.headers.length > a.rows.length * a.headers.length ? b : a), allTables[0]);
          const csv = toCsv(first.headers, first.rows);
          const md = toMarkdown(first.headers, first.rows);
          const sql = toSql(first.title, first.headers, first.rows.slice(0, 20), { dialect: 'postgresql' });
          const xlsx = writeXlsx(allTables.slice(0, 5).map((tb, idx) => ({ ...tb, name: `${tb.title}_${idx}` })));
          xlsxBytes = xlsx.length;
          if (!csv.length || !md.length || !sql.length || !xlsxBytes) throw new Error('Empty export output');
          const tmpXlsx = path.join(userDataDir, `out_${results.length}.xlsx`);
          fs.writeFileSync(tmpXlsx, xlsx);
          execFileSync('python3', ['-c', `
import zipfile, xml.etree.ElementTree as ET, sys
with zipfile.ZipFile(sys.argv[1]) as z:
    bad = z.testzip()
    assert bad is None, f"CRC fail: {bad}"
    for n in z.namelist():
        if n.endswith('.xml') or n.endswith('.rels'):
            ET.fromstring(z.read(n))
`, tmpXlsx]);
        }
      } catch (err) {
        exportOk = false;
        exportErr = String(err.message || err);
      }

      entry.ms = Date.now() - t0;
      entry.diag = diag;
      entry.tableCount = tables.length;
      entry.jsonDetected = !!jsonTable;
      entry.jsonError = jsonError;
      entry.exportOk = exportOk;
      entry.exportErr = exportErr;
      entry.xlsxBytes = xlsxBytes;
      entry.summary = allTables.slice(0, 6).map(tb => ({
        title: String(tb.title).slice(0, 32),
        type: tb.sourceType,
        rows: tb.rowCount,
        cols: tb.colCount,
        merges: tb.merges?.length ?? 0,
        headersSample: tb.headers.slice(0, 5).map(h => String(h).slice(0, 35)),
        firstRowSample: (tb.rows[0] ?? []).slice(0, 5).map(v => String(v).slice(0, 35))
      }));
    } catch (err) {
      entry.error = String(err.message || err);
    }
    results.push(entry);
  }
} finally {
  cdp?.close();
  chrome.kill('SIGKILL');
  server.close();
  await new Promise(r => setTimeout(r, 400));
  try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}

console.log(JSON.stringify(results, null, 2));
