import type { Resource, SpaceResource } from '@opencloud-eu/web-client'
import { useSpacesStore } from '@opencloud-eu/web-pkg'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import { usePlaces } from '../../../src/composables/usePlaces'
import { getPlaceLabel } from '../../../src/helpers/places'

const personal = {
  id: 'p',
  driveType: 'personal',
  name: 'Admin',
  isOwner: () => true
} as unknown as SpaceResource
const team = { id: 't', driveType: 'project', name: 'Team' } as SpaceResource
const disabled = { id: 'd', driveType: 'project', name: 'Old', disabled: true } as SpaceResource

function folder(path: string, options: Partial<Resource> & { canWrite?: boolean } = {}) {
  const { canWrite = true, ...rest } = options
  const name = path.split('/').pop()
  return { path, name, isFolder: true, canUpload: () => canWrite, ...rest } as Resource
}
const file = (path: string) =>
  ({ path, name: path.split('/').pop(), extension: 'ocnote' }) as Resource

describe('usePlaces', () => {
  it('lists the folders the user can write in, the own space first', async () => {
    const { listPlaces } = setup({
      'p:/': [
        folder('/'),
        folder('/b'),
        folder('/a'),
        file('/Plan.ocnote'),
        file('/_index.ocnote')
      ],
      'p:/a': [folder('/a')],
      'p:/b': [folder('/b', { canWrite: false })],
      't:/': [folder('/'), folder('/Rollout')],
      't:/Rollout': [folder('/Rollout')]
    })
    const { places, isComplete } = await listPlaces(team)
    expect(places.map(getPlaceLabel)).toEqual([
      'Team',
      'Team › Rollout',
      'Personal',
      'Personal › a'
    ])
    expect(places[2].pages).toEqual(['Plan'])
    expect(isComplete).toBe(true)
  })
  it('leaves out vaults, hidden folders and those that can not be read', async () => {
    const { listPlaces, webdav } = setup({
      'p:/': [folder('/'), folder('/v', { isInVault: true }), folder('/.pages'), folder('/gone')],
      't:/': [folder('/', { isInVault: true }), folder('/x')]
    })
    const { places } = await listPlaces(personal)
    expect(places.map(getPlaceLabel)).toEqual(['Personal'])
    expect(webdav.listFiles).toHaveBeenCalledTimes(3)
  })
  it('does not let other spaces hide the folders of the own one', async () => {
    const names = Array.from({ length: 200 }, (_, index) => `/f${index}`)
    const { listPlaces } = setup({
      'p:/': [folder('/'), ...names.map((name) => folder(name))],
      't:/': [folder('/'), folder('/a')],
      't:/a': [folder('/a'), folder('/a/b')],
      't:/a/b': [folder('/a/b')]
    })
    const { places, isComplete } = await listPlaces(team)
    expect(places.map(getPlaceLabel)).toContain('Team › a › b')
    expect(isComplete).toBe(false)
  })
  it('knows which folders others can see', async () => {
    const { listPlaces } = setup({
      'p:/': [folder('/'), folder('/a'), folder('/b')],
      'p:/a': [folder('/a', { shareTypes: [0] }), folder('/a/x')],
      'p:/a/x': [folder('/a/x')],
      'p:/b': [folder('/b')],
      't:/': [folder('/')]
    })
    const { places } = await listPlaces(personal)
    expect(places.filter(({ isShared }) => isShared).map(getPlaceLabel)).toEqual([
      'Personal › a',
      'Personal › a › x',
      'Team'
    ])
  })
  it('only offers the folders of a share in it', async () => {
    const share = { id: 's', driveType: 'share', name: 'Shared' } as SpaceResource
    const { listPlaces } = setup({ 's:/': [folder('/')], 'p:/': [folder('/')] })
    const { places } = await listPlaces(share)
    expect(places.map(getPlaceLabel)).toEqual(['Shared'])
  })
  it.each([
    { name: 'many', children: Array.from({ length: 200 }, (_, i) => `/f${i}`), expected: 150 },
    { name: 'deep', children: [], isDeep: true, expected: 5 }
  ])('tells if there are too $name folders', async ({ children, isDeep, expected }) => {
    const { listTree, webdav } = setup({})
    webdav.listFiles.mockImplementation((_space, { path }) => {
      const subfolders = isDeep ? [`${path}/x`] : path === '/' ? children : []
      return Promise.resolve({
        resource: folder(path),
        children: subfolders.map((child) => folder(child))
      })
    })
    const { listings, isComplete } = await listTree([{ space: personal, path: '/' }])
    expect(listings).toHaveLength(expected)
    expect(isComplete).toBe(false)
  })
})

/** `lists` has the folder itself first, by space and path */
function setup(lists: Record<string, Resource[]>) {
  const mocks = defaultComponentMocks()
  const webdav = vi.mocked(mocks.$clientService.webdav)
  webdav.listFiles.mockImplementation(({ id }, { path }) => {
    const list = lists[`${id}:${path}`]
    return list
      ? Promise.resolve({ resource: list[0], children: list.slice(1) })
      : Promise.reject(new Error())
  })
  let result: ReturnType<typeof usePlaces>
  getComposableWrapper(
    () => {
      useSpacesStore().spaces = [personal, team, disabled]
      result = usePlaces()
    },
    { mocks, provide: mocks }
  )
  return { ...result, webdav }
}
