import { writeXlsx } from '../src/core/xlsx_writer.js';
import { extractTables } from '../src/core/table_extractor.js';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
export const cell=(textContent,colSpan=1,rowSpan=1)=>({textContent,colSpan,rowSpan});
export const row=(...cells)=>({cells});
export const financial={rows:[
  row(cell(' 部门 ',1,2),cell('收入',2),cell('总额',1,2)),
  row(cell('一季度'),cell('二季度')),
  row(cell('研\n  发',1,2),cell('15'),cell('20'),cell('35')),
  row(cell('调整',2),cell('12.50'))
]};
export const mock=(...tables)=>({querySelectorAll:()=>tables});
export function workbook() {
  const name="财报/:*?[\\]"+'2025'.repeat(10);
  return writeXlsx([{...extractTables(mock(financial))[0],name},
    {name,headers:Array.from({length:27},(_,i)=>'列'+i),rows:[
      ['001234567890123',"&<>\"'\x00中文😀",'=1+2','123456789012',...Array(22).fill(''),17]]}]);
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  writeFileSync(process.argv[2],workbook());
