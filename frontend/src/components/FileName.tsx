import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export function isImageFile(name: string, contentType?: string) {
  return contentType?.startsWith('image/') ||
    /\.(avif|bmp|gif|ico|jpe?g|png|svg|tiff?|webp)$/i.test(name)
}

export default function FileName({ name, previewUrl, contentType, previewInNewTab = false }: {
  name: string; previewUrl?: string; contentType?: string; previewInNewTab?: boolean
}) {
  const [host, setHost] = useState<HTMLElement | null>(null)
  const label = <span className="workspace-file-name" data-file-name={name}>
      <span aria-hidden="true" className="material-symbols-outlined workspace-file-icon" />
      <span>{name}</span>
  </span>

  if (!previewUrl) return label

  if (previewInNewTab) return <a className="workspace-file-preview-trigger" href={previewUrl}
    target="_blank" rel="noreferrer" aria-label={`Preview ${name}`}>{label}</a>

  if (!isImageFile(name, contentType)) return label

  return <>
    <button type="button" className="workspace-file-preview-trigger" aria-label={`Preview ${name}`}
      onClick={event => setHost(event.currentTarget.ownerDocument.body)}>{label}</button>
    {host && createPortal(<ImagePreview name={name} source={previewUrl} onClose={() => setHost(null)} />, host)}
  </>
}

function ImagePreview({ name, source, onClose }: { name: string; source: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  const [image, setImage] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    const controller = new AbortController()
    let objectUrl = ''
    async function load() {
      try {
        const response = await fetch(source, { signal: controller.signal })
        if (!response.ok) throw new Error('Image request failed.')
        const file = await response.blob()
        if (!controller.signal.aborted) {
          objectUrl = URL.createObjectURL(file)
          setImage(objectUrl)
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    }
    void load()
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      element.close()
    }
  }, [source])

  return <dialog ref={dialog} className="workspace-image-preview" aria-labelledby={title}
    onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="workspace-image-preview-heading">
      <h2 id={title}>{name}</h2>
      <button type="button" aria-label="Close image preview" onClick={onClose}>×</button>
    </div>
    {failed ? <p role="alert">Unable to preview this image.</p>
      : image ? <img src={image} alt={name} onError={() => setFailed(true)} />
        : <p role="status">Loading image…</p>}
  </dialog>
}
