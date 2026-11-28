// Module 7: threat intelligence. Areas that turn red become incidents; incidents that share a fingerprint
// (same attack type and the same fake position) are grouped into a campaign and exported as STIX 2.1.
import { randomUUID } from 'node:crypto'
import { haversine } from '../engine/checks.js'

export class IncidentLog {
  constructor() { this.incidents = new Map() } // key -> incident
  update(cells, reports, now = Date.now()) {
    for (const c of cells) {
      if (c.state !== 'jammed' && c.state !== 'spoofed') continue
      const key = `${c.key}:${c.state}`, fakes = reports.filter(r => r.cell === c.key && r.fake).map(r => r.fake)
      const inc = this.incidents.get(key) ?? { id: randomUUID(), cell: c.key, state: c.state, firstSeen: now, checks: [], devices: 0,
        centre: { lat: (c.south + c.north) / 2, lon: (c.west + c.east) / 2 }, fake: null }
      inc.lastSeen = now; inc.devices = Math.max(inc.devices, c.affected)
      inc.checks = [...new Set([...inc.checks, ...c.checks])]
      if (fakes.length) inc.fake = fakes.at(-1)
      this.incidents.set(key, inc)
    }
  }
  campaigns({ fakeRadiusM = 2000 } = {}) {
    // spoofing incidents pushing receivers to the same fake point = one campaign; jamming grouped by time overlap
    const list = [...this.incidents.values()], groups = []
    for (const inc of list) {
      const g = groups.find(g => g.state === inc.state && (inc.fake && g.fake ? haversine(inc.fake, g.fake) < fakeRadiusM
        : !inc.fake && !g.fake && inc.firstSeen <= g.lastSeen + 600000 && inc.lastSeen >= g.firstSeen - 600000))
      if (g) { g.incidents.push(inc); g.firstSeen = Math.min(g.firstSeen, inc.firstSeen); g.lastSeen = Math.max(g.lastSeen, inc.lastSeen) }
      else groups.push({ state: inc.state, fake: inc.fake, firstSeen: inc.firstSeen, lastSeen: inc.lastSeen, incidents: [inc] })
    }
    return groups.filter(g => g.incidents.length >= 2).map((g, i) => ({ name: `Campaign ${String.fromCharCode(65 + i)}-${g.state === 'spoofed' ? 'SPOOF' : 'JAM'}`,
      type: g.state, fakePosition: g.fake, incidents: g.incidents.length, devices: g.incidents.reduce((s, x) => s + x.devices, 0),
      checks: [...new Set(g.incidents.flatMap(x => x.checks))], firstSeen: new Date(g.firstSeen).toISOString(), lastSeen: new Date(g.lastSeen).toISOString(),
      areas: g.incidents.map(x => x.centre) }))
  }
  stix(now = new Date()) {
    // STIX 2.1 bundle for CERTs: identity, attack patterns, one campaign per group, one sighting + location per incident
    const ts = now.toISOString(), id = t => `${t}--${randomUUID()}`
    const me = { type: 'identity', spec_version: '2.1', id: id('identity'), created: ts, modified: ts, name: 'inVisable', identity_class: 'system' }
    const ap = { spoofed: { name: 'GNSS spoofing', desc: 'Fake satellite navigation signals push receivers to a false position or time.' },
      jammed: { name: 'GNSS jamming', desc: 'Radio noise drowns satellite navigation signals so receivers lose their position.' } }
    const patterns = Object.fromEntries(Object.entries(ap).map(([k, v]) => [k, { type: 'attack-pattern', spec_version: '2.1', id: id('attack-pattern'),
      created: ts, modified: ts, name: v.name, description: v.desc, created_by_ref: me.id }]))
    const objects = [me, ...Object.values(patterns)]
    for (const c of this.campaigns()) {
      const camp = { type: 'campaign', spec_version: '2.1', id: id('campaign'), created: ts, modified: ts, name: c.name, created_by_ref: me.id,
        first_seen: c.firstSeen, last_seen: c.lastSeen, objective: c.fakePosition ? `Push receivers to ${c.fakePosition.lat.toFixed(3)}, ${c.fakePosition.lon.toFixed(3)}` : 'Deny GNSS service',
        description: `${c.incidents} incidents, ${c.devices} affected devices. Checks: ${c.checks.join(', ')}.` }
      const uses = { type: 'relationship', spec_version: '2.1', id: id('relationship'), created: ts, modified: ts, relationship_type: 'uses', source_ref: camp.id, target_ref: patterns[c.type].id }
      objects.push(camp, uses)
      for (const a of c.areas) {
        const loc = { type: 'location', spec_version: '2.1', id: id('location'), created: ts, modified: ts, latitude: +a.lat.toFixed(3), longitude: +a.lon.toFixed(3), precision: 1000 }
        objects.push(loc, { type: 'sighting', spec_version: '2.1', id: id('sighting'), created: ts, modified: ts, sighting_of_ref: camp.id,
          where_sighted_refs: [me.id], first_seen: c.firstSeen, last_seen: c.lastSeen, created_by_ref: me.id, description: `Affected area around ${loc.latitude}, ${loc.longitude} (±1 km)` })
      }
    }
    return { type: 'bundle', id: id('bundle'), objects }
  }
}
