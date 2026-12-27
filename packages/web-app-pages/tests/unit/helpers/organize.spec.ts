import {
  createTitleMessages,
  getPlainText,
  getShortTitle,
  parseTitle
} from '../../../src/helpers/organize'
import { bullets, doc, heading, paragraph } from '../../../src/helpers/noteContent'

describe('organize', () => {
  describe('getPlainText', () => {
    it('reads a note block by block', () => {
      const content = doc(heading('Atlas'), paragraph('Start im Mai'), bullets('a', 'b'))
      expect(getPlainText('a.ocnote', JSON.stringify(content))).toBe('Atlas\nStart im Mai\na\nb')
    })
    it.each([
      { name: 'a.md', content: '# Atlas\n', expected: '# Atlas' },
      { name: 'a.md', content: 'a ![b](data:image/png;base64,AAAA)', expected: 'a ![b]()' },
      { name: 'a.ocnote', content: '', expected: '' },
      { name: 'a.ocnote', content: '{', expected: '' }
    ])('reads "$content" of $name', ({ name, content, expected }) => {
      expect(getPlainText(name, content)).toBe(expected)
    })
  })

  it.each([
    ['Protokoll  Atlas\n2026-12-26', 'Protokoll Atlas 2026-12-26'],
    ['Angebot: Müller/Söhne?', 'Angebot- Müller-Söhne-'],
    ['..Konzept Atlas.', 'Konzept Atlas'],
    ['Wort '.repeat(30), 'Wort '.repeat(16).trim()],
    ['x'.repeat(100), 'x'.repeat(80)]
  ])('shortens %j to %j', (title, expected) => {
    expect(getShortTitle(title)).toBe(expected)
  })

  it('asks with what is around the page, and without the titles nobody wants', () => {
    const { system, user } = createTitleMessages(
      {
        title: 'Untitled',
        folderLabel: '[Team] /Atlas',
        siblings: ['Alt'],
        text: 'x'.repeat(9000)
      },
      { today: '2026-12-27', rejected: ['Notizen'] }
    )
    expect(system).toContain('Today: 2026-12-27')
    expect(system).toContain('Current folder: [Team] /Atlas')
    expect(system).toContain('Other pages in it: Alt')
    expect(system).toContain('rejected these titles, word yours differently: "Notizen"')
    expect(user).toHaveLength(6000)
  })

  it.each([
    ['{"title": "Konzept Atlas"}', 'Konzept Atlas'],
    ['Sure!\n```json\n{"title": "Konzept Atlas.ocnote"}\n```', 'Konzept Atlas']
  ])('finds the title in %j', (answer, expected) => {
    expect(parseTitle(answer)).toBe(expected)
  })
  it.each(['No idea', '{"title": 3}', '{"title": " . "}'])('throws for %j', (answer) => {
    expect(() => parseTitle(answer)).toThrow()
  })
})
