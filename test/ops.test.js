import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,rm,mkdir,symlink} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import http from "node:http";
import {once} from "node:events";
import {performance} from "node:perf_hooks";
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
test("128-request burst respects the concurrency cap and recovers",async()=>{
 const total=128,limit=8;
 let active=0,peak=0,received=0,release;
 const gate=new Promise(resolve=>release=resolve);
 const server=http.createServer(boundedHandler(async(req,res)=>{
  active++;peak=Math.max(peak,active);
  await gate;
  active--;
  res.end("OK");
 },{limit}));
 server.prependListener("request",()=>{received++;if(received===total)release();});
 server.listen(0,"127.0.0.1");await once(server,"listening");
 const agent=new http.Agent({keepAlive:false,maxSockets:total});
 const call=()=>new Promise((resolve,reject)=>{
  const started=performance.now();
  const req=http.get("http://127.0.0.1:"+server.address().port,{agent},res=>{
   const status=res.statusCode;res.resume();
   res.on("end",()=>resolve({status,elapsed:performance.now()-started}));
  });
  req.on("error",reject);
 });
 let fallback;
 try{
  fallback=setTimeout(release,5000);
  const started=performance.now();
  const results=await Promise.all(Array.from({length:total},call));
  clearTimeout(fallback);
  const elapsed=performance.now()-started;
  const accepted=results.filter(r=>r.status===200);
  const overloaded=results.filter(r=>r.status===503);
  const latencies=results.map(r=>r.elapsed).sort((a,b)=>a-b);
  const p95=latencies[Math.ceil(latencies.length*.95)-1];
  assert.equal(received,total);
  assert.equal(accepted.length,limit);
  assert.equal(overloaded.length,total-limit);
  assert.equal(peak,limit);
  assert.ok(p95<5000,"burst p95 exceeded 5 seconds: "+p95.toFixed(1)+"ms");
  console.log("LOAD: "+total+" requests; "+limit+" accepted; "+overloaded.length+" shed; p95 "+p95.toFixed(1)+"ms; total "+elapsed.toFixed(1)+"ms");
  assert.equal((await call()).status,200,"service did not recover after burst");
 }finally{
  clearTimeout(fallback);release();agent.destroy();server.closeAllConnections();
  await new Promise(r=>server.close(r));
 }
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
