import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,rm,mkdir,symlink} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import http from "node:http";
import {once} from "node:events";
import {boundedHandler} from "../ops/http.js";
import {snapshotCrm,writeManifest,verifyBackup} from "../ops/backup.js";
import {loadCatalog,reconcileCart} from "../src/commerce.js";

test("overload protection returns 503 then recovers without invoking excess handler",async()=>{
 let release,entered;const gate=new Promise(r=>release=r),ready=new Promise(r=>entered=r);
 const server=http.createServer(boundedHandler(async(req,res)=>{entered();await gate;res.end("OK");},{limit:1}));
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const url="http://127.0.0.1:"+server.address().port;
 try{
  const first=fetch(url);await ready;
  const excess=await fetch(url);assert.equal(excess.status,503);assert.equal(excess.headers.get("retry-after"),"5");await excess.text();
  release();assert.equal(await (await first).text(),"OK");
  assert.equal(await (await fetch(url)).text(),"OK");
 }finally{release();server.closeAllConnections();await new Promise(r=>server.close(r));}
});
test("handler errors do not leak secrets and release the slot",async()=>{
 const server=http.createServer(boundedHandler(async()=>{throw Error("private-token");},{limit:1}));
 server.listen(0,"127.0.0.1");await once(server,"listening");
 try{for(let i=0;i<2;i++){const res=await fetch("http://127.0.0.1:"+server.address().port);assert.equal(res.status,500);assert.equal(await res.text(),"Request failed");}}
 finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
test("SQLite backup includes WAL data, verifies manifest, rejects tampering",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"zain-ops-")),source=join(dir,"live.sqlite"),out=join(dir,"backup");
 const db=new DatabaseSync(source);
 try{
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE example(id INTEGER); INSERT INTO example VALUES(42)");
  await mkdir(out);const target=join(out,"crm.sqlite");await snapshotCrm(source,target);
  const copy=new DatabaseSync(target,{readOnly:true});try{assert.equal(copy.prepare("SELECT id FROM example").get().id,42);}finally{copy.close();}
  await writeManifest(out);assert.equal(await verifyBackup(out),1);
  await writeFile(join(out,"extra"),"unexpected");await assert.rejects(verifyBackup(out),/Unexpected/);
  await rm(join(out,"extra"));await writeFile(target,"tampered");await assert.rejects(verifyBackup(out),/verification failed/);
 }finally{db.close();await rm(dir,{recursive:true,force:true});}
});
test("backup manifest rejects symlinks",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"zain-symlink-"));
 try{await symlink("/etc/passwd",join(dir,"link"));await assert.rejects(writeManifest(dir),/Symlink/);}
 finally{await rm(dir,{recursive:true,force:true});}
});
test("catalog stops runaway pagination instead of returning partial products",async()=>{
 let calls=0;
 await assert.rejects(loadCatalog(async()=>({products:{edges:[],pageInfo:{hasNextPage:true,endCursor:String(++calls)}}})),/limite/);
 assert.equal(calls,250);
});
test("large catalogue cart preserves prices and quantities",()=>{
 const products=Array.from({length:5000},(_,i)=>({slug:"p"+i,name:"Product "+i,image:"",variants:[{id:"v"+i,name:"",price:i+1,limit:5}]}));
 const entries=products.slice(-1000).map(p=>({slug:p.slug,variantId:p.variants[0].id,qty:8}));
 const lines=reconcileCart(entries,products);
 assert.equal(lines.length,1000);assert.equal(lines[0].price,4001);assert.equal(lines[999].qty,5);
});
