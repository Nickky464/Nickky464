import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
const root=process.cwd();
const mime={".html":"text/html",".svg":"image/svg+xml",".css":"text/css",".js":"text/javascript"};
const server=http.createServer(async(req,res)=>{
  let pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
  if(pathname==="/") pathname="/preview.html";
  const file=path.join(root,pathname);
  try { const body=await fs.readFile(file);res.writeHead(200,{"Content-Type":mime[path.extname(file)]||"application/octet-stream"});res.end(body); }
  catch {res.writeHead(404);res.end("Not found");}
});
server.listen(4173,"127.0.0.1",()=>console.log("Preview: http://localhost:4173"));
