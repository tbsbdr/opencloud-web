import type { DocxImage } from './images'
import { escapeXml } from './xml'

const relationTypes = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const packageTypes = 'http://schemas.openxmlformats.org/package/2006'
const documentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml'
const xmlHead = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const namespaces =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  `xmlns:r="${relationTypes}" ` +
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'

const styles = [
  ...[36, 30, 26, 24, 22, 22].map(
    (size, index) =>
      `<w:style w:type="paragraph" w:styleId="Heading${index + 1}"><w:name w:val="heading ${index + 1}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="${index}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr></w:style>`
  ),
  '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="12" w:space="8" w:color="999999"/></w:pBdr><w:ind w:left="360"/></w:pPr><w:rPr><w:i/></w:rPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="19"/></w:rPr></w:style>'
].join('')
const stylesXml = `${xmlHead}<w:styles ${namespaces}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${styles}</w:styles>`

function abstractNumbering(id: number, format: 'bullet' | 'decimal') {
  const levels = Array.from({ length: 9 }, (_, level) => {
    const text = format === 'bullet' ? '•◦▪'[level % 3] : `%${level + 1}.`
    return `<w:lvl w:ilvl="${level}"><w:start w:val="1"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${(level + 1) * 420}" w:hanging="360"/></w:pPr></w:lvl>`
  })
  return `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="hybridMultilevel"/>${levels.join('')}</w:abstractNum>`
}

/** The files of a Word document around its content, and what the content refers to in them. */
export async function createDocxPackage() {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  const relations = [
    `<Relationship Id="styles" Type="${relationTypes}/styles" Target="styles.xml"/>`,
    `<Relationship Id="numbering" Type="${relationTypes}/numbering" Target="numbering.xml"/>`
  ]
  const numberings = ['<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>']

  function addRelation(type: string, target: string, attributes = '') {
    const id = `relation${relations.length}`
    relations.push(
      `<Relationship Id="${id}" Type="${relationTypes}/${type}" Target="${target}"${attributes}/>`
    )
    return id
  }
  /** Resolves the id the content links with. */
  function addLink(url: string) {
    return addRelation('hyperlink', escapeXml(url), ' TargetMode="External"')
  }
  function addImage({ data, extension }: DocxImage) {
    const name = `media/image${relations.length}.${extension}`
    zip.file(`word/${name}`, data, { base64: true })
    return addRelation('image', name)
  }
  /** Every numbered list counts on its own. */
  function addNumbering(level: number, start: number) {
    const id = numberings.length + 1
    numberings.push(
      `<w:num w:numId="${id}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="${level}"><w:startOverride w:val="${start}"/></w:lvlOverride></w:num>`
    )
    return id
  }

  function toBlob(content: string): Promise<Blob> {
    zip.file(
      '[Content_Types].xml',
      `${xmlHead}<Types xmlns="${packageTypes}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="${documentType}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${documentType}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${documentType}.numbering+xml"/></Types>`
    )
    zip.file(
      '_rels/.rels',
      `${xmlHead}<Relationships xmlns="${packageTypes}/relationships"><Relationship Id="document" Type="${relationTypes}/officeDocument" Target="word/document.xml"/></Relationships>`
    )
    zip.file(
      'word/_rels/document.xml.rels',
      `${xmlHead}<Relationships xmlns="${packageTypes}/relationships">${relations.join('')}</Relationships>`
    )
    zip.file('word/styles.xml', stylesXml)
    zip.file(
      'word/numbering.xml',
      `${xmlHead}<w:numbering ${namespaces}>${abstractNumbering(0, 'bullet')}${abstractNumbering(1, 'decimal')}${numberings.join('')}</w:numbering>`
    )
    zip.file(
      'word/document.xml',
      `${xmlHead}<w:document ${namespaces}><w:body>${content}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`
    )
    return zip.generateAsync({ type: 'blob', mimeType: `${documentType}.document` })
  }

  return { addLink, addImage, addNumbering, toBlob }
}

export type DocxPackage = Awaited<ReturnType<typeof createDocxPackage>>

/** The numbering all lists with bullets share. */
export const bulletNumbering = 1
