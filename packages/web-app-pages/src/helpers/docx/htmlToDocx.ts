import { blocks, paragraph } from './blocks'
import { createDocxPackage } from './docxPackage'
import { imageXml, loadImage as loadImageInBrowser } from './images'
import { textRuns } from './inline'

/** The HTML of a page as Word document with native headings, lists, tables, links and images. */
export async function htmlToDocx(title: string, html: string, loadImage = loadImageInBrowser) {
  const docx = await createDocxPackage()
  const { body } = new DOMParser().parseFromString(html, 'text/html')

  // a card shows its title and its address below each other
  body
    .querySelectorAll('[data-link-card] strong')
    .forEach((title) => title.after(document.createElement('br')))

  const images = new Map<Element, string>()
  for (const element of Array.from(body.querySelectorAll('img'))) {
    try {
      const image = await loadImage(element.getAttribute('src'))
      const relationId = docx.addImage(image)
      images.set(element, imageXml(element, image, { id: images.size + 1, relationId }))
    } catch (error) {
      // the text is worth more than one image, its description stays
      console.error(error)
    }
  }

  // a document that brings its own title doesn't need a second one
  const isTitled = body.firstElementChild?.tagName === 'H1'
  const heading = isTitled ? '' : paragraph(textRuns(title), { style: 'Heading1', marks: [] })
  const content = heading + blocks({ docx, images }, body, { marks: [] })
  // Word makes one table of two that follow each other
  return docx.toBlob(content.replaceAll('</w:tbl><w:tbl>', '</w:tbl><w:p/><w:tbl>'))
}
