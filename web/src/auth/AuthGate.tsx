import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'

type Role = 'viewer' | 'analyst'
type Session = { name: string; role: Role }

export default function AuthGate() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(!import.meta.env.DEV)
  const [error, setError] = useState('')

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
        <p className="mt-3 text-sm text-secondary">Local demo only. This does not protect data or authenticate a real user.</p>
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={() => setSession({ name: 'Demo viewer', role: 'viewer' })}
            className="rounded-pill bg-navy px-4 py-2 text-sm font-semibold text-white">Enter as viewer</button>
          <button type="button" onClick={() => setSession({ name: 'Demo analyst', role: 'analyst' })}
            className="rounded-pill border border-navy px-4 py-2 text-sm font-semibold text-navy">Enter as analyst</button>
        </div>
      </> : <>
        <p className="mt-3 text-sm text-secondary">Sign in through your organisation to view approved results.</p>
        <a href="/api/login" className="mt-5 inline-block rounded-pill bg-navy px-4 py-2 text-sm font-semibold text-white">Continue to sign in</a>
      </>}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  </main>
}
