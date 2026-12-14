import test from 'node:test'
import assert from 'node:assert/strict'
import { webcrypto } from 'node:crypto'
import worker from './worker.mjs'

globalThis.crypto ??= webcrypto
const origin = 'http://localhost:8787'

function environment(role = null) {
  const writes = []
  return {
    writes,
    DB: { prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() {
              if (sql.includes('FROM sessions JOIN accounts')) return role ? { id: 1, role, display_name: 'Test' } : null
              if (sql.includes('FROM accounts WHERE id')) return { id: 2, role: 'user' }
              return null
            },
            async run() { writes.push({ sql, args }) },
          }
        },
        async all() { return { results: [] } },
      }
    } },
  }
}

function request(path, method = 'GET', body) {
  return new Request(origin + path, {
    method,
    headers: { cookie: 'habitat_session=test-token', origin, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
}

test('anonymous cannot list users or read private files', async () => {
  const env = environment()
  assert.equal((await worker.fetch(request('/api/admin/users'), env)).status, 401)
  assert.equal((await worker.fetch(request('/data/example.json'), env)).status, 401)
})

test('regular user cannot create accounts', async () => {
  const env = environment('user')
  const response = await worker.fetch(request('/api/admin/users', 'POST', {
    username: 'someone', name: 'Someone', password: 'a-long-password', role: 'admin',
  }), env)
  assert.equal(response.status, 403)
  assert.equal(env.writes.length, 0)
})

test('admin creation forces user role regardless of browser input', async () => {
  const env = environment('admin')
  const response = await worker.fetch(request('/api/admin/users', 'POST', {
    username: 'someone', name: 'Someone', password: 'a-long-password', role: 'admin',
  }), env)
  assert.equal(response.status, 201)
  assert.match(env.writes[0].sql, /'user'/)
})

test('admin can disable a user and revoke sessions', async () => {
  const env = environment('admin')
  const response = await worker.fetch(request('/api/admin/users/2/disable', 'POST'), env)
  assert.equal(response.status, 200)
  assert.equal(env.writes.length, 2)
  assert.match(env.writes[1].sql, /DELETE FROM sessions/)
})
