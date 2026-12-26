import { escapeXml } from './xml'

export interface DocxImage {
  /** base64 */
  data: string
  extension: 'png' | 'jpeg'
  width: number
  height: number
}

// the unit of images, 914400 per inch
const pixel = 9525
// what fits between the margins of the page
const maxWidth = 6120000
const maxHeight = 9250000

/** Word doesn't know WebP and SVG, so all but PNG and JPEG gets drawn again. */
export async function loadImage(src: string): Promise<DocxImage> {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = src
  await image.decode()
  const { naturalWidth: width, naturalHeight: height } = image
  const original = src.match(/^data:image\/(png|jpeg);base64,(.+)$/)
  if (original) {
    return { data: original[2], extension: original[1] as DocxImage['extension'], width, height }
  }
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  canvas.getContext('2d').drawImage(image, 0, 0)
  return { data: canvas.toDataURL('image/png').split(',')[1], extension: 'png', width, height }
}

/** The image in the size the page shows it, `relationId` tells where its data is. */
export function imageXml(
  element: HTMLImageElement,
  image: DocxImage,
  { id, relationId }: { id: number; relationId: string }
) {
  const shownWidth =
    parseInt(element.getAttribute('width') || element.style.width, 10) || image.width
  const ratio = image.height / image.width
  const width = Math.min(shownWidth * pixel, maxWidth, maxHeight / ratio)
  const size = `cx="${Math.round(width)}" cy="${Math.round(width * ratio)}"`
  const names = `id="${id}" name="image${id}" descr="${escapeXml(element.alt)}"`
  return (
    `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${size}/><wp:docPr ${names}/>` +
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>' +
    `<pic:nvPicPr><pic:cNvPr ${names}/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${relationId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
    '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
  )
}
