import { useEffect, useRef } from 'react'
import { GROWTH_PER_MS, multiplierAt, timeToReach } from '@fairground/fairness'

const C = {
  bgTop: '#0a1124',
  bgBottom: '#060a14',
  gridFine: 'rgba(90, 120, 200, 0.07)',
  gridMajor: 'rgba(120, 150, 230, 0.16)',
  label: '#5f6d93',
  text: '#eaf0ff',
  muted: '#8592b5',
  surge: '#2ee6ff',
  surgeDeep: '#8b5cff',
  crash: '#ff4d6d',
  crashDeep: '#a3123a'
}

const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
const UI = '"Space Grotesk", system-ui, sans-serif'

const niceStep = (range, maxTicks, steps) => {
  for (const s of steps) if (range / s <= maxTicks) return s
  return steps[steps.length - 1]
}
const Y_STEPS = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 100000]
const X_STEPS = [1000, 2000, 5000, 10000, 15000, 30000, 60000, 120000, 300000, 600000]

const formatAxisMultiplier = (m, step) => `${step < 1 ? String(parseFloat(m.toFixed(2))) : Math.round(m)}×`

function drawFrame (ctx, w, h, round, offset, bettingWindowMs) {
  const now = Date.now() + offset
  const narrow = w < 480

  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, C.bgTop)
  bg.addColorStop(1, C.bgBottom)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  ctx.strokeStyle = C.gridFine
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = 0.5; x < w; x += 24) { ctx.moveTo(x, 0); ctx.lineTo(x, h) }
  for (let y = 0.5; y < h; y += 24) { ctx.moveTo(0, y); ctx.lineTo(w, y) }
  ctx.stroke()

  const pad = { l: narrow ? 40 : 54, r: narrow ? 12 : 20, t: 18, b: 30 }
  const plotW = Math.max(10, w - pad.l - pad.r)
  const plotH = Math.max(10, h - pad.t - pad.b)

  let phase = 'idle'
  let elapsed = 0
  let multiplier = 1
  if (round?.status === 'betting') phase = 'betting'
  else if (round?.status === 'running' && round.startedAt) {
    phase = 'running'
    elapsed = Math.max(0, now - Date.parse(round.startedAt))
    multiplier = multiplierAt(elapsed)
  } else if (round?.status === 'crashed') {
    phase = 'crashed'
    multiplier = Number(round.crashPoint) || 1
    elapsed = timeToReach(multiplier)
  }

  const xMax = Math.max(10000, elapsed * 1.18)
  const yMax = Math.max(2, 1 + (multiplier - 1) * 1.3)
  const px = (t) => pad.l + (t / xMax) * plotW
  const py = (m) => pad.t + plotH - ((m - 1) / (yMax - 1)) * plotH

  // Axes and labelled grid.
  ctx.font = `500 ${narrow ? 10 : 11}px ${MONO}`
  ctx.fillStyle = C.label
  ctx.strokeStyle = C.gridMajor
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'right'
  const yStep = niceStep(yMax - 1, narrow ? 4 : 5, Y_STEPS)
  ctx.beginPath()
  for (let m = 1; m <= yMax + 1e-9; m += yStep) {
    const y = Math.round(py(m)) + 0.5
    ctx.moveTo(pad.l, y)
    ctx.lineTo(w - pad.r, y)
    ctx.fillText(formatAxisMultiplier(m, yStep), pad.l - 8, y)
  }
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  const xStep = niceStep(xMax, narrow ? 4 : 6, X_STEPS)
  for (let t = 0; t <= xMax; t += xStep) {
    const x = px(t)
    if (x > w - pad.r - 8 && t !== 0) break
    ctx.fillText(`${Math.round(t / 1000)}s`, x, h - pad.b + 9)
  }

  const cx = pad.l + plotW / 2
  const cy = pad.t + plotH * 0.42
  const big = Math.round(Math.min(110, Math.max(40, w * 0.12)))

  if (phase === 'running' || phase === 'crashed') {
    const crashed = phase === 'crashed'
    const samples = Math.max(24, Math.min(160, Math.round(plotW / 4)))
    const points = []
    for (let i = 0; i <= samples; i++) {
      const t = (elapsed * i) / samples
      points.push([px(t), py(Math.min(Math.exp(GROWTH_PER_MS * t), Math.max(multiplier, 1) + 0.0099))])
    }
    const [tipX, tipY] = points[points.length - 1]

    const fill = ctx.createLinearGradient(0, tipY, 0, py(1))
    fill.addColorStop(0, crashed ? 'rgba(255, 77, 109, 0.28)' : 'rgba(46, 230, 255, 0.26)')
    fill.addColorStop(1, 'rgba(46, 230, 255, 0)')
    ctx.beginPath()
    ctx.moveTo(points[0][0], py(1))
    for (const [x, y] of points) ctx.lineTo(x, y)
    ctx.lineTo(tipX, py(1))
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()

    const stroke = ctx.createLinearGradient(pad.l, 0, Math.max(pad.l + 1, tipX), 0)
    stroke.addColorStop(0, crashed ? C.crashDeep : C.surgeDeep)
    stroke.addColorStop(1, crashed ? C.crash : C.surge)
    ctx.save()
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.shadowColor = crashed ? C.crash : C.surge
    ctx.shadowBlur = crashed ? 10 : 18
    ctx.strokeStyle = stroke
    ctx.lineWidth = narrow ? 3 : 4
    ctx.beginPath()
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.stroke()
    ctx.restore()

    if (!crashed) {
      // Flickering arcs at the head of the line: the "voltage" in the surge.
      ctx.save()
      ctx.strokeStyle = 'rgba(190, 248, 255, 0.85)'
      ctx.shadowColor = C.surge
      ctx.shadowBlur = 12
      ctx.lineWidth = 1.4
      const arcs = 3 + Math.floor(Math.random() * 3)
      for (let a = 0; a < arcs; a++) {
        const angle = Math.random() * Math.PI * 2
        const len = 10 + Math.random() * 18
        let x = tipX
        let y = tipY
        ctx.beginPath()
        ctx.moveTo(x, y)
        for (let s = 1; s <= 3; s++) {
          const r = (len * s) / 3
          x = tipX + Math.cos(angle) * r + (Math.random() - 0.5) * 7
          y = tipY + Math.sin(angle) * r + (Math.random() - 0.5) * 7
          ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
      ctx.restore()

      ctx.save()
      ctx.fillStyle = '#ffffff'
      ctx.shadowColor = C.surge
      ctx.shadowBlur = 24
      ctx.beginPath()
      ctx.arc(tipX, tipY, narrow ? 4.5 : 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    } else {
      ctx.save()
      ctx.strokeStyle = C.crash
      ctx.lineWidth = 3
      ctx.lineCap = 'round'
      const s = narrow ? 6 : 8
      ctx.beginPath()
      ctx.moveTo(tipX - s, tipY - s); ctx.lineTo(tipX + s, tipY + s)
      ctx.moveTo(tipX + s, tipY - s); ctx.lineTo(tipX - s, tipY + s)
      ctx.stroke()
      ctx.restore()
    }

    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (crashed) {
      ctx.fillStyle = C.crash
      ctx.font = `700 ${Math.round(big * 0.3)}px ${UI}`
      ctx.fillText('CRASHED', cx, cy - big * 0.62)
      ctx.shadowColor = 'rgba(255, 77, 109, 0.55)'
      ctx.shadowBlur = 24
      ctx.font = `700 ${big}px ${MONO}`
      ctx.fillText(`@ ${multiplier.toFixed(2)}×`, cx, cy)
    } else {
      ctx.fillStyle = C.text
      ctx.shadowColor = 'rgba(46, 230, 255, 0.6)'
      ctx.shadowBlur = 26
      ctx.font = `700 ${big}px ${MONO}`
      ctx.fillText(`${multiplier.toFixed(2)}×`, cx, cy)
      ctx.shadowBlur = 0
      ctx.fillStyle = C.surge
      ctx.font = `600 ${Math.max(11, Math.round(big * 0.16))}px ${UI}`
      ctx.fillText('SURGING', cx, cy + big * 0.62)
    }
    ctx.restore()
    return
  }

  // Idle baseline pulse for betting and waiting states.
  const pulse = 0.5 + 0.5 * Math.sin(now / 280)
  ctx.save()
  ctx.strokeStyle = `rgba(46, 230, 255, ${0.25 + pulse * 0.35})`
  ctx.shadowColor = C.surge
  ctx.shadowBlur = 8 + pulse * 10
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(pad.l, py(1))
  ctx.lineTo(w - pad.r, py(1))
  ctx.stroke()
  ctx.restore()

  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (phase === 'betting') {
    const remaining = Math.max(0, Date.parse(round.bettingEndsAt) - now)
    ctx.fillStyle = C.muted
    ctx.font = `600 ${Math.max(12, Math.round(big * 0.2))}px ${UI}`
    ctx.fillText(remaining > 0 ? 'NEXT SURGE IN' : 'CHARGING', cx, cy - big * 0.62)
    ctx.fillStyle = C.text
    ctx.shadowColor = 'rgba(139, 92, 255, 0.6)'
    ctx.shadowBlur = 22
    ctx.font = `700 ${big}px ${MONO}`
    ctx.fillText(remaining > 0 ? `${(remaining / 1000).toFixed(1)}s` : 'Starting…', cx, cy)
    ctx.shadowBlur = 0

    const windowMs = bettingWindowMs > 0 ? bettingWindowMs : 10000
    const frac = Math.max(0, Math.min(1, remaining / windowMs))
    const barW = Math.min(plotW * 0.7, 360)
    const barX = cx - barW / 2
    const barY = cy + big * 0.6
    ctx.fillStyle = 'rgba(120, 150, 230, 0.15)'
    ctx.fillRect(barX, barY, barW, 4)
    const g = ctx.createLinearGradient(barX, 0, barX + barW, 0)
    g.addColorStop(0, C.surgeDeep)
    g.addColorStop(1, C.surge)
    ctx.fillStyle = g
    ctx.fillRect(barX, barY, barW * frac, 4)
  } else {
    ctx.fillStyle = C.muted
    ctx.font = `600 ${Math.max(13, Math.round(big * 0.22))}px ${UI}`
    ctx.fillText('Waiting for the first round…', cx, cy)
  }
  ctx.restore()
}

export default function SurgeCanvas ({ round, offsetRef, bettingWindowMs }) {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const roundRef = useRef(round)
  const windowRef = useRef(bettingWindowMs)

  useEffect(() => { roundRef.current = round }, [round])
  useEffect(() => { windowRef.current = bettingWindowMs }, [bettingWindowMs])

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    let w = 1
    let h = 1
    let dpr = 1

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = Math.max(1, Math.floor(rect.width))
      h = Math.max(1, Math.floor(rect.height))
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)

    let raf = 0
    // Schedule first so one bad payload cannot stop the animation for good.
    const frame = () => {
      raf = requestAnimationFrame(frame)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawFrame(ctx, w, h, roundRef.current, offsetRef.current, windowRef.current)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [offsetRef])

  const label = !round
    ? 'Waiting for the first round'
    : round.status === 'crashed'
      ? `Crashed at ${Number(round.crashPoint).toFixed(2)}×`
      : round.status === 'running' ? 'Round running' : 'Betting open'

  return (
    <div className="surge-canvas" ref={wrapRef}>
      <canvas ref={canvasRef} role="img" aria-label={label} />
    </div>
  )
}
