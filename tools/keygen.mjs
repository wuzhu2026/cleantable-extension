import { generateKeyPairSync, sign, createPublicKey } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const dir = process.env.CLEANTABLE_KEY_DIR || join(homedir(), '.cleantable');
const file = join(dir, 'signing.pem');
const source = new URL('../src/core/license.js', import.meta.url);
const [action, orderId] = process.argv.slice(2);
if (action === 'init') {
  mkdirSync(dir, {recursive:true, mode:0o700});
  for (let parent=realpathSync(dir);;parent=dirname(parent)) {
    if (existsSync(join(parent,'.git')) || existsSync(join(parent,'src/core/license.js')))
      throw Error('Signing key directory must be outside the repository');
    if (dirname(parent) === parent) break;
  }
  const {privateKey} = generateKeyPairSync('ed25519');
  writeFileSync(file, privateKey.export({format:'pem', type:'pkcs8'}), {flag:'wx', mode:0o600});
  console.log('Created', file);
}
if (action === 'init' || action === 'sync') {
  const spki = createPublicKey(readFileSync(file)).export({format:'der',type:'spki'}).toString('base64');
  writeFileSync(source, readFileSync(source,'utf8').replace(/const PUBLIC_KEY = '[^']+';/,
    "const PUBLIC_KEY = '" + spki + "';"));
  console.log('Public SPKI', spki);
} else if (action === 'sign' && orderId?.trim()) {
  const bytes = Buffer.from(JSON.stringify({v:1,product:'cleantable',tier:'pro',orderId,
    issuedAt:new Date().toISOString()}));
  console.log(['CT1',bytes.toString('base64url'),sign(null,bytes,readFileSync(file)).toString('base64url')].join('.'));
} else throw Error('Usage: node tools/keygen.mjs init | sync | sign ORDER_ID');
