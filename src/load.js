// Keep a cold edge or transient request failure from stranding the title screen.
const pending = []
let active = 0
function next() {
  while (active < 4 && pending.length) {
    active++
    pending
      .shift()()
      .finally(() => {
        active--
        next()
      })
  }
}
async function attempt(url, read) {
  for (let i = 0; i < 4; i++) {
    try {
      return await read(i ? url + '?retry=' + i : url)
    } catch (cause) {
      if (i === 3) throw new Error('Could not load ' + url + '. Reload to try again.', { cause })
      await new Promise((resolve) => setTimeout(resolve, 375 * 2 ** i + Math.random() * 250))
    }
  }
}
export function assetRequest(url, read) {
  return new Promise((resolve, reject) => {
    pending.push(() => attempt(url, read).then(resolve, reject))
    next()
  })
}
