import { flushPromises } from '@vue/test-utils'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import type { Resource } from '@opencloud-eu/web-client'
import { LinkSuggestions } from '../../../../src/editor/extensions/linkSuggestions'
import { LinkSuggestionPluginKey } from '../../../../src/editor/extensions/linkSuggestionKey'
import type { LinkSuggestion, LinkSuggestionTarget } from '../../../../src/editor/types'

let menuProps: { command: (item: LinkSuggestion) => void }

vi.mock('@tiptap/vue-3', () => ({
  VueRenderer: class {
    el = document.createElement('div')
    ref = { onUpdate: vi.fn(), onKeyDown: vi.fn() }
    updateProps = vi.fn((props) => (menuProps = props))
    destroy = vi.fn()

    constructor(_component: unknown, { props }: { props: typeof menuProps }) {
      menuProps = props
    }
  }
}))

const plan: LinkSuggestion = {
  id: '1',
  label: 'Plan',
  description: 'Projects',
  getLink: () => ({ text: 'Plan', href: 'https://cloud/f/1' }),
  resource: {} as Resource
}

describe('LinkSuggestions', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    ['at the start of a line', '[[pl', true],
    ['directly after a word', 'see[[pl', true],
    ['with blanks in the name', '[[the big plan', true],
    ['after a single bracket', '[pl', false],
    ['once the brackets are closed', '[[plan]] is', false],
    ['when the user just goes on writing', `[[${'word '.repeat(20)}`, false]
  ])('opens %s: %s', (_description, text, isOpen) => {
    const { editor } = createEditor()
    editor.commands.insertContent(text)
    expect(isActive(editor)).toBe(isOpen)
    editor.destroy()
  })
  it.each(['<pre><code>[[pl</code></pre>', '<p><code>[[pl</code></p>'])(
    'stays closed in code',
    (content) => {
      const { editor } = createEditor(content)
      editor.commands.setTextSelection(5)
      expect(isActive(editor)).toBe(false)
      editor.destroy()
    }
  )
  it('searches when the user pauses, not for every key', async () => {
    const { editor, getItems } = createEditor()
    editor.commands.insertContent('[[p')
    await vi.advanceTimersByTimeAsync(300)
    expect(getItems).not.toHaveBeenCalled()
    editor.commands.insertContent('l')
    editor.commands.insertContent('a')
    await vi.advanceTimersByTimeAsync(300)
    expect(getItems.mock.calls).toEqual([['pla']])
    editor.destroy()
  })
  it('replaces the brackets with the link', async () => {
    const { editor } = createEditor()
    editor.commands.insertContent('see [[pl')
    menuProps.command(plan)
    await flushPromises()
    const [see, link, blank] = editor.state.doc.firstChild.children
    expect([see.text, link.text, blank.text]).toEqual(['see ', 'Plan', ' '])
    expect(link.marks[0].attrs.href).toBe('https://cloud/f/1')
    expect(blank.marks).toHaveLength(0)
    editor.destroy()
  })
  it('finds the brackets again when the text changed in the meantime', async () => {
    const { editor } = createEditor()
    let resolve: (link: LinkSuggestionTarget) => void
    editor.commands.insertContent('see [[pl')
    menuProps.command({ ...plan, getLink: () => new Promise((r) => (resolve = r)) })
    expect(isActive(editor)).toBe(false)
    expect(editor.storage.linkSuggestions.pendingLinks).toBe(1)
    editor.commands.insertContentAt(1, 'Please ')
    resolve({ text: 'Plan', href: 'https://cloud/f/1' })
    await flushPromises()
    expect(editor.getText()).toBe('Please see Plan ')
    expect(editor.storage.linkSuggestions.pendingLinks).toBe(0)
    editor.destroy()
  })
  it('lets the user go on writing', async () => {
    const { editor } = createEditor()
    let resolve: (link: LinkSuggestionTarget) => void
    editor.commands.insertContent('[[pl')
    menuProps.command({ ...plan, getLink: () => new Promise((r) => (resolve = r)) })
    editor.commands.insertContent('and')
    resolve({ text: 'Plan', href: 'https://cloud/f/1' })
    await flushPromises()
    editor.commands.insertContent(' more')
    expect(editor.getText()).toBe('Plan and more')
    editor.destroy()
  })
  it('keeps the text if there is nothing to link to', async () => {
    const { editor } = createEditor()
    editor.commands.insertContent('see [[pl')
    menuProps.command({ ...plan, getLink: () => Promise.resolve(null) })
    await flushPromises()
    expect(editor.getText()).toBe('see [[pl')
    editor.destroy()
  })
})

function isActive(editor: Editor) {
  return LinkSuggestionPluginKey.getState(editor.state).active
}

function createEditor(content = '') {
  const getItems = vi.fn().mockResolvedValue([plan])
  const editor = new Editor({
    extensions: [StarterKit, LinkSuggestions.configure({ getItems })],
    content
  })
  return { editor, getItems }
}
