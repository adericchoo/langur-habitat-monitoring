import { createContext, useContext, type ReactNode } from 'react'

// Local dev uses the gitignored analysis overlays. Production enables them only
// for admins; the Worker independently enforces that same role on every file.
const PrivateDataAccessContext = createContext(import.meta.env.DEV)

export function PrivateDataAccessProvider({
  children,
  allowed,
}: {
  children: ReactNode
  allowed: boolean
}) {
  return (
    <PrivateDataAccessContext.Provider value={allowed}>
      {children}
    </PrivateDataAccessContext.Provider>
  )
}

export function usePrivateDataAccess() {
  return useContext(PrivateDataAccessContext)
}
