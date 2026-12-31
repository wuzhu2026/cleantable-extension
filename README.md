# CleanTable

> 100% local, zero-dependency Manifest V3 browser extension for Chrome, Edge, and Firefox. Export HTML tables, ARIA grids, and nested JSON to clean CSV, JSON, Markdown, native `.xlsx` (merged cells preserved), or SQL — **with zero `<all_urls>` host permissions, zero cloud servers, and zero telemetry**.

- **Microsoft Edge Add-ons (Live v1.1.0):** https://microsoftedge.microsoft.com/addons/detail/pbdofnkenoholgpflbnbodopdmknapdp
- **Firefox Add-ons (Live v1.1.0):** https://addons.mozilla.org/en-US/firefox/addon/cleantable-export/
- **Landing page:** https://wuzhu2026.github.io/cleantable/
- **[Releases](https://github.com/wuzhu2026/cleantable-extension/releases) — latest published release: v1.1.0** · [Download Chrome/Edge and Firefox ZIPs (SHA-256 verified)](https://github.com/wuzhu2026/cleantable-extension/releases/tag/v1.1.0)
- **Privacy policy:** [PRIVACY.md](PRIVACY.md)

![CleanTable preview: export complex web tables and nested JSON into clean CSV, Excel, Markdown, and SQL locally](store-listing/screenshot-1-hero.png)

## Why CleanTable

Many web table exporters ask for broad *"read and change all your data on all websites"* permissions, send page contents to remote servers, or break on `colspan`/`rowspan` merged cells. CleanTable takes the opposite approach:

- **Minimal permissions only:** `activeTab`, `scripting`, `storage`, and `downloads` — no persistent host permissions, no background service worker, no network calls.
- **Zero-dependency & auditable:** pure ES modules, zero `npm install`, no bundler, no minification. The build rejects extra permissions, remote URLs, dynamic code execution, and private key markers.
- **Free unlimited exports:** UTF-8 BOM CSV (opens cleanly in Excel), JSON (download), Markdown (download or copy), and TSV (copy), with no row caps.
- **Pro offline exports:** multi-sheet native `.xlsx` (preserving `colspan`/`rowspan` merged cells and storing formula-like text safely as strings), PostgreSQL / MySQL / SQLite DDL + batched `INSERT`s, and local pattern-based PII masking. Verified locally via Ed25519 signature — no license server.
- **Smart table & JSON detection:** handles HTML tables, nested JSON (`items`, `records`, `rows`, `data`, `results`, `list`), Shadow DOM, and skips hidden nodes. Automatically follows browser language (English / Chinese) and light/dark theme.

## New in v1.1.0

- **Optional link columns.** Enable **Include link URLs** to add a column such as `Product (URL)` immediately after `Product`. The original text stays in place. Distinct HTTP(S) links in the same cell appear on separate lines. The option is off by default.
- **JSON export.** Click **↓ JSON** to download the selected tables as one object with a `headers` array and a `rows` array of arrays. This preserves duplicate and blank column names.

### Auditable v1.1.0 build

| Local build artifact | ZIP bytes | Files | Plain JS lines |
| --- | ---: | ---: | ---: |
| `dist/cleantable-mv3.zip` (Chrome/Edge) | 42,018 | 18 | 723 |
| `dist/cleantable-firefox.zip` (Firefox) | 42,374 | 18 | 723 |

Counts cover each archive separately. JS lines count newline characters across all packaged `.js` files, including the XLSX/ZIP writer and Ed25519 verifier (`unzip -p "$zip" '*.js' | wc -l`).

## Known Boundaries

Scans only rendered content in the current main document (cannot fetch unloaded rows from virtualized grids, other pagination pages, or restricted browser pages). By default, CSV/TSV preserve raw cell text; import untrusted files as text to prevent spreadsheet formula evaluation.

## Load Locally

1. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge) and enable **Developer mode**.
2. Click **Load unpacked** and select this repository root (or an extracted `dist/cleantable-mv3.zip`).
3. Open any page containing tables or raw JSON, click the CleanTable icon, hover to highlight sources, check one or more tables, and preview or export.
4. For a local demo, open `tests/fixture.html` (enable *Allow access to file URLs* on the extension details page).

## Test & Build

Requires Node.js 24 and Python 3 stdlib (no `npm install`):

```sh
node scripts/icons.mjs
npm test
node --test tests/core.test.mjs
node scripts/build.mjs
node tests/workbook.mjs dist/validation.xlsx
python3 tests/verify_xlsx.py dist/validation.xlsx
python3 -m zipfile -l dist/cleantable-mv3.zip
```

## License

[MIT License](LICENSE). Source code is fully open and auditable; official store builds include an optional offline Ed25519 Pro license key to support ongoing maintenance.

---

## 中文说明

Chrome / Edge / Firefox 的本地 MV3 扩展。无需安装 npm 依赖，无远程资源、后台服务或遥测。弹窗随浏览器语言显示中文或英文，跟随系统明暗模式。

## 加载与使用

1. 在 Chrome 打开 `chrome://extensions`，在 Edge 打开 `edge://extensions`，启用开发者模式。
2. 选择“加载已解压的扩展程序”，选择本项目根目录，或将 `dist/cleantable-mv3.zip` 解压到独立目录后选择该目录。
3. 打开含表格或纯 JSON 的网页并点击扩展图标。悬停定位表格，勾选多个来源，点“预览”查看其中一张表的前 5 行。网页更新后可重新扫描。
4. 本地演示可打开 `tests/fixture.html`，需在扩展详情中允许访问文件网址。预期发现财报、库存、PII 和拆分订单表共 4 个来源。

v1.1.0 新增“附带链接列”选项，默认关闭。勾选后，含 HTTP(S) 链接的数据列右侧会新增对应的 URL 列，原文保留，同一单元格的多个链接去重后分行显示。点击“↓ JSON”可将所选表格合并导出为一个 JSON 对象，列名数组 `headers` 和二维数组 `rows` 分开存储，保留重复和空白列名。

免费导出不限行数。CSV 默认带 UTF-8 BOM，Markdown 可下载或复制，TSV 可复制。多表 CSV / TSV / JSON 按同名列的出现顺序对齐后追加，Markdown 逐表输出。Pro 支持多工作表 Excel、PostgreSQL / MySQL / SQLite 建表及分批插入、敏感数据脱敏。未激活可预览 SQL 和脱敏，点击付费导出可输入离线激活码。

第一行作为列名。多层表头其余行保留在网格内，合并区仅左上角保留值。合并坐标从含表头的第 0 行起算。JSON 优先选择 items、records、rows、data、results、list 等对象数组，嵌套对象展开为点路径，记录内的数组保留紧凑 JSON。SQL 空值与空字符串写作 NULL。

仅扫描当前主文档已渲染的内容，无法取得虚拟滚动未加载的行、其他分页或受限浏览器页面。超大数据受浏览器内存和消息大小限制。CSV / TSV 默认原样保留单元格文本，打开不可信文件时请以文本方式导入，防止表格软件解释公式。Excel 导出将公式样式的文本存为字符串。脱敏是基于模式的辅助工具，分享前请复核表名、表头和数据。

## 权限与隐私

| 权限 | 用途 |
| --- | --- |
| activeTab | 用户打开扩展后临时访问当前页 |
| scripting | 按需注入扫描与高亮脚本 |
| storage | 在本机保存签名激活码 |
| downloads | 保存用户主动导出的文件 |

全程零联网。无站点常驻权限。详见 [PRIVACY.md](PRIVACY.md)。

## 测试与构建

在项目根目录使用 Node.js 24 和 Python 3 标准库。无需 npm install。

```sh
node scripts/icons.mjs
npm test
node --test tests/core.test.mjs
node scripts/build.mjs
node tests/workbook.mjs dist/validation.xlsx
python3 tests/verify_xlsx.py dist/validation.xlsx
python3 -m zipfile -l dist/cleantable-mv3.zip
```

构建仅收录 manifest、本地化文件、图标和运行时代码，拒绝额外权限、远程地址、动态执行和私钥标记。工作簿使用 ZIP STORE 和 CRC32，测试覆盖全部 XML 部件、长数字、合并区、冻结首行及样式。

## 离线授权

已内置公钥。签发时使用与它配对的私钥，默认路径为仓库外的 `~/.cleantable/signing.pem`，也可用环境变量 `CLEANTABLE_KEY_DIR` 指定存放目录。请安全备份私钥，切勿提交或随扩展分发。

```sh
node tools/keygen.mjs sign ORDER_ID
```

仅新建独立发行密钥时运行 `node tools/keygen.mjs init`。它以 0600 权限独占创建私钥并更新源码公钥，已有私钥时拒绝覆盖。`node tools/keygen.mjs sync` 从已有私钥重新写入公钥。更换公钥后须重建扩展，旧码将不再通过验证。

激活码由 CT1、UTF-8 JSON 的 Base64URL 和 Ed25519 签名的 Base64URL 以点连接。签名覆盖原始 JSON 字节。校验版本、产品、Pro 等级、订单号和签发时间，不查询服务器。
