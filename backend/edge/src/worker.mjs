const COOKIE = 'habitat_session'
const SESSION_SECONDS = 8 * 60 * 60
// Cloudflare Workers WebCrypto caps PBKDF2 at 100,000 iterations.
const ROUNDS = 100_000
const FILE_PREFIXES = ['/basemap/', '/rasters/', '/data/', '/dev/']
const encoder = new TextEncoder()

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
})

function hex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function sha256(value) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))))
}

async function passwordHash(password, saltHex) {
  const salt = new Uint8Array(saltHex.match(/.{2}/g).map((pair) => parseInt(pair, 16)))
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  return hex(new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: ROUNDS, hash: 'SHA-256' }, key, 256,
  )))
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false
  let difference = 0
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return difference === 0
}

function cookieValue(request) {
  const match = request.headers.get('cookie')?.match(/(?:^|;\s*)habitat_session=([^;]+)/)
  return match ? match[1] : null
}

function sessionCookie(token, url, maxAge) {
  const secure = url.protocol === 'https:' ? '; Secure' : ''
  return `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`
}

function sameOrigin(request, url) {
  return request.headers.get('origin') === url.origin
}

async function currentAccount(request, env) {
  const token = cookieValue(request)
  if (!token || token.length > 256) return null
  const digest = await sha256(token)
  return env.DB.prepare(`SELECT accounts.id, accounts.display_name, accounts.role
    FROM sessions JOIN accounts ON accounts.id = sessions.account_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ? AND accounts.enabled = 1`)
    .bind(digest, Math.floor(Date.now() / 1000)).first()
}

async function login(request, env, url) {
  if (!sameOrigin(request, url)) return json({ error: 'Invalid request origin.' }, 403)
  const contentType = request.headers.get('content-type') || ''
  if (!contentType.startsWith('application/json')) return json({ error: 'Expected JSON.' }, 415)
  if (Number(request.headers.get('content-length') || 0) > 4096) return json({ error: 'Request too large.' }, 413)
  let body
  try { body = await request.json() } catch { return json({ error: 'Invalid JSON.' }, 400) }
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!/^[a-z0-9._-]{1,64}$/.test(username) || password.length > 1024) {
    return json({ error: 'Invalid username or password.' }, 401)
  }
  const now = Math.floor(Date.now() / 1000)
  const attempts = await env.DB.prepare('SELECT failures, blocked_until FROM login_attempts WHERE username = ?')
    .bind(username).first()
  if (attempts?.blocked_until > now) return json({ error: 'Try again later.' }, 429)
  const account = await env.DB.prepare('SELECT * FROM accounts WHERE username = ? AND enabled = 1')
    .bind(username).first()
  const suppliedHash = await passwordHash(password, account?.password_salt || '00'.repeat(16))
  if (!account || !constantTimeEqual(suppliedHash, account.password_hash)) {
    const failures = (attempts?.failures || 0) + 1
    await env.DB.prepare(`INSERT INTO login_attempts(username, failures, blocked_until) VALUES (?, ?, ?)
      ON CONFLICT(username) DO UPDATE SET failures = excluded.failures, blocked_until = excluded.blocked_until`)
      .bind(username, failures, failures >= 5 ? now + 15 * 60 : 0).run()
    return json({ error: 'Invalid username or password.' }, 401)
  }
  await env.DB.prepare('DELETE FROM login_attempts WHERE username = ?').bind(username).run()
  const token = hex(crypto.getRandomValues(new Uint8Array(32)))
  await env.DB.prepare('INSERT INTO sessions(token_hash, account_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256(token), account.id, now + SESSION_SECONDS).run()
  const response = json({ name: account.display_name, role: account.role })
  response.headers.set('set-cookie', sessionCookie(token, url, SESSION_SECONDS))
  return response
}

async function bootstrapAdmin(request, env, url) {
  if (!sameOrigin(request, url)) return json({ error: 'Invalid request origin.' }, 403)
  if (!(request.headers.get('content-type') || '').startsWith('application/json')) return json({ error: 'Expected JSON.' }, 415)
  let body
  try { body = await request.json() } catch { return json({ error: 'Invalid JSON.' }, 400) }
  const configuredSecret = env.FIRST_ADMIN_SETUP_SECRET
  const suppliedSecret = typeof body.setupSecret === 'string' ? body.setupSecret : ''
  if (typeof configuredSecret !== 'string' || configuredSecret.length < 32 ||
      !constantTimeEqual(suppliedSecret, configuredSecret)) return json({ error: 'Setup not authorized.' }, 403)

  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : ''
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!/^[a-z0-9._-]{1,64}$/.test(username) || !name || name.length > 100 || password.length < 12 || password.length > 1024) {
    return json({ error: 'Use a valid username, name, and password of at least 12 characters.' }, 400)
  }

  const salt = hex(crypto.getRandomValues(new Uint8Array(16)))
  const digest = await passwordHash(password, salt)
  // A single conditional SQL write prevents parallel requests from creating
  // multiple initial admins. The route is permanently closed once one exists.
  const result = await env.DB.prepare(`INSERT INTO accounts(username, display_name, role, password_salt, password_hash)
    SELECT ?, ?, 'admin', ?, ? WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE role = 'admin')`)
    .bind(username, name, salt, digest).run()
  if (!result.meta?.changes) return json({ error: 'First admin has already been created.' }, 409)
  return json({ created: true }, 201)
}

async function logout(request, env, url) {
  if (!sameOrigin(request, url)) return json({ error: 'Invalid request origin.' }, 403)
  const token = cookieValue(request)
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run()
  const response = json({ ok: true })
  response.headers.set('set-cookie', sessionCookie('', url, 0))
  return response
}

async function adminUsers(request, env, url, account) {
  if (!account) return json({ error: 'Not signed in.' }, 401)
  if (account.role !== 'admin') return json({ error: 'Administrator access required.' }, 403)
  if (request.method === 'GET' && url.pathname === '/api/admin/users') {
    const rows = await env.DB.prepare(`SELECT id, username, display_name, role, enabled, created_at
      FROM accounts ORDER BY username`).all()
    return json({ users: rows.results })
  }
  const updateMatch = url.pathname.match(/^\/api\/admin\/users\/(\d+)$/)
  if (request.method === 'PUT' && updateMatch) {
    if (!sameOrigin(request, url)) return json({ error: 'Invalid request origin.' }, 403)
    if (Number(request.headers.get('content-length') || 0) > 4096) return json({ error: 'Request too large.' }, 413)
    if (!(request.headers.get('content-type') || '').startsWith('application/json')) return json({ error: 'Expected JSON.' }, 415)
    let body
    try { body = await request.json() } catch { return json({ error: 'Invalid JSON.' }, 400) }
    const id = Number(updateMatch[1])
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : ''
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    if (!/^[a-z0-9._-]{1,64}$/.test(username) || !name || name.length > 100 ||
        (password !== '' && (password.length < 12 || password.length > 1024))) {
      return json({ error: 'Use a valid username, name, and optional password of at least 12 characters.' }, 400)
    }
    const existing = await env.DB.prepare('SELECT id FROM accounts WHERE id = ?').bind(id).first()
    if (!existing) return json({ error: 'Account not found.' }, 404)
    let salt = null
    let digest = null
    if (password) {
      salt = hex(crypto.getRandomValues(new Uint8Array(16)))
      digest = await passwordHash(password, salt)
    }
    try {
      await env.DB.prepare(`UPDATE accounts SET username = ?, display_name = ?,
        password_salt = COALESCE(?, password_salt), password_hash = COALESCE(?, password_hash)
        WHERE id = ?`).bind(username, name, salt, digest, id).run()
    } catch (error) {
      if (String(error).includes('UNIQUE constraint failed')) return json({ error: 'Username is already in use.' }, 409)
      throw error
    }
    // Any credential or name change forces sign-in again, including the admin
    // who edited their own account.
    await env.DB.prepare('DELETE FROM sessions WHERE account_id = ?').bind(id).run()
    return json({ updated: true, reauthenticate: id === account.id })
  }
  if (request.method !== 'POST' || !sameOrigin(request, url)) {
    return json({ error: 'Invalid request.' }, 403)
  }
  if (url.pathname === '/api/admin/users') {
    if (Number(request.headers.get('content-length') || 0) > 4096) return json({ error: 'Request too large.' }, 413)
    if (!(request.headers.get('content-type') || '').startsWith('application/json')) return json({ error: 'Expected JSON.' }, 415)
    let body
    try { body = await request.json() } catch { return json({ error: 'Invalid JSON.' }, 400) }
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : ''
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    if (!/^[a-z0-9._-]{1,64}$/.test(username) || !name || name.length > 100 ||
        password.length < 12 || password.length > 1024) {
      return json({ error: 'Use a valid username, name, and password of at least 12 characters.' }, 400)
    }
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)))
    const digest = await passwordHash(password, salt)
    try {
      await env.DB.prepare(`INSERT INTO accounts(username, display_name, role, password_salt, password_hash)
        VALUES (?, ?, 'user', ?, ?)`).bind(username, name, salt, digest).run()
    } catch (error) {
      if (String(error).includes('UNIQUE constraint failed')) return json({ error: 'Username is already in use.' }, 409)
      throw error
    }
    return json({ created: true }, 201)
  }
  const match = url.pathname.match(/^\/api\/admin\/users\/(\d+)\/(enable|disable)$/)
  if (!match) return json({ error: 'Unknown admin route.' }, 404)
  const id = Number(match[1])
  const existing = await env.DB.prepare('SELECT id, role FROM accounts WHERE id = ?').bind(id).first()
  if (!existing) return json({ error: 'Account not found.' }, 404)
  if (existing.role !== 'user') return json({ error: 'This action only manages user accounts.' }, 403)
  const enabled = match[2] === 'enable' ? 1 : 0
  await env.DB.prepare('UPDATE accounts SET enabled = ? WHERE id = ?').bind(enabled, id).run()
  if (!enabled) await env.DB.prepare('DELETE FROM sessions WHERE account_id = ?').bind(id).run()
  return json({ enabled: Boolean(enabled) })
}

async function privateFile(request, env, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 })
  let key
  try { key = decodeURIComponent(url.pathname.slice(1)) } catch { return new Response(null, { status: 400 }) }
  if (key.includes('..') || key.includes('\\') || key.startsWith('/')) return new Response(null, { status: 400 })
  const object = await env.PRIVATE_FILES.get(key, request.headers.has('range')
    ? { range: request.headers } : undefined)
  if (!object) return new Response(null, { status: 404 })
  const headers = new Headers({ 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' })
  object.writeHttpMetadata(headers)
  headers.set('etag', object.httpEtag)
  if (object.range) {
    headers.set('content-range', `bytes ${object.range.offset}-${object.range.offset + object.range.length - 1}/${object.size}`)
    headers.set('accept-ranges', 'bytes')
  }
  return new Response(request.method === 'HEAD' ? null : object.body, {
    status: object.range ? 206 : 200, headers,
  })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname === '/api/setup/first-admin' && request.method === 'POST') return bootstrapAdmin(request, env, url)
    if (url.pathname === '/api/login' && request.method === 'POST') return login(request, env, url)
    if (url.pathname === '/api/healthz') return json({ status: 'ok' })
    const account = await currentAccount(request, env)
    if (url.pathname === '/api/session') {
      return account ? json({ name: account.display_name, role: account.role }) : json({ error: 'Not signed in.' }, 401)
    }
    if (url.pathname === '/api/logout' && request.method === 'POST') return logout(request, env, url)
    if (url.pathname.startsWith('/api/admin/')) return adminUsers(request, env, url, account)
    if (FILE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
      if (!account) return json({ error: 'Not signed in.' }, 401)
      // Keep every R2-backed website data route admin-only during staging.
      // This includes maps, rasters, metrics, drivers, and pair outputs.
      if (account.role !== 'admin') return json({ error: 'Administrator access required.' }, 403)
      return privateFile(request, env, url)
    }
    if (url.pathname.startsWith('/api/')) return json({ error: 'Unknown API route.' }, 404)
    // JS/CSS/HTML contain no private data. The UI's session gate decides which page to show.
    return env.ASSETS.fetch(request)
  },
}
