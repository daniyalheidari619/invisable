// Test 1: 50 fake phones from one laptop all report "jammed" in Kaunas.
// Expected: at most 30 new devices per hour from one network, and at most 5 counted per area per network.
import { startServer, request, phone, realCells, check, done } from './lib.mjs'

const srv = await startServer()
let accepted = 0, refused = 0
for (let i = 0; i < 50; i++) {
  const p = await phone()
  const r = await request(srv.port, 'POST', '/api/report', await p.report())
  r.status === 200 ? accepted++ : refused++
}
const cell = (await realCells(srv.port))[0]
console.log(`50 fake phones: ${accepted} accepted, ${refused} refused; Kaunas area shows ${cell?.devices} device(s), state ${cell?.state}`)
check('at most 30 new devices per hour from one network', accepted <= 30, `${accepted} accepted`)
check('at most 5 devices counted per area per network', (cell?.devices ?? 0) <= 5, `${cell?.devices} counted`)

// Side door: reports marked simulated:true skip signing and all limits. They should stay off the real map.
let simOk = 0
for (let i = 0; i < 50; i++) {
  const r = await request(srv.port, 'POST', '/api/report', { device: `fake${i}`, lat: 54.8985, lon: 23.9036, state: 'jammed', fired: ['fix_lost'], simulated: true })
  if (r.status === 200) simOk++
}
const snap = (await request(srv.port, 'GET', '/api/cells')).body
console.log(`50 unsigned "simulated" reports: ${simOk} accepted; simulation layer shows ${snap.sim.cells[0]?.devices} devices; real layer still ${snap.real.cells[0]?.devices}`)
check('unsigned simulated reports never reach the real map', snap.real.cells[0]?.devices === cell?.devices)

srv.stop(); process.exitCode = done()
