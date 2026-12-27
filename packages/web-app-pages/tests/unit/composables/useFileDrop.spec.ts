import { mock } from 'vitest-mock-extended'
import { nextTick, shallowRef, unref } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useMessages } from '@opencloud-eu/web-pkg'
import { type ContentType, useTextEditor } from '@opencloud-eu/web-pkg/editor'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useFileDrop } from '../../../src/composables/useFileDrop'
import { usePageFiles } from '../../../src/composables/usePageFiles'

vi.mock('../../../src/composables/usePageFiles')

const pdf = new File([''], 'plan.pdf', { type: 'application/pdf' })
const zip = new File([''], 'all.zip', { type: 'application/zip' })
const image = new File([''], 'photo.png', { type: 'image/png' })

describe('useFileDrop', () => {
  it('stores files next to the page and shows them as cards', async () => {
    const { drop, addFile, getTypes } = await setup()
    const event = await drop([pdf, zip], 3)
    expect(addFile.mock.calls.map((args) => args.slice(1))).toEqual([
      ['/a', pdf],
      ['/a', zip]
    ])
    expect(getTypes()).toEqual(['paragraph', 'fileCard', 'fileCard', 'paragraph'])
    expect(event.stopPropagation).toHaveBeenCalled()
  })
  it('follows the text that gets written in the meantime', async () => {
    const { drop, addFile, editor, getTypes } = await setup()
    addFile.mockImplementation((_, __, { name }) => {
      editor.commands.insertContentAt(0, { type: 'paragraph', content: [] })
      return Promise.resolve(getFile(name))
    })
    await drop([pdf], 3)
    expect(getTypes()).toEqual(['paragraph', 'paragraph', 'fileCard', 'paragraph'])
  })
  it('replaces an empty line', async () => {
    const { drop, getTypes } = await setup({ content: '{"type":"doc","content":[]}' })
    await drop([pdf], 1)
    expect(getTypes()[0]).toBe('fileCard')
  })
  it('leaves images to the editor and keeps them out of the folder', async () => {
    const { drop, addFile } = await setup()
    const event = await drop([image], 3)
    expect(addFile).not.toHaveBeenCalled()
    expect(event.stopPropagation).toHaveBeenCalled()
  })
  it('keeps what worked and tells about the rest', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { drop, addFile, getTypes } = await setup()
    addFile.mockRejectedValueOnce(new Error('quota'))
    await drop([pdf, zip], 3)
    expect(getTypes()).toEqual(['paragraph', 'fileCard', 'paragraph'])
    expect(useMessages().showErrorMessage).toHaveBeenCalledTimes(1)
  })
  it.each([
    { name: 'folders', options: {}, files: [pdf], isDirectory: true },
    { name: 'files Markdown has no cards for', options: { contentType: 'markdown' }, files: [pdf] },
    {
      name: 'huge files',
      options: {},
      files: [Object.defineProperty(new File([''], 'a.zip'), 'size', { value: 1024 ** 3 })]
    }
  ])('leaves $name to the folder', async ({ options, files, isDirectory }) => {
    const { drop, addFile } = await setup(options as { contentType?: ContentType })
    const event = await drop(files, 3, isDirectory)
    expect(addFile).not.toHaveBeenCalled()
    expect(event.stopPropagation).not.toHaveBeenCalled()
  })
})

function getFile(name: string) {
  return { fileId: name, name } as Resource
}

function getParagraph(text: string) {
  return { type: 'paragraph', content: [{ type: 'text', text }] }
}

async function setup({
  contentType = 'tiptap-json',
  content = JSON.stringify({ type: 'doc', content: [getParagraph('One'), getParagraph('Two')] })
}: { contentType?: ContentType; content?: string } = {}) {
  const addFile = vi.fn<ReturnType<typeof usePageFiles>['addFile']>((_, __, { name }) =>
    Promise.resolve(getFile(name))
  )
  vi.mocked(usePageFiles).mockReturnValue(mock<ReturnType<typeof usePageFiles>>({ addFile }))

  const mocks = defaultComponentMocks()
  let result: ReturnType<typeof useFileDrop>
  let textEditor: ReturnType<typeof useTextEditor>
  getComposableWrapper(
    () => {
      textEditor = useTextEditor({
        contentType,
        modelValue: shallowRef(contentType === 'markdown' ? 'One' : content)
      })
      result = useFileDrop({
        space: () => mock<SpaceResource>(),
        folder: () => mock<Resource>({ path: '/a' }),
        textEditor: () => textEditor
      })
    },
    { mocks, provide: mocks }
  )
  await nextTick()
  const editor = unref(textEditor.editor)

  async function drop(files: File[], pos: number, isDirectory = false) {
    vi.spyOn(editor.view, 'posAtCoords').mockReturnValue({ pos, inside: 0 })
    const event = {
      target: editor.view.dom.firstElementChild,
      dataTransfer: {
        types: ['Files'],
        files,
        items: files.map(() => ({ webkitGetAsEntry: () => ({ isDirectory }) }))
      },
      preventDefault: vi.fn(),
      stopPropagation: vi.fn()
    }
    await result.onDrop(event as unknown as DragEvent)
    return event
  }
  return { drop, addFile, editor, getTypes: () => editor.getJSON().content.map(({ type }) => type) }
}
