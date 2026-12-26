import { flushPromises, mount } from '@vue/test-utils'
import { ref, shallowRef, triggerRef } from 'vue'
import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { defaultPlugins } from '@opencloud-eu/web-test-helpers'
import TextEditorBlockMenu from '../../../../src/editor/components/TextEditorBlockMenu.vue'
import { BlockCommands } from '../../../../src/editor/extensions/blockCommands'
import type { EditorAction } from '../../../../src/editor/composables'
import type { TextEditorInstance } from '../../../../src/editor/types'

const heading: Partial<EditorAction> = {
  id: 'heading-2',
  title: 'Heading 2',
  toolbarAction: (editor) => editor.chain().toggleHeading({ level: 2 }).run()
}
const bulletList: Partial<EditorAction> = {
  id: 'bullet-list',
  title: 'Bullet list',
  toolbarAction: (editor) => editor.chain().toggleBulletList().run()
}
const discuss = {
  id: 'discuss',
  title: 'Discuss',
  toolbarAction: vi.fn(({ state: { doc, selection } }: Editor) =>
    doc.textBetween(selection.from, selection.to, ' ')
  )
}
const archive = { id: 'archive', title: 'Archive', toolbarAction: vi.fn() }
const actions = [{ id: 'turn-into', childActions: [heading] }, bulletList, { id: 'bold' }]

describe('TextEditorBlockMenu', () => {
  let editor: Editor
  let wrapper: ReturnType<typeof mountMenu>
  afterEach(() => {
    wrapper.unmount()
    editor.destroy()
    document.body.innerHTML = ''
  })

  function mountMenu(textEditor: TextEditorInstance) {
    return mount(TextEditorBlockMenu, {
      attachTo: document.body,
      global: { plugins: defaultPlugins(), provide: { textEditor } }
    })
  }
  async function openMenu(content: string, pos: number) {
    editor = new Editor({
      element: document.body.appendChild(document.createElement('div')),
      extensions: [StarterKit.configure({ trailingNode: false }), BlockCommands],
      content
    })
    const editorRef = shallowRef(editor)
    editor.on('transaction', () => triggerRef(editorRef))
    wrapper = mountMenu({
      editor: editorRef,
      readonly: ref(false),
      state: { viewActions: shallowRef([discuss, { id: 'more', childActions: [archive] }]) },
      actionGroups: () => [{ id: 'all', title: '', actions }]
    } as unknown as TextEditorInstance)
    await wrapper.vm.open(pos, document.body.appendChild(document.createElement('button')))
    await vi.waitFor(() => expect(document.querySelector('[role=menuitem]')).not.toBeNull())
  }
  async function pick(name: string) {
    document.querySelector<HTMLElement>(`.block-${name}`).click()
    await flushPromises()
  }

  it('moves the block it was opened for and puts the cursor into it', async () => {
    await openMenu('<p>one</p><p>two</p>', 5)
    await pick('action-move-up')
    expect(editor.getHTML()).toBe('<p>two</p><p>one</p>')
    editor.commands.insertContent('!')
    expect(editor.getHTML()).toBe('<p>!two</p><p>one</p>')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
  it('still means the same block after a change further up', async () => {
    await openMenu('<p>one</p><p>two</p><p>three</p>', 5)
    editor.view.dispatch(editor.state.tr.insertText('more ', 1))
    await pick('action-delete')
    expect(editor.getHTML()).toBe('<p>more one</p><p>three</p>')
  })
  it('does nothing if the block is gone', async () => {
    await openMenu('<p>one</p><p>two</p><p>three</p>', 5)
    editor.view.dispatch(editor.state.tr.delete(5, 10))
    editor.commands.setTextSelection(2)
    await pick('action-delete')
    expect(editor.getHTML()).toBe('<p>one</p><p>three</p>')
  })
  it('turns a whole list into something else', async () => {
    await openMenu('<ul><li><p>a</p></li><li><p>b</p></li></ul><p>end</p>', 0)
    await pick('turn-into-heading-2')
    expect(editor.getHTML()).toBe('<h2>a</h2><h2>b</h2><p>end</p>')
  })
  it('turns a heading into a list', async () => {
    await openMenu('<h1>a</h1>', 0)
    await pick('turn-into-bullet-list')
    expect(editor.getHTML()).toBe('<ul><li><p>a</p></li></ul>')
  })
  it('runs an action of the view around it with the text of the block', async () => {
    await openMenu('<p>one</p><ul><li><p>a</p></li><li><p>b</p></li></ul>', 5)
    await pick('action-discuss')
    expect(discuss.toolbarAction).toHaveReturnedWith('a b')
  })
  it('runs an action of a group', async () => {
    await openMenu('<p>one</p>', 0)
    await pick('action-archive')
    expect(archive.toolbarAction).toHaveBeenCalledTimes(1)
  })
  it('leaves the focus to the view when one of its actions ran', async () => {
    const input = document.body.appendChild(document.createElement('input'))
    discuss.toolbarAction.mockImplementationOnce(() => {
      input.focus()
      return ''
    })
    await openMenu('<p>one</p>', 0)
    await pick('action-discuss')
    await new Promise((resolve) => requestAnimationFrame(resolve))
    expect(document.activeElement).toBe(input)
  })
  it.each(['<p></p>', '<pre><code>a</code></pre>'])(
    'offers no action of the view for %s',
    async (content) => {
      await openMenu(content, 0)
      expect(document.querySelector('.block-action-duplicate')).not.toBeNull()
      expect(document.querySelector('.block-action-discuss')).toBeNull()
    }
  )
  it('does not offer to turn elements without text into something', async () => {
    await openMenu('<p>one</p><hr>', 5)
    expect(document.querySelector('.block-action-duplicate')).not.toBeNull()
    expect(document.querySelector('[class*=block-turn-into]')).toBeNull()
    expect(document.querySelector('.block-action-discuss')).toBeNull()
  })
})
