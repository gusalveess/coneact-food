import { useEffect, useState } from 'react'

declare global {
  interface Window {
    apiLoading?: {
      subscribe: (cb: (n: number) => void) => void
      unsubscribe: (cb: (n: number) => void) => void
    }
  }
}

export function useGlobalLoading() {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!window.apiLoading) return
    const cb = (pending: number) => setN(pending)
    window.apiLoading.subscribe(cb)
    return () => window.apiLoading?.unsubscribe(cb)
  }, [])
  return n > 0
}
