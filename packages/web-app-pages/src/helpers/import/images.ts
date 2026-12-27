// notes hold their images in the text, a photo in full size would make them slow
const maxSize = 1600

/** An image as data URL, not bigger than a page needs it. */
export async function toDataUrl(image: Blob) {
  const bitmap = await createImageBitmap(image)
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  // WebP keeps what is transparent
  const url = canvas.toDataURL('image/webp', 0.85)
  // Safari can't write it and makes a PNG, which is far too big for photos
  return url.startsWith('data:image/webp') || image.type !== 'image/jpeg'
    ? url
    : canvas.toDataURL('image/jpeg', 0.85)
}
