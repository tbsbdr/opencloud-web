import { mount } from '@vue/test-utils'
import { nextTick, shallowRef } from 'vue'
import type { TableOfContentData } from '@tiptap/extension-table-of-contents'
import type { TextEditorInstance } from '../../../../src/editor/types'
import TextEditorTableOfContents from '../../../../src/editor/components/TextEditorTableOfContents.vue'
import { defaultPlugins } from '@opencloud-eu/web-test-helpers'

function createItem({ id, textContent, level, top }: Record<string, any>) {
  const dom = document.createElement('h1')
  document.body.appendChild(dom)
  dom.scrollIntoView = vi.fn()
  dom.getBoundingClientRect = () => ({ top }) as DOMRect
  return { id, textContent, level, dom } as unknown as TableOfContentData[number]
}

async function getWrapper({ items = [] as TableOfContentData, expanded = true } = {}) {
  const tableOfContents = shallowRef<TableOfContentData>(items)
  const scrollContainer = document.createElement('div')
  scrollContainer.getBoundingClientRect = () => ({ top: 0 }) as DOMRect

  const editor = {
    state: { tableOfContents },
    editor: shallowRef({ view: { dom: document.body } })
  } as unknown as TextEditorInstance

  const wrapper = mount(TextEditorTableOfContents, {
    props: { editor, scrollContainer },
    attachTo: document.body,
    global: { plugins: [...defaultPlugins()] }
  })

  if (expanded) {
    await wrapper.find('.text-editor-table-of-contents-toggle').trigger('click')
  }

  return { wrapper, tableOfContents, scrollContainer }
}

function isOpen(wrapper: Awaited<ReturnType<typeof getWrapper>>['wrapper']) {
  return wrapper.find('.text-editor-table-of-contents-item').exists()
}

const headings = () => [
  createItem({ id: 'a', textContent: 'Title', level: 1, top: 0 }),
  createItem({ id: 'b', textContent: 'Section', level: 2, top: 500 }),
  createItem({ id: 'c', textContent: 'Other', level: 2, top: 1000 })
]

describe('TextEditorTableOfContents', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('shows nothing without headings, until some appear', async () => {
    const { wrapper, tableOfContents } = await getWrapper({ expanded: false })
    expect(wrapper.find('nav').exists()).toBe(false)

    tableOfContents.value = [...headings(), createItem({ id: 'e', textContent: ' ', level: 1 })]
    await nextTick()
    expect(wrapper.findAll('.text-editor-table-of-contents-dash')).toHaveLength(3)
  })

  it('lists the headings, indented by level', async () => {
    const { wrapper } = await getWrapper({
      items: [...headings(), createItem({ id: 'd', textContent: 'Deep', level: 3, top: 1500 })]
    })
    const entries = wrapper.findAll('.text-editor-table-of-contents-item')

    expect(entries.map((entry) => entry.text())).toEqual(['Title', 'Section', 'Other', 'Deep'])
    expect(entries[0].attributes('style')).toContain('padding-inline-start: 0.75rem')
    expect(entries[1].attributes('style')).toContain('padding-inline-start: 1.5rem')
    expect(entries[3].attributes('style')).toContain('padding-inline-start: 2.25rem')
  })

  it('follows changes to the headings', async () => {
    const { wrapper, tableOfContents } = await getWrapper({ items: headings() })

    tableOfContents.value = [createItem({ id: 'd', textContent: 'New', level: 1, top: 0 })]
    await nextTick()

    expect(wrapper.findAll('.text-editor-table-of-contents-item').map((e) => e.text())).toEqual([
      'New'
    ])
  })

  it('does not indent a text that starts with second level headings', async () => {
    const { wrapper } = await getWrapper({ items: headings().slice(1) })
    expect(wrapper.find('.text-editor-table-of-contents-item').attributes('style')).toContain(
      'padding-inline-start: 0.75rem'
    )
  })

  it('shows the headings while the mouse is over the dashes', async () => {
    vi.useFakeTimers()
    const { wrapper } = await getWrapper({ items: headings(), expanded: false })
    const nav = wrapper.find('nav')
    expect(isOpen(wrapper)).toBe(false)

    await nav.trigger('pointerenter', { pointerType: 'mouse' })
    expect(isOpen(wrapper)).toBe(true)

    // coming back in time keeps it open
    await nav.trigger('pointerleave', { pointerType: 'mouse' })
    vi.advanceTimersByTime(100)
    await nav.trigger('pointerenter', { pointerType: 'mouse' })
    vi.advanceTimersByTime(500)
    await nextTick()
    expect(isOpen(wrapper)).toBe(true)

    await nav.trigger('pointerleave', { pointerType: 'mouse' })
    vi.advanceTimersByTime(200)
    await nextTick()
    expect(isOpen(wrapper)).toBe(false)
  })

  it('opens by keyboard or tap and closes on Escape', async () => {
    const { wrapper } = await getWrapper({ items: headings(), expanded: false })
    const toggle = wrapper.find('.text-editor-table-of-contents-toggle')
    expect(toggle.attributes('aria-label')).toBe('Show table of contents')

    await wrapper.find('nav').trigger('pointerenter', { pointerType: 'touch' })
    expect(isOpen(wrapper)).toBe(false)

    await toggle.trigger('click')
    await nextTick()
    expect(document.activeElement?.textContent.trim()).toBe('Title')

    await wrapper.find('nav').trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(isOpen(wrapper)).toBe(false)
    expect(document.activeElement).toBe(toggle.element)
  })

  it('closes on Escape while only the mouse is there', async () => {
    const { wrapper } = await getWrapper({ items: headings(), expanded: false })
    const text = document.body.appendChild(document.createElement('button'))
    text.focus()
    await wrapper.find('nav').trigger('pointerenter', { pointerType: 'mouse' })
    text.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    expect(isOpen(wrapper)).toBe(false)
    expect(document.activeElement).toBe(text)
  })

  it('stays open under the keyboard when the mouse passes by', async () => {
    vi.useFakeTimers()
    const { wrapper } = await getWrapper({ items: headings() })
    await nextTick()
    await wrapper.find('nav').trigger('pointerleave', { pointerType: 'mouse' })
    vi.advanceTimersByTime(500)
    await nextTick()
    expect(isOpen(wrapper)).toBe(true)
  })

  it('closes after a choice, unless the mouse can move away', async () => {
    const { wrapper } = await getWrapper({ items: headings() })
    const choose = (pointerType: string) =>
      wrapper.findAll('.text-editor-table-of-contents-item')[2].trigger('click', { pointerType })
    await choose('mouse')
    expect(isOpen(wrapper)).toBe(true)
    await choose('touch')
    expect(isOpen(wrapper)).toBe(false)
  })

  it('closes when the focus moves on', async () => {
    const { wrapper } = await getWrapper({ items: headings() })
    const relatedTarget = document.body.appendChild(document.createElement('button'))
    await wrapper.find('nav').trigger('focusout', { relatedTarget })
    expect(isOpen(wrapper)).toBe(false)
  })

  it('scrolls to a heading on click and marks it active', async () => {
    const items = headings()
    const { wrapper } = await getWrapper({ items })

    await wrapper.findAll('.text-editor-table-of-contents-item')[2].trigger('click')

    expect(items[2].dom.scrollIntoView).toHaveBeenCalled()
    await wrapper.find('.text-editor-table-of-contents-toggle').trigger('click')
    expect(
      wrapper.findAll('.text-editor-table-of-contents-item')[2].attributes('aria-current')
    ).toBe('location')
  })

  it('finds a heading the editor rendered again', async () => {
    const items = headings()
    items[2].dom.remove()
    const rendered = document.body.appendChild(document.createElement('h2'))
    rendered.dataset.tocId = 'c'
    rendered.scrollIntoView = vi.fn()
    rendered.getBoundingClientRect = () => ({ top: 1000 }) as DOMRect
    const { wrapper } = await getWrapper({ items })
    expect(wrapper.find('[aria-current="location"]').text()).toBe('Title')

    await wrapper.findAll('.text-editor-table-of-contents-item')[2].trigger('click')
    expect(rendered.scrollIntoView).toHaveBeenCalled()
  })

  it('marks the last heading scrolled past as active', async () => {
    const items = headings()
    const { wrapper, scrollContainer } = await getWrapper({ items })
    const active = () => wrapper.find('[aria-current="location"]').text()

    expect(active()).toBe('Title')

    items[0].dom.getBoundingClientRect = () => ({ top: -600 }) as DOMRect
    items[1].dom.getBoundingClientRect = () => ({ top: -100 }) as DOMRect
    items[2].dom.getBoundingClientRect = () => ({ top: 400 }) as DOMRect
    scrollContainer.dispatchEvent(new Event('scroll'))
    await nextTick()

    expect(active()).toBe('Section')
  })

  describe('list position', () => {
    function mockListLayout() {
      vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockReturnValue(800)
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(30)
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400)
      return vi.spyOn(HTMLElement.prototype, 'scrollTop', 'set')
    }

    function scrollPastSection(items: TableOfContentData, scrollContainer: HTMLElement) {
      items[1].dom.getBoundingClientRect = () => ({ top: -100 }) as DOMRect
      scrollContainer.dispatchEvent(new Event('scroll'))
      return nextTick()
    }

    it('centers the active heading when expanded', async () => {
      const items = headings()
      items[2].dom.getBoundingClientRect = () => ({ top: -100 }) as DOMRect
      const { wrapper } = await getWrapper({ items, expanded: false })
      const scrollTop = mockListLayout()

      await wrapper.find('.text-editor-table-of-contents-toggle').trigger('click')

      expect(scrollTop).toHaveBeenCalledWith(615)
    })

    it('follows the active heading while scrolling', async () => {
      const items = headings()
      const { scrollContainer } = await getWrapper({ items })
      const scrollTop = mockListLayout()

      await scrollPastSection(items, scrollContainer)

      expect(scrollTop).toHaveBeenCalledWith(615)
    })

    it('stays put while navigating to a clicked heading', async () => {
      vi.useFakeTimers()
      const items = headings()
      const { wrapper, scrollContainer } = await getWrapper({ items })
      const active = () => wrapper.find('[aria-current="location"]').text()
      const scrollTop = mockListLayout()

      await wrapper
        .findAll('.text-editor-table-of-contents-item')[2]
        .trigger('click', { pointerType: 'mouse' })
      await scrollPastSection(items, scrollContainer)

      expect(scrollTop).not.toHaveBeenCalled()
      expect(active()).toBe('Other')

      vi.advanceTimersByTime(150)
      await scrollPastSection(items, scrollContainer)

      expect(active()).toBe('Section')
      expect(scrollTop).toHaveBeenCalled()
    })
  })
})
