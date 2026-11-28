// Test 5: phones with valid keys that report false states (the known weakness).
// The scenario that matters for the product: a driver with a jammer in his cab wants the answer "regional, not you".
import { startServer, request, phone, realCells, check, done } from './lib.mjs'
const near = { lat: 54.9050, lon: 23.9150 } // ≈1 km from the truck

// a) one lying phone in an empty area
{
  // in Kaunas centre the Copernicus built-up rule makes one phone amber; in the countryside nothing does
  for (const [where, pos] of [['Kaunas centre', {}], ['countryside near Jonava', { lat: 55.12, lon: 24.40 }]]) {
    const s = await startServer(), liar = await phone()
    await request(s.port, 'POST', '/api/report', await liar.report(pos))
    const c = (await realCells(s.port))[0]
    console.log(`one lying phone, ${where}: area shown as ${c?.state} with ${c?.devices} device`)
    check(`one phone alone cannot turn an area red (${where})`, c?.state !== 'jammed')
    s.stop()
  }
}
// b) fake alibi: two accomplice phones from the same laptop say "jammed" near the truck
{
  const s = await startServer(), truck = await phone(), a1 = await phone(), a2 = await phone()
  await request(s.port, 'POST', '/api/report', await a1.report(near))
  await request(s.port, 'POST', '/api/report', await a2.report(near))
  const r = await request(s.port, 'POST', '/api/report', await truck.report({ vehicle: true, moving: true }))
  console.log(`truck with its own jammer + 2 accomplice phones → "${r.body.attribution?.text}"`)
  check('two phones from one network cannot make it "regional"', r.body.attribution?.verdict !== 'regional')
  s.stop()
}
// c) the LitPOS defence: station results are posted to /api/station with no login
{
  const s = await startServer(), truck = await phone()
  const st = await request(s.port, 'POST', '/api/station', { code: 'KAUN', state: 'jammed', periods: [], lat: 54.90, lon: 23.90 })
  const r = await request(s.port, 'POST', '/api/report', await truck.report({ vehicle: true, moving: true }))
  console.log(`invented station KAUN posted: ${st.status}; lone truck now gets "${r.body.attribution?.text}"`)
  check('nobody can invent a reference station', st.status !== 200)
  const real = await request(s.port, 'POST', '/api/station', { code: 'SAKI', state: 'jammed', periods: [] })
  check('nobody can overwrite a real station (Šakiai) without a login', real.status !== 200, `${real.status}`)
  s.stop()
}
process.exitCode = done()
