// Run every check over a whole recording, second by second.
import { cn0Collapse, cn0Uniform, dopplerRangeMismatch, clockJump, timeOffset, bandJam, gpsGalileoSplit, egnosLost } from './checks.js'
import { verdict } from './verdict.js'

export function analyse(epochs) {
  // Reference = recent seconds that were judged trusted, so a long attack never becomes the new normal.
  const trusted = []
  const timeline = epochs.map((e, k) => {
    const hist = [...trusted.slice(-40), e]
    const pair = epochs.slice(Math.max(0, k - 1), k + 1) // Doppler and clock checks compare consecutive seconds
    const v = verdict([cn0Collapse(hist), cn0Uniform(hist), dopplerRangeMismatch(pair), clockJump(pair), timeOffset(hist), bandJam(hist), gpsGalileoSplit(hist, pair), egnosLost(hist)])
    if (v.state === 'trusted') trusted.push(e)
    const cn0 = e.sats.map(s => s.cn0).sort((a, b) => a - b)
    return { t: e.t, state: v.state, fired: v.fired, advice: v.advice, cause: v.cause, action: v.action, medianCn0: cn0.length ? cn0[cn0.length >> 1] : 0, sats: e.sats.length }
  })
  const seconds = s => timeline.filter(x => x.state === s).length
  const firstAttack = timeline.find(x => x.state === 'jammed' || x.state === 'spoofed')
  return { timeline, summary: { total: timeline.length, trusted: seconds('trusted'), uncertain: seconds('uncertain'),
    jammed: seconds('jammed'), spoofed: seconds('spoofed'), firstAttackAt: firstAttack ? firstAttack.t : null } }
}
