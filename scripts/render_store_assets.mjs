import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'store-listing');
fs.mkdirSync(outDir, { recursive: true });

const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const iconDataUri =
  'data:image/png;base64,' +
  fs.readFileSync(path.join(root, 'icons', 'icon128.png')).toString('base64');

const baseCss = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif;
    background: radial-gradient(circle at 12% 14%, #10243d 0%, #091322 52%, #060d18 100%);
    color: #e6f1ff;
    overflow: hidden;
  }
  .badge {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 6px 12px; border-radius: 999px;
    background: rgba(56, 211, 247, 0.14);
    border: 1px solid rgba(56, 211, 247, 0.35);
    color: #6ce5ff; font-size: 13px; font-weight: 600; letter-spacing: 0.02em;
  }
  .pill {
    display: inline-block; padding: 4px 10px; border-radius: 6px;
    font-size: 12px; font-weight: 600;
    background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12);
    color: #cfe6ff;
  }
`;

const heroHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
${baseCss}
body { width: 1280px; height: 800px; padding: 52px 60px; display: flex; flex-direction: column; justify-content: space-between; }
.top { display: flex; justify-content: space-between; align-items: center; }
.brand { display: flex; align-items: center; gap: 14px; }
.brand img { width: 46px; height: 46px; border-radius: 10px; }
.brand-name { font-size: 26px; font-weight: 800; letter-spacing: -0.02em; }
.brand-sub { font-size: 14px; color: #8fb1d4; margin-top: 2px; }
.headline { margin-top: 18px; max-width: 820px; }
.headline h1 { font-size: 46px; line-height: 1.12; font-weight: 800; letter-spacing: -0.03em; }
.headline h1 span { color: #38d3f7; }
.headline p { margin-top: 12px; font-size: 19px; color: #9db8d6; line-height: 1.5; }
.stage { margin-top: 28px; display: grid; grid-template-columns: 1.35fr 0.85fr; gap: 28px; align-items: stretch; flex: 1; }
.browser {
  background: #0d1a2d; border: 1px solid rgba(114, 175, 236, 0.22);
  border-radius: 16px; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,0.45);
  display: flex; flex-direction: column;
}
.bar {
  height: 40px; background: #12233b; padding: 0 16px;
  display: flex; align-items: center; gap: 8px; border-bottom: 1px solid rgba(255,255,255,0.08);
}
.dot { width: 10px; height: 10px; border-radius: 50%; background: #3b5375; }
.url {
  margin-left: 12px; flex: 1; height: 24px; border-radius: 6px;
  background: rgba(0,0,0,0.28); color: #7fa0c4; font-size: 12px;
  display: flex; align-items: center; padding: 0 12px; font-family: ui-monospace, Menlo, monospace;
}
.page { padding: 20px; flex: 1; display: flex; flex-direction: column; gap: 12px; }
.page-title { font-size: 15px; font-weight: 700; color: #d8ebff; display: flex; justify-content: space-between; align-items: center; }
.hl-box {
  border: 2px solid #38d3f7; border-radius: 10px; padding: 10px;
  background: rgba(56, 211, 247, 0.05); box-shadow: 0 0 0 4px rgba(56, 211, 247, 0.12);
}
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th, td { border: 1px solid rgba(148, 187, 228, 0.22); padding: 9px 10px; text-align: left; }
th { background: rgba(56, 211, 247, 0.14); color: #bdf1ff; font-weight: 700; text-align: center; }
td.num { text-align: right; font-family: ui-monospace, Menlo, monospace; color: #dbeeff; }
td.mono { font-family: ui-monospace, Menlo, monospace; color: #8ce6ff; font-size: 12px; }
.popup {
  background: #0f1d33; border: 1px solid rgba(56, 211, 247, 0.4);
  border-radius: 16px; padding: 20px; box-shadow: 0 24px 60px rgba(0,0,0,0.55);
  display: flex; flex-direction: column; justify-content: space-between;
}
.pop-hd { display: flex; justify-content: space-between; align-items: center; padding-bottom: 12px; border-bottom: 1px solid rgba(255,255,255,0.08); }
.pop-hd-l { display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 16px; }
.pop-hd-l img { width: 24px; height: 24px; border-radius: 6px; }
.item {
  margin-top: 12px; padding: 12px; border-radius: 10px;
  background: rgba(56, 211, 247, 0.1); border: 1px solid rgba(56, 211, 247, 0.45);
}
.item-title { font-size: 14px; font-weight: 700; color: #fff; display: flex; justify-content: space-between; }
.item-meta { font-size: 12px; color: #9ec0e0; margin-top: 4px; }
.item-muted {
  margin-top: 10px; padding: 10px 12px; border-radius: 10px;
  background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08);
}
.fmt-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-top: 14px; }
.btn {
  padding: 10px 12px; border-radius: 9px; font-size: 13px; font-weight: 700; text-align: center;
  border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.05); color: #e8f3ff;
}
.btn.primary { background: #38d3f7; color: #051624; border-color: #38d3f7; }
.btn.pro { border-color: rgba(56, 211, 247, 0.45); color: #7be9ff; }
.mask-row {
  margin-top: 12px; padding: 10px 12px; border-radius: 9px;
  background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.35);
  font-size: 12px; color: #8ef5cb; display: flex; justify-content: space-between; align-items: center;
}
.foot { margin-top: 18px; display: flex; gap: 12px; flex-wrap: wrap; }
</style></head><body>
  <div>
    <div class="top">
      <div class="brand">
        <img src="${iconDataUri}" alt="CleanTable">
        <div>
          <div class="brand-name">CleanTable</div>
          <div class="brand-sub">Zero-Dependency MV3 Table &amp; JSON Exporter</div>
        </div>
      </div>
      <div class="badge">100% Local · No Cloud Upload · Zero Row Limits</div>
    </div>
    <div class="headline">
      <h1>Export Complex Web Tables &amp; JSON<br>into <span>Clean Excel, CSV, Markdown &amp; SQL</span></h1>
      <p>Preserves merged headers, long numeric IDs, and privacy — without recurring subscriptions or 25-row paywalls.</p>
    </div>
  </div>
  <div class="stage">
    <div class="browser">
      <div class="bar"><div class="dot"></div><div class="dot"></div><div class="dot"></div><div class="url">https://portal.example.com/finance/q4-revenue-matrix</div></div>
      <div class="page">
        <div class="page-title"><span>Q4 Regional Revenue Matrix (Merged Headers + Long IDs)</span><span class="pill">Highlighted by CleanTable</span></div>
        <div class="hl-box">
          <table>
            <thead>
              <tr><th rowspan="2">Region</th><th colspan="2">Q4 Performance (USD)</th><th rowspan="2">Order Batch ID</th></tr>
              <tr><th>Revenue</th><th>YoY</th></tr>
            </thead>
            <tbody>
              <tr><td rowspan="2">North America</td><td class="num">$4,820,500</td><td class="num">+18.4%</td><td class="mono">001234567890123456</td></tr>
              <tr><td class="num">$1,940,120</td><td class="num">+11.2%</td><td class="mono">001234567890123457</td></tr>
              <tr><td>Europe</td><td class="num">$3,115,890</td><td class="num">+14.7%</td><td class="mono">001234567890123458</td></tr>
              <tr><td>Asia-Pacific</td><td class="num">$2,690,400</td><td class="num">+22.9%</td><td class="mono">001234567890123459</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
    <div class="popup">
      <div>
        <div class="pop-hd">
          <div class="pop-hd-l"><img src="${iconDataUri}">CleanTable</div>
          <span class="pill">36 KB · Offline</span>
        </div>
        <div class="item">
          <div class="item-title"><span>#1 Financial Matrix (Merged)</span><span>6 × 4</span></div>
          <div class="item-meta">HTML &lt;table&gt; · 2 merged ranges · Hidden nodes stripped</div>
        </div>
        <div class="item-muted">
          <div class="item-title" style="color:#a9c5e3"><span>#2 API Payload (Nested JSON)</span><span>148 rows</span></div>
          <div class="item-meta">Unwrapped data.items · Auto-flattened</div>
        </div>
        <div class="mask-row">
          <span>Local PII Masking (Email / Phone / ID)</span>
          <strong>ON · 0 bytes sent</strong>
        </div>
      </div>
      <div class="fmt-grid">
        <div class="btn primary">Export CSV (BOM)</div>
        <div class="btn primary">Copy Markdown</div>
        <div class="btn pro">Native .xlsx (Pro)</div>
        <div class="btn pro">SQL INSERT (Pro)</div>
      </div>
    </div>
  </div>
  <div class="foot">
    <span class="pill">Manifest V3 Minimal Permissions</span>
    <span class="pill">HTML Table + ARIA Grid + JSON</span>
    <span class="pill">Native OOXML .xlsx Merged Cells</span>
    <span class="pill">PostgreSQL / MySQL / SQLite</span>
    <span class="pill">Ed25519 Offline License</span>
  </div>
</body></html>`;

const featuresHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
${baseCss}
body { width: 1280px; height: 800px; padding: 54px 60px; display: flex; flex-direction: column; justify-content: space-between; }
.hd { display: flex; justify-content: space-between; align-items: flex-end; }
.hd h1 { font-size: 40px; font-weight: 800; letter-spacing: -0.02em; }
.hd h1 span { color: #38d3f7; }
.hd p { margin-top: 8px; font-size: 18px; color: #9db8d6; }
.cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 30px; flex: 1; }
.card {
  background: rgba(15, 29, 51, 0.92); border: 1px solid rgba(114, 175, 236, 0.22);
  border-radius: 18px; padding: 26px; display: flex; flex-direction: column; justify-content: space-between;
  box-shadow: 0 20px 50px rgba(0,0,0,0.4);
}
.tag { font-size: 12px; font-weight: 700; color: #38d3f7; text-transform: uppercase; letter-spacing: 0.08em; }
.card h2 { margin-top: 10px; font-size: 24px; line-height: 1.25; font-weight: 800; }
.card p { margin-top: 10px; font-size: 15px; line-height: 1.55; color: #a1bddb; }
.code {
  margin-top: 18px; padding: 14px; border-radius: 10px;
  background: #07101d; border: 1px solid rgba(255,255,255,0.08);
  font-family: ui-monospace, Menlo, monospace; font-size: 12.5px; line-height: 1.55; color: #cce7ff;
  white-space: pre;
}
.ok { color: #6ee7b7; }
.accent { color: #38d3f7; }
.warn { color: #fbbf24; }
.foot { display: flex; justify-content: space-between; align-items: center; padding-top: 18px; border-top: 1px solid rgba(255,255,255,0.08); color: #8fb1d4; font-size: 14px; }
</style></head><body>
  <div class="hd">
    <div>
      <h1>Built for <span>Real Production Tables</span>, Not Toy Demos</h1>
      <p>Every edge case handled locally inside a 36 KB zero-dependency extension.</p>
    </div>
    <div class="badge">Zero External Dependencies</div>
  </div>
  <div class="cards">
    <div class="card">
      <div>
        <div class="tag">01 · Native OOXML .xlsx</div>
        <h2>Merged Cells &amp; Long IDs Intact</h2>
        <p>Preserves colspan/rowspan geometry, bold headers, multi-table sheets, and keeps 16+ digit IDs as exact strings instead of broken 1.23E+17.</p>
      </div>
      <div class="code"><span class="accent">&lt;mergeCells count="2"&gt;</span>
  &lt;mergeCell ref="A1:A2"/&gt;
  &lt;mergeCell ref="B1:C1"/&gt;
<span class="accent">&lt;/mergeCells&gt;</span>

<span class="ok">✓ Order ID: "0012345678901234"</span>
<span class="ok">✓ Multi-Sheet: 3 tables → 3 tabs</span></div>
    </div>
    <div class="card">
      <div>
        <div class="tag">02 · JSON &amp; SQL Ready</div>
        <h2>Flatten Nested APIs &amp; Export SQL</h2>
        <p>Auto-unwraps data/items/results envelopes, flattens nested objects/arrays, and emits injection-safe PostgreSQL, MySQL, or SQLite INSERTs.</p>
      </div>
      <div class="code"><span class="accent">INSERT INTO</span> "q4_orders" (
  "id", "customer_tier", "total"
) <span class="accent">VALUES</span>
  ('001234', 'enterprise', 4820),
  ('001235', 'growth', 1940);

<span class="ok">✓ Escaped quotes &amp; NULL handling</span></div>
    </div>
    <div class="card">
      <div>
        <div class="tag">03 · Privacy First</div>
        <h2>Local PII Masking Before Export</h2>
        <p>Redact emails, phone numbers, government IDs, and IP addresses inside your browser before sharing spreadsheets with teammates or AI tools.</p>
      </div>
      <div class="code">Before: <span class="warn">alice@corp.io</span> | <span class="warn">13800138000</span>
After : <span class="ok">a***@corp.io</span>  | <span class="ok">138****8000</span>

Permissions:
  <span class="ok">activeTab · scripting</span>
  <span class="ok">storage · downloads</span>
  (No &lt;all_urls&gt;, No telemetry)</div>
    </div>
  </div>
  <div class="foot">
    <span>CleanTable v1.0.0 · Works on Chrome &amp; Microsoft Edge (Manifest V3)</span>
    <span>Free CSV/TSV/Markdown (Unlimited Rows) · Optional One-Time Pro License</span>
  </div>
</body></html>`;

const promoHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
${baseCss}
body { width: 440px; height: 280px; padding: 28px; display: flex; flex-direction: column; justify-content: space-between; }
.row { display: flex; align-items: center; gap: 12px; }
.row img { width: 44px; height: 44px; border-radius: 10px; }
.name { font-size: 24px; font-weight: 800; letter-spacing: -0.02em; }
.sub { font-size: 12px; color: #7be9ff; font-weight: 600; margin-top: 2px; }
h1 { font-size: 22px; line-height: 1.25; font-weight: 800; }
h1 span { color: #38d3f7; }
.pills { display: flex; gap: 6px; flex-wrap: wrap; }
.pills .pill { font-size: 11px; padding: 4px 8px; }
</style></head><body>
  <div class="row">
    <img src="${iconDataUri}" alt="CleanTable">
    <div>
      <div class="name">CleanTable</div>
      <div class="sub">100% Local · Zero Row Limits</div>
    </div>
  </div>
  <h1>Web Tables &amp; JSON →<br><span>CSV, MD, .xlsx &amp; SQL</span></h1>
  <div class="pills">
    <span class="pill">Merged Cells</span>
    <span class="pill">PII Masking</span>
    <span class="pill">36 KB MV3</span>
  </div>
</body></html>`;

const jobs = [
  { name: 'screenshot-1-hero.png', html: heroHtml, w: 1280, h: 800 },
  { name: 'screenshot-2-features.png', html: featuresHtml, w: 1280, h: 800 },
  { name: 'promo-tile-440x280.png', html: promoHtml, w: 440, h: 280 },
];

for (const job of jobs) {
  const tmpHtml = path.join(outDir, `.tmp-${job.name}.html`);
  const outPng = path.join(outDir, job.name);
  fs.writeFileSync(tmpHtml, job.html, 'utf8');
  execFileSync(
    chromePath,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      `--window-size=${job.w},${job.h}`,
      `--screenshot=${outPng}`,
      `file://${tmpHtml}`,
    ],
    { stdio: 'pipe' }
  );
  fs.unlinkSync(tmpHtml);
  const size = fs.statSync(outPng).size;
  console.log(`Rendered ${job.name} (${job.w}x${job.h}, ${size} bytes)`);
}
