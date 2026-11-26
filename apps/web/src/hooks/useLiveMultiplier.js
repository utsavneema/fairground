import { useEffect, useState } from 'react'
import { multiplierAt } from '@fairground/fairness'

// Re-renders the caller once per animation frame while the round is running. setState bails out
// when the 2-decimal value has not changed, so slow early growth costs almost nothing.
export function useLiveMultiplier (round, offsetRef) {
  const [multiplier, setMultiplier] = useState(1)
  const status = round?.status
  const startedAt = round?.startedAt
  const crashPoint = round?.crashPoint

  useEffect(() => {
    if (status !== 'running' || !startedAt) {
      setMultiplier(status === 'crashed' && crashPoint ? crashPoint : 1)
      return
    }
    const start = Date.parse(startedAt)
    let raf = 0
    const tick = () => {
      setMultiplier(multiplierAt(Date.now() + offsetRef.current - start))
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [status, startedAt, crashPoint, offsetRef])

  return multiplier
}

// Ticks a few times a second; enough for a seconds countdown without a per-frame render.
export function useNow (offsetRef, active, intervalMs = 100) {
  const [now, setNow] = useState(() => Date.now() + (offsetRef?.current || 0))
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => setNow(Date.now() + (offsetRef?.current || 0)), intervalMs)
    return () => clearInterval(id)
  }, [active, intervalMs, offsetRef])
  return now
}
