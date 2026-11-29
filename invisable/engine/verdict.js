// Turn check results into one verdict + a traffic light (RRT: green / amber / red). Amber and red carry an automatic
// diagnosis: what exactly is wrong and what the device does about it by itself, so nobody has to interpret a colour.
// "spoofed" needs 2+ independent spoofing checks; one alone = "uncertain". Jamming of L1/E1 only, with clean L5/E5 = still usable.
// Wording: the device switches nothing by itself, so the texts say what was observed and what can still be used.
// Galileo is only recommended when its E1 signal is not jammed too: a cab jammer on 1575.42 MHz kills GPS L1 and Galileo E1 alike.
const galileoUsable = fired => fired.includes('gps_galileo_split') && !fired.includes('band_jam') && !fired.includes('cn0_collapse')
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
  else if (band) { state = 'uncertain'; advice = `L1/E1 jammed; ${band.clean.join('/')} still tracking` } // clean bands remain
  else if (jam.length) state = 'jammed'
  else if (spoof.length === 1) state = 'uncertain'
  if (galileoUsable(fired)) advice = 'Use Galileo only' // GPS is lying, Galileo is not, and E1 is not jammed
  return { state, fired, results, advice, ...diagnose(state, fired), ...LIGHT[state] }
}

// Rule-based, runs on the device: the most specific explanation first. Returns { cause, action } (both null when trusted).
export function diagnose(state, fired) {
  const has = id => fired.includes(id)
  if (state === 'trusted') return { cause: null, action: null }
  if (galileoUsable(fired)) return { cause: 'GPS flagged untrusted; Galileo consistent', action: 'Galileo positions can still be used; GPS ones cannot' }
  if (has('band_jam')) return { cause: 'L1/E1 jammed; L5/E5 still tracking', action: 'L5/E5 positions can still be used where the receiver supports them' }
  if (state === 'spoofed') return { cause: has('time_offset') || has('clock_jump') ? 'Replayed or delayed signals: time and position are faked' : 'Faked position',
    action: 'Satellite fixes ignored; holding the last trusted position and network time' }
  if (state === 'jammed') return { cause: has('cn0_collapse') ? 'Jamming: all signals collapsed at once' : has('position_frozen') ? 'Position frozen while the device keeps reporting' : 'Satellite fix lost (jamming or blocked sky)',
    action: 'Bridging from the last trusted position; reports saved and sent when possible' }
  return { cause: `One spoofing sign so far (${fired.join(', ')})`, action: 'Still navigating; watching for a second sign' }
}
