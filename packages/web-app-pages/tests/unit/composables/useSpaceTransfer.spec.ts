import { mock } from 'vitest-mock-extended'
import { HttpError, Resource, SpaceResource } from '@opencloud-eu/web-client'
import type { GetFileContentsResponse } from '@opencloud-eu/web-client/webdav'
import { defaultComponentMocks, getComposableWrapper } from '@opencloud-eu/web-test-helpers'
import type { PageMeta } from '../../../src/helpers/folderMeta'
import { useFolderMeta } from '../../../src/composables/useFolderMeta'
import { useSpaceTransfer } from '../../../src/composables/useSpaceTransfer'

vi.mock('../../../src/composables/useFolderMeta')

const space = { id: 's' } as SpaceResource
const team = { id: 't' } as SpaceResource
const page = {
  id: 's!p',
  fileId: 's!p',
  storageId: 's',
  path: '/Untitled.ocnote',
  etag: 'e1'
} as Resource
const copy = {
  id: 't!c',
  fileId: 't!c',
  storageId: 't',
  path: '/Rollout/Plan.ocnote',
  etag: 'c1'
} as Resource
const options = { space, page, targetSpace: team, path: copy.path }
const comments = { source: '/.pages/comments-s_p.json', target: '/.pages/comments-t_c.json' }

describe('useSpaceTransfer', () => {
  describe('transfer', () => {
    it('opens the copy before the original goes', async () => {
      const { transfer, webdav } = setup()
      const follow = vi.fn(() => {
        expect(webdav.deleteFile).not.toHaveBeenCalled()
        return Promise.resolve(true)
      })
      const result = await transfer(options, follow)
      expect(webdav.copyFiles).toHaveBeenCalledExactlyOnceWith(space, { path: page.path }, team, {
        path: copy.path
      })
      expect(follow).toHaveBeenCalledExactlyOnceWith(copy)
      expect(webdav.deleteFile).toHaveBeenCalledExactlyOnceWith(space, { path: page.path })
      expect(result).toMatchObject({ copy, extras: [] })
    })
    it('takes comments, icon and cover along', async () => {
      const { transfer, webdav, updateMeta } = setup({
        hasComments: true,
        meta: { icon: '🚀', cover: 'file:s!cover' }
      })
      const { extras } = await transfer(options, follows())
      expect(webdav.copyFiles).toHaveBeenCalledWith(
        space,
        { path: comments.source },
        team,
        { path: comments.target },
        { overwrite: true }
      )
      expect(extras).toEqual([comments.target, expect.stringMatching(/^\/\.pages\/cover-.+\.png$/)])
      const folderMeta = { order: [] as string[], pages: {} }
      updateMeta.mock.calls[0][2](folderMeta)
      expect(updateMeta.mock.calls[0].slice(0, 2)).toEqual([team, '/Rollout'])
      expect(folderMeta.pages).toEqual({ 't!c': { icon: '🚀', cover: 'file:t!cover' } })
    })
    it('copies nothing if the comments can not be read', async () => {
      const { transfer, webdav } = setup({ commentsStatus: 500 })
      await expect(transfer(options, vi.fn())).rejects.toThrow()
      expect(webdav.copyFiles).not.toHaveBeenCalled()
    })
    it('keeps the original and removes the copy if the page changed meanwhile', async () => {
      const { transfer, webdav } = setup({ etags: ['e1', 'e2'] })
      const follow = vi.fn()
      await expect(transfer(options, follow)).rejects.toThrow()
      expect(follow).not.toHaveBeenCalled()
      expect(webdav.deleteFile).toHaveBeenCalledExactlyOnceWith(team, { path: copy.path })
    })
    it.each([
      { name: 'somebody wrote', setupOptions: { etags: ['e1', 'e1', 'e2'] }, hasFollowed: true },
      {
        name: 'somebody commented',
        setupOptions: { hasComments: true, commentsEtags: ['1', '1', '1', '2'] },
        hasFollowed: true
      },
      { name: 'the user stayed', setupOptions: {}, hasFollowed: false }
    ])('keeps both if $name until the copy opened', async ({ setupOptions, hasFollowed }) => {
      const { transfer, webdav } = setup(setupOptions)
      const follow = vi.fn().mockResolvedValue(hasFollowed)
      await expect(transfer(options, follow)).rejects.toThrow('both places')
      expect(follow).toHaveBeenCalledTimes(1)
      expect(webdav.deleteFile).not.toHaveBeenCalled()
    })
    it('tells that there are two if the original can not go', async () => {
      const { transfer, webdav } = setup()
      webdav.deleteFile.mockRejectedValue(new Error('locked'))
      await expect(transfer(options, follows())).rejects.toThrow('both places')
      expect(webdav.deleteFile).toHaveBeenCalledTimes(1)
    })
    it('removes a copy it can not find out more about', async () => {
      const { transfer, webdav } = setup()
      const getFileInfo = webdav.getFileInfo.getMockImplementation()
      webdav.getFileInfo.mockImplementation((target, resource) =>
        resource.path === copy.path ? Promise.reject(new Error()) : getFileInfo(target, resource)
      )
      await expect(transfer(options, follows())).rejects.toThrow()
      expect(webdav.deleteFile).toHaveBeenCalledExactlyOnceWith(team, { path: copy.path })
    })
  })

  describe('undoTransfer', () => {
    const result = { space, page, targetSpace: team, copy, extras: [comments.target] }

    it('takes the original out of the trash and leaves nothing behind', async () => {
      const { undoTransfer, webdav } = setup()
      const follow = follows()
      await undoTransfer(result, follow)
      expect(webdav.restoreFile).toHaveBeenCalledExactlyOnceWith(
        space,
        { id: 'p' },
        { path: page.path }
      )
      expect(webdav.putFileContents).not.toHaveBeenCalled()
      expect(follow).toHaveBeenCalledExactlyOnceWith(page)
      expect(webdav.deleteFile.mock.calls).toEqual([
        [team, { path: copy.path }],
        [team, { path: comments.target }]
      ])
    })
    it('keeps what got written into the copy', async () => {
      const { undoTransfer, webdav } = setup({ hasComments: true })
      await undoTransfer({ ...result, copy: { ...copy, etag: 'c0' } }, follows())
      expect(webdav.putFileContents).toHaveBeenCalledExactlyOnceWith(space, {
        path: page.path,
        content: 'new text',
        overwrite: true
      })
      expect(webdav.copyFiles).toHaveBeenCalledExactlyOnceWith(
        team,
        { path: comments.target },
        space,
        { path: comments.source },
        { overwrite: true }
      )
    })
    it('keeps the copy if the user stays in it', async () => {
      const { undoTransfer, webdav } = setup()
      const follow = vi.fn().mockResolvedValue(false)
      await expect(undoTransfer(result, follow)).rejects.toThrow('both places')
      expect(webdav.deleteFile).not.toHaveBeenCalled()
    })
    it('keeps the copy if the original can not come back', async () => {
      const { undoTransfer, webdav } = setup()
      webdav.restoreFile.mockRejectedValue(new Error())
      await expect(undoTransfer(result, vi.fn())).rejects.toThrow()
      expect(webdav.deleteFile).not.toHaveBeenCalled()
    })
  })
})

const follows = () => vi.fn().mockResolvedValue(true)

function setup({
  hasComments = false,
  commentsEtags = ['1'],
  commentsStatus = 404,
  etags = ['e1'],
  meta
}: {
  hasComments?: boolean
  /** the last one stays */
  commentsEtags?: string[]
  commentsStatus?: number
  /** of the original, the last one stays */
  etags?: string[]
  meta?: PageMeta
} = {}) {
  const updateMeta = vi.fn().mockResolvedValue(undefined)
  vi.mocked(useFolderMeta).mockReturnValue(
    mock<ReturnType<typeof useFolderMeta>>({
      updateMeta,
      getMeta: () => ({ order: [], pages: meta ? { [page.fileId]: meta } : {} })
    })
  )
  const mocks = defaultComponentMocks()
  const webdav = vi.mocked(mocks.$clientService.webdav)
  const remainingEtags = [...etags]
  const remainingCommentsEtags = [...commentsEtags]
  webdav.getFileContents.mockResolvedValue({ body: 'new text' } as GetFileContentsResponse)
  webdav.getFileInfo.mockImplementation((_space, { path: givenPath, fileId }) => {
    const pathById = fileId === copy.fileId ? copy.path : '/.pages/cover-1.png'
    const path = fileId ? pathById : givenPath
    if (path === page.path) {
      const etag = remainingEtags.length > 1 ? remainingEtags.shift() : remainingEtags[0]
      return Promise.resolve({ ...page, etag } as Resource)
    }
    if (path.includes('comments-') && !hasComments) {
      return Promise.reject(new HttpError('', mock<Response>(), commentsStatus))
    }
    if (path.includes('comments-')) {
      const [etag] =
        remainingCommentsEtags.length > 1
          ? remainingCommentsEtags.splice(0, 1)
          : remainingCommentsEtags
      return Promise.resolve({ path, etag } as Resource)
    }
    const cover = { fileId: 't!cover', path, extension: 'png' } as Resource
    return Promise.resolve(path === copy.path ? copy : cover)
  })
  let result: ReturnType<typeof useSpaceTransfer>
  getComposableWrapper(
    () => {
      result = useSpaceTransfer()
    },
    { mocks, provide: mocks }
  )
  return { ...result, webdav, updateMeta }
}
