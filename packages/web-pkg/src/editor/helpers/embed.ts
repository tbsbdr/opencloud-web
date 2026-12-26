export interface Embed {
  /** Who learns about the reader once it gets loaded. */
  provider: string
  src: string
}

const videoId = /^[\w-]+$/

function getYouTubeId({ hostname, pathname, searchParams }: URL) {
  if (hostname === 'youtu.be') {
    return pathname.slice(1)
  }
  const [, kind, id] = pathname.split('/')
  return ['embed', 'live', 'shorts'].includes(kind) ? id : searchParams.get('v')
}

/** The player or map behind the address of a website, for the few that may show up in a note. */
export function getEmbed(address: string): Embed | null {
  if (!URL.canParse(address)) {
    return null
  }
  const url = new URL(address)
  url.hostname = url.hostname.replace(/^(www|m)\./, '')

  if (['youtube.com', 'youtube-nocookie.com', 'youtu.be'].includes(url.hostname)) {
    const id = getYouTubeId(url)
    return videoId.test(id ?? '')
      ? { provider: 'YouTube', src: `https://www.youtube-nocookie.com/embed/${id}` }
      : null
  }
  if (['vimeo.com', 'player.vimeo.com'].includes(url.hostname)) {
    const id = url.pathname.match(/^\/(?:video\/)?(\d+)/)?.[1]
    return id ? { provider: 'Vimeo', src: `https://player.vimeo.com/video/${id}` } : null
  }
  if (url.hostname === 'openstreetmap.org' && url.pathname === '/export/embed.html') {
    return {
      provider: 'OpenStreetMap',
      src: `https://www.openstreetmap.org/export/embed.html${url.search}`
    }
  }
  return null
}
