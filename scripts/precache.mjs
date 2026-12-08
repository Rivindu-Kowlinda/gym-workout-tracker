import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const files = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter((x) => x.isFile() && x.name !== 'sw.js')
  .map((x) => (x.parentPath + '/' + x.name).replace(/^.*?dist\//, '/'))
  .sort()
const hash = createHash('sha256')
for (const file of files)
  hash.update(file).update(await readFile('dist' + file))
const cache = 'formset-shell-' + hash.digest('hex').slice(0, 14)
await writeFile(
  'dist/sw.js',
  `
const CACHE=${JSON.stringify(cache)};
const FILES=${JSON.stringify(files)};
self.addEventListener('install',event=>{event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(FILES.map(url=>new Request(url,{cache:'reload'})))})())});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith('formset-shell-')&&name!==CACHE)await caches.delete(name);await self.clients.claim()})())});
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
event.respondWith((async()=>{const cache=await caches.open(CACHE);if(event.request.mode==='navigate')return await cache.match('/index.html')||fetch(event.request);return await cache.match(event.request,{ignoreVary:true})||fetch(event.request)})())});
`,
)
console.log('Offline cache includes ' + files.length + ' local files.')
