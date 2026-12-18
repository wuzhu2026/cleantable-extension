const encoder = new TextEncoder();
const lookup = Uint32Array.from({length:256},(_,i)=>{
  for (let n=0;n<8;n++) i = (i>>>1) ^ (i&1 ? 0xedb88320 : 0);
  return i;
});
export function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) crc = (crc>>>8) ^ lookup[(crc^byte)&255];
  return (crc^-1)>>>0;
}
function header(...fields) {
  const data = new Uint8Array(fields.reduce((n,f)=>n+(Array.isArray(f)?4:2),0));
  const view = new DataView(data.buffer);
  let offset = 0;
  for (const f of fields) {
    if (Array.isArray(f)) { view.setUint32(offset,f[0],true); offset+=4; }
    else { view.setUint16(offset,f,true); offset+=2; }
  }
  return data;
}
export function zipStore(files) {
  const parts = [], directory = [];
  let offset = 0, size = 0;
  for (const [path,data] of files) {
    const name = encoder.encode(path);
    const bytes = typeof data==='string' ? encoder.encode(data) : data;
    const common = [20,0x800,0,0,33,[crc32(bytes)],[bytes.length],[bytes.length],name.length,0];
    const local = header([0x04034b50],...common);
    const central = header([0x02014b50],20,...common,0,0,0,[0],[offset]);
    parts.push(local,name,bytes);
    directory.push(central,name);
    offset += local.length+name.length+bytes.length;
    size += central.length+name.length;
  }
  if (offset+size >= 2**32 || files.length>=65535) throw RangeError('ZIP32 capacity exceeded');
  const end = header([0x06054b50],0,0,files.length,files.length,[size],[offset],0);
  const out = new Uint8Array(offset+size+end.length);
  let pos = 0;
  for (const p of [...parts,...directory,end]) { out.set(p,pos); pos+=p.length; }
  return out;
}
