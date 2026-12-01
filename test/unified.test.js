import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {once} from "node:events";
import {scryptSync} from "node:crypto";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {parseUsers,authenticate,routeModule,safeLocation,rewriteModuleHtml,readSource,orderMetrics,period,overview,openAudit} from "../unified/core.js";
import {handler} from "../unified/server.js";
const salt="a".repeat(32),password="a-long-test-password",hash=scryptSync(password,Buffer.from(salt,"hex"),64).toString("hex");
const users=parseUsers(JSON.stringify([{username:"staff",salt,hash,permissions:["overview","crm"]}]));
const auth="Basic "+Buffer.from("staff:"+password).toString("base64");
test("individual credentials and role validation",()=>{assert.equal(authenticate(auth,users).username,"staff");assert.equal(authenticate("Basic "+Buffer.from("staff:wrong").toString("base64"),users),null);assert.throws(()=>parseUsers(JSON.stringify([{username:"staff",salt,hash,permissions:["overview","all"]}])));});
test("only exact staff module routes, no webhooks or public API",()=>{assert.equal(routeModule("/modules/crm/reply","POST").target,"/reply");assert.equal(routeModule("/modules/crm/webhooks/meta","POST"),null);assert.equal(routeModule("/modules/logistics/logistics-api/details","POST"),null);assert.equal(routeModule("/modules/crm/reply","GET"),null);assert.equal(routeModule("/modules/__proto__","GET"),null);});
test("internal redirect and HTML form navigation stay within module",()=>{assert.equal(safeLocation("crm","/?id=1"),"/modules/crm/?id=1");assert.throws(()=>safeLocation("crm","//evil.example"));assert.throws(()=>safeLocation("crm","/webhooks/meta"));const html='<!doctype html><html><style>body{}</style><form action="/reply"><a href="/?id=2">Contact</a><p>&quot;action=&quot;/reply&quot;</p></form></html>';const result=rewriteModuleHtml("crm",html,"NAV");assert.match(result,/action="\/modules\/crm\/reply"/);assert.match(result,/href="\/modules\/crm\/\?id=2"/);assert.match(result,/<\/style>NAV/);assert.match(result,/&quot;action=&quot;\/reply&quot;/);});
test("read-only source reports absent database without creating it",async()=>{const dir=await mkdtemp(join(tmpdir(),"zain-unified-"));try{const file=join(dir,"crm.sqlite");assert.equal(readSource("crm",file).status,"unavailable");const db=new DatabaseSync(file);db.exec("CREATE TABLE contacts(stage TEXT);INSERT INTO contacts VALUES('new'),('closed'),('qualified');CREATE TABLE actions(status TEXT);INSERT INTO actions VALUES('uncertain'),('sent')");db.close();assert.deepEqual(readSource("crm",file),{status:"ok",values:{contacts:2,uncertainReplies:1}});const r=await overview(users.get("staff"),{paths:{crm:file}},()=>assert.fail("No provider calls"));assert.deepEqual(Object.keys(r.sources),["crm"]);}finally{await rm(dir,{recursive:true,force:true});}});
test("seven complete UTC days and paid gross not inflated by duplicate or cancelled orders",()=>{assert.deepEqual(period(new Date("2026-12-01T12:00:00Z")),{from:"2026-11-24",to:"2026-11-30"});const o={id:"1",status:"FULFILLED",isPaid:true,total:{gross:{currency:"TND",amount:30}}};assert.deepEqual(orderMetrics([o,o,{...o,id:"2",isPaid:false},{...o,id:"3",status:"CANCELED"}]),{placed:2,paid:1,revenue:30});assert.throws(()=>orderMetrics([{...o,total:{gross:{currency:"USD",amount:30}}}]));});
test("gateway enforces authentication, permissions and origin; forwards exact form and records staff action",async()=>{
 const audit=openAudit(":memory:");let calls=0;
 const config={users,origin:"http://portal.example",upstreams:{crm:{port:8788,password:"private-upstream-secret"},agentic:{port:8792,password:"another-secret"}},paths:{},saleorDashboard:"",audit};
 const mock=async(url,opts)=>{calls++;assert.equal(opts.headers.Authorization,"Basic "+Buffer.from("admin:private-upstream-secret").toString("base64"));assert.equal(opts.redirect,"manual");if(opts.method==="POST"){assert.equal(url,"http://127.0.0.1:8788/reply");assert.equal(opts.body.toString(),"csrf=original&body=hello");return new Response("",{status:303,headers:{Location:"/?id=1"}});}assert.equal(url,"http://127.0.0.1:8788/");return new Response('<!doctype html><html><style>body{}</style><form action="/reply"></form></html>',{headers:{"Content-Type":"text/html"}});};
 const server=http.createServer(handler(config,mock));server.listen(0,"127.0.0.1");await once(server,"listening");const root="http://127.0.0.1:"+server.address().port;
 try{
  assert.equal((await fetch(root)).status,401);
  assert.equal((await fetch(root+"/audit",{headers:{Authorization:auth}})).status,403);
  assert.equal((await fetch(root+"/bi",{headers:{Authorization:auth}})).status,403);
  assert.equal((await fetch(root+"/data-science",{headers:{Authorization:auth}})).status,403);
  assert.equal((await fetch(root+"/modules/agentic/agent-admin",{headers:{Authorization:auth}})).status,403);
  assert.equal((await fetch(root+"/modules/crm/webhooks/meta",{method:"POST",headers:{Authorization:auth}})).status,404);
  const home=await (await fetch(root,{headers:{Authorization:auth}})).text();assert.match(home,/Vue générale/);assert.match(home,/Source non configurée/);assert.doesNotMatch(home,/href="\/modules\/agentic/);
  const html=await (await fetch(root+"/modules/crm/",{headers:{Authorization:auth}})).text();assert.match(html,/ZAIN · BUSINESS SUITE/);assert.match(html,/action="\/modules\/crm\/reply"/);assert.doesNotMatch(html,/private-upstream-secret/);
  const options={method:"POST",redirect:"manual",headers:{Authorization:auth,"Content-Type":"application/x-www-form-urlencoded"},body:"csrf=original&body=hello"};
  assert.equal((await fetch(root+"/modules/crm/reply",options)).status,403);
  const out=await fetch(root+"/modules/crm/reply",{...options,headers:{...options.headers,Origin:config.origin}});assert.equal(out.status,303);assert.equal(out.headers.get("location"),"/modules/crm/?id=1");assert.equal(calls,2);assert.equal(audit.recent()[0].username,"staff");assert.equal(audit.recent()[0].status,303);assert.doesNotMatch(JSON.stringify(audit.recent()),/hello|csrf|secret/);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));audit.close();}
});
