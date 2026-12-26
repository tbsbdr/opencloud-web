import { mock } from 'vitest-mock-extended'
import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { useAi } from '../../../src/composables/useAi'
import { useMovePage } from '../../../src/composables/useMovePage'
import { usePageSuggestions } from '../../../src/composables/usePageSuggestions'
import { usePlaces } from '../../../src/composables/usePlaces'
import { useTidyUpPlan } from '../../../src/composables/useTidyUpPlan'

vi.mock('../../../src/composables/useAi')
vi.mock('../../../src/composables/useMovePage')
vi.mock('../../../src/composables/usePageSuggestions')
vi.mock('../../../src/composables/usePlaces')

const space = { id: 's' } as SpaceResource
const getFile = (path: string) => {
  const name = path.split('/').pop()
  return { id: path, fileId: path, name, extension: name.split('.').pop(), path } as Resource
}
const getFolder = (path: string) => ({ ...getFile(path), isFolder: true }) as Resource
const root = getFolder('/w')
const invoices = getFolder('/w/Invoices')

describe('useTidyUpPlan', () => {
  it('sorts files into the folders that are there', async () => {
    const bill = getFile('/w/bill.pdf')
    const { plan, chat } = await createPlan({
      files: [bill, getFile('/w/other.pdf')],
      folderOf: { 'bill.pdf': 'Invoices' }
    })
    expect(plan).toEqual({
      changes: [
        {
          resource: bill,
          name: 'bill.pdf',
          folder: invoices,
          folderPath: '/w/Invoices',
          becomesShared: false
        }
      ],
      checkedCount: 2,
      totalCount: 2,
      isComplete: true
    })
    // one for the new folders, one for each file
    expect(chat).toHaveBeenCalledTimes(3)
  })
  it.each([
    { name: 'my own space', isSpaceShared: false },
    { name: 'a team space', isSpaceShared: true }
  ])('knows when more people get to see a file in $name', async ({ isSpaceShared }) => {
    const { plan } = await createPlan({
      files: [getFile('/w/bill.pdf'), getFile('/w/Untitled.ocnote')],
      folderOf: { 'bill.pdf': 'Invoices' },
      isSubfolderShared: true,
      isSpaceShared
    })
    expect(plan.changes.map(({ becomesShared }) => becomesShared)).toEqual([true, false])
  })
  it('creates a folder for more than one file', async () => {
    const files = [getFile('/w/a.pdf'), getFile('/w/b.pdf')]
    const { plan } = await createPlan({
      files,
      newFolders: ['Trips'],
      folderOf: { 'a.pdf': 'Trips', 'b.pdf': 'Trips' }
    })
    expect(plan.changes).toMatchObject([
      { folder: null, folderPath: '/w/Trips' },
      { folder: null, folderPath: '/w/Trips' }
    ])
  })
  it('creates no folder for a single file', async () => {
    const { plan } = await createPlan({
      files: [getFile('/w/a.pdf'), getFile('/w/b.pdf')],
      newFolders: ['Trips'],
      folderOf: { 'a.pdf': 'Trips' }
    })
    expect(plan.changes).toEqual([])
  })
  it('names files nobody named', async () => {
    const untitled = getFile('/w/Untitled (1).ocnote')
    const { plan } = await createPlan({ files: [untitled, getFile('/w/Plan.ocnote')] })
    expect(plan.changes).toMatchObject([
      { resource: untitled, name: 'Atlas.ocnote', folderPath: '/w' }
    ])
  })
  it('leaves out what can not be moved, hidden files and other formats', async () => {
    const { plan } = await createPlan({
      files: ['/w/locked.md', '/w/.hidden.md', '/w/photo.png', '/w/_index.ocnote'].map(getFile)
    })
    expect(plan.totalCount).toBe(0)
  })
  it('stops after 100 files and tells', async () => {
    const files = Array.from({ length: 101 }, (_, index) => getFile(`/w/${index}.pdf`))
    const { plan, onProgress } = await createPlan({ files })
    expect(plan).toMatchObject({ checkedCount: 100, totalCount: 101 })
    expect(onProgress).toHaveBeenLastCalledWith(100, 100)
  })
  it('gives up if the service does not answer', async () => {
    const files = Array.from({ length: 20 }, (_, index) => getFile(`/w/${index}.pdf`))
    const { createIt, chat } = setup({ files })
    chat.mockRejectedValue(new Error('offline'))
    await expect(createIt()).rejects.toThrow('offline')
    expect(chat.mock.calls.length).toBeLessThan(5)
  })
  it('stops asking once the dialog is closed', async () => {
    const files = Array.from({ length: 20 }, (_, index) => getFile(`/w/${index}.pdf`))
    const { createIt, chat, controller } = setup({ files })
    chat.mockImplementation(() => {
      controller.abort()
      return Promise.resolve('{}')
    })
    await expect(createIt()).rejects.toThrow()
    expect(chat).toHaveBeenCalledTimes(1)
  })
})

interface Options {
  files: Resource[]
  newFolders?: string[]
  /** the answers of the AI service by file name */
  folderOf?: Record<string, string>
  isSubfolderShared?: boolean
  isSpaceShared?: boolean
}

function setup({
  files,
  newFolders = [],
  folderOf = {},
  isSubfolderShared = false,
  isSpaceShared = false
}: Options) {
  const chat = vi.fn((system: string, user: string) => {
    if (system.includes('"folders"')) {
      return Promise.resolve(JSON.stringify({ folders: newFolders }))
    }
    const name = folderOf[user.split(':')[0]]
    const number = name ? new RegExp(`^(\\d+): ${name}$`, 'm').exec(system)[1] : 0
    return Promise.resolve(`{"folder": ${number}}`)
  })
  vi.mocked(useAi).mockReturnValue({ chat } as unknown as ReturnType<typeof useAi>)
  vi.mocked(useMovePage).mockReturnValue(
    mock<ReturnType<typeof useMovePage>>({ canMove: ({ name }) => name !== 'locked.md' })
  )
  vi.mocked(usePageSuggestions).mockReturnValue(
    mock<ReturnType<typeof usePageSuggestions>>({
      readText: () => Promise.resolve('Text'),
      suggestTitle: () => Promise.resolve('Atlas')
    })
  )
  const subfolder = isSubfolderShared ? { ...invoices, shareTypes: [3] } : invoices
  const listings = [
    { space, folder: root, children: [invoices, ...files], isShared: isSpaceShared },
    { space, folder: subfolder, children: [], isShared: isSpaceShared || isSubfolderShared }
  ]
  vi.mocked(usePlaces).mockReturnValue(
    mock<ReturnType<typeof usePlaces>>({
      listTree: () => Promise.resolve({ listings, isComplete: true }),
      canWriteIn: () => true
    })
  )
  let result: ReturnType<typeof useTidyUpPlan>
  getComposableWrapper(() => {
    result = useTidyUpPlan()
  })
  const controller = new AbortController()
  const onProgress = vi.fn()
  const createIt = () => result.createPlan(space, '/w', { signal: controller.signal, onProgress })
  return { createIt, chat, controller, onProgress }
}

async function createPlan(options: Options) {
  const { createIt, ...rest } = setup(options)
  return { plan: await createIt(), ...rest }
}
