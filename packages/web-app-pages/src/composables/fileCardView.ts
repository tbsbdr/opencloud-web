import '../styles/file-card.css'
import { onScopeDispose, unref, watch, type Ref } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import type { SpaceResource } from '@opencloud-eu/web-client'
import { formatFileSize, useClientService, usePreviewService } from '@opencloud-eu/web-pkg'
import { safeUrl } from '@opencloud-eu/web-pkg/editor'
import { parseRange, readXlsxRange } from './xlsxRange'

type PmNode = Parameters<NonNullable<Editor['view']['props']['nodeViews']>[string]>[0]

/** Files Pages can show inline; anything else gets a thumbnail from the preview service. */
export function previewKind(mimeType: string, name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || ''
  if (mimeType === 'application/pdf' || ext === 'pdf') return 'pdf'
  if (mimeType.startsWith('video/')) return 'video'
  if (mimeType.startsWith('audio/')) return 'audio'
  if (mimeType.startsWith('image/')) return 'image'
  if (ext === 'xlsx') return 'sheet'
  return 'thumbnail'
}
// TODO: inline previews load the whole file as a blob; stream via a signed URL for big media
const MAX_INLINE = 150 * 1024 * 1024

/**
 * Node view for the editor's `fileCard`: a card with the file name and size, and an inline
 * preview (PDF, video, audio, image, Office thumbnail) when the card is switched to preview.
 * The editor itself only knows the plain card; previews need the authenticated client.
 */
export function useFileCardView(
  space: SpaceResource,
  t: (s: string) => string,
  language: string,
  editorRef: Readonly<Ref<Editor | null>>
) {
  const { webdav } = useClientService()
  const previewService = usePreviewService()

  async function blobUrl(fileId: string, mimeType: string) {
    const { body } = await webdav.getFileContents(space, { fileId }, { responseType: 'blob' })
    return URL.createObjectURL(new Blob([body], { type: mimeType || undefined }))
  }

  /** object URLs of one card; a URL that arrives after the card is gone is revoked at once */
  interface CardLife {
    urls: string[]
    destroyed: boolean
  }

  /** the cells of a range as a plain table; textContent keeps cell text from becoming markup */
  async function sheetTable(fileId: string, range: NonNullable<ReturnType<typeof parseRange>>) {
    const { body } = await webdav.getFileContents(
      space,
      { fileId },
      { responseType: 'arraybuffer' }
    )
    const { sheet, rows } = await readXlsxRange(body, range, language)
    const table = document.createElement('table')
    table.className = 'pages-sheet-table'
    table.createCaption().textContent = sheet
    for (const cells of rows) {
      const tr = table.insertRow()
      for (const text of cells) {
        tr.insertCell().textContent = text
      }
    }
    return table
  }

  async function fillPreview(box: HTMLElement, node: PmNode, life: CardLife) {
    const { fileId, mimeType, name, size } = node.attrs
    const range = parseRange(node.attrs.range || '')
    // a workbook without a range falls back to the Office thumbnail
    const kind =
      previewKind(mimeType, name) === 'sheet' && !range ? 'thumbnail' : previewKind(mimeType, name)
    try {
      if (kind !== 'thumbnail' && size > MAX_INLINE) {
        throw new Error('too big')
      }
      let el: HTMLElement
      if (kind === 'sheet') {
        el = await sheetTable(fileId, range!)
      } else if (kind === 'thumbnail') {
        const resource = await webdav.getFileInfo(space, { fileId })
        const src = await previewService.loadPreview({
          space,
          resource,
          dimensions: [960, 960],
          processor: 'fit'
        })
        if (!src) {
          throw new Error('no preview')
        }
        el = Object.assign(document.createElement('img'), { src, alt: name })
      } else {
        const src = await blobUrl(fileId, mimeType)
        if (life.destroyed) {
          URL.revokeObjectURL(src)
          return
        }
        life.urls.push(src)
        el =
          kind === 'pdf'
            ? Object.assign(document.createElement('iframe'), { src, title: name })
            : kind === 'image'
              ? Object.assign(document.createElement('img'), { src, alt: name })
              : Object.assign(document.createElement(kind), { src, controls: true })
      }
      box.replaceChildren(el)
    } catch {
      box.textContent = t('No preview available for this file')
    }
  }

  function editor() {
    return unref(editorRef)
  }
  function nodeView(initial: PmNode, view: Editor['view'], getPos: () => number | undefined) {
    let node = initial
    const life: CardLife = { urls: [], destroyed: false }
    const dom = document.createElement('div')
    dom.className = 'oc-file-card pages-file-card'
    dom.contentEditable = 'false'

    const row = document.createElement('div')
    row.className = 'pages-file-card-row'
    const badge = document.createElement('span')
    badge.className = 'pages-file-card-badge'
    badge.textContent = (node.attrs.name.split('.').pop() || 'file').slice(0, 4).toUpperCase()
    badge.setAttribute('aria-hidden', 'true')
    const link = Object.assign(document.createElement('a'), {
      href: safeUrl(node.attrs.href),
      target: '_blank',
      rel: 'noopener'
    })
    link.className = 'pages-file-card-name'
    link.textContent = node.attrs.name
    const meta = document.createElement('span')
    meta.className = 'pages-file-card-meta'
    meta.textContent = node.attrs.size ? formatFileSize(node.attrs.size, language) : ''
    row.append(badge, link, meta)

    const showPreview = node.attrs.display === 'preview'
    if (view.editable) {
      const toggle = document.createElement('button')
      toggle.type = 'button'
      toggle.className = 'pages-file-card-toggle'
      toggle.textContent = showPreview ? t('Show as card') : t('Show preview')
      toggle.addEventListener('click', () => {
        const pos = getPos()
        if (pos !== undefined) {
          view.dispatch(
            view.state.tr.setNodeMarkup(pos, undefined, {
              ...node.attrs,
              display: showPreview ? 'card' : 'preview'
            })
          )
          editor()?.commands.focus()
        }
      })
      row.append(toggle)
    }
    dom.append(row)
    if (
      view.editable &&
      showPreview &&
      previewKind(node.attrs.mimeType, node.attrs.name) === 'sheet'
    ) {
      dom.append(rangeInput())
    }

    /** where the reader picks the cells to show, e.g. Sheet1!A1:D10 */
    function rangeInput() {
      const label = document.createElement('label')
      label.className = 'pages-sheet-range'
      label.textContent = t('Cells')
      const input = Object.assign(document.createElement('input'), {
        type: 'text',
        value: node.attrs.range,
        placeholder: 'Sheet1!A1:D10'
      })
      input.addEventListener('change', () => {
        const value = input.value.trim()
        if (value && !parseRange(value)) {
          input.setCustomValidity(t('Enter a range like A1:D10 or Sheet1!A1:D10'))
          input.reportValidity()
          return
        }
        input.setCustomValidity('')
        const pos = getPos()
        if (pos !== undefined) {
          view.dispatch(
            view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, range: value })
          )
        }
      })
      label.append(input)
      return label
    }

    if (showPreview) {
      const box = document.createElement('div')
      box.className = 'pages-file-card-preview'
      box.textContent = t('Loading preview …')
      dom.append(box)
      fillPreview(box, node, life)
    }

    return {
      dom,
      update(next: PmNode) {
        // a changed display mode or range rebuilds the view
        if (
          next.type !== node.type ||
          next.attrs.display !== node.attrs.display ||
          next.attrs.range !== node.attrs.range
        ) {
          return false
        }
        node = next
        return true
      },
      stopEvent: (e: Event) =>
        !!(e.target as HTMLElement).closest('button, a, input, video, audio, iframe'),
      ignoreMutation: () => true,
      destroy() {
        life.destroyed = true
        life.urls.forEach((u) => URL.revokeObjectURL(u))
      }
    }
  }

  // the editor only knows the plain card; install the preview view whenever an editor view exists
  function install() {
    const ed = editor()
    try {
      ed?.view.setProps({ nodeViews: { ...ed.view.props.nodeViews, fileCard: nodeView } })
    } catch {
      // view not mounted yet, the create event installs it
    }
  }
  watch(
    editorRef,
    (ed, old) => {
      old?.off('create', install)
      install()
      ed?.on('create', install)
    },
    { immediate: true }
  )
  onScopeDispose(() => editor()?.off('create', install))
}
