// Test 7: the server keeps only ≈1 km areas, never exact positions, and device IDs change per session.
import { startServer, request, phone, newDeviceKey, check, done } from './lib.mjs'

const srv = await startServer()
const exact = { lat: 54.898512, lon: 23.903647 } // a home address, say
const p = await phone()
await request(srv.port, 'POST', '/api/report', await p.report({ ...exact, state: 'trusted' }))
await new Promise(r => setTimeout(r, 1100))
await request(srv.port, 'POST', '/api/report', await p.report({ ...exact, vehicle: true, moving: true }))

// Everything the server hands out
const outputs = {
  '/api/cells': JSON.stringify((await request(srv.port, 'GET', '/api/cells')).body),
  '/api/stix': JSON.stringify((await request(srv.port, 'GET', '/api/stix')).body),
}
const leaks = Object.entries(outputs).filter(([, s]) => /54\.898[0-9]|23\.903[0-9]/.test(s)).map(([k]) => k)
check('no exact position in any server output', leaks.length === 0, leaks.join(', ') || 'only area edges and centres')

const snap = JSON.parse(outputs['/api/cells']).real
const c = snap.cells[0]
if (c) console.log(`area: ${c.south.toFixed(4)}–${c.north.toFixed(4)} N, ${c.west.toFixed(4)}–${c.east.toFixed(4)} E (≈${Math.round((c.north - c.south) * 111)} km × ${Math.round((c.east - c.west) * 64)} km)`)
check('a single phone is not shown on its own (MIN_DEVICES)', !c || c.devices > 1, c ? `area shown with ${c.devices} device` : 'area hidden')
const alarm = snap.alarms[0]
console.log(`public theft alarm shows device ${alarm?.device} and area ${alarm?.lastTrustedArea}`)

// Per-session IDs: phone.js calls newDeviceKey() each time Start is pressed and never saves the key
const ids = new Set(); for (let i = 0; i < 5; i++) ids.add((await newDeviceKey()).device)
check('every session gets a new device ID', ids.size === 5)
srv.stop(); process.exitCode = done()
