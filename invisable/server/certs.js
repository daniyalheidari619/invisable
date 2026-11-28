// Module 8: Proof of Location certificates. A trip summary with a trust verdict per segment, signed with Ed25519.
// Anyone with the public key can check it was issued by inVisable and not changed afterwards.
import { generateKeyPairSync, sign, verify, createPublicKey, createPrivateKey } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { canonical } from '../engine/canonical.js'

// With CERT_KEY_FILE (a path on a persistent disk) the signing key survives restarts, so old certificates stay valid.
// Without it a new key is made at each start (fine for local runs).
function loadKey() {
  const file = process.env.CERT_KEY_FILE
  if (file && existsSync(file)) { const privateKey = createPrivateKey(readFileSync(file)); return { privateKey, publicKey: createPublicKey(privateKey) } }
  const pair = generateKeyPairSync('ed25519')
  if (file) try { writeFileSync(file, pair.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 }) } catch (e) { console.warn('could not save signing key:', e.message) }
  return pair
}
const { publicKey, privateKey } = loadKey()
export const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' })

export function makeCertificate(trip, now = new Date()) {
  // trip is built by the server (from accepted signed reports, or the fixed demo); never pass a client body here
  const body = { issuer: 'inVisable', issuedAt: now.toISOString(), vehicle: String(trip.vehicle), trip: String(trip.trip),
    ...(trip.simulated ? { simulated: true } : {}),
    segments: trip.segments.map(s => ({ from: s.from, to: s.to, verdict: s.verdict, reasons: s.reasons ?? [] })) }
  return { ...body, signature: sign(null, Buffer.from(canonical(body)), privateKey).toString('base64') }
}

export function verifyCertificate(cert, pem = publicKeyPem) {
  try {
    const { signature, ...body } = cert
    return verify(null, Buffer.from(canonical(body)), createPublicKey(pem), Buffer.from(signature, 'base64'))
  } catch { return false }
}
