import { fitWithin } from './pageTree'

/** Downscaled data URL of an image, for embedding in a page; PNGs become WebP, photos JPEG. */
export async function downscaledDataUrl(image: Blob) {
  const bitmap = await createImageBitmap(image)
  const { width, height } = fitWithin(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height)
  return canvas.toDataURL(image.type === 'image/png' ? 'image/webp' : 'image/jpeg', 0.85)
}
