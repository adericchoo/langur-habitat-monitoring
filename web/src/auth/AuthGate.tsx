import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'

type Role = 'viewer' | 'analyst'
type Session = { name: string; role: Role }

export default function AuthGate() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(!import.meta.env.DEV)
  const [error, setError] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')

  function demoLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const accounts: Record<string, { password: string; name: string; role: Role }> = {
      viewer: { password: 'view-demo', name: 'Demo viewer', role: 'viewer' },
      analyst: { password: 'analyze-demo', name: 'Demo analyst', role: 'analyst' },
    }
    const account = accounts[username.trim().toLowerCase()]
    if (!import.meta.env.DEV || !account || account.password !== password) {
      setError('Username or password is incorrect.')
      return
    }
    setError('')
    setSession({ name: account.name, role: account.role })
  }

  useEffect(() => {
    if (import.meta.env.DEV) return
    fetch('/api/session', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null
        const value: unknown = await response.json()
        if (typeof value !== 'object' || value === null) return null
        const candidate = value as Record<string, unknown>
        return typeof candidate.name === 'string' &&
          (candidate.role === 'viewer' || candidate.role === 'analyst')
          ? { name: candidate.name, role: candidate.role } as Session : null
      })
      .then(setSession)
      .catch(() => setError('Could not check your session. Please try again.'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="grid min-h-screen place-items-center">Checking access…</div>
  if (session) return <Outlet context={session} />

  return <main className="grid min-h-screen place-items-center bg-bg-offwhite p-6">
    <div className="w-full max-w-md rounded-card border border-brd bg-card p-8 shadow-lg">
      <p className="text-xs font-bold uppercase tracking-widest text-teal">Habitat monitoring</p>
      <h1 className="mt-2 text-2xl font-bold text-navy">Sign in</h1>
      {import.meta.env.DEV ? <>
        <p className="mt-3 text-sm text-secondary">Local demo sign-in. This does not protect data or authenticate a real user.</p>
        <form onSubmit={demoLogin} className="mt-5 space-y-3">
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
        <p className="mt-4 text-xs text-secondary">Demo accounts: viewer / view-demo · analyst / analyze-demo</p>
      </> : <>
        <p className="mt-3 text-sm text-secondary">Sign in through your organisation to view approved results.</p>
        <a href="/api/login" className="mt-5 inline-block rounded-pill bg-navy px-4 py-2 text-sm font-semibold text-white">Continue to sign in</a>
      </>}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  </main>
}
