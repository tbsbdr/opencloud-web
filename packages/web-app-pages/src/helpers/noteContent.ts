// short names for the parts of a note, to write its content down in a readable way

export interface NoteContent {
  type: string
  attrs?: Record<string, unknown>
  content?: NoteContent[]
  text?: string
}

export function doc(...content: NoteContent[]): NoteContent {
  return { type: 'doc', content }
}

export function paragraph(text = ''): NoteContent {
  // the editor knows no empty texts
  return { type: 'paragraph', ...(text && { content: [{ type: 'text', text }] }) }
}

export function heading(text: string): NoteContent {
  return { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text }] }
}

export function quote(text: string): NoteContent {
  return { type: 'blockquote', content: [paragraph(text)] }
}

function list(type: string, item: string, texts: string[]): NoteContent {
  return { type, content: texts.map((text) => ({ type: item, content: [paragraph(text)] })) }
}
export function bullets(...texts: string[]) {
  return list('bulletList', 'listItem', texts)
}
export function steps(...texts: string[]) {
  return list('orderedList', 'listItem', texts)
}
export function tasks(...texts: string[]) {
  return list('taskList', 'taskItem', texts)
}

/** A table with a header and empty rows, `firstColumn` has a text for each of them. */
export function table(header: string[], firstColumn: string[] = ['']): NoteContent {
  const row = (type: string, texts: string[]) => ({
    type: 'tableRow',
    content: texts.map((text) => ({ type, content: [paragraph(text)] }))
  })
  const empty = header.slice(1).map(() => '')
  return {
    type: 'table',
    content: [
      row('tableHeader', header),
      ...firstColumn.map((text) => row('tableCell', [text, ...empty]))
    ]
  }
}
