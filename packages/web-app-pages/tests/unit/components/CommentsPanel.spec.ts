import { mock } from 'vitest-mock-extended'
import { nextTick, reactive } from 'vue'
import { enableAutoUnmount } from '@vue/test-utils'
import { defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import CommentsPanel from '../../../src/components/CommentsPanel.vue'
import type { CommentThread } from '../../../src/helpers/comments'
import { type OpenPage, useOpenPage } from '../../../src/composables/useOpenPage'
import type { PageComments } from '../../../src/composables/usePageComments'
import type { Editor } from '../../../src/helpers/trackRange'

const thread: CommentThread = {
  quote: 'the text',
  resolved: false,
  messages: [
    { id: '1', author: 'Ada', authorId: 'ada', text: 'Really?', at: '2026-01-01T00:00:00Z' }
  ]
}

enableAutoUnmount(afterEach)

describe('CommentsPanel', () => {
  it.each([
    { canWrite: true, text: 'No open comments. Select some text to write one.' },
    { canWrite: false, text: 'No open comments' }
  ])('explains that there is nothing, can write: $canWrite', ({ canWrite, text }) => {
    expect(getWrapper({ canWrite }).wrapper.text()).toBe(text)
  })
  it('shows a comment and its text when picked', async () => {
    const { wrapper, comments } = getWrapper({ openThreads: [{ id: 'a', thread, rank: 0 }] })
    expect(wrapper.text()).toContain('Ada')
    expect(wrapper.text()).toContain('Really?')
    expect(wrapper.find('form').exists()).toBe(false)
    await wrapper.find('article button').trigger('click')
    expect(comments.select).toHaveBeenCalledWith('a')
  })
  it('lets the user answer after a click anywhere on a comment', async () => {
    const { wrapper, comments } = getWrapper({ openThreads: [{ id: 'a', thread, rank: 0 }] })
    vi.mocked(comments.select).mockImplementation((id) => {
      comments.activeId = id
    })
    await wrapper.find('article p').trigger('click')
    await vi.waitFor(() => expect(document.activeElement).toBe(getInput(wrapper).element))

    await getInput(wrapper).trigger('click')
    await wrapper.find('article p').trigger('click')
    expect(comments.select).toHaveBeenCalledTimes(1)
  })
  it('does not pick a comment while the user selects its text', async () => {
    const { wrapper, comments } = getWrapper({ openThreads: [{ id: 'a', thread, rank: 0 }] })
    const text = wrapper.find('article p')
    getSelection().selectAllChildren(text.element)
    await text.trigger('click')
    expect(comments.select).not.toHaveBeenCalled()
    getSelection().removeAllRanges()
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
  it('stores an answer', async () => {
    const { wrapper, comments } = getWrapper({
      openThreads: [{ id: 'a', thread, rank: 0 }],
      activeId: 'a'
    })
    await write(wrapper, ' Yes ')
    await wrapper.find('form').trigger('submit')
    expect(comments.reply).toHaveBeenCalledExactlyOnceWith('a', 'Yes')
  })
  it('offers bold and lists, and stores them as Markdown', async () => {
    const { wrapper, comments } = getWrapper({
      openThreads: [{ id: 'a', thread, rank: 0 }],
      activeId: 'a'
    })
    await waitForInput(wrapper)
    const editor = getEditor(wrapper)
    for (const label of ['Bold', 'Bullet list', 'Ordered list']) {
      expect(wrapper.find(`form button[aria-label="${label}"]`).exists()).toBe(true)
    }
    editor.chain().insertContent('Buy ').toggleBold().insertContent('two').run()
    editor.commands.toggleBulletList()
    await wrapper.find('form').trigger('submit')
    expect(comments.reply).toHaveBeenCalledExactlyOnceWith('a', '- Buy **two**')
  })
  it.each([
    { text: 'Buy **two**', selector: 'article p strong', expected: 'two' },
    { text: '- one\n- two', selector: 'article ul li:last-child', expected: 'two' },
    { text: '1. one\n2. two', selector: 'article ol li:last-child', expected: 'two' },
    { text: 'first\nsecond', selector: 'article', expected: 'second' },
    { text: '2 < 3 & 4 > 1', selector: 'article', expected: '2 < 3 & 4 > 1' },
    { text: 'use <div> here', selector: 'article', expected: 'here' }
  ])('shows $text', ({ text, selector, expected }) => {
    const messages = [{ ...thread.messages[0], text }]
    const { wrapper } = getWrapper({
      openThreads: [{ id: 'a', thread: { ...thread, messages }, rank: 0 }]
    })
    expect(wrapper.find(selector).text()).toContain(expected)
  })
  it('starts writing right away', async () => {
    const create = vi.fn()
    const { wrapper, comments } = getWrapper({ draft: { quote: 'the text' }, create })
    const input = await waitForInput(wrapper)
    await vi.waitFor(() => expect(document.activeElement).toBe(input.element))

    await write(wrapper, ' My comment ')
    await vi.waitFor(() => expect(comments.draftText).toContain('My comment'))
    await input.trigger('keydown', { key: 'Enter', metaKey: true })
    expect(create).toHaveBeenCalledExactlyOnceWith('My comment')
    expect(input.text()).toBe('')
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
    await write(wrapper, 'answer')
    comments.activeId = 'b'
    await nextTick()
    expect((await waitForInput(wrapper)).text()).toBe('')
    comments.activeId = 'a'
    await nextTick()
    expect((await waitForInput(wrapper)).text()).toBe('answer')
  })
  it('keeps resolved comments apart', async () => {
    const { wrapper, comments } = getWrapper({ resolvedThreads: [{ id: 'a', thread }] })
    expect(wrapper.find('details').text()).toContain('Really?')
    expect(wrapper.find('details button').exists()).toBe(false)
    await wrapper.find('details article').trigger('click')
    expect(comments.select).not.toHaveBeenCalled()
  })
})

function getWrapper(options: Partial<PageComments> = {}) {
  const comments = reactive({
    fileId: 'note',
    canWrite: true,
    activeId: null,
    draft: null,
    openThreads: [],
    resolvedThreads: [],
    select: vi.fn(),
    create: vi.fn(),
    reply: vi.fn(),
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

type Wrapper = ReturnType<typeof getWrapper>['wrapper']
function getInput(wrapper: Wrapper) {
  return wrapper.find('[role="textbox"]')
}
function getEditor(wrapper: Wrapper) {
  return (getInput(wrapper).element as unknown as { editor: Editor }).editor
}
/** The editor comes after the form. */
async function waitForInput(wrapper: Wrapper) {
  await vi.waitFor(() => expect(getInput(wrapper).exists()).toBe(true))
  return getInput(wrapper)
}
async function write(wrapper: Wrapper, text: string) {
  await waitForInput(wrapper)
  getEditor(wrapper).commands.insertContent(text)
}
