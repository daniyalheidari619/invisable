// Module 8: Proof of Location certificates. A trip summary with a trust verdict per segment, signed with Ed25519.
// Anyone with the public key can check it was issued by inVisable and not changed afterwards.
import { generateKeyPairSync, sign, verify, createPublicKey, createPrivateKey, createHash } from 'node:crypto'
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
// Which key signed a certificate: the first 16 hex characters of sha256(public key PEM), also shown in the README
export const keyIdOf = pem => createHash('sha256').update(pem).digest('hex').slice(0, 16)
export const keyId = keyIdOf(publicKeyPem)

// What a certificate may contain. The server builds every certificate itself; these limits are a safety net.
export const MAX_SEGMENTS = 50
export const VERDICTS = ['verified', 'broken', 'inconclusive']
const MAX_TEXT = 120
// What the signature does and does not cover, stated inside the signed body itself
export const BASIS = 'device-reported verdicts, not independently re-measured'
const text = v => { const s = String(v ?? ''); return s.length > MAX_TEXT ? s.slice(0, MAX_TEXT - 1) + '…' : s }
// An Ed25519 signature is 64 bytes: exactly 86 base64 characters and "==". Node's base64 decoder skips junk
// characters and missing padding, so without this some edited signatures still verified.
const SIGNATURE = /^[A-Za-z0-9+/]{86}==$/

export function makeCertificate(trip, now = new Date()) {
  // trip is built by the server (from accepted signed reports, or the fixed demo); never pass a client body here
  if (!Array.isArray(trip?.segments) || !trip.segments.length || trip.segments.length > MAX_SEGMENTS) throw new Error(`a certificate needs 1 to ${MAX_SEGMENTS} segments`)
  for (const s of trip.segments) if (!s || typeof s !== 'object' || !VERDICTS.includes(s.verdict)) throw new Error(`segment verdict must be one of ${VERDICTS.join(', ')}`)
  const vehicle = text(trip.vehicle)
  const body = { issuer: 'inVisable', issuedAt: now.toISOString(), keyId, basis: BASIS,
    simulated: trip.simulated === true || vehicle.startsWith('SIMULATED'), vehicle, trip: text(trip.trip),
    segments: trip.segments.map(s => ({ from: text(s.from), to: text(s.to), verdict: s.verdict, reasons: (s.reasons ?? []).slice(0, 10).map(text) })) }
  return { ...body, signature: sign(null, Buffer.from(canonical(body)), privateKey).toString('base64') }
}

export function verifyCertificate(cert, pem = publicKeyPem) {
  try {
    if (!cert || typeof cert !== 'object' || Array.isArray(cert)) return false
    const { signature, ...body } = cert
    if (typeof signature !== 'string' || !SIGNATURE.test(signature)) return false
    return verify(null, Buffer.from(canonical(body)), createPublicKey(pem), Buffer.from(signature, 'base64'))
  } catch { return false }
}
