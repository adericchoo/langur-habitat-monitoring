import { useEffect, useRef, useState } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { PrivateDataAccessProvider } from './PrivateDataAccess'

type Role = 'user' | 'admin'
type Session = { name: string; role: Role }

export default function AuthGate() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setMenuOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [menuOpen])

  async function signOut() {
    setMenuOpen(false)
    try {
      await fetch('/api/logout', { method: 'POST', credentials: 'include' })
    } finally {
      setSession(null)
      window.location.assign('/set-region')
    }
  }

  async function submitLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      if (!response.ok) throw new Error(response.status === 429 ? 'Too many attempts. Try again later.' : 'Username or password is incorrect.')
      const value: unknown = await response.json()
      const candidate = value as Partial<Session>
      if (typeof candidate.name !== 'string' || (candidate.role !== 'user' && candidate.role !== 'admin')) throw new Error('Invalid session response.')
      setPassword('')
      setSession({ name: candidate.name, role: candidate.role })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign in.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetch('/api/session', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null
        const value: unknown = await response.json()
        if (typeof value !== 'object' || value === null) return null
        const candidate = value as Record<string, unknown>
        return typeof candidate.name === 'string' &&
          (candidate.role === 'user' || candidate.role === 'admin')
          ? { name: candidate.name, role: candidate.role } as Session : null
      })
      .then(setSession)
      .catch(() => setError('Could not check your session. Please try again.'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="grid min-h-screen place-items-center">Checking access…</div>
  if (session) return <div className="relative flex h-full min-h-0 flex-col bg-card">
    <div className="absolute right-3 top-2 z-50" ref={menuRef}>
        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls="account-actions-menu"
          onClick={() => setMenuOpen((open) => !open)}
          className="rounded-pill border border-brd bg-card px-4 py-1 text-xs font-semibold text-navy shadow-sm"
        >
          Menu
        </button>
        {menuOpen && <nav id="account-actions-menu" aria-label="Account and region actions" className="absolute right-0 top-full mt-2 grid min-w-48 gap-1 rounded-card border border-brd bg-card p-2 text-sm text-navy shadow-lg">
          {session.role === 'admin' && <Link to="/manage-users" onClick={() => setMenuOpen(false)} className="rounded px-3 py-2 hover:bg-offwhite">Manage users</Link>}
          <Link to="/set-region" onClick={() => setMenuOpen(false)} className="rounded px-3 py-2 hover:bg-offwhite">Add / change region</Link>
          <div className="my-1 border-t border-brd" />
          <button type="button" onClick={signOut} className="rounded px-3 py-2 text-left hover:bg-offwhite">Sign out</button>
        </nav>}
    </div>
    <div className="min-h-0 flex-1">
      <PrivateDataAccessProvider allowed={import.meta.env.DEV || session.role === 'admin'}>
        <Outlet context={session} />
      </PrivateDataAccessProvider>
    </div>
  </div>

  return <main className="grid min-h-screen place-items-center bg-bg-offwhite p-6">
    <div className="w-full max-w-md rounded-card border border-brd bg-card p-8 shadow-lg">
      <p className="text-xs font-bold uppercase tracking-widest text-teal">Habitat monitoring</p>
      <h1 className="mt-2 text-2xl font-bold text-navy">Sign in</h1>
      <>
        <p className="mt-3 text-sm text-secondary">Sign in with an approved account.</p>
        <form onSubmit={submitLogin} className="mt-5 space-y-3">
          <label className="block text-sm font-medium text-navy">Username
            <input autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)}
              className="mt-1 block w-full rounded border border-brd px-3 py-2" />
          </label>
          <label className="block text-sm font-medium text-navy">Password
            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)}
              className="mt-1 block w-full rounded border border-brd px-3 py-2" />
          </label>
          <button type="submit" className="rounded-pill bg-navy px-4 py-2 text-sm font-semibold text-white">Sign in</button>
        </form>
      </>
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  </main>
}
