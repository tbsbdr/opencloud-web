import { extractNameWithoutExtension, type Resource } from '@opencloud-eu/web-client'

/** A page created in this browser that nobody named or sorted yet. */
export interface NewPage {
  fileId: string
  spaceId: string
  /** whether nobody chose the folder it is in */
  needsPlace: boolean
}

const maxPages = 50

// by account, others may use the browser as well
function getStorageKey(userId: string) {
  return `oc_pagesNew_${userId}`
}

export function getNewPages(userId: string): NewPage[] {
  try {
    const pages = JSON.parse(localStorage.getItem(getStorageKey(userId)))
    return Array.isArray(pages) ? pages : []
  } catch {
    return []
  }
}

function setNewPages(userId: string, pages: NewPage[]) {
  localStorage.setItem(getStorageKey(userId), JSON.stringify(pages.slice(-maxPages)))
}

export function addNewPage(userId: string, page: NewPage) {
  removeNewPage(userId, page.fileId)
  setNewPages(userId, [...getNewPages(userId), page])
}

export function removeNewPage(userId: string, fileId: string) {
  const pages = getNewPages(userId)
  const others = pages.filter((page) => page.fileId !== fileId)
  if (others.length !== pages.length) {
    setNewPages(userId, others)
  }
}

/** For when a page moved to another space, it has another id there. Somebody chose that place. */
export function replaceNewPage(userId: string, fileId: string, copy: Omit<NewPage, 'needsPlace'>) {
  if (getNewPages(userId).some((page) => page.fileId === fileId)) {
    removeNewPage(userId, fileId)
    addNewPage(userId, { ...copy, needsPlace: false })
  }
}

export function forgetNewPages(userId: string) {
  setNewPages(userId, [])
}

/** Whether nobody gave the page a name yet, also for numbered ones like "Untitled (2)". */
export function isUntitled(page: Resource, placeholders: string[]) {
  const title = extractNameWithoutExtension(page).replace(/\s*\(\d+\)$/, '')
  return placeholders.some((placeholder) => placeholder.toLowerCase() === title.toLowerCase())
}
