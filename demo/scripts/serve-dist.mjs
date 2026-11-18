import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(fileURLToPath(new URL('../dist/',import.meta.url)));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.png':'image/png','.jpg':'image/jpeg','.glb':'model/gltf-binary','.md':'text/plain; charset=utf-8'};
const server=createServer(async(req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const candidate=path.resolve(root,'.'+pathname);if(candidate!==root&&!candidate.startsWith(root+path.sep)){res.writeHead(403);res.end('Forbidden');return;}let file=candidate;try{if((await stat(file)).isDirectory())file=path.join(file,'index.html');}catch{res.writeHead(404);res.end('Not found');return;}const data=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(data);}catch{res.writeHead(400);res.end('Bad request');}});
server.listen(4173,'127.0.0.1',()=>console.log('Galaa Square local preview: http://127.0.0.1:4173/'));
