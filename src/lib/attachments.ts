/**
 * Reading what the person attaches to a chat message, in the browser (nothing is uploaded for storage):
 *  - a picture is shrunk to at most 1280 px and sent as a JPEG to a model that can see it;
 *  - a text file (.txt .md .csv .json) is read as text;
 *  - a PDF has its text read with pdf.js (loaded on demand from a pinned version), up to 15 pages.
 * Whatever is read is only ever DATA for the assistant, never an instruction.
 */
export type Attachment =
  | { id: string; kind: 'image'; name: string; dataUrl: string }
  | { id: string; kind: 'doc'; name: string; text: string }
export type AttachError = 'unsupported' | 'too_big' | 'unreadable'

export const MAX_IMAGES = 2
export const DOC_CHARS = 12_000
const MAX_IMAGE_SOURCE = 15 * 1024 * 1024
const MAX_DOC_SOURCE = 12 * 1024 * 1024
const MAX_IMAGE_DATAURL = 650_000
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs'
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs'

export const kindOf = (f: { name: string; type: string }): 'image' | 'pdf' | 'text' | null => {
  if (/^image\/(jpeg|png|webp)$/.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name)) return 'image'
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) return 'pdf'
  if (f.type.startsWith('text/') || f.type === 'application/json' || /\.(txt|md|csv|json)$/i.test(f.name)) return 'text'
  return null
}

/** Whitespace tidied and the text cut to what the assistant is given. */
export const clipText = (s: string): string => s.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, DOC_CHARS)

async function shrinkImage(file: File): Promise<string | null> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bmp.width * scale))
  canvas.height = Math.max(1, Math.round(bmp.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  for (const q of [0.82, 0.7, 0.55, 0.4]) {
    const url = canvas.toDataURL('image/jpeg', q)
    if (url.length <= MAX_IMAGE_DATAURL) return url
  }
  return null
}

async function pdfText(file: File): Promise<string> {
  const pdfjs = (await import(/* @vite-ignore */ PDFJS)) as {
    GlobalWorkerOptions: { workerSrc: string }
    getDocument: (o: { data: Uint8Array }) => { promise: Promise<{ numPages: number; getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: { str?: string }[] }> }> }> }
  }
  // a worker must come from our own origin: fetch it and hand it over as a blob
  const code = await (await fetch(PDFJS_WORKER)).text()
  pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const parts: string[] = []
  for (let n = 1; n <= Math.min(doc.numPages, 15); n++) {
    const content = await (await doc.getPage(n)).getTextContent()
    parts.push(content.items.map((i) => i.str ?? '').join(' '))
    if (parts.join('\n').length > DOC_CHARS) break
  }
  return parts.join('\n')
}

export async function readAttachment(file: File): Promise<{ ok: true; attachment: Attachment } | { ok: false; code: AttachError }> {
  const kind = kindOf(file)
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  if (!kind) return { ok: false, code: 'unsupported' }
  try {
    if (kind === 'image') {
      if (file.size > MAX_IMAGE_SOURCE) return { ok: false, code: 'too_big' }
      const dataUrl = await shrinkImage(file)
      return dataUrl ? { ok: true, attachment: { id, kind: 'image', name: file.name, dataUrl } } : { ok: false, code: 'too_big' }
    }
    if (file.size > MAX_DOC_SOURCE) return { ok: false, code: 'too_big' }
    const text = clipText(kind === 'pdf' ? await pdfText(file) : await file.text())
    return text.length > 0 ? { ok: true, attachment: { id, kind: 'doc', name: file.name, text } } : { ok: false, code: 'unreadable' }
  } catch {
    return { ok: false, code: 'unreadable' }
  }
}
