import { mock } from 'vitest-mock-extended'
import { ref, unref } from 'vue'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useMessages, useResourcesStore } from '@opencloud-eu/web-pkg'
import { type TextEditorInstance, useTextEditor } from '@opencloud-eu/web-pkg/editor'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { type OpenPage, useOpenPage } from '../../../src/composables/useOpenPage'
import { type ExportFormat, usePageExport } from '../../../src/composables/usePageExport'
import { useExportPageAction } from '../../../src/composables/useExportPageAction'

const triggerDownload = vi.hoisted(() => vi.fn())
vi.mock('@opencloud-eu/web-pkg', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  triggerDownloadWithFilename: triggerDownload
}))
const printContent = vi.hoisted(() => vi.fn())
vi.mock('@opencloud-eu/web-pkg/editor', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  printContent
}))

const space = mock<SpaceResource>({ id: 's', name: 'Team' })
const getResource = (name: string, options: Partial<Resource> = {}) =>
  ({ id: name, name, extension: name.split('.').pop(), path: `/a/${name}`, ...options }) as Resource
const folder = getResource('Handbook', { isFolder: true })

describe('usePageExport', () => {
  let blobs: Blob[]
  beforeEach(() => {
    blobs = []
    vi.clearAllMocks()
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      blobs.push(blob as Blob)
      return 'blob:x'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
  })
  afterEach(() => {
    useOpenPage().openPage.value = null
    vi.restoreAllMocks()
  })

  it('writes a note as Markdown with its title', async () => {
    await run('markdown', { content: '<p>Some <strong>text</strong></p>' })
    expect(await blobs[0].text()).toBe('# Plan\n\nSome **text**\n')
    expect(triggerDownload).toHaveBeenCalledWith('blob:x', 'Plan.md')
  })
  it('does not repeat a title the text has already', async () => {
    await run('markdown', { content: '<h1>Own</h1><p>Text</p>' })
    expect(await blobs[0].text()).toBe('# Own\n\nText\n')
  })
  it('leaves Markdown as it is', async () => {
    await run('markdown', {
      file: getResource('Plan.md'),
      contentType: 'markdown',
      source: '- a\n'
    })
    expect((await blobs[0].text()).trim()).toBe('- a')
  })
  it('names the page of a folder after the folder', async () => {
    await run('word', { file: getResource('_index.ocnote') })
    expect(triggerDownload).toHaveBeenCalledWith('blob:x', 'Handbook.docx')
  })
  it('prints the title above the text', async () => {
    await run('print', { file: getResource('A & B.ocnote'), content: '<p>Text</p>' })
    expect(printContent).toHaveBeenCalledWith('<h1>A &amp; B</h1><p>Text</p>', 'A & B')
  })
  it('tells if it fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    printContent.mockImplementationOnce(() => {
      throw new Error()
    })
    const { showErrorMessage } = await run('print')
    expect(showErrorMessage).toHaveBeenCalled()
  })
  it.each([
    { file: getResource('Plan.ocnote'), resources: [getResource('Plan.ocnote')], isVisible: true },
    { file: getResource('_index.ocnote'), resources: [folder], isVisible: true },
    { file: getResource('Plan.ocnote'), resources: [getResource('b.ocnote')], isVisible: false },
    { file: getResource('a.pdf'), resources: [getResource('a.pdf')], isVisible: false }
  ])('is offered for the open text only', ({ file, resources, isVisible }) => {
    const { action } = setup({ file })
    expect(action.isVisible({ space, resources })).toBe(isVisible)
  })
})

interface Options {
  file?: Resource
  content?: string
  contentType?: 'markdown' | 'tiptap-json'
  source?: string
}

function setup({
  file = getResource('Plan.ocnote'),
  content = '<p>Text</p>',
  contentType = 'tiptap-json',
  source
}: Options = {}) {
  const mocks = defaultComponentMocks()
  let textEditor: TextEditorInstance
  let exportPage: ReturnType<typeof usePageExport>['exportPage']
  let action: ReturnType<typeof useExportPageAction>['action']
  let showErrorMessage: ReturnType<typeof useMessages>['showErrorMessage']
  getComposableWrapper(
    () => {
      useResourcesStore().currentFolder = folder
      textEditor = useTextEditor({
        contentType,
        modelValue: ref(source ?? '{"type":"doc","content":[{"type":"paragraph"}]}')
      })
      useOpenPage().openPage.value = { file, app: { editor: textEditor } } as unknown as OpenPage
      ;({ exportPage } = usePageExport())
      ;({ action } = useExportPageAction())
      ;({ showErrorMessage } = useMessages())
    },
    { mocks, provide: mocks }
  )
  if (!source) {
    unref(textEditor.editor).commands.setContent(content)
  }
  return { exportPage, action, showErrorMessage }
}

async function run(format: ExportFormat, options?: Options) {
  const result = setup(options)
  await result.exportPage(space, format)
  return result
}
