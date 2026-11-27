// Turn check results into one verdict + a traffic light for the user (RRT: green / amber / red, red = a human decides).
// "spoofed" needs 2+ independent spoofing checks; one alone = "uncertain". Jamming of L1/E1 only, with clean L5/E5 = still usable.
const SPOOF = ['cn0_uniform', 'doppler_range', 'clock_jump', 'impossible_jump', 'motion_mismatch', 'time_offset', 'alt_mismatch', 'gps_galileo_split']
const JAM = ['cn0_collapse', 'fix_lost', 'position_frozen']

export const LIGHT = {
  trusted: { light: 'green', text: 'Position and time trusted' },
  uncertain: { light: 'amber', text: 'Degraded but usable: check with other sources' },
  jammed: { light: 'red', text: 'Stop relying on satellite position: a human decides' },
  spoofed: { light: 'red', text: 'Position or time is being faked: a human decides' },
}

export function verdict(results) {
  const fired = results.filter(r => r.fired).map(r => r.id)
  const spoof = fired.filter(id => SPOOF.includes(id)), jam = fired.filter(id => JAM.includes(id))
  const band = results.find(r => r.id === 'band_jam' && r.fired)
  let state = 'trusted', advice = null
  if (spoof.length >= 2) state = 'spoofed'
  else if (band) { state = 'uncertain'; advice = `Switch to ${band.clean.join('/')}` } // L1 jammed but clean bands remain
  else if (jam.length) state = 'jammed'
  else if (spoof.length === 1) state = 'uncertain'
  if (fired.includes('gps_galileo_split')) advice = 'Use Galileo only' // GPS is lying, Galileo is not
  return { state, fired, results, advice, ...LIGHT[state] }
}
