// Prints a new pair of web push (VAPID) keys to save as Cloudflare secrets.
const { webcrypto: c } = await import('node:crypto');
const k = await c.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
const pub = Buffer.from(await c.subtle.exportKey('raw', k.publicKey)).toString('base64url');
const jwk = await c.subtle.exportKey('jwk', k.privateKey);
console.log('VAPID_PUBLIC_KEY=' + pub);
console.log('VAPID_PRIVATE_KEY=' + jwk.d);
