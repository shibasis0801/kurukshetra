// The CSS stage rotates clockwise in a tall viewport. Keep the scene, hit
// testing, pointer lock and drag gestures in the same landscape coordinates.
export const stage = {
  width: 0,
  height: 0,
  rotated: false,
  measure() {
    const w = document.body.clientWidth,
      h = document.body.clientHeight,
      rotated = matchMedia('(orientation: portrait)').matches && innerHeight > innerWidth
    const changed = w !== this.width || h !== this.height || rotated !== this.rotated
    this.width = w
    this.height = h
    this.rotated = rotated
    return changed
  },
  point(x, y) {
    return this.rotated ? { x: y, y: this.height - x } : { x, y }
  },
}

// Android can lock the screen in fullscreen. Embedded browsers, iOS and
// users who exit fullscreen retain exactly the same layout via CSS.
export async function requestLandscape() {
  if (!matchMedia('(pointer:coarse)').matches || !screen.orientation?.lock) return
  if (!document.fullscreenElement && document.fullscreenEnabled) {
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    } catch {}
  }
  try {
    await screen.orientation.lock('landscape')
  } catch {}
}
