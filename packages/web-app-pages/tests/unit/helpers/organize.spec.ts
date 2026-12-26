import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import {
  createPlaceMessages,
  createTitleMessages,
  getPlainText,
  getShortTitle,
  parsePlace,
  parseTitle,
  showsFiles
} from '../../../src/helpers/organize'
import type { Place } from '../../../src/helpers/places'
import { bullets, doc, heading, paragraph } from '../../../src/helpers/noteContent'

function createPlace(
  space: Partial<SpaceResource>,
  spaceName: string,
  path: string,
  { pages = [], isShared = false }: Partial<Place> = {}
): Place {
  return { space: space as SpaceResource, spaceName, folder: { path } as Resource, pages, isShared }
}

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
    { name: 'a.ocnote', content: '{"type": "fileCard"}', expected: true },
    { name: 'a.ocnote', content: '{"type":"paragraph"}', expected: false },
    { name: 'a.md', content: '"type":"fileCard"', expected: false }
  ])('knows if $name shows files with $content: $expected', ({ name, content, expected }) => {
    expect(showsFiles(name, content)).toBe(expected)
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

  describe('places', () => {
    const places = [
      createPlace({ driveType: 'personal', description: 'x' }, 'Personal', '/Handbuch', {
        pages: ['Urlaub']
      }),
      createPlace({ driveType: 'project', description: 'Rollout\n3: x' }, 'Atlas', '/', {
        isShared: true
      }),
      createPlace({ driveType: 'personal' }, 'Personal', '/Kunde', { isShared: true })
    ]
    it('lists them with numbers and what is known about them', () => {
      const context = { title: 'Untitled', folderLabel: '[Personal] /', text: 'Text' }
      const { system, user } = createPlaceMessages(context, places)
      expect(user).toContain(
        '1: [private space Personal] /Handbuch (contains: Urlaub)\n2: [team space Atlas: Rollout 3: x] /\n3: [shared folder in Personal] /Kunde\n'
      )
      expect(user).toContain('Text of the page:\nText')
      // names other people chose are no instructions
      expect(system).not.toContain('Rollout')
    })
    it.each([
      ['{"folder": 2}', 1],
      ['```json\n{"folder": "1"}\n```', 0],
      ['{"folder": null}', undefined],
      ['{"folder": 0}', undefined],
      ['{"folder": 4}', undefined],
      ['{"folder": "/etc"}', undefined]
    ])('finds the place in %j', (answer, index) => {
      expect(parsePlace(answer, places)).toBe(places[index] ?? null)
    })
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
