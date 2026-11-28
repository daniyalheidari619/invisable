// Camera assist: on-device object detection (COCO-SSD, TensorFlow.js) while an attack is suspected and the user allows it.
// Nothing leaves the phone except the names of equipment seen (e.g. "truck"). People are blacked out and never named.
// shortcut: generic COCO classes only; a jammer-specific model needs labelled photos of real equipment
export const EQUIPMENT = ['car', 'truck', 'bus', 'motorcycle', 'backpack', 'suitcase', 'handbag', 'cell phone', 'laptop']

// keep only equipment and remember when each was last seen; people are never reported
export function equipmentSeen(detections, memory, now, { minScore = 0.5, keepMs = 10000 } = {}) {
  for (const d of detections) if (d.score >= minScore && EQUIPMENT.includes(d.class)) memory.set(d.class, now)
  for (const [k, t] of memory) if (now - t > keepMs) memory.delete(k)
  return [...memory.keys()].slice(0, 5)
}

export async function startCamera(video, canvas, onInfo) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('this browser gives pages no camera (open the https address in Safari or Chrome itself, not inside another app)')
  // Camera first, straight from the tap, and shown at once: an iPhone may refuse a camera asked for seconds later, and does not
  // decode a video that is display:none. The detector loads while the live picture is already on screen.
  video.classList.remove('bg'); canvas.hidden = true
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: 640, height: 480 }, audio: false })
  video.srcObject = stream; await video.play()
  let model
  try {
    const [, cocoSsd] = await Promise.all([import('@tensorflow/tfjs'), import('@tensorflow-models/coco-ssd')])
    model = await cocoSsd.load({ base: 'lite_mobilenet_v2' }) // smallest model: ~20–30 frames/s on a recent phone
  } catch (e) { stream.getTracks().forEach(t => t.stop()); throw new Error(`detector did not load (${e.message})`) }
  video.classList.add('bg'); canvas.hidden = false // the video keeps playing, tiny and transparent; the canvas shows it with the boxes
  const ctx = canvas.getContext('2d'), memory = new Map()
  let running = true
  const loop = async () => {
    if (!running) return
    const t0 = performance.now(), dets = await model.detect(video), ms = Math.round(performance.now() - t0)
    canvas.width = video.videoWidth; canvas.height = video.videoHeight
    ctx.drawImage(video, 0, 0)
    ctx.lineWidth = 3; ctx.font = '600 16px system-ui'
    for (const d of dets) {
      const [x, y, w, h] = d.bbox
      if (d.class === 'person') { ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h); continue } // privacy: people are blacked out, never labelled
      if (!EQUIPMENT.includes(d.class) || d.score < 0.5) continue
      ctx.strokeStyle = ctx.fillStyle = '#ffc94a'; ctx.strokeRect(x, y, w, h); ctx.fillText(`${d.class} ${Math.round(d.score * 100)}%`, x + 4, y + 18)
    }
    onInfo({ seen: equipmentSeen(dets, memory, Date.now()), ms })
    requestAnimationFrame(loop)
  }
  loop()
  return () => { running = false; stream.getTracks().forEach(t => t.stop()) }
}
