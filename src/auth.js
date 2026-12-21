// Sign-in with Planning Center (OAuth authorization code flow) and app sessions.
// KV keys:
//   sess:<sessionId>  -> { personId, created }          (60 days)
//   tok:<personId>    -> { access, refresh, expiresAt }  (the person's PCO tokens)
//   state:<state>     -> "1"                             (10 minutes, OAuth CSRF guard)

import { Pco } from './pco.js';

const SESSION_DAYS = 60;
const COOKIE = 'care_session';

function randomId(bytes = 24) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function readCookie(request, name) {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(/;\s*/)) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return null;
}

function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

function redirectUri(cfg, request) {
  const origin = cfg.appUrl || new URL(request.url).origin;
  return `${origin}/auth/callback`;
}

export async function startLogin(request, env, cfg) {
  const state = randomId(16);
  // `pair` lets the home-screen app pick up the sign-in even if iOS finishes
  // the Planning Center step in a separate browser view.
  const pair = (new URL(request.url).searchParams.get('pair') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  await env.CARE_KV.put(`state:${state}`, pair || '1', { expirationTtl: 600 });
  const url = new URL(`${cfg.pcoBase}/oauth/authorize`);
  url.searchParams.set('client_id', cfg.clientId);
  url.searchParams.set('redirect_uri', redirectUri(cfg, request));
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'people');
  url.searchParams.set('state', state);
  return new Response(null, {
    status: 302,
    headers: { Location: url.toString(), 'Set-Cookie': cookie('care_state', state, 600) },
  });
}

export async function finishLogin(request, env, cfg) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookieState = readCookie(request, 'care_state');
  const stateVal = state ? await env.CARE_KV.get(`state:${state}`) : null;
  // The state cookie can be missing when iOS hands the sign-in to another browser view;
  // the one-time state stored in KV still guards against forged callbacks.
  if (!code || !state || !stateVal || (cookieState && state !== cookieState)) {
    return Response.redirect(`${new URL(request.url).origin}/?error=signin`, 302);
  }
  await env.CARE_KV.delete(`state:${state}`);

  const tokens = await tokenRequest(cfg, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(cfg, request),
  });
  const me = await new Pco(cfg, tokens.access).me();
  const personId = String(me.data.id);
  await saveTokens(env, personId, tokens);

  // Remember the app's address for links in the Monday email.
  await env.CARE_KV.put('origin', new URL(request.url).origin);
  const sid = randomId();
  await env.CARE_KV.put(`sess:${sid}`, JSON.stringify({ personId, created: Date.now() }), {
    expirationTtl: SESSION_DAYS * 86400,
  });
  if (stateVal && stateVal !== '1') await env.CARE_KV.put(`pair:${stateVal}`, sid, { expirationTtl: 900 });
  const headers = new Headers({ Location: '/' });
  headers.append('Set-Cookie', cookie(COOKIE, sid, SESSION_DAYS * 86400));
  headers.append('Set-Cookie', cookie('care_state', '', 0));
  return new Response(null, { status: 302, headers });
}

export async function logout(request, env) {
  const sid = readCookie(request, COOKIE);
  if (sid) await env.CARE_KV.delete(`sess:${sid}`);
  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'Content-Type': 'application/json', 'Set-Cookie': cookie(COOKIE, '', 0) },
  });
}

export async function currentSession(request, env) {
  const sid = readCookie(request, COOKIE);
  if (!sid) return null;
  const raw = await env.CARE_KV.get(`sess:${sid}`);
  return raw ? JSON.parse(raw) : null;
}

async function tokenRequest(cfg, params) {
  const res = await fetch(`${cfg.pcoBase}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ ...params, client_id: cfg.clientId, client_secret: cfg.clientSecret }),
  });
  if (!res.ok) throw new Error(`Planning Center sign-in failed (${res.status})`);
  const j = await res.json();
  return {
    access: j.access_token,
    refresh: j.refresh_token,
    expiresAt: Date.now() + (Number(j.expires_in) || 7200) * 1000,
  };
}

async function saveTokens(env, personId, tokens) {
  // Refresh tokens last 90 days from their last use.
  await env.CARE_KV.put(`tok:${personId}`, JSON.stringify(tokens), { expirationTtl: 90 * 86400 });
}

// Returns a valid access token for the person, refreshing it if it is near expiry.
export async function accessTokenFor(env, cfg, personId) {
  const raw = await env.CARE_KV.get(`tok:${personId}`);
  if (!raw) return null;
  let tokens = JSON.parse(raw);
  if (tokens.expiresAt - Date.now() < 5 * 60 * 1000) {
    try {
      const fresh = await tokenRequest(cfg, { grant_type: 'refresh_token', refresh_token: tokens.refresh });
      tokens = { ...fresh, refresh: fresh.refresh || tokens.refresh };
      await saveTokens(env, personId, tokens);
    } catch (e) {
      // Another request may have just refreshed it; use the stored copy if it is newer.
      const again = JSON.parse((await env.CARE_KV.get(`tok:${personId}`)) || 'null');
      if (again && again.expiresAt - Date.now() > 60 * 1000) return again.access;
      return null;
    }
  }
  return tokens.access;
}

// The home-screen app swaps its pairing code for the session made at sign-in.
export async function claimPair(request, env) {
  const { pair } = await request.json().catch(() => ({}));
  const key = `pair:${String(pair || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64)}`;
  const sid = pair ? await env.CARE_KV.get(key) : null;
  if (!sid) return new Response(JSON.stringify({ ok: false }), { status: 404, headers: { 'Content-Type': 'application/json' } });
  await env.CARE_KV.delete(key);
  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'Content-Type': 'application/json', 'Set-Cookie': cookie(COOKIE, sid, SESSION_DAYS * 86400) },
  });
}
