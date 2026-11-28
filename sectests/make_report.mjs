// Print one signed phone report as JSON, for sending by hand with curl.
// Every run is a NEW phone (new key, new device ID), like a fresh session on the phone page.
//   node make_report.mjs '{"lat":55.12,"lon":24.40,"state":"jammed"}' | curl -s -X POST localhost:8787/api/report -H 'content-type: application/json' -d @-
// Fields you leave out get the defaults below (a phone in Kaunas centre that lost its GPS fix).
import { signReport, newDeviceKey } from './lib.mjs'

const fields = JSON.parse(process.argv[2] ?? '{}')
const report = { lat: 54.8985, lon: 23.9036, state: 'jammed', fired: ['fix_lost'], vehicle: false, moving: false, seen: [], fake: null, t: Date.now(), seq: 1, ...fields }
console.log(JSON.stringify(await signReport(report, await newDeviceKey())))
