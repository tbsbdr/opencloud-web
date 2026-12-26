import { Editor } from '@tiptap/core'
import Collaboration from '@tiptap/extension-collaboration'
import StarterKit from '@tiptap/starter-kit'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import { TextStyle } from '@tiptap/extension-text-style'
import * as Y from 'yjs'
import {
  CommentableCode,
  CommentMark,
  findCommentAnchors
} from '../../../../src/editor/extensions/commentMark'

describe('comment mark', () => {
  let editor: Editor
  afterEach(() => editor.destroy())

  function setup(content = '<p>one two three</p>') {
    editor = new Editor({ extensions: [StarterKit, CommentMark], content })
  }
  function comment(id: string, from: number, to: number) {
    editor.chain().setTextSelection({ from, to }).setMark('comment', { id }).run()
  }

  it('is still there after saving and loading', () => {
    setup()
    comment('a', 5, 8)
    const json = editor.getJSON()
    const html = editor.getHTML()
    expect(html).toBe('<p>one <span data-comment-id="a" class="oc-comment">two</span> three</p>')
    editor.commands.setContent(html)
    expect(editor.getJSON()).toEqual(json)
  })
  it('lets comments overlap', () => {
    setup()
    comment('a', 1, 8)
    comment('b', 5, 14)
    expect(findCommentAnchors(editor.state.doc)).toEqual([
      { id: 'a', from: 1, to: 5 },
      { id: 'a', from: 5, to: 8 },
      { id: 'b', from: 5, to: 8 },
      { id: 'b', from: 8, to: 14 }
    ])
  })
  it('lets comments overlap while several people write', () => {
    const [first, second] = [new Y.Doc(), new Y.Doc()]
    editor = new Editor({
      extensions: [
        StarterKit.configure({ undoRedo: false }),
        CommentMark,
        Collaboration.configure({ document: first })
      ]
    })
    editor.commands.setContent('<p>one two three</p>')
    comment('a', 1, 8)
    comment('b', 5, 14)
    const anchors = findCommentAnchors(editor.state.doc)
    expect(anchors).toHaveLength(4)

    Y.applyUpdate(second, Y.encodeStateAsUpdate(first))
    editor.destroy()
    editor = new Editor({
      extensions: [
        StarterKit.configure({ undoRedo: false }),
        CommentMark,
        Collaboration.configure({ document: second })
      ]
    })
    const received = findCommentAnchors(editor.state.doc)
    expect(received).toHaveLength(4)
    expect(received).toEqual(expect.arrayContaining(anchors))
  })
  it('belongs to inline code as well, before and after it became code', () => {
    editor = new Editor({
      // the other marks code knows about, without them the schema is not valid
      extensions: [
        StarterKit.configure({ code: false }),
        TextStyle,
        Subscript,
        Superscript,
        CommentableCode,
        CommentMark
      ],
      content: '<p>one <code>two</code> <b>three</b></p>'
    })
    comment('a', 5, 8)
    comment('b', 9, 14)
    editor.chain().setTextSelection({ from: 9, to: 14 }).setCode().run()
    expect(editor.getHTML()).not.toContain('<strong>')
    expect(editor.getHTML().match(/<code>/g)).toHaveLength(2)
    expect(findCommentAnchors(editor.state.doc)).toEqual([
      { id: 'a', from: 5, to: 8 },
      { id: 'b', from: 9, to: 14 }
    ])
  })
  it('does not grow with text behind it', () => {
    setup()
    comment('a', 5, 8)
    editor.commands.insertContentAt(8, 'x')
    expect(findCommentAnchors(editor.state.doc)).toEqual([{ id: 'a', from: 5, to: 8 }])
  })
  it('emphasizes the active comment without changing the document', () => {
    setup()
    comment('a', 1, 4)
    comment('b', 5, 8)
    const onUpdate = vi.fn()
    editor.on('update', onUpdate)
    const getActive = () =>
      [...editor.view.dom.querySelectorAll('.oc-comment-active')].map((e) => e.textContent)

    editor.commands.setActiveComment('b')
    expect(getActive()).toEqual(['two'])
    editor.commands.insertContentAt(1, 'and ')
    expect(getActive()).toEqual(['two'])
    onUpdate.mockClear()
    editor.commands.setActiveComment(null)
    expect(getActive()).toEqual([])
    expect(onUpdate).not.toHaveBeenCalled()
  })
})
