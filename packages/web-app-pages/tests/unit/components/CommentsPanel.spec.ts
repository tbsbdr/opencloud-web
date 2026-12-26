import { mock } from 'vitest-mock-extended'
import { nextTick, reactive } from 'vue'
import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import CommentsPanel from '../../../src/components/CommentsPanel.vue'
import type { CommentThread } from '../../../src/helpers/comments'
import { type OpenPage, useOpenPage } from '../../../src/composables/useOpenPage'
import type { PageComments } from '../../../src/composables/usePageComments'

const thread: CommentThread = {
  quote: 'the text',
  resolved: false,
  messages: [
    { id: '1', author: 'Ada', authorId: 'ada', text: 'Really?', at: '2026-01-01T00:00:00Z' }
  ]
}

enableAutoUnmount(afterEach)

describe('CommentsPanel', () => {
  it('loads the comments of the open page, also of the next one', async () => {
    const { comments } = getWrapper()
    expect(comments.load).toHaveBeenCalledTimes(1)
    comments.fileId = 'other'
    await nextTick()
    expect(comments.load).toHaveBeenCalledTimes(2)
  })
  it.each([
    { state: 'loading', canWrite: true, text: '' },
    { state: 'ready', canWrite: true, text: 'No open comments. Select some text to write one.' },
    { state: 'ready', canWrite: false, text: 'No open comments' },
    { state: 'failed', canWrite: true, text: 'Comments could not be loaded' }
  ] as const)('explains that there is nothing: $state', ({ state, canWrite, text }) => {
    const { wrapper } = getWrapper({ state, canWrite })
    expect(wrapper.text()).toBe(text)
  })
  it('shows a comment and its text when picked', async () => {
    const { wrapper, comments } = getWrapper({ openThreads: [{ id: 'a', thread, rank: 0 }] })
    expect(wrapper.text()).toContain('Ada')
    expect(wrapper.text()).toContain('Really?')
    expect(wrapper.find('form').exists()).toBe(false)
    await wrapper.find('article button').trigger('click')
    expect(comments.select).toHaveBeenCalledWith('a')
  })
  it('offers an answer for the active comment, but only to those who can write', async () => {
    const { wrapper, comments } = getWrapper({
      openThreads: [{ id: 'a', thread, rank: 0 }],
      activeId: 'a'
    })
    expect(wrapper.find('form').exists()).toBe(true)
    comments.canWrite = false
    await nextTick()
    expect(wrapper.find('form').exists()).toBe(false)
  })
  it('starts writing right away', async () => {
    const create = vi.fn().mockResolvedValue(true)
    const { wrapper, comments } = getWrapper({ draft: { quote: 'the text' }, create })
    const input = wrapper.find('textarea')
    await nextTick()
    expect(document.activeElement).toBe(input.element)

    await input.setValue(' My comment ')
    await input.trigger('keydown', { key: 'Enter', metaKey: true })
    await flushPromises()
    expect(create).toHaveBeenCalledWith('My comment')
    expect(comments.draftText).toBe(' My comment ')
  })
  it('gives the focus to the panel when a comment is stored', async () => {
    const { wrapper, comments } = getWrapper({ draft: { quote: 'the text' } })
    await nextTick()
    comments.draft = null
    await nextTick()
    expect(document.activeElement).toBe(wrapper.element)
  })
  it('keeps an answer while the user looks at another comment', async () => {
    const { wrapper, comments } = getWrapper({
      openThreads: ['a', 'b'].map((id, rank) => ({ id, thread, rank })),
      activeId: 'a'
    })
    await wrapper.find('textarea').setValue('answer')
    comments.activeId = 'b'
    await nextTick()
    expect(wrapper.find('textarea').element.value).toBe('')
    comments.activeId = 'a'
    await nextTick()
    expect(wrapper.find('textarea').element.value).toBe('answer')
  })
  it('stores a comment only once', async () => {
    const create = vi.fn(() => new Promise<boolean>(() => undefined))
    const { wrapper } = getWrapper({ draft: { quote: 'the text' }, create })
    await wrapper.find('textarea').setValue('My comment')
    await wrapper.find('form').trigger('submit')
    await wrapper.find('form').trigger('submit')
    expect(create).toHaveBeenCalledTimes(1)
  })
  it('keeps resolved comments apart', () => {
    const { wrapper } = getWrapper({ resolvedThreads: [{ id: 'a', thread }] })
    expect(wrapper.find('details').text()).toContain('Really?')
    expect(wrapper.find('details button').exists()).toBe(false)
  })
})

function getWrapper(options: Partial<PageComments> = {}) {
  const comments = reactive({
    fileId: 'note',
    canWrite: true,
    state: 'ready',
    activeId: null,
    draft: null,
    openThreads: [],
    resolvedThreads: [],
    load: vi.fn(),
    select: vi.fn(),
    create: vi.fn(),
    draftText: '',
    answers: {},
    discardDraft: vi.fn(),
    ...options
  }) as unknown as PageComments
  const { openPage } = useOpenPage()
  openPage.value = { ...mock<OpenPage>(), comments }
  const wrapper = mount(CommentsPanel, {
    attachTo: document.body,
    global: { plugins: defaultPlugins({ designSystem: true }) }
  })
  return { wrapper, comments }
}
