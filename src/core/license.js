const PUBLIC_KEY = 'MCowBQYDK2VwAyEAkzMB0/MtDJhyAFJj0MjB6fqF647HKP1sYwSZ8a+QIDY=';

function decode(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw Error('Invalid encoding');
  const binary = atob(value.replaceAll('-', '+').replaceAll('_', '/'));
  if (btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/, '') !== value)
    throw Error('Noncanonical encoding');
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

export async function verifyLicenseKey(key, customPublicKeySpkiB64 = PUBLIC_KEY) {
  try {
    const parts = key.split('.');
    if (parts.length !== 3 || parts[0] !== 'CT1') return false;
    const bytes = decode(parts[1]);
    const subtle = globalThis.crypto.subtle;
    const pub = await subtle.importKey('spki', Uint8Array.from(atob(customPublicKeySpkiB64),
      c => c.charCodeAt(0)), 'Ed25519', false, ['verify']);
    if (!await subtle.verify('Ed25519', pub, decode(parts[2]), bytes)) return false;
    const p = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes));
    return p.v === 1 && p.product === 'cleantable' && p.tier === 'pro' &&
      typeof p.orderId === 'string' && !!p.orderId.trim() &&
      (typeof p.issuedAt === 'string' ? Number.isFinite(Date.parse(p.issuedAt)) :
        Number.isFinite(p.issuedAt) && p.issuedAt > 0);
  } catch { return false; }
}
