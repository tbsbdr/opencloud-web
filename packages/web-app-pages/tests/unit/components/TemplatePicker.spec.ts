import { defineComponent, h, nextTick, unref } from 'vue'
import { defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import {
  type ContentType,
  type TextEditorInstance,
  useTextEditor
} from '@opencloud-eu/web-pkg/editor'
import TemplatePicker from '../../../src/components/TemplatePicker.vue'
import { usePageTemplates } from '../../../src/composables/usePageTemplates'

describe('TemplatePicker', () => {
  it.each<ContentType>(['tiptap-json', 'markdown'])(
    'fills an empty page with any of the templates (%s)',
    async (contentType) => {
      const { wrapper, editor, ids } = await getWrapper({ contentType })
      expect(ids).toHaveLength(6)
      for (const id of ids) {
        await wrapper.find(`.pages-template-${id}`).trigger('click')
        // nothing in it that the editor doesn't know
        expect(() => unref(editor.editor).state.doc.check()).not.toThrow()
        expect(unref(editor.editor).getText()).not.toBe('')
        expect(wrapper.find('section').exists()).toBe(false)

        unref(editor.editor).commands.clearContent()
        await nextTick()
      }
    }
  )
  it('writes a checklist and a table for a meeting', async () => {
    const { wrapper, editor } = await getWrapper()
    await wrapper.find('.pages-template-meeting').trigger('click')
    const { content } = unref(editor.editor).getJSON()
    expect(content.map(({ type }) => type)).toEqual(
      expect.arrayContaining(['table', 'heading', 'bulletList', 'taskList'])
    )
  })
  it('puts the cursor to the start of the new text', async () => {
    const { wrapper, editor } = await getWrapper()
    await wrapper.find('.pages-template-project').trigger('click')
    expect(unref(editor.editor).state.selection.from).toBe(1)
  })
  it('puts the cursor below the header of a table', async () => {
    const { wrapper, editor } = await getWrapper()
    await wrapper.find('.pages-template-meeting').trigger('click')
    unref(editor.editor).commands.insertContent('Monday')
    const [table] = unref(editor.editor).getJSON().content
    expect(JSON.stringify(table.content[1].content[0])).toContain('Monday')
  })
  it('makes room as soon as the user writes', async () => {
    const { wrapper, editor } = await getWrapper()
    expect(wrapper.find('section').exists()).toBe(true)
    unref(editor.editor).commands.insertContent('a')
    await nextTick()
    expect(wrapper.find('section').exists()).toBe(false)
  })
  it('stays away while the text may still be on its way and from readers', async () => {
    for (const options of [{ yjsStatus: 'connecting' as const }, { readonly: true }]) {
      const { wrapper, editor } = await getWrapper(options)
      expect(unref(editor.editor).isEmpty).toBe(true)
      expect(wrapper.find('section').exists()).toBe(false)
    }
  })
})

async function getWrapper({
  contentType = 'tiptap-json',
  readonly = false,
  yjsStatus = null
}: {
  contentType?: ContentType
  readonly?: boolean
  yjsStatus?: 'connecting' | null
} = {}) {
  let editor: TextEditorInstance
  let ids: string[]
  const wrapper = mount(
    defineComponent(() => {
      editor = useTextEditor({ contentType, readonly, yjsStatus: () => yjsStatus })
      ids = usePageTemplates().templates.map(({ id }) => id)
      return () => h(TemplatePicker, { editor })
    }),
    { global: { plugins: defaultPlugins() } }
  )
  // the editor is there once it is mounted
  await nextTick()
  return { wrapper, editor, ids }
}
