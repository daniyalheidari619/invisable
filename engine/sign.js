// Signed phone reports (ECDSA P-256 via WebCrypto: works in every current browser and in Node).
// Each phone makes a fresh key per session; its device id is derived from the key, so nobody can report under another phone's id.
import { canonical } from './canonical.js'

const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' }
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)))
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))

export async function deviceIdFor(pub) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pub.x + pub.y))
  return [...new Uint8Array(h).slice(0, 8)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export async function newDeviceKey() {
  const keys = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify'])
  const { kty, crv, x, y } = await crypto.subtle.exportKey('jwk', keys.publicKey)
  const pub = { kty, crv, x, y }
  return { privateKey: keys.privateKey, pub, device: await deviceIdFor(pub) }
}

export async function signReport(report, key) {
  const body = { ...report, device: key.device, pub: key.pub }
  return { ...body, sig: b64(await crypto.subtle.sign(SIG, key.privateKey, new TextEncoder().encode(canonical(body)))) }
}

export async function verifySignature(report) {
  try {
    const { sig, ...body } = report
    if (!sig || body.pub?.kty !== 'EC' || body.pub?.crv !== 'P-256') return false
    if (body.device !== await deviceIdFor(body.pub)) return false
    const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: body.pub.x, y: body.pub.y }, ALG, false, ['verify'])
    return await crypto.subtle.verify(SIG, key, unb64(sig), new TextEncoder().encode(canonical(body)))
  } catch { return false }
}
