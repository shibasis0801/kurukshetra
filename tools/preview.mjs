// Local-only development server. Serve the last completed release throughout a build.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
const root = path.resolve('dist')
const port = Number(process.env.PORT || 4178)
const watch = `<script>
(async function(){
 let key=document.querySelector('script[type=module]').getAttribute('src')
 let fail=0
 async function poll(){
  try{
   const view=window.game?.report?.()
   let r=await fetch('/__revision',{cache:'no-store',headers:{'X-Preview-Build':key,'X-Preview-State':[view?.state||'loading',document.visibilityState,view?.fighter||'',view?.fps||0,innerWidth,innerHeight,document.hasFocus()?'focused':'background'].join('/')}})
   if(r.ok){let next=await r.text(); if(next && next!==key){window.game?.persist?.();location.reload();return}}
  }catch{}
  setTimeout(poll,1200)
 }
 poll()
})()
</script>`
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.jpg': 'image/jpeg',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.webmanifest': 'application/manifest+json',
  '.webm': 'audio/webm',
  '.json': 'application/json',
}
let current
const server = createServer(async (req, res) => {
  try {
    const p = new URL(req.url, 'http://127.0.0.1').pathname
    if (p === '/__preview') {
      res.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' })
      res.end(JSON.stringify(current || {}))
      return
    }
    const revision = p === '/__revision'
    if (revision && req.headers['x-preview-build'])
      current = {
        time: new Date().toISOString(),
        build: req.headers['x-preview-build'],
        window: req.headers['x-preview-state'],
      }
    const file = path.resolve(root, p === '/' || revision ? 'index.html' : '.' + p)
    if (!file.startsWith(root + '/')) throw Error('Outside root')
    const tag = (await stat(file)).mtimeMs.toString()
    if (!revision && req.headers['if-none-match'] === tag) {
      res.writeHead(304)
      res.end()
      return
    }
    let contents = await readFile(file)
    if (revision) {
      const key = contents.toString().match(/src="(main-[^"]+.js)"/)?.[1] || ''
      res.writeHead(200, { 'Cache-Control': 'no-store' })
      res.end(key)
      return
    }
    if (file.endsWith('.html')) contents = contents.toString().replace('</body>', watch + '</body>')
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      ETag: tag,
    })
    res.end(contents)
  } catch {
    res.writeHead(404)
    res.end('Not found')
  }
})
server.listen(port, '127.0.0.1', () => console.log('Live preview on http://127.0.0.1:' + port + '/'))
