// Test 4: send a report under another phone's ID. Expected: rejected.
import { startServer, request, phone, check, done, signReport } from './lib.mjs'

const srv = await startServer()
const victim = await phone(), attacker = await phone()
await request(srv.port, 'POST', '/api/report', await victim.report({ state: 'trusted' }))

// a) attacker's key, victim's ID
const a = await signReport({ lat: 54.9, lon: 23.9, state: 'jammed', fired: [], t: Date.now(), seq: 50 }, { ...attacker.key, device: victim.device })
const ra = await request(srv.port, 'POST', '/api/report', a)
check("victim's ID with attacker's key rejected", ra.status !== 200, `${ra.status} ${ra.body.error ?? ''}`)
// b) victim's ID and public key, signed with attacker's private key
const b = await signReport({ lat: 54.9, lon: 23.9, state: 'jammed', fired: [], t: Date.now(), seq: 51 }, { ...attacker.key, device: victim.device, pub: victim.key.pub })
const rb = await request(srv.port, 'POST', '/api/report', b)
check("victim's ID and public key with attacker's signature rejected", rb.status !== 200, `${rb.status} ${rb.body.error ?? ''}`)
srv.stop()

// c) Side door: unsigned "simulated" reports may use ANY device ID, including a real one, and they share
//    the theft-alarm state with real reports. Scenario: a driver who wants no theft alarm knows his own phone's ID.
{
  const s = await startServer()
  const driver = await phone()
  // the driver first sends one unsigned simulated alarm under his own real ID
  await request(s.port, 'POST', '/api/report', { device: driver.device, lat: 54.9, lon: 23.9, state: 'jammed', fired: ['fix_lost'], vehicle: true, moving: true, simulated: true })
  // then switches on his jammer while driving: his phone sends a real, correctly signed theft-alarm report
  await request(s.port, 'POST', '/api/report', await driver.report({ state: 'trusted', vehicle: true }))
  await new Promise(r => setTimeout(r, 1100))
  const real = await request(s.port, 'POST', '/api/report', await driver.report({ state: 'jammed', vehicle: true, moving: true }))
  const alarms = (await request(s.port, 'GET', '/api/cells')).body.real.alarms
  console.log(`real signed theft report: ${real.status}; real-layer alarms: ${alarms.length}`)
  check('a real theft alarm is raised even after a simulated report used the same ID', alarms.length === 1)

  // d) The same side door moves another device's "last trusted area" (where the alarm says the vehicle was last seen)
  const s2 = await startServer(), truck = await phone()
  await request(s2.port, 'POST', '/api/report', await truck.report({ state: 'trusted', vehicle: true })) // truly in Kaunas
  await request(s2.port, 'POST', '/api/report', { device: truck.device, lat: 54.6872, lon: 25.2797, state: 'trusted', fired: [], simulated: true }) // claim Vilnius
  await new Promise(r => setTimeout(r, 1100))
  await request(s2.port, 'POST', '/api/report', await truck.report({ state: 'jammed', vehicle: true, moving: true }))
  const al = (await request(s2.port, 'GET', '/api/cells')).body.real.alarms[0]
  console.log(`real alarm says last trusted area: ${al?.lastTrustedArea}`)
  const [aLat, aLon] = (al?.lastTrustedArea ?? '').split(',').map(parseFloat)
  check('real alarm keeps the real last trusted area (Kaunas, ≈54.9, 23.9)', Math.abs(aLat - 54.9) < 0.02 && Math.abs(aLon - 23.9) < 0.03)
  s.stop(); s2.stop()
}
process.exitCode = done()
