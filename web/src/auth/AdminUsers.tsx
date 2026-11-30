import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useOutletContext } from 'react-router-dom'

type Role = 'user' | 'admin'
type Session = { name: string; role: Role }
type User = { id: number; username: string; display_name: string; role: Role; enabled: number }

export default function AdminUsers() {
  const session = useOutletContext<Session>()
  const [users, setUsers] = useState<User[]>([])
  const [username, setUsername] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editUsername, setEditUsername] = useState('')
  const [editName, setEditName] = useState('')
  const [editPassword, setEditPassword] = useState('')

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/users', { credentials: 'include', cache: 'no-store' })
    if (!response.ok) throw new Error('Could not load accounts.')
    const data = await response.json() as { users: User[] }
    setUsers(data.users)
  }, [])

  useEffect(() => { load().catch((cause) => setError(String(cause))) }, [load])

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username, name, password }),
      })
      const value = await response.json() as { error?: string }
      if (!response.ok) throw new Error(value.error ?? 'Could not create account.')
      setUsername(''); setName(''); setPassword('')
      await load()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not create account.') }
    finally { setBusy(false) }
  }

  async function setEnabled(user: User) {
    setError('')
    setBusy(true)
    try {
      const action = user.enabled ? 'disable' : 'enable'
      const response = await fetch(`/api/admin/users/${user.id}/${action}`, { method: 'POST', credentials: 'include' })
      if (!response.ok) throw new Error('Could not update account.')
      await load()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update account.') }
    finally { setBusy(false) }
  }

  function beginEdit(user: User) {
    setEditingId(user.id)
    setEditUsername(user.username)
    setEditName(user.display_name)
    setEditPassword('')
    setError('')
  }

  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (editingId === null) return
    setError('')
    setBusy(true)
    try {
      const response = await fetch(`/api/admin/users/${editingId}`, {
        method: 'PUT', credentials: 'include', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: editUsername, name: editName, ...(editPassword ? { password: editPassword } : {}) }),
      })
      const value = await response.json() as { error?: string }
      if (!response.ok) throw new Error(value.error ?? 'Could not update account.')
      const updated = value as { reauthenticate?: boolean }
      setEditingId(null)
      setEditPassword('')
      if (updated.reauthenticate) {
        window.location.replace('/manage-users?reauth=1')
        window.location.reload()
        return
      }
      await load()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update account.') }
    finally { setBusy(false) }
  }

  if (session.role !== 'admin') return <Navigate to="/set-region" replace />

  return <main className="min-h-screen bg-bg-offwhite p-5 text-navy md:p-8">
    <section className="mx-auto max-w-4xl rounded-card border border-brd bg-card p-6 shadow-sm md:p-8">
      <header className="flex items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-teal">Administrator · {session.name}</p><h1 className="mt-1 text-2xl font-bold">Manage user accounts</h1></div><Link to="/set-region" className="rounded-pill border border-brd px-4 py-2 text-sm">Back to map</Link></header>
      <p className="mt-2 text-sm text-secondary">Admins manage account names and passwords. Regular users cannot access this page.</p>
      <form onSubmit={create} className="mt-5 grid gap-3">
        <label className="text-sm">Username<input className="mt-1 w-full rounded border p-2" value={username} onChange={(e) => setUsername(e.target.value)} required pattern="[a-zA-Z0-9._-]+" maxLength={64} autoComplete="off" /></label>
        <label className="text-sm">Display name<input className="mt-1 w-full rounded border p-2" value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} /></label>
        <label className="text-sm">Initial password<input className="mt-1 w-full rounded border p-2" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={12} autoComplete="new-password" /></label>
        <button type="submit" disabled={busy} className="rounded-pill bg-navy px-4 py-2 text-white disabled:opacity-50">Create user</button>
      </form>
      {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
      <ul className="mt-5 space-y-3">{users.map((user) => <li key={user.id} className="rounded border border-brd p-3 text-sm">
        {editingId === user.id ? <form onSubmit={saveEdit} className="grid gap-3">
          <strong>Edit account · {user.role}</strong>
          <label>Username<input className="mt-1 w-full rounded border p-2" value={editUsername} onChange={(e) => setEditUsername(e.target.value)} required pattern="[a-zA-Z0-9._-]+" maxLength={64} autoComplete="off" /></label>
          <label>Display name<input className="mt-1 w-full rounded border p-2" value={editName} onChange={(e) => setEditName(e.target.value)} required maxLength={100} /></label>
          <label>New password <span className="text-secondary">(leave blank to keep current)</span><input className="mt-1 w-full rounded border p-2" type="password" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} minLength={12} maxLength={1024} autoComplete="new-password" /></label>
          <div className="flex gap-2"><button type="submit" disabled={busy} className="rounded-pill bg-navy px-4 py-2 text-white disabled:opacity-50">Save changes</button><button type="button" disabled={busy} onClick={() => setEditingId(null)} className="rounded-pill border px-4 py-2">Cancel</button></div>
        </form> : <div className="flex flex-wrap items-center justify-between gap-3">
          <span><strong>{user.display_name}</strong> ({user.username}) · {user.role} · {user.enabled ? 'Active' : 'Disabled'}</span>
          <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => beginEdit(user)} className="rounded border px-3 py-1 disabled:opacity-50">Edit account</button>{user.role === 'user' && <button type="button" disabled={busy} onClick={() => setEnabled(user)} className="rounded border px-3 py-1 disabled:opacity-50">{user.enabled ? 'Disable' : 'Enable'}</button>}</div>
        </div>}
      </li>)}</ul>
    </section>
  </main>
}
