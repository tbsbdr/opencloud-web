import { mount } from '@vue/test-utils'
import { ref, shallowRef } from 'vue'
import { Editor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { defaultPlugins } from '@opencloud-eu/web-test-helpers'
import TextEditorSelectionToolbar from '../../../../src/editor/components/TextEditorSelectionToolbar.vue'
import type { EditorAction } from '../../../../src/editor/composables'
import type { TextEditorInstance } from '../../../../src/editor/types'

vi.mock('@tiptap/vue-3/menus', () => ({
  BubbleMenu: {
    name: 'BubbleMenu',
    template: '<div class="mock-bubble-menu"><slot /></div>',
    props: ['editor', 'shouldShow', 'options']
  }
}))

const TextEditorToolbar = {
  name: 'TextEditorToolbar',
  template:
    '<div><button disabled /><button tabindex="-1" /><button class="first" /><button /></div>',
  props: ['actionsToDisplay', 'showStatus']
}

describe('TextEditorSelectionToolbar', () => {
  let editor: Editor

  beforeEach(() => {
    editor = new Editor({
      element: document.body.appendChild(document.createElement('div')),
      extensions: [StarterKit],
      content: '<p>Some text</p><pre><code>code</code></pre><hr>'
    })
    vi.spyOn(editor.view, 'hasFocus').mockReturnValue(true)
  })
  afterEach(() => {
    editor.destroy()
    document.body.innerHTML = ''
  })

  function getWrapper({ readonly = false, viewActions = [] as Partial<EditorAction>[] } = {}) {
    const textEditor = {
      editor: shallowRef(editor),
      readonly: ref(readonly),
      state: { viewActions: shallowRef(viewActions) }
    } as unknown as TextEditorInstance
    const wrapper = mount(TextEditorSelectionToolbar, {
      attachTo: document.body,
      global: { plugins: defaultPlugins(), provide: { textEditor }, stubs: { TextEditorToolbar } }
    })
    const element = document.body.appendChild(document.createElement('div'))
    const isShown = () =>
      wrapper.findComponent({ name: 'BubbleMenu' }).props('shouldShow')({ editor, element })
    return { wrapper, element, isShown }
  }

  it('shows for selected text only', () => {
    const { isShown } = getWrapper()
    editor.commands.setTextSelection(3)
    expect(isShown()).toBe(false)

    editor.commands.setTextSelection({ from: 1, to: 5 })
    expect(isShown()).toBe(true)
  })
  it('does not show for code and for selected elements', () => {
    const { isShown } = getWrapper()
    editor.commands.setTextSelection({ from: 13, to: 15 })
    expect(editor.isActive('codeBlock')).toBe(true)
    expect(isShown()).toBe(false)

    editor.commands.setNodeSelection(17)
    expect(isShown()).toBe(false)
  })
  it('goes with the focus, but stays while one of its menus is in use', () => {
    const { isShown } = getWrapper()
    editor.commands.setTextSelection({ from: 1, to: 5 })
    vi.mocked(editor.view.hasFocus).mockReturnValue(false)
    expect(isShown()).toBe(false)

    const drop = document.body.appendChild(document.createElement('div'))
    drop.className = 'oc-drop'
    drop.tabIndex = -1
    drop.focus()
    expect(isShown()).toBe(true)
  })
  it('leaves out who else is in the document and what does not apply to a selection', () => {
    const toolbar = getWrapper().wrapper.findComponent(TextEditorToolbar)
    expect(toolbar.props('showStatus')).toBe(false)
    expect(toolbar.props('actionsToDisplay')).toContain('bold')
    expect(toolbar.props('actionsToDisplay')).not.toContain('undo')
  })
  it('leaves out actions of the view that are not for selected text', () => {
    const { wrapper } = getWrapper({ viewActions: [{ id: 'copy', showInToolbar: false }] })
    const toolbar = wrapper.findComponent(TextEditorToolbar)
    expect(toolbar.props('actionsToDisplay')).not.toContain('copy')
  })
  it('shows the actions of the view around it', () => {
    const { wrapper } = getWrapper({ viewActions: [{ id: 'discuss' }] })
    const toolbar = wrapper.findComponent(TextEditorToolbar)
    expect(toolbar.props('actionsToDisplay')).toContain('discuss')
  })
  it('gets the focus with a shortcut and gives it back on Escape', async () => {
    const { wrapper } = getWrapper()
    const press = () =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', altKey: true }))

    vi.mocked(editor.view.hasFocus).mockReturnValue(false)
    press()
    expect(document.activeElement).toBe(document.body)

    vi.mocked(editor.view.hasFocus).mockReturnValue(true)
    press()
    const button = wrapper.find('.first')
    expect(document.activeElement).toBe(button.element)

    const focus = vi.fn()
    vi.spyOn(editor, 'commands', 'get').mockReturnValue({ ...editor.commands, focus })
    await button.trigger('keydown', { key: 'Escape' })
    expect(focus).toHaveBeenCalledTimes(1)
  })
  it('does not exist in a read-only editor', () => {
    const { wrapper } = getWrapper({ readonly: true })
    expect(wrapper.find('.mock-bubble-menu').exists()).toBe(false)
  })
})
