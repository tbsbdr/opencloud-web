import { computed, ref, unref } from 'vue'
import { useClipboard } from '@vueuse/core'
import type { Resource } from '@opencloud-eu/web-client'
import { useMessages, useRouteQuery } from '@opencloud-eu/web-pkg'
import { type TextEditorInstance, useTextEditor } from '@opencloud-eu/web-pkg/editor'
import {
  defaultComponentMocks,
  getComposableWrapper,
  type RouteLocation
} from '@opencloud-eu/web-test-helpers'
import { useSectionLinks } from '../../../src/composables/useSectionLinks'
import { doc, paragraph } from '../../../src/helpers/noteContent'

vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useClipboard: vi.fn()
}))
vi.mock('@opencloud-eu/web-pkg', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  useRouteQuery: vi.fn()
}))

const createHeading = (id: string, text: string) => ({
  type: 'heading',
  attrs: { level: 2, id, 'data-toc-id': id },
  content: [{ type: 'text', text }]
})
const content = doc(paragraph('intro'), createHeading('a', 'First'), paragraph('text'))

describe('useSectionLinks', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it.each([
    { name: 'the text below a heading', position: 14, section: 'a' },
    { name: 'the text above all headings', position: 2, section: undefined }
  ])('copies a link for $name', async ({ position, section }) => {
    const { actions, editor, copy, router } = setup()
    const tiptap = unref(editor.editor)
    tiptap.commands.setTextSelection(position)
    await unref(actions)[0].toolbarAction(tiptap)
    expect(router.resolve).toHaveBeenCalledWith({ query: { pageId: 'p', section } })
    expect(copy).toHaveBeenCalledExactlyOnceWith(`${window.location.origin}/link`)
    expect(useMessages().showMessage).toHaveBeenCalledTimes(1)
  })
  it('offers none for formats that do not keep the ids', () => {
    expect(unref(setup({ name: 'Plan.md' }).actions)).toEqual([])
  })
  it('scrolls to the section of the route once somebody can see it', () => {
    vi.useFakeTimers()
    const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
    const { editor } = setup({ section: 'a' })
    vi.advanceTimersByTime(1000)
    // the editor is not in the document yet
    expect(scrollIntoView).not.toHaveBeenCalled()

    document.body.append(unref(editor.editor).view.dom)
    vi.advanceTimersByTime(1000)
    // only once, the user goes on from there
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect((scrollIntoView.mock.contexts[0] as Element).textContent).toBe('First')
  })
  it('gives up on a section that is gone', () => {
    vi.useFakeTimers()
    const { editor } = setup({ section: 'gone' })
    const { dom } = unref(editor.editor).view
    document.body.append(dom)
    const querySelector = vi.spyOn(dom, 'querySelector')
    vi.advanceTimersByTime(60 * 1000)
    expect(querySelector.mock.calls.length).toBeLessThan(60)
  })
})

function setup({ name = 'Plan.ocnote', section }: { name?: string; section?: string } = {}) {
  const copy = vi.fn()
  vi.mocked(useClipboard).mockReturnValue({ copy } as unknown as ReturnType<typeof useClipboard>)
  vi.mocked(useRouteQuery).mockReturnValue(ref(section))
  const mocks = defaultComponentMocks({
    currentRoute: { name: 'x', query: { pageId: 'p' } } as unknown as RouteLocation
  })
  const router = vi.mocked(mocks.$router)
  router.resolve.mockReturnValue({ href: '/link' } as ReturnType<typeof router.resolve>)
  let editor: TextEditorInstance
  let result: ReturnType<typeof useSectionLinks>
  getComposableWrapper(
    () => {
      editor = useTextEditor({
        contentType: 'tiptap-json',
        modelValue: ref(JSON.stringify(content)),
        tableOfContents: true
      })
      const file = computed(() => ({ name }) as Resource)
      result = useSectionLinks({ file: () => unref(file), textEditor: () => editor })
    },
    { mocks, provide: mocks }
  )
  return { ...result, editor, copy, router }
}
