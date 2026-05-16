import { useGlobalLoading } from '../hooks/useGlobalLoading'

export function GlobalLoadingBar() {
  const loading = useGlobalLoading()
  if (!loading) return null
  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      height: 3,
      zIndex: 9999,
      pointerEvents: 'none',
      background: 'linear-gradient(90deg, transparent, var(--primary), transparent)',
      backgroundSize: '200% 100%',
      animation: 'globalLoadingSlide 1.2s linear infinite',
    }}>
      <style>{`
        @keyframes globalLoadingSlide {
          0%   { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
      `}</style>
    </div>
  )
}
