import { zipStore } from './zip.js';

const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg = 'http://schemas.openxmlformats.org/package/2006';
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
const entities = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'};
const clean = value => String(value ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]/gu,'');
const xml = value => clean(value).replace(/[&<>"']/g,c=>entities[c]);
function column(n) {
  let name = '';
  for (n++; n>0; n=Math.floor((n-1)/26)) name = String.fromCharCode(65+(n-1)%26)+name;
  return name;
}
function sheetName(name,used) {
  const base = clean(name).replace(/[:\\/?*\[\]]/g,'').trim().replace(/^'+|'+$/g,'') || 'Sheet';
  for (let i=1;;i++) {
    const suffix = i===1 ? '' : ' ('+i+')';
    const candidate = clean(base.slice(0,31-suffix.length)).replace(/'+$/,'')+suffix;
    if (!used.has(candidate.toLowerCase())) {
      used.add(candidate.toLowerCase());
      return xml(candidate);
    }
  }
}
function worksheet({headers,rows,merges=[]}) {
  const widths = headers.map(()=>10);
  function line(row,r) {
    const cells = row.map((v,c)=>{
      const ref = column(c)+(r+1);
      const text = clean(v);
      let width = 2;
      for (const ch of text) width += ch.codePointAt(0)>255 ? 2 : 1;
      widths[c] = Math.max(widths[c] || 10,Math.min(60,width));
      if (r && /^-?(0|[1-9]\d{0,10})(\.\d+)?$/.test(text) && Number.isFinite(+text))
        return '<c r="'+ref+'"><v>'+text+'</v></c>';
      return '<c r="'+ref+'" t="inlineStr"'+(r?'':' s="1"')+'><is><t xml:space="preserve">'+
        xml(text).replace(/_x[\da-f]{4}_/gi,m=>'_x005F_'+m.slice(1))+'</t></is></c>';
    });
    return '<row r="'+(r+1)+'">'+cells.join('')+'</row>';
  }
  const data = line(headers,0)+rows.map((row,i)=>line(row,i+1)).join('');
  const cols = widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('');
  const ranges = merges.map(({r1,c1,r2,c2})=>'<mergeCell ref="'+column(c1)+(r1+1)+':'+column(c2)+(r2+1)+'"/>');
  return '<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0">'+
    '<pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews>'+
    '<cols>'+cols+'</cols><sheetData>'+data+'</sheetData>'+
    (ranges.length ? '<mergeCells count="'+ranges.length+'">'+ranges.join('')+'</mergeCells>':'')+'</worksheet>';
}
const styles = `<styleSheet xmlns="${main}">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7ECF1"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

export function writeXlsx(sheets) {
  if (!sheets.length) throw RangeError('Missing sheets');
  const used = new Set(), files = [], names = [], links = [], overrides = [];
  const relationship = (id,type,path)=>`<Relationship Id="rId${id}" Type="${rel}/${type}" Target="${path}"/>`;
  const relationships = body=>`<Relationships xmlns="${pkg}/relationships">${body}</Relationships>`;
  const override = (path,type)=>`<Override PartName="/xl/${path}" ContentType="${mime}${type}+xml"/>`;
  sheets.forEach((sheet,i)=>{
    const id = i+1, path = 'worksheets/sheet'+id+'.xml';
    names.push(`<sheet name="${sheetName(sheet.name,used)}" sheetId="${id}" r:id="rId${id}"/>`);
    links.push(relationship(id,'worksheet',path));
    overrides.push(override(path,'worksheet'));
    files.push(['xl/'+path,worksheet(sheet)]);
  });
  files.push(['xl/styles.xml',styles],
    ['xl/workbook.xml',`<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${names.join('')}</sheets></workbook>`],
    ['_rels/.rels',relationships(relationship(1,'officeDocument','xl/workbook.xml'))],
    ['xl/_rels/workbook.xml.rels',relationships(links.join('')+relationship(sheets.length+1,'styles','styles.xml'))],
    ['[Content_Types].xml',`<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${override('workbook.xml','sheet.main')}${override('styles.xml','styles')}${overrides.join('')}</Types>`]);
  return zipStore(files);
}
