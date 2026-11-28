// Generate one atomic cache per production build, including the full client bundle and fonts.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
async function files(dir) {
  const entries=await readdir(dir,{withFileTypes:true});
  return (await Promise.all(entries.map(e=>e.isDirectory()?files(path.join(dir,e.name)):path.join(dir,e.name)))).flat();
}
const build=(await readFile('.next/BUILD_ID','utf8')).trim();
const assets=(await files('.next/static')).filter(f=>!f.endsWith('.map')).map(f=>f.replace('.next','/_next'));
const referencePhotos=(await files('public/exercises')).filter(f=>f.endsWith('.webp')).map(f=>f.slice('public'.length));
const urls=['/','/demo','/training.webp','/icon-192.png','/icon-512.png','/mark.svg','/manifest.webmanifest',...assets,...referencePhotos];
await writeFile('public/sw.js',`
importScripts('/reminders-worker.js');
const NAME='forge-shell-'+${JSON.stringify(build)};
const FILES=${JSON.stringify(urls)};
self.addEventListener('install',event=>{event.waitUntil(caches.open(NAME).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(names=>Promise.all(names.filter(n=>n.startsWith('forge-shell-')&&n!==NAME).map(n=>caches.delete(n)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
  if(event.request.mode==='navigate' && ['/','/demo'].includes(url.pathname))event.respondWith(fetch(event.request).catch(()=>caches.open(NAME).then(c=>c.match(url.pathname))));
  else if(FILES.includes(url.pathname))event.respondWith(caches.open(NAME).then(c=>c.match(url.pathname)).then(r=>r||fetch(event.request)));
});
`);
console.log('Prepared offline shell with',urls.length,'local assets.');
