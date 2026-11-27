// Module 8: Proof of Location certificates. A trip summary with a trust verdict per segment, signed with Ed25519.
// Anyone with the public key can check it was issued by inVisable and not changed afterwards.
import { generateKeyPairSync, sign, verify, createPublicKey } from 'node:crypto'

const { publicKey, privateKey } = generateKeyPairSync('ed25519') // shortcut: new key each server start; use a stored key in production
export const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' })

// canonical JSON: keys sorted, so the same content always gives the same bytes
export const canonical = v => Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}` : JSON.stringify(v)

export function makeCertificate(trip, now = new Date()) {
  const body = { issuer: 'inVisable', issuedAt: now.toISOString(), vehicle: String(trip.vehicle), trip: String(trip.trip),
    segments: trip.segments.map(s => ({ from: s.from, to: s.to, verdict: s.verdict, reasons: s.reasons ?? [] })) }
  return { ...body, signature: sign(null, Buffer.from(canonical(body)), privateKey).toString('base64') }
}

export function verifyCertificate(cert, pem = publicKeyPem) {
  try {
    const { signature, ...body } = cert
    return verify(null, Buffer.from(canonical(body)), createPublicKey(pem), Buffer.from(signature, 'base64'))
  } catch { return false }
}
