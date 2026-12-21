// Web push without a payload: the phone wakes the service worker, which then
// asks the app for this week's summary and shows it. That keeps names off push servers.
// KV: push:<personId> -> [subscription, ...]

function b64urlToBytes(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function bytesToB64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function vapidJwt(cfg, audience) {
  const pub = b64urlToBytes(cfg.vapidPublic); // 65 bytes: 0x04 | x | y
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    d: cfg.vapidPrivate,
    x: bytesToB64url(pub.slice(1, 33)),
    y: bytesToB64url(pub.slice(33, 65)),
    ext: true,
  };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = (o) => bytesToB64url(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${enc({ typ: 'JWT', alg: 'ES256' })}.${enc({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: cfg.vapidSubject,
  })}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${bytesToB64url(sig)}`;
}

// Push keys: taken from secrets if set, otherwise made once and kept in KV.
export async function ensureVapid(env, cfg) {
  if (cfg.vapidPublic && cfg.vapidPrivate) return cfg;
  let keys = JSON.parse((await env.CARE_KV.get('vapid')) || 'null');
  if (!keys) {
    const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
    const pub = await crypto.subtle.exportKey('raw', k.publicKey);
    const jwk = await crypto.subtle.exportKey('jwk', k.privateKey);
    keys = { publicKey: bytesToB64url(pub), privateKey: jwk.d };
    await env.CARE_KV.put('vapid', JSON.stringify(keys));
  }
  cfg.vapidPublic = keys.publicKey;
  cfg.vapidPrivate = keys.privateKey;
  return cfg;
}

// Returns 'ok', 'gone' (subscription expired) or 'error'.
export async function sendPush(cfg, subscription) {
  if (!cfg.vapidPublic || !cfg.vapidPrivate) return 'error';
  const endpoint = new URL(subscription.endpoint);
  const jwt = await vapidJwt(cfg, endpoint.origin);
  const res = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${cfg.vapidPublic}`,
      TTL: String(24 * 3600),
      Urgency: 'normal',
      'Content-Length': '0',
    },
  });
  if (res.status === 404 || res.status === 410) return 'gone';
  return res.ok ? 'ok' : 'error';
}

export async function getSubscriptions(env, personId) {
  return JSON.parse((await env.CARE_KV.get(`push:${personId}`)) || '[]');
}

export async function saveSubscription(env, personId, sub) {
  const list = (await getSubscriptions(env, personId)).filter((s) => s.endpoint !== sub.endpoint);
  list.push({ endpoint: sub.endpoint, keys: sub.keys || null });
  await env.CARE_KV.put(`push:${personId}`, JSON.stringify(list.slice(-5)));
}

export async function removeSubscription(env, personId, endpoint) {
  const list = (await getSubscriptions(env, personId)).filter((s) => s.endpoint !== endpoint);
  await env.CARE_KV.put(`push:${personId}`, JSON.stringify(list));
}

export async function pushToPerson(env, cfg, personId) {
  const subs = await getSubscriptions(env, personId);
  let sent = 0;
  for (const s of subs) {
    const r = await sendPush(cfg, s);
    if (r === 'gone') await removeSubscription(env, personId, s.endpoint);
    if (r === 'ok') sent++;
  }
  return sent;
}

// Messages with their own words (a nudge, a new task, a date decision).
// The push still carries nothing: the message waits in KV and the phone
// picks it up from /api/push/summary when the push arrives.
// KV: pushmsg:<personId> -> [{ title, body, url, at }, ...]
export async function queuePush(env, cfg, personId, msg) {
  await ensureVapid(env, cfg);
  const key = `pushmsg:${personId}`;
  const list = JSON.parse((await env.CARE_KV.get(key)) || '[]');
  list.push({ title: String(msg.title).slice(0, 120), body: String(msg.body || '').slice(0, 400), url: msg.url || '/', tag: msg.tag || 'hub-' + Date.now(), at: new Date().toISOString() });
  await env.CARE_KV.put(key, JSON.stringify(list.slice(-10)), { expirationTtl: 3 * 86400 });
  return pushToPerson(env, cfg, personId);
}

export async function takeQueuedPush(env, personId) {
  const key = `pushmsg:${personId}`;
  const list = JSON.parse((await env.CARE_KV.get(key)) || '[]');
  const next = list.shift();
  if (!next) return null;
  if (list.length) await env.CARE_KV.put(key, JSON.stringify(list), { expirationTtl: 3 * 86400 });
  else await env.CARE_KV.delete(key);
  return next;
}
