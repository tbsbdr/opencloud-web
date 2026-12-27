import { expect, Locator, Page } from '@playwright/test'

const closeTextEditorOrViewerButton = '#app-top-bar-close'
const saveTextEditorOrViewerButton = '#app-save-action'
const texEditor = '.text-editor-provider'
const pdfViewer = '#pdf-viewer'
const imageViewer = '.stage'
const textEditorContent = '.tiptap.ProseMirror'
const collaborationCursorLabel = '.collaboration-cursor__label'
const saveConflictDialog = '.oc-modal'
const filesListUrl = /.*\/files\/(spaces|shares|link|search)\/.*/
const errorNotification = '.oc-notification-message-danger'
const slashMenuItem = '.text-editor-slash-menu__item'
const filePickerFrame = '.file-picker-modal iframe'
const fileCard = '.text-editor-file-card'
const yjsStatusIndicator = '[data-test-yjs-status]'
const notification = '.oc-notification-message:not(.oc-notification-message-danger)'
const saveConflictDialogButtons: Record<string, string> = {
  Save: '.oc-modal-body-actions-confirm',
  "Don't Save": '.oc-modal-body-actions-secondary',
  Cancel: '.oc-modal-body-actions-cancel'
}

export const close = async (page: Page) => {
  const navigationPromise = page.waitForURL(filesListUrl)
  await page.locator(closeTextEditorOrViewerButton).click()
  // unsaved changes block the navigation until the save conflict dialog is resolved
  await Promise.race([navigationPromise, page.locator(saveConflictDialog).waitFor()])
}

export const save = async (page: Page): Promise<unknown> => {
  return await Promise.all([
    page.waitForResponse((res) => res.request().method() === 'PUT' && res.status() === 204),
    page.locator(saveTextEditorOrViewerButton).click()
  ])
}

export const saveExpectingConflict = async (page: Page): Promise<unknown> => {
  return await Promise.all([
    page.waitForResponse((res) => res.request().method() === 'PUT' && res.status() === 412),
    page.locator(saveTextEditorOrViewerButton).click()
  ])
}

export const fileViewerLocator = ({
  page,
  fileViewerType
}: {
  page: Page
  fileViewerType: string
}): Locator => {
  switch (fileViewerType) {
    case 'text-editor':
      return page.locator(texEditor)
    case 'pdf-viewer':
      return page.locator(pdfViewer)
    case 'media-viewer':
      return page.locator(imageViewer)
    default:
      throw new Error(`${fileViewerType} not implemented`)
  }
}

export const saveButtonLocator = (page: Page): Locator => page.locator(saveTextEditorOrViewerButton)

export const textEditorContentLocator = (page: Page): Locator => page.locator(textEditorContent)

export const errorNotificationLocator = (page: Page, message?: string): Locator =>
  message
    ? page.locator(errorNotification, { hasText: message }).first()
    : page.locator(errorNotification).first()

export const notificationLocator = (page: Page, message: string): Locator =>
  page.locator(notification, { hasText: message }).first()

export const yjsStatusIndicatorLocator = (page: Page): Locator => page.locator(yjsStatusIndicator)

export const yjsStatusLocator = (page: Page, status: string): Locator =>
  page.locator(`[data-test-yjs-status="${status}"]`)

export const collaborationCaretLocator = (page: Page, displayName: string): Locator =>
  page.locator(collaborationCursorLabel, { hasText: displayName })

export const countTextOccurrences = async (locator: Locator, text: string): Promise<number> =>
  (await locator.innerText()).split(text).length - 1

export const resolveSaveConflict = async (page: Page, action: string): Promise<void> => {
  const button = saveConflictDialogButtons[action]
  if (!button) {
    throw new Error(`save conflict dialog action "${action}" not implemented`)
  }

  const dialog = page.locator(saveConflictDialog)
  await expect(dialog).toBeVisible()

  if (action === 'Cancel') {
    await dialog.locator(button).click()
    await expect(dialog).not.toBeVisible()
    return
  }

  const navigationPromise = page.waitForURL(filesListUrl)
  await dialog.locator(button).click()
  await navigationPromise
  await page.locator('#app-loading-spinner').waitFor({ state: 'detached' })
}

export const fileCardLocator = (page: Page, name: string): Locator =>
  page.locator(fileCard, { hasText: name })

export const insertFileFromCloud = async (page: Page, name: string): Promise<void> => {
  await page.locator(textEditorContent).press('ControlOrMeta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('/attachment')
  await page.locator(slashMenuItem, { hasText: 'File from cloud' }).click()
  await page
    .frameLocator(filePickerFrame)
    .locator(`[data-test-resource-name="${name}"]`)
    .first()
    .click()
  await fileCardLocator(page, name).waitFor()
}

export const toggleFilePreview = async (
  page: Page,
  name: string,
  action: 'hides' | 'shows'
): Promise<void> => {
  const button = action === 'hides' ? 'Hide preview' : 'Show preview'
  await fileCardLocator(page, name).getByRole('button', { name: button }).click()
}

/** An image element also exists while its source is broken, only a loaded one has a size. */
export const hasLoadedImagePreview = (page: Page, name: string): Promise<boolean> =>
  fileCardLocator(page, name)
    .getByRole('img', { name })
    .evaluateAll((images: HTMLImageElement[]) =>
      images.some(({ complete, naturalWidth }) => complete && naturalWidth > 0)
    )
