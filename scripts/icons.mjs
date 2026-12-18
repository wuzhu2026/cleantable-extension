import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { crc32 } from '../src/core/zip.js';
const word = n=>{ const b=Buffer.alloc(4); b.writeUInt32BE(n); return b; };
function chunk(type,data) {
  const block = Buffer.concat([Buffer.from(type),data]);
  return Buffer.concat([word(data.length),block,word(crc32(block))]);
}
for (const n of [16,32,48,128]) {
  const pixels = Buffer.alloc(n*(4*n+1));
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
    let alpha = 0;
    for (let i=0;i<8;i++) for(let j=0;j<8;j++) {
      const d = (v,k)=>Math.max(0,Math.abs((v+(k+.5)/8)*16/n-8)-4.6);
      if (Math.hypot(d(x,i),d(y,j))<=3.4) alpha++;
    }
    const a=Math.floor(x*16/n), b=Math.floor(y*16/n);
    const grid = a>=3 && a<13 && b>=3 && b<13 &&
      (b<=5 || b===9 || b===12 || a===3 || a===7 || a===12);
    pixels.set([...(grid ? [65,220,246]:[10,32,57]),Math.round(alpha*255/64)],y*(4*n+1)+1+4*x);
  }
  writeFileSync('icons/icon'+n+'.png',Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([word(n),word(n),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]));
}
