import { mock } from 'vitest-mock-extended'
import { ref, unref } from 'vue'
import type { Resource } from '@opencloud-eu/web-client'
import { type TextEditorInstance, useTextEditor } from '@opencloud-eu/web-pkg/editor'
import {
  defaultComponentMocks,
  getComposableWrapper,
  nextTicks
} from '@opencloud-eu/web-test-helpers'
import { useAi } from '../../../src/composables/useAi'
import { useAiSettings } from '../../../src/composables/useAiSettings'
import { type TextAi, useTextAi } from '../../../src/composables/useTextAi'
import {
  bullets,
  doc,
  heading,
  type NoteContent,
  paragraph
} from '../../../src/helpers/noteContent'

vi.mock('../../../src/composables/useAi')
vi.mock('../../../src/composables/useAiSettings')

const page = { id: 'p', name: 'Plan.ocnote' } as Resource

describe('useTextAi', () => {
  it.each([
    { name: 'a page', options: {}, expected: true },
    { name: 'a page that may only be read', options: { readonly: true }, expected: false },
    { name: 'what the service must not read', options: { canRead: false }, expected: false }
  ])('is offered for $name: $expected', ({ options, expected }) => {
    const { ai } = setup(options)
    expect(unref(ai.isAvailable)).toBe(expected)
    expect(unref(ai.actions)).toHaveLength(expected ? 1 : 0)
  })
  it('replaces a part of a paragraph and keeps the rest', async () => {
    const { run, chat, getHtml } = setup()
    chat.mockResolvedValue('**2**')
    await run('ai-rewrite', 5, 8)
    expect(chat).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('Rewrite'), 'two')
    expect(getHtml()).toBe('<p>one <strong>2</strong> three</p><p>end</p>')
  })
  it('puts a summary below the text', async () => {
    const { run, chat, getHtml } = setup()
    chat.mockResolvedValue('Numbers')
    await run('ai-summarize', 5, 8)
    expect(getHtml()).toBe('<p>one two three</p><p>Numbers</p><p>end</p>')
  })
  it('finds the text again after a change above', async () => {
    const { run, chat, getHtml, editor } = setup()
    chat.mockImplementation(() => {
      unref(editor.editor).commands.insertContentAt(1, 'zero ')
      return Promise.resolve('2')
    })
    await run('ai-translate-English', 5, 8)
    expect(getHtml()).toBe('<p>zero one 2 three</p><p>end</p>')
  })
  it('does not overwrite what somebody wrote meanwhile', async () => {
    const { run, chat, getHtml, editor } = setup()
    chat.mockImplementation(() => {
      unref(editor.editor).commands.insertContentAt(6, 'X')
      return Promise.resolve('2')
    })
    await run('ai-rewrite', 5, 8)
    expect(getHtml()).toBe('<p>one tXwo three</p><p>2</p><p>end</p>')
  })
  it('drops the answer if the text is gone', async () => {
    const { run, chat, getHtml, editor } = setup()
    chat.mockImplementation(() => {
      unref(editor.editor).commands.deleteRange({ from: 5, to: 8 })
      return Promise.resolve('2')
    })
    await run('ai-rewrite', 5, 8)
    expect(getHtml()).not.toContain('2')
  })
  it('summarizes the page in a box on top and goes on at its end', async () => {
    const { ai, chat, editor } = setup()
    chat.mockResolvedValue('Short')
    await ai.runOnPage('summarize')
    chat.mockResolvedValue('More')
    await ai.runOnPage('continue')
    const content = unref(editor.editor).getJSON().content
    expect(content[0]).toMatchObject({ type: 'callout', content: [paragraph('Short')] })
    expect(content.findLast((node) => node.content)).toMatchObject(paragraph('More'))
  })
  it('puts a summary below the metadata of a Markdown file', async () => {
    const { ai, chat, getHtml } = setup({ markdown: '---\ntitle: Plan\n---\n\nSome text' })
    chat.mockResolvedValue('Short')
    await ai.runOnPage('summarize')
    expect(getHtml()).toMatch(/title: Plan.*Short.*Some text/s)
  })
  it('does not send pasted images, and keeps them', async () => {
    const image = 'data:image/png;base64,AAAA'
    const { run, chat, getHtml } = setup({ markdown: `One ![photo](${image}) two` })
    chat.mockResolvedValue('Eins ![photo](pasted-image-1) zwei')
    await run('ai-translate-English', 0, 12)
    expect(chat.mock.calls[0][1]).toContain('![photo](pasted-image-1)')
    expect(getHtml()).toContain('zwei')
    expect(getHtml()).toContain(image)
  })
  it('does not send a pasted image that got another size', async () => {
    const image = '<img src="data:image/png;base64,AAAA" alt="photo" width="80">'
    const { ai, chat } = setup({ markdown: `One\n\n${image}` })
    chat.mockResolvedValue('Short')
    await ai.runOnPage('summarize')
    expect(chat.mock.calls[0][1]).toContain('pasted-image-1')
    expect(chat.mock.calls[0][1]).not.toContain('base64')
  })
  it('keeps the text if a pasted image is missing in the answer', async () => {
    const image = 'data:image/png;base64,AAAA'
    const { run, chat, getHtml } = setup({ markdown: `One ![photo](${image}) two` })
    chat.mockResolvedValue('Eins zwei')
    await run('ai-translate-English', 0, 12)
    expect(getHtml()).toContain(image)
    expect(getHtml()).toMatch(/One.*Eins zwei/s)
  })
  it.each([
    { name: 'a box', nodes: [{ type: 'callout', content: [paragraph('Careful')] }] },
    {
      name: 'an aligned paragraph',
      nodes: [{ ...paragraph('Careful'), attrs: { textAlign: 'center' } }]
    },
    {
      name: 'a colored text',
      nodes: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Careful',
              marks: [{ type: 'textStyle', attrs: { color: 'red' } }]
            }
          ]
        }
      ]
    }
  ])('does not replace $name, Markdown does not know it', async ({ nodes }) => {
    const { run, chat, getHtml } = setup({ content: doc(paragraph('One'), ...nodes) })
    chat.mockResolvedValue('Watch out')
    await run('ai-rewrite', 1, 13)
    expect(getHtml()).toMatch(/Careful.*Watch out/s)
  })
  it.each([heading('one two three'), bullets('one two three')])(
    'replaces a part of $type and keeps the rest',
    async (node) => {
      const { run, chat, getText } = setup({ content: doc(node, paragraph('end')) })
      chat.mockResolvedValue('2')
      const start = node.type === 'heading' ? 5 : 7
      await run('ai-rewrite', start, start + 3)
      expect(chat.mock.calls[0][1]).toBe('two')
      expect(getText()).toEqual(['one 2 three', 'end'])
    }
  )
  it('opens the settings without a service', async () => {
    const { ai, chat, settings } = setup({ isConfigured: false })
    await ai.runOnPage('summarize')
    expect(settings.openSettings).toHaveBeenCalledTimes(1)
    expect(chat).not.toHaveBeenCalled()
  })
  it('changes nothing if the service does not answer, and can be asked again', async () => {
    const { ai, chat, getHtml, settings } = setup()
    chat.mockRejectedValueOnce(new Error('offline')).mockResolvedValue('Short')
    await ai.runOnPage('summarize')
    expect(settings.showAiError).toHaveBeenCalledTimes(1)
    expect(getHtml()).toBe('<p>one two three</p><p>end</p>')
    await ai.runOnPage('summarize')
    expect(getHtml()).toContain('Short')
  })
})

function setup({
  readonly = false,
  canRead = true,
  isConfigured = true,
  content = doc(paragraph('one two three'), paragraph('end')),
  markdown
}: {
  readonly?: boolean
  canRead?: boolean
  isConfigured?: boolean
  content?: NoteContent
  markdown?: string
} = {}) {
  const chat = vi.fn<ReturnType<typeof useAi>['chat']>()
  vi.mocked(useAi).mockReturnValue({
    chat,
    canRead: () => canRead,
    isConfigured: ref(isConfigured)
  } as unknown as ReturnType<typeof useAi>)
  const settings = mock<ReturnType<typeof useAiSettings>>()
  vi.mocked(useAiSettings).mockReturnValue(settings)
  const mocks = defaultComponentMocks()

  let ai: TextAi
  let editor: TextEditorInstance
  getComposableWrapper(
    () => {
      editor = useTextEditor({
        contentType: markdown ? 'markdown' : 'tiptap-json',
        modelValue: ref(markdown ?? JSON.stringify(content)),
        readonly
      })
      ai = useTextAi({ resource: () => page, textEditor: () => editor })
    },
    { mocks, provide: mocks }
  )
  async function run(id: string, from: number, to: number) {
    const tiptap = unref(editor.editor)
    tiptap.commands.setTextSelection({ from, to })
    const action = unref(ai.actions)[0].childActions.find((child) => child.id === id)
    await action.toolbarAction(tiptap)
    await nextTicks(1)
  }
  const getHtml = () =>
    unref(editor.editor)
      .getHTML()
      .replace(/(<p><\/p>)+$/, '')
  const getText = () =>
    unref(editor.editor)
      .getText({ blockSeparator: '\n' })
      .split('\n')
      .filter((line) => line.trim())
  return { ai, chat, editor, getHtml, getText, run, settings }
}
