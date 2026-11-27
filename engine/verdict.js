// Turn check results into one verdict. Rule: "spoofed" needs 2+ independent spoofing checks; one alone = "uncertain".
const SPOOF = ['cn0_uniform', 'doppler_range', 'clock_jump', 'impossible_jump', 'motion_mismatch']
const JAM = ['cn0_collapse', 'fix_lost']

export function verdict(results) {
  const fired = results.filter(r => r.fired).map(r => r.id)
  const spoof = fired.filter(id => SPOOF.includes(id)), jam = fired.filter(id => JAM.includes(id))
  let state = 'trusted'
  if (spoof.length >= 2) state = 'spoofed'
  else if (jam.length) state = 'jammed'
  else if (spoof.length === 1) state = 'uncertain'
  return { state, fired, results }
}
