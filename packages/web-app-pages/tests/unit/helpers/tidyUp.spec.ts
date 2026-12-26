import {
  createFoldersMessages,
  createSortMessages,
  haveCommonWord,
  parseFolderChoice,
  parseNewFolders
} from '../../../src/helpers/tidyUp'

describe('tidyUp', () => {
  it('describes every file in a line', () => {
    const { user } = createFoldersMessages([
      { name: 'a.md', text: `one\ntwo ${'x'.repeat(200)}` },
      { name: 'b.pdf', text: '' }
    ])
    const [first, second] = user.split('\n')
    expect(first).toMatch(/^a\.md: one two x+$/)
    expect(first).toHaveLength('a.md: '.length + 120)
    expect(second).toBe('b.pdf')
  })
  it('numbers the folders', () => {
    const { system, user } = createSortMessages({ name: 'a.pdf', text: '' }, ['Invoices', 'Trips'])
    expect(system).toContain('0: none of these fits\n1: Invoices\n2: Trips\n')
    expect(user).toBe('a.pdf')
  })
  it.each([
    ['{"folder": 2}', 1],
    ['Sure: {"folder": "1"}', 0],
    ['{"folder": 0}', -1],
    ['{"folder": 3}', -1],
    ['No idea', -1]
  ])('reads the choice in %s', (answer, expected) => {
    expect(parseFolderChoice(answer, 2)).toBe(expected)
  })
  it.each([
    { answer: '```{"folders": ["Trips", "trips", 3, "A/B"]}```', expected: ['Trips', 'A-B'] },
    { answer: '{"folders": ["Invoices 2027", "INVOICES"]}', expected: [] },
    { answer: '{"folders": "Trips"}', expected: [] },
    { answer: 'No idea', expected: [] }
  ])('reads the new folders in $answer', ({ answer, expected }) => {
    expect(parseNewFolders(answer, ['Invoices'])).toEqual(expected)
  })
  it.each([
    ['User Interviews', 'interviews 2027', true],
    ['Trips', 'Invoices', false],
    ['The A', 'The B', false]
  ])('compares %s with %s', (name, other, expected) => {
    expect(haveCommonWord(name, other)).toBe(expected)
  })
})
