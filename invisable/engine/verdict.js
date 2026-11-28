// Turn check results into one verdict + a traffic light (RRT: green / amber / red). Amber and red carry an automatic
// diagnosis: what exactly is wrong and what the device does about it by itself, so nobody has to interpret a colour.
// "spoofed" needs 2+ independent spoofing checks; one alone = "uncertain". Jamming of L1/E1 only, with clean L5/E5 = still usable.
const SPOOF = ['cn0_uniform', 'doppler_range', 'clock_jump', 'impossible_jump', 'motion_mismatch', 'time_offset', 'alt_mismatch', 'gps_galileo_split']
const JAM = ['cn0_collapse', 'fix_lost', 'position_frozen']

export const LIGHT = {
  trusted: { light: 'green', text: 'Position and time trusted' },
  uncertain: { light: 'amber', text: 'Degraded but usable: check with other sources' },
  jammed: { light: 'red', text: 'Satellite position not usable' },
  spoofed: { light: 'red', text: 'Position or time is being faked' },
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
  return { state, fired, results, advice, ...diagnose(state, fired), ...LIGHT[state] }
}

// Rule-based, runs on the device: the most specific explanation first. Returns { cause, action } (both null when trusted).
export function diagnose(state, fired) {
  const has = id => fired.includes(id)
  if (state === 'trusted') return { cause: null, action: null }
  if (has('gps_galileo_split')) return { cause: 'GPS is spoofed, Galileo is consistent', action: 'Use Galileo positions only' }
  if (has('band_jam')) return { cause: 'L1/E1 band is jammed, L5/E5 is clean', action: 'Use the clean band (L5/E5)' }
  if (state === 'spoofed') return { cause: has('time_offset') || has('clock_jump') ? 'Replayed or delayed signals: time and position are faked' : 'Faked position',
    action: 'Satellite fixes ignored; holding the last trusted position and network time' }
  if (state === 'jammed') return { cause: has('cn0_collapse') ? 'Jamming: all signals collapsed at once' : has('position_frozen') ? 'Position frozen while the device keeps reporting' : 'Satellite fix lost (jamming or blocked sky)',
    action: 'Bridging from the last trusted position; reports saved and sent when possible' }
  return { cause: `One spoofing sign so far (${fired.join(', ')})`, action: 'Still navigating; watching for a second sign' }
}
