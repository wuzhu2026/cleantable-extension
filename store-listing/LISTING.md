# CleanTable — Chrome Web Store & Edge Add-ons Listing Package

## 1. Basic Metadata

- **Name**: `CleanTable — Web Table & JSON to CSV / Markdown / Excel / SQL`
- **Short Name (<=45 chars)**: `CleanTable — Table & JSON Exporter`
- **Category**: Productivity / Developer Tools
- **Homepage URL**: `https://github.com/wuzhu2026/cleantable-extension`
- **Privacy Policy URL**: `https://github.com/wuzhu2026/cleantable-extension/blob/main/PRIVACY.md`
- **Support URL**: `https://github.com/wuzhu2026/cleantable-extension/issues`
- **Package File**: `dist/cleantable-mv3.zip` (Manifest V3, zero third-party runtime dependencies, ~36 KB)

---

## 2. English Listing

### Short Description (<= 132 chars)
Export any HTML table, ARIA grid, or nested JSON page to clean CSV, Markdown, native .xlsx (merged cells), or SQL — 100% local.

### Detailed Description
Stop copying broken web tables into Excel or paying recurring subscriptions just to export more than 25 rows.

**CleanTable** is a lightweight (~36 KB), 100% local Manifest V3 extension that turns messy HTML tables, ARIA grids, split-header enterprise tables, and raw JSON API responses into clean, analysis-ready files — with **zero tracking, zero cloud uploads, and zero row limits**.

#### Free Forever (No Account, No Row Limit)
- **Smart Table & JSON Detection**: Automatically finds standard `<table>`, ARIA `role="grid"` / `role="table"` (e.g., Ant Design / Element Plus / React grids), split header-body tables, and raw JSON pages.
- **Hover-to-Highlight**: Hover any detected table in the popup to highlight it directly on the page before exporting.
- **Clean UTF-8 BOM CSV & TSV**: Proper RFC 4180 escaping so Chinese/Japanese/UTF-8 characters open cleanly in Microsoft Excel without garbled text.
- **Clean Markdown Tables**: Pipe-escaped, alignment-ready Markdown for Notion, Obsidian, GitHub, and LLM prompts.
- **Hidden DOM Filtering**: Automatically strips invisible/screen-reader-only nodes (`display: none`, `visibility: hidden`, `aria-hidden`) so garbage text never pollutes your spreadsheet.

#### Pro (One-Time License, Offline Ed25519 Verification)
- **Native `.xlsx` Workbook**: Pure OOXML writer that preserves `colspan`/`rowspan` merged cells, header styling, and text-preserving long numeric IDs (no scientific notation corruption on order IDs or phone numbers).
- **Multi-Table Multi-Sheet Export**: Combine multiple tables on a page into one Excel workbook (one sheet per table).
- **SQL INSERT Generator**: Export directly to PostgreSQL, MySQL, or SQLite `INSERT` statements with proper identifier quoting and SQL-injection-safe value escaping.
- **Nested JSON Flattening**: Unwraps common API envelopes (`data`, `items`, `results`, `records`) and flattens nested objects/arrays into clean rectangular rows.
- **Local PII Masking**: One-click local redaction of emails, phone numbers, ID numbers, and IP addresses before export — data never leaves your browser.

#### Privacy & Security First
- **100% Offline Processing**: No analytics, no telemetry, no remote servers, no external CDNs.
- **Minimal Permissions Only**: Uses `activeTab`, `scripting`, `storage`, and `downloads`. Never requests `<all_urls>`, `tabs`, or `cookies`.

---

## 3. 中文商店文案（Edge Add-ons 中国区 / Chrome 中文）

### 简短描述（<= 132 字符）
无行数上限、100% 本地导出网页表格与嵌套 JSON 为洁净 CSV、Markdown、原生 .xlsx（保留合并单元格）与 SQL，支持本地 PII 脱敏。

### 详细描述
还在忍受复制网页表格到 Excel 格式全乱、或者导出超过 25 行就被收费墙卡住？

**CleanTable** 是一款仅 ~36 KB、零外部依赖、100% 纯本地运行的 Manifest V3 浏览器扩展，一键把复杂网页表格、企业后台 ARIA 表格和嵌套 JSON 转为干净可用的数据文件——**不限行数、不需登录、零云端上传**。

#### 免费核心功能（永久免费，无行数限制）
- **智能识别多类表格**：自动识别标准 `<table>`、Ant Design / Element Plus 等常见 `role="grid"` / 分离表头表格，以及浏览器直接打开的 JSON 接口页。
- **悬停页面高亮定位**：在弹窗里悬停任意表格，原网页立刻高亮框选，多表页面绝不导错。
- **UTF-8 BOM CSV / TSV 导出**：自带 BOM 头与标准 RFC 4180 转义，中文在 Excel 双击直接打开不乱码。
- **洁净 Markdown 导出**：自动转义竖线与换行，直接粘贴进 Notion、飞书、Obsidian 或大模型对话框。
- **自动过滤隐藏垃圾节点**：跳过页面中不可见的隐藏元素与辅助文本，导出结果干净利落。

#### Pro 买断功能（一次买断，离线 Ed25519 验签）
- **原生 `.xlsx` 工作簿**：完整保留 `colspan` / `rowspan` 合并单元格、表头样式，并自动保护长数字编号（订单号、身份证号、手机号绝不变科学计数法）。
- **多表合并多 Sheet**：一页多个表格一键打包进同一个 Excel 的不同工作表。
- **SQL INSERT 导出**：支持 PostgreSQL / MySQL / SQLite 三种方言，安全转义防注入。
- **嵌套 JSON 智能展平**：自动拆包 `data/items/results` 并展平嵌套对象与数组。
- **本地 PII 隐私脱敏**：导出前一键对邮箱、手机号、证件号、IP 地址做本地脱敏，数据全程不出浏览器。

---

## 4. Permission Justifications (For Store Review Form)

- **`activeTab`**: Grants temporary access exclusively to the currently active tab only when the user explicitly clicks the CleanTable toolbar icon, so the extension can detect and extract tables/JSON on that page without requesting broad host permissions (`<all_urls>`).
- **`scripting`**: Used solely to inject the local read-only DOM table/JSON scanner (`src/content/scanner.js`) into the active tab after the user clicks the extension icon. No remote code is ever fetched or executed.
- **`storage`**: Stores user export preferences (selected format, delimiter, PII masking toggles, language) and the offline Ed25519 Pro license key locally in `chrome.storage.local`.
- **`downloads`**: Saves the locally generated CSV, TSV, Markdown, `.xlsx`, or `.sql` file directly to the user's Downloads folder via Blob URL.
- **Remote Code**: None. 100% of code is bundled inside the extension package.
- **Data Collection**: None. All extraction, conversion, PII masking, and license signature verification run 100% locally in the browser.
