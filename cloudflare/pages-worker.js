const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MOVIE_IDS = new Set([
  'social-network',
  'imitation-game',
  'the-martian',
  'mitchells-machines',
  'hidden-figures',
  'yewendoch-guday',
  'balageru',
  'adisu-sew',
  'kezkazaw-tornet',
]);

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function readJson(request) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return { error: json({ error: 'Send JSON data.' }, 415) };
  }
  if (Number(request.headers.get('content-length') || 0) > 4096) {
    return { error: json({ error: 'Request is too large.' }, 413) };
  }
  try {
    const text = await request.text();
    if (text.length > 4096) return { error: json({ error: 'Request is too large.' }, 413) };
    return { body: JSON.parse(text) };
  } catch {
    return { error: json({ error: 'Invalid JSON.' }, 400) };
  }
}

async function getStats(db) {
  const [total, rows, settings] = await Promise.all([
    db.prepare('SELECT attendee_count FROM app_stats WHERE id = 1').first(),
    db.prepare('SELECT movie_id, vote_count FROM movie_votes ORDER BY movie_id').all(),
    db.prepare('SELECT voting_open, vote_epoch FROM app_settings WHERE id = 1').first(),
  ]);
  return {
    attendeeCount: Number(total?.attendee_count || 0),
    votes: Object.fromEntries((rows.results || []).map(row => [row.movie_id, Number(row.vote_count)])),
    votingOpen: Boolean(settings?.voting_open ?? 1),
    voteEpoch: Number(settings?.vote_epoch || 0),
  };
}

const encoder = new TextEncoder();
const sha256 = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))), b => b.toString(16).padStart(2, '0')).join('');
function constantTimeEqual(left, right) {
  const a = encoder.encode(String(left)); const b = encoder.encode(String(right));
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] || 0) ^ (b[i] || 0);
  return diff === 0;
}
function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  return !origin || origin === new URL(request.url).origin;
}
async function requireAdmin(request, env) {
  const token = (request.headers.get('Cookie') || '').split(';').map(x => x.trim()).find(x => x.startsWith('mn_admin='))?.slice(9);
  if (!token) return false;
  const row = await env.DB.prepare('SELECT expires_at FROM admin_sessions WHERE token_hash = ?').bind(await sha256(token)).first();
  if (!row || Number(row.expires_at) <= Math.floor(Date.now() / 1000)) {
    if (row) await env.DB.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').bind(await sha256(token)).run();
    return false;
  }
  return true;
}
async function handleAdminApi(request, env, pathname) {
  if (pathname === '/api/admin/login' && request.method === 'POST') {
    if (!sameOrigin(request)) return json({ error: 'Request origin rejected.' }, 403);
    const parsed = await readJson(request); if (parsed.error) return parsed.error;
    const ipHash = await sha256(request.headers.get('CF-Connecting-IP') || 'unknown');
    const now = Math.floor(Date.now() / 1000);
    const limit = await env.DB.prepare('SELECT failures, reset_at FROM admin_login_limits WHERE ip_hash = ?').bind(ipHash).first();
    if (limit && Number(limit.reset_at) > now && Number(limit.failures) >= 6) return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
    const { username, password } = parsed.body || {};
    if (!env.ADMIN_USERNAME || !env.ADMIN_PASSWORD || !constantTimeEqual(username || '', env.ADMIN_USERNAME) || !constantTimeEqual(password || '', env.ADMIN_PASSWORD)) {
      await env.DB.prepare(`INSERT INTO admin_login_limits (ip_hash, failures, reset_at) VALUES (?, 1, ?)
        ON CONFLICT(ip_hash) DO UPDATE SET failures = CASE WHEN reset_at <= ? THEN 1 ELSE failures + 1 END, reset_at = CASE WHEN reset_at <= ? THEN excluded.reset_at ELSE reset_at END`).bind(ipHash, now + 900, now, now).run();
      return json({ error: 'Username or password is incorrect.' }, 401);
    }
    await env.DB.prepare('DELETE FROM admin_login_limits WHERE ip_hash = ?').bind(ipHash).run();
    const raw = new Uint8Array(32); crypto.getRandomValues(raw); const token = Array.from(raw, b => b.toString(16).padStart(2, '0')).join('');
    const expires = now + 28800;
    await env.DB.prepare('INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?)').bind(await sha256(token), expires).run();
    return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type':'application/json', 'Cache-Control':'no-store', 'Set-Cookie':`mn_admin=${token}; HttpOnly; Secure; SameSite=Strict; Path=/api/admin; Max-Age=28800` } });
  }
  if (pathname === '/api/admin/logout' && request.method === 'POST') {
    if (!sameOrigin(request)) return json({ error:'Request origin rejected.' }, 403);
    const token = (request.headers.get('Cookie') || '').split(';').map(x => x.trim()).find(x => x.startsWith('mn_admin='))?.slice(9);
    if (token) await env.DB.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').bind(await sha256(token)).run();
    return new Response(JSON.stringify({ ok:true }), { headers:{ 'Content-Type':'application/json','Cache-Control':'no-store','Set-Cookie':'mn_admin=; HttpOnly; Secure; SameSite=Strict; Path=/api/admin; Max-Age=0' } });
  }
  const attendeeRoute = pathname.match(/^\/api\/admin\/attendees(?:\/([^/]+))?$/);
  const protectedPaths = ['/api/admin/me','/api/admin/stats','/api/admin/voting','/api/admin/reset-votes'];
  if (!protectedPaths.includes(pathname) && !attendeeRoute) return json({ error:'Not found.' },404);
  if (!(await requireAdmin(request, env))) return json({ error:'Admin login required.' },401);
  if (pathname === '/api/admin/me' && request.method === 'GET') return json({ ok:true });
  if (pathname === '/api/admin/stats' && request.method === 'GET') return json(await getStats(env.DB));
  if (attendeeRoute && !attendeeRoute[1] && request.method === 'GET') {
    const rows = await env.DB.prepare('SELECT client_key, name, department, telegram_username, created_at FROM attendees ORDER BY created_at DESC').all();
    return json({ attendees:(rows.results || []).map(row => ({ clientKey:row.client_key, name:row.name, department:row.department, telegramUsername:row.telegram_username, createdAt:row.created_at })) });
  }
  if (attendeeRoute && attendeeRoute[1] && (request.method === 'PATCH' || request.method === 'DELETE')) {
    if (!sameOrigin(request)) return json({ error:'Request origin rejected.' },403);
    let clientKey;
    try { clientKey = decodeURIComponent(attendeeRoute[1]); } catch { return json({ error:'Invalid registration.' },400); }
    if (!UUID_PATTERN.test(clientKey)) return json({ error:'Invalid registration.' },400);
    const existing = await env.DB.prepare('SELECT client_key FROM attendees WHERE client_key = ?').bind(clientKey).first();
    if (!existing) return json({ error:'Registration not found.' },404);
    if (request.method === 'DELETE') {
      await env.DB.prepare('DELETE FROM attendees WHERE client_key = ?').bind(clientKey).run();
      return json({ ok:true, ...(await getStats(env.DB)) });
    }
    const parsed = await readJson(request); if (parsed.error) return parsed.error;
    const { name, department = '', telegramUsername = '' } = parsed.body || {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanDepartment = typeof department === 'string' ? department.trim() : null;
    const cleanTelegram = typeof telegramUsername === 'string' ? telegramUsername.trim().replace(/^@/, '') : null;
    if (cleanName.length < 2 || cleanName.length > 60 || cleanDepartment === null || cleanDepartment.length > 80 || cleanTelegram === null || (cleanTelegram && !/^[A-Za-z0-9_]{5,32}$/.test(cleanTelegram))) {
      return json({ error:'Check the name, department, or Telegram username and try again.' },400);
    }
    await env.DB.prepare('UPDATE attendees SET name = ?, department = ?, telegram_username = ? WHERE client_key = ?').bind(cleanName, cleanDepartment, cleanTelegram, clientKey).run();
    return json({ ok:true });
  }
  if (pathname === '/api/admin/voting' && request.method === 'POST') {
    if (!sameOrigin(request)) return json({ error:'Request origin rejected.' },403);
    const parsed = await readJson(request); if (parsed.error) return parsed.error;
    if (typeof parsed.body?.open !== 'boolean') return json({ error:'Choose whether voting is open.' },400);
    await env.DB.prepare('UPDATE app_settings SET voting_open = ? WHERE id = 1').bind(parsed.body.open ? 1 : 0).run();
    return json({ ok:true, votingOpen:parsed.body.open });
  }
  if (pathname === '/api/admin/reset-votes' && request.method === 'POST') {
    if (!sameOrigin(request)) return json({ error:'Request origin rejected.' },403);
    const parsed = await readJson(request); if (parsed.error) return parsed.error;
    if (parsed.body?.confirm !== true) return json({ error:'Confirm the vote reset.' },400);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM voter_receipts'),
      env.DB.prepare('UPDATE movie_votes SET vote_count = 0'),
      env.DB.prepare('UPDATE app_settings SET vote_epoch = vote_epoch + 1 WHERE id = 1'),
    ]);
    return json({ ok:true, ...(await getStats(env.DB)) });
  }
  return json({ error:'Method not allowed.' },405);
}

async function handleApi(request, env, pathname) {
  if (pathname === '/api/health' && request.method === 'GET') {
    await env.DB.prepare('SELECT 1').first();
    return json({ status: 'ok' });
  }

  if (pathname.startsWith('/api/admin/')) return handleAdminApi(request, env, pathname);

  if (pathname === '/api/stats' && request.method === 'GET') {
    return json(await getStats(env.DB));
  }

  if (pathname === '/api/register' && request.method === 'POST') {
    const parsed = await readJson(request);
    if (parsed.error) return parsed.error;
    const { clientKey, name, department = '', telegramUsername = '' } = parsed.body || {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanDepartment = typeof department === 'string' ? department.trim() : null;
    const cleanTelegram = typeof telegramUsername === 'string' ? telegramUsername.trim().replace(/^@/, '') : null;

    if (!UUID_PATTERN.test(clientKey || '') || cleanName.length < 2 || cleanName.length > 60 || cleanDepartment === null || cleanDepartment.length > 80 || cleanTelegram === null || (cleanTelegram && !/^[A-Za-z0-9_]{5,32}$/.test(cleanTelegram))) {
      return json({ error: 'Check the name, department, or Telegram username and try again.' }, 400);
    }

    const result = await env.DB.prepare(
      'INSERT OR IGNORE INTO attendees (client_key, name, department, telegram_username) VALUES (?, ?, ?, ?)'
    ).bind(clientKey, cleanName, cleanDepartment, cleanTelegram).run();

    if (!result.meta?.changes) return json({ error: 'This browser is already registered.' }, 409);
    return json({ ok: true });
  }

  if (pathname === '/api/vote' && request.method === 'POST') {
    const voting = await env.DB.prepare('SELECT voting_open FROM app_settings WHERE id = 1').first();
    if (voting && !Number(voting.voting_open)) return json({ error:'Voting is currently closed.' }, 423);
    const parsed = await readJson(request);
    if (parsed.error) return parsed.error;
    const { voterKey, movieId } = parsed.body || {};
    if (!UUID_PATTERN.test(voterKey || '') || !MOVIE_IDS.has(movieId)) {
      return json({ error: 'Choose one of the listed films.' }, 400);
    }

    // One vote per browser. A student can change it: the old vote moves to the new film.
    const moveVote = async previousMovieId => {
      if (previousMovieId === movieId) return json({ ok: true, movieId, changed: false });
      const results = await env.DB.batch([
        env.DB.prepare('UPDATE movie_votes SET vote_count = MAX(vote_count - 1, 0) WHERE movie_id = ? AND EXISTS (SELECT 1 FROM voter_receipts WHERE voter_key = ? AND movie_id = ?)').bind(previousMovieId, voterKey, previousMovieId),
        env.DB.prepare('UPDATE movie_votes SET vote_count = vote_count + 1 WHERE movie_id = ? AND EXISTS (SELECT 1 FROM voter_receipts WHERE voter_key = ? AND movie_id = ?)').bind(movieId, voterKey, previousMovieId),
        env.DB.prepare('UPDATE voter_receipts SET movie_id = ? WHERE voter_key = ? AND movie_id = ?').bind(movieId, voterKey, previousMovieId),
      ]);
      return json({ ok: true, movieId, changed: Boolean(results[2]?.meta?.changes) });
    };

    const existing = await env.DB.prepare('SELECT movie_id FROM voter_receipts WHERE voter_key = ?').bind(voterKey).first();
    if (existing) return moveVote(existing.movie_id);

    try {
      await env.DB.prepare('INSERT INTO voter_receipts (voter_key, movie_id) VALUES (?, ?)').bind(voterKey, movieId).run();
    } catch (error) {
      if (/UNIQUE constraint failed: voter_receipts\.voter_key/i.test(String(error?.message || error))) {
        const raced = await env.DB.prepare('SELECT movie_id FROM voter_receipts WHERE voter_key = ?').bind(voterKey).first();
        if (raced) return moveVote(raced.movie_id);
      }
      throw error;
    }

    return json({ ok: true, movieId, changed: false });
  }

  if (pathname.startsWith('/api/')) return json({ error: 'Not found.' }, 404);
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      return await handleApi(request, env, url.pathname);
    } catch (error) {
      console.error('Movie night request failed:', error instanceof Error ? error.message : 'Unknown error');
      if (new URL(request.url).pathname.startsWith('/api/')) {
        return json({ error: 'The movie night service is temporarily unavailable.' }, 503);
      }
      return new Response('The movie night page is temporarily unavailable.', { status: 503 });
    }
  },
};
