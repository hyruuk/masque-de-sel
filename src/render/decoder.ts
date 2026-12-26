/** Raw pixels of a picture, four bytes each. */
export interface Pixels { width: number; height: number; data: Uint8Array | null; bits: ImageBitmap | null; /** The part asked for with `crop`, as an image URL. */ icon: string }
/** `alpha`: keep it, with colours multiplied by it, as the graphics card wants them. `late`: whatever else is loading goes first. `crop`: x, y, w, h of a part to make a small picture of. */
export interface Asked { alpha?: boolean; late?: boolean; crop?: number[] }
// Chrome hands over an ImageBitmap before it has decoded it, and decodes it on the main thread at its first use: 15 to 70 ms in mid-scroll.
// So a worker decodes, reads the pixels and gives us plain bytes, which cost nothing to cut into slices.
const CODE = `onmessage = async ({ data: { id, url, alpha, late, crop } }) => {
  try {
    const r = await fetch(url, { priority: late ? 'low' : 'high' }), kind = r.headers.get('content-type') || 'image'; if (!r.ok || !kind.startsWith('image')) throw 0
    const b = await createImageBitmap(await r.blob()), g = new OffscreenCanvas(b.width, b.height).getContext('2d', { willReadFrequently: true, alpha: !!alpha }); g.drawImage(b, 0, 0)
    const { data } = g.getImageData(0, 0, b.width, b.height); let icon = ''
    if (alpha) { const p = new Uint32Array(data.buffer); for (let i = 0, n = p.length; i < n; i++) { const v = p[i], a = v >>> 24; if (a === 255) continue; if (!a) { p[i] = 0; continue } p[i] = (a << 24 | ((v >> 16 & 255) * a + 127) / 255 << 16 | ((v >> 8 & 255) * a + 127) / 255 << 8 | ((v & 255) * a + 127) / 255) >>> 0 } }
    if (crop) { const [x, y, w, h] = crop, k = Math.min(1, 300 / Math.max(w, h)), c = new OffscreenCanvas(Math.ceil(w * k), Math.ceil(h * k)), q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(b, x, y, w, h, 0, 0, c.width, c.height); icon = new FileReaderSync().readAsDataURL(await c.convertToBlob({ type: 'image/webp', quality: 0.9 })) }
    postMessage({ id, width: b.width, height: b.height, data: data.buffer, icon }, [data.buffer]); b.close()
  } catch { postMessage({ id }) }
}`
let worker: Worker | null | undefined, n = 0; const waits = new Map<number, { url: string; crop?: number[]; done: (p: Pixels | null) => void }>()
function start(): Worker | null {
  if (worker !== undefined) return worker
  try {
    if (typeof OffscreenCanvas === 'undefined') throw 0; worker = new Worker(URL.createObjectURL(new Blob([CODE], { type: 'text/javascript' })))
    worker.onmessage = ({ data }) => { const w = waits.get(data.id); if (!w) return; waits.delete(data.id); w.done(data.data ? { width: data.width, height: data.height, data: new Uint8Array(data.data), bits: null, icon: data.icon } : null) }
    worker.onerror = e => { e.preventDefault(); worker = null; const l = [...waits.values()]; waits.clear(); for (const w of l) void plain(w.url, w.crop).then(w.done) } // a page that forbids workers
  } catch { worker = null }
  return worker
}
/** Without a worker: decoded by the page itself. */
async function plain(url: string, crop?: number[]): Promise<Pixels | null> { try { const r = await fetch(url); if (!r.ok || !(r.headers.get('content-type') ?? 'image').startsWith('image')) return null; const bits = await createImageBitmap(await r.blob()); let icon = ''; if (crop) { const [x, y, w, h] = crop, k = Math.min(1, 300 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); c.getContext('2d')!.drawImage(bits, x, y, w, h, 0, 0, c.width, c.height); icon = c.toDataURL('image/webp', 0.9) } return { width: bits.width, height: bits.height, data: null, bits, icon } } catch { return null } }
export function decode(path: string, o: Asked = {}): Promise<Pixels | null> {
  const url = new URL(path, document.baseURI).href, w = start(); if (!w) return plain(url, o.crop)
  return new Promise(done => { const id = ++n; waits.set(id, { url, crop: o.crop, done }); w.postMessage({ id, url, ...o }) })
}
