#!/usr/bin/env node
/* OrbitWitness command line.
   node cli.js replay                                   run the ladder on the reconstructed encounter
   node cli.js replay --chaser a.tle --target b.tle     run it on real element-set history (one object per file; --publish-delay-h 3.5)
   node cli.js screen --target b.tle --catalogue c.tle  list objects sharing the target's orbit plane
   node cli.js recover --lost A2 --lat 55.7 --lon 21.1  coverage loss and recovery plan for the example fleet
   node cli.js fetch --catnr 59103 --out b.tle          download the current element set from CelesTrak
   node cli.js sentinel --lat 55.7 --lon 21.1 --days 14 real Sentinel-1 acquisitions over a point (Copernicus catalogue)
   node cli.js verify record.json                       check an evidence record */
const fs = require('fs');
const L = require('./engine/ladder.js'), S = require('./data/scenario_cosmos2612.js'), R = require('./engine/recover.js');
const E = require('./engine/evidence.js'), P = require('./engine/playbook.js');
const args = process.argv.slice(2), cmd = args[0];
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const iso = t => new Date(t).toISOString().slice(0, 16).replace('T', ' ');

async function main() {
  if (cmd === 'replay') {
    let obs, label, end;
    if (opt('chaser') && opt('target')) {
      const T = require('./engine/tle.js');
      const c = T.parse(fs.readFileSync(opt('chaser'), 'utf8')), g = T.parse(fs.readFileSync(opt('target'), 'utf8'));
      // Two-line element sets carry no publication stamp. Alerts are timed to when an operator could have had the data:
      // epoch + the measured median publication delay (3.5 h in 2026, docs/REAL_DATA_FINDINGS.md). --publish-delay-h 0 gives epoch time.
      const delayH = +opt('publish-delay-h', 3.5);
      obs = T.observations(c, g); obs.forEach(o => { o.t += delayH * 3600e3; });
      label = `element sets: ${c.length} for the other object, ${g.length} for yours\nclock: epoch + ${delayH} h estimated publication delay (exact stamps need Space-Track's CREATION_DATE)`; end = obs.length ? obs[obs.length - 1].t : 0;
    } else { obs = S.observations(+opt('cadence', 6)); label = S.provenance; end = S.window[1]; }
    if (!obs.length) throw new Error('No usable observations. Each file must hold element sets for one object, overlapping in time.');
    const r = L.run(obs, {}, { start: obs[0].t, end, stepMin: 60 });
    console.log(label + '\n');
    r.transitions.forEach(t => console.log(iso(t.t), ' ', L.LEVELS[t.from].padEnd(10), '->', L.LEVELS[t.to].padEnd(10), ' ', t.reason));
    if (!opt('chaser')) { console.log('\nWarning before closest approach (public element sets, ' + iso(S.closestApproach[0].t) + ' UTC):');
      const lt = L.leadTimes(r, S.closestApproach[0].t); Object.keys(lt).forEach(k => lt[k] && console.log('  ' + k.padEnd(11), (lt[k].leadH / 24).toFixed(1) + ' days')); }
    const chain = E.fromLadder(r, { source: label, timeSource: 'system clock' });
    if (opt('record')) { fs.writeFileSync(opt('record'), JSON.stringify(chain, null, 1)); console.log('\nEvidence record written to ' + opt('record') + ', head ' + chain[chain.length - 1].hash.slice(0, 16)); }
  } else if (cmd === 'screen') {
    const T = require('./engine/tle.js');
    const g = T.parse(fs.readFileSync(opt('target'), 'utf8')), cat = T.parse(fs.readFileSync(opt('catalogue'), 'utf8'));
    const latest = {}; cat.forEach(e => { latest[e.norad] = e; });
    const tgt = g[g.length - 1], hits = T.coplanarScreen(tgt, Object.values(latest), tgt.t, +opt('plane', 0.16));
    console.log(`${hits.length} of ${Object.keys(latest).length} objects share the plane of ${tgt.norad} within ${opt('plane', 0.16)} deg`);
    hits.forEach(h => console.log(h.norad.padEnd(7), 'plane', h.plane_deg.toFixed(3), 'deg  altitude offset', h.da_km.toFixed(1), 'km  range', Math.round(h.range_km), 'km'));
  } else if (cmd === 'recover') {
    const p = R.plan({ fleet: R.exampleFleet(+opt('reach', 350)), spares: R.exampleSpares(), bridge: R.sentinel1(), target: { lat: +opt('lat', 55.7), lon: +opt('lon', 21.1) }, lostId: opt('lost', 'A2'), days: +opt('days', 14), phasingDaKm: +opt('offset', 20) });
    const row = (n, k) => console.log(n.padEnd(34), String(p[k].passes).padStart(4), 'passes   longest gap', p[k].maxGapH.toFixed(1).padStart(5), 'h   mean gap', p[k].meanGapH.toFixed(1), 'h');
    console.log(`Target ${p.target.lat}, ${p.target.lon} over ${p.days} days. Lost: ${p.lostId}\n`);
    row('Full fleet', 'baseline'); row('After the loss', 'degraded'); row('Loss + Sentinel-1 bridge', 'bridged'); row('Loss + survivors re-phased', 'rephased'); row('Re-phased + Sentinel-1 bridge', 'rephasedBridged');
    console.log(`\nRe-phasing: ${p.moves.map(m => m.id + ' ' + m.shiftDeg.toFixed(0) + ' deg').join(', ')} in ${p.rephaseDays.toFixed(1)} days at ${p.rephaseDvMsPerSat.toFixed(1)} m/s each`);
    console.log(p.spare ? `Spare ${p.spare.id}: reaches the empty slot in ${p.spare.days.toFixed(1)} days for ${p.spare.dvMs.toFixed(1)} m/s and restores the full-fleet figures` : 'No on-orbit spare in this plane.');
    console.log('Plan hash ' + p.planHash);
  } else if (cmd === 'fetch') {
    const url = 'https://celestrak.org/NORAD/elements/gp.php?CATNR=' + encodeURIComponent(opt('catnr')) + '&FORMAT=TLE';
    const res = await fetch(url); if (!res.ok) throw new Error('CelesTrak answered ' + res.status);
    const txt = await res.text(); if (!/^1 /m.test(txt)) throw new Error('No element set returned for ' + opt('catnr'));
    if (opt('out')) { fs.appendFileSync(opt('out'), txt.trim() + '\n'); console.log('Appended to ' + opt('out')); } else console.log(txt.trim());
  } else if (cmd === 'sentinel') {
    // Copernicus Data Space catalogue (OData). Search needs no account. Not exercised in the build environment: it had no route to this host.
    const days = +opt('days', 14), since = new Date(Date.now() - days * 86400e3).toISOString();
    const filter = `Collection/Name eq '${opt('collection', 'SENTINEL-1')}' and OData.CSC.Intersects(area=geography'SRID=4326;POINT(${+opt('lon', 21.1)} ${+opt('lat', 55.7)})') and ContentDate/Start gt ${since}`;
    const url = 'https://catalogue.dataspace.copernicus.eu/odata/v1/Products?$filter=' + encodeURIComponent(filter) + '&$orderby=' + encodeURIComponent('ContentDate/Start asc') + '&$top=200';
    const res = await fetch(url); if (!res.ok) throw new Error('Copernicus catalogue answered ' + res.status + '. Check the query at dataspace.copernicus.eu.');
    const items = ((await res.json()).value || []).map(v => ({ name: v.Name, t: Date.parse(v.ContentDate.Start) })).filter(v => isFinite(v.t));
    const passes = []; items.forEach(v => { if (!passes.length || v.t - passes[passes.length - 1].t > 600e3) passes.push(v); });   // products of one pass share a start time within minutes
    console.log(`${items.length} products, ${passes.length} distinct passes over ${opt('lat', 55.7)}, ${opt('lon', 21.1)} in the last ${days} days`);
    passes.forEach(v => console.log(iso(v.t), ' ', v.name.slice(0, 32)));
    if (passes.length > 1) { let mx = 0; for (let i = 1; i < passes.length; i++) mx = Math.max(mx, passes[i].t - passes[i - 1].t); console.log('Longest gap between passes: ' + (mx / 3600e3).toFixed(1) + ' h'); }
    if (opt('out')) fs.writeFileSync(opt('out'), JSON.stringify(passes, null, 1));
  } else if (cmd === 'verify') {
    const v = E.verify(JSON.parse(fs.readFileSync(args[1], 'utf8')));
    console.log(v.ok ? `Intact: ${v.count} records, head ${v.head}` : 'BROKEN: ' + v.why); process.exitCode = v.ok ? 0 : 1;
  } else if (cmd === 'playbook') {
    P.STEPS.forEach(s => { console.log('\n' + s.name + ' — ' + s.trigger); s.actions.forEach(a => console.log('  [' + a.who + '] ' + a.what)); });
  } else console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 9).join('\n'));
}
main().catch(e => { console.error('Error: ' + e.message); process.exit(1); });
