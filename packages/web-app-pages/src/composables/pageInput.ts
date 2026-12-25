import { ref, unref, type Ref } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { dirname, fitWithin } from './pageTree'
import { previewKind } from './fileCardView'
import { usePagesFs } from './usePagesFs'

const PASTE_IMAGE = /^image\/(png|jpeg|webp|bmp|avif)$/
const URL_ONLY = /^https?:\/\/\S+$/

/** Downscaled data URL; PNG screenshots become WebP, photos JPEG. */
async function imageDataUrl(file: File) {
  const bitmap = await createImageBitmap(file)
  const { width, height } = fitWithin(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height)
  return canvas.toDataURL(file.type === 'image/png' ? 'image/webp' : 'image/jpeg', 0.85)
}

function fileCard(r: Resource) {
  return {
    type: 'fileCard',
    attrs: {
      fileId: r.fileId,
      name: r.name,
      href: r.privateLink,
      mimeType: r.mimeType || '',
      size: Number(r.size) || 0,
      display: previewKind(r.mimeType || '', r.name) === 'thumbnail' ? 'card' : 'preview'
    }
  }
}

/**
 * What lands on a page from outside: dropped files are stored next to the page and shown as
 * file cards (the editor embeds dropped images itself), pasted images are embedded downscaled,
 * a pasted bare URL is offered as link, card or embed.
 */
export function usePageInput(options: {
  editor: Ref<Editor | undefined>
  space: SpaceResource
  resource: Resource
  isReadOnly: () => boolean
  offerUrl: (url: string, at: number) => void
  onError: (e: unknown) => void
}) {
  const { editor } = options
  const fs = usePagesFs()
  const dropActive = ref(false)

  function nonImageFiles(list: Iterable<File | DataTransferItem>) {
    return Array.from(list).filter(
      (f) => !f.type.startsWith('image/') && (!('kind' in f) || f.kind === 'file')
    )
  }

  function onDragOver(e: DragEvent) {
    if (!options.isReadOnly() && nonImageFiles(e.dataTransfer?.items || []).length) {
      e.preventDefault()
      dropActive.value = true
    }
  }
  function onDragLeave() {
    dropActive.value = false
  }
  async function onDrop(e: DragEvent) {
    dropActive.value = false
    const ed = unref(editor)
    const files = nonImageFiles(e.dataTransfer?.files || []) as File[]
    if (!ed || options.isReadOnly() || !files.length) {
      return
    }
    e.preventDefault()
    e.stopPropagation()
    const at =
      ed.view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos ?? ed.state.selection.from
    try {
      const created = await fs.uploadFiles(options.space, dirname(options.resource.path), files)
      ed.chain().focus().insertContentAt(at, created.map(fileCard)).run()
    } catch (err) {
      options.onError(err)
    }
  }

  // TODO: pasted images stay embedded in the page (downscaled), move to asset files if pages get too big
  async function onPaste(e: ClipboardEvent) {
    const ed = unref(editor)
    if (!ed || options.isReadOnly()) {
      return
    }
    const image = Array.from(e.clipboardData?.files || []).find((f) => PASTE_IMAGE.test(f.type))
    if (!image) {
      const text = e.clipboardData?.getData('text/plain')?.trim() || ''
      if (URL_ONLY.test(text)) {
        // the editor still pastes it as a link; the offer can turn it into a card or embed
        options.offerUrl(text, ed.state.selection.from)
      }
      return
    }
    e.preventDefault()
    e.stopPropagation()
    ed.chain()
      .focus()
      .setImage({ src: await imageDataUrl(image), alt: image.name })
      .run()
  }

  return { dropActive, onDragOver, onDragLeave, onDrop, onPaste }
}
