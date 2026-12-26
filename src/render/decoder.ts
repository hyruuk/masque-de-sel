/** Raw pixels of a picture, four bytes each. */
export interface Pixels { width: number; height: number; data: Uint8Array | null; bits: ImageBitmap | null }
// Chrome hands over an ImageBitmap before it has decoded it, and decodes it on the main thread at its first use: 15 to 70 ms in mid-scroll.
// So a worker decodes, reads the pixels and gives us plain bytes, which cost nothing to cut into slices.
const CODE = `onmessage = async ({ data: { id, url } }) => {
  try {
    const r = await fetch(url), kind = r.headers.get('content-type') || 'image'; if (!r.ok || !kind.startsWith('image')) throw 0
    const b = await createImageBitmap(await r.blob()), g = new OffscreenCanvas(b.width, b.height).getContext('2d', { willReadFrequently: true, alpha: false }); g.drawImage(b, 0, 0)
    const { data } = g.getImageData(0, 0, b.width, b.height); postMessage({ id, width: b.width, height: b.height, data: data.buffer }, [data.buffer]); b.close()
  } catch { postMessage({ id }) }
}`
let worker: Worker | null | undefined, n = 0; const waits = new Map<number, { url: string; done: (p: Pixels | null) => void }>()
function start(): Worker | null {
  if (worker !== undefined) return worker
  try {
    if (typeof OffscreenCanvas === 'undefined') throw 0; worker = new Worker(URL.createObjectURL(new Blob([CODE], { type: 'text/javascript' })))
    worker.onmessage = ({ data }) => { const w = waits.get(data.id); if (!w) return; waits.delete(data.id); w.done(data.data ? { width: data.width, height: data.height, data: new Uint8Array(data.data), bits: null } : null) }
    worker.onerror = e => { e.preventDefault(); worker = null; const l = [...waits.values()]; waits.clear(); for (const w of l) void plain(w.url).then(w.done) } // a page that forbids workers
  } catch { worker = null }
  return worker
}
/** Without a worker: decoded by the page itself. */
async function plain(url: string): Promise<Pixels | null> { try { const r = await fetch(url); if (!r.ok || !(r.headers.get('content-type') ?? 'image').startsWith('image')) return null; const bits = await createImageBitmap(await r.blob()); return { width: bits.width, height: bits.height, data: null, bits } } catch { return null } }
export function decode(path: string): Promise<Pixels | null> {
  const url = new URL(path, document.baseURI).href, w = start(); if (!w) return plain(url)
  return new Promise(done => { const id = ++n; waits.set(id, { url, done }); w.postMessage({ id, url }) })
}
