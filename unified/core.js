import {DatabaseSync} from "node:sqlite";
import {scryptSync,timingSafeEqual,randomUUID} from "node:crypto";
import {loadOrders,loadMeta,summarize} from "../marketing-server/lib.js";
export const modules={
 crm:{title:"CRM omnicanal",port:8788,entry:"/",get:["/"],post:["/contact","/reply","/draft"],password:"CRM_ADMIN_PASSWORD"},
 marketing:{title:"Marketing & Ads",port:8787,entry:"/",get:["/"],post:[],password:"MARKETING_ADMIN_PASSWORD"},
 intelligence:{title:"Intelligence & stock",port:8789,entry:"/",get:["/"],post:["/brief"],password:"INTELLIGENCE_PASSWORD"},
 customer:{title:"Service client",port:8790,entry:"/customer-admin",get:["/customer-admin"],post:["/customer-admin/resolve"],password:"CUSTOMER_ADMIN_PASSWORD"},
 logistics:{title:"Smart Logistics",port:8791,entry:"/logistics-admin",get:["/logistics-admin"],post:["/logistics-admin/action"],password:"LOGISTICS_ADMIN_PASSWORD"},
 agentic:{title:"Agentic AI",port:8792,entry:"/agent-admin",get:["/agent-admin"],post:["/agent-admin/action"],password:"AGENT_ADMIN_PASSWORD"}
};
export const permissions=["overview","commerce","audit","bi","ds",...Object.keys(modules)];
export const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function parseUsers(raw){
 const rows=JSON.parse(raw);
 if(!Array.isArray(rows)||!rows.length||rows.length>100)throw Error("Configure staff users");
 const users=new Map();
 for(const row of rows){
  if(!/^[a-zA-Z0-9_.-]{1,64}$/.test(row.username||"")||users.has(row.username)||!/^[a-f0-9]{32}$/.test(row.salt||"")||!/^[a-f0-9]{128}$/.test(row.hash||"")||!Array.isArray(row.permissions)||!row.permissions.includes("overview")||row.permissions.some(x=>!permissions.includes(x)))throw Error("Invalid staff user");
  users.set(row.username,{...row,permissions:new Set(row.permissions)});
 }
 return users;
}
export function authenticate(header,users){
 if(typeof header!=="string"||!header.startsWith("Basic ")||header.length>1024)return null;
 const value=Buffer.from(header.slice(6),"base64").toString("utf8"),i=value.indexOf(":");
 if(i<1)return null;
 const username=value.slice(0,i),password=value.slice(i+1),user=users.get(username);
 if(!user||password.length>256)return null;
 const actual=scryptSync(password,Buffer.from(user.salt,"hex"),64);
 return timingSafeEqual(actual,Buffer.from(user.hash,"hex"))?user:null;
}
export function routeModule(path,method){
 const match=/^\/modules\/([a-z]+)(\/.*)?$/.exec(path);
 if(!match||!Object.hasOwn(modules,match[1]))return null;
 const key=match[1],spec=modules[key],target=match[2]||spec.entry;
 if(!(method==="GET"?spec.get:method==="POST"?spec.post:[]).includes(target))return null;
 return {key,spec,target};
}
export function moduleHref(key,path=modules[key].entry){return "/modules/"+key+path;}
export function safeLocation(key,value){
 if(typeof value!=="string"||!value.startsWith("/")||value.startsWith("//")||/[\\\r\n]/.test(value))throw Error("Unexpected redirect");
 const u=new URL(value,"http://127.0.0.1");
 if(!modules[key].get.includes(u.pathname)||u.hash)throw Error("Unexpected redirect");
 return moduleHref(key,u.pathname)+u.search;
}
export function rewriteModuleHtml(key,html,nav){
 if(typeof html!=="string"||!html.startsWith("<!doctype html>")||!html.includes("</style>"))throw Error("Unexpected module document");
 // Existing views emit escaped values. Rewrite only known internal href/action attributes.
 const rewritten=html.replace(/\b(href|action)="(\/[^"]*)"/g,(all,attr,value)=>{
  const path=value.split("?")[0],routes=attr==="action"?modules[key].post:modules[key].get;
  if(!routes.includes(path))return all;
  return attr+'="'+moduleHref(key,path)+value.slice(path.length)+'"';
 });
 return rewritten.replace("</style>","</style>"+nav);
}
const count=(db,sql)=>Number(db.prepare(sql).get().n);
const sourceQueries={
 crm:{contacts:"SELECT count(*) n FROM contacts WHERE stage IN ('new','qualified')",uncertainReplies:"SELECT count(*) n FROM actions WHERE status IN ('pending','uncertain')"},
 customer:{tickets:"SELECT count(*) n FROM tickets WHERE resolved=0",subscribers:"SELECT count(*) n FROM newsletter WHERE status='active'"},
 logistics:{returns:"SELECT count(*) n FROM returns WHERE state NOT IN ('closed','rejected')",shipmentIssues:"SELECT count(*) n FROM shipments WHERE state IN ('pending','uncertain','failed')"},
 agentic:{reviews:"SELECT count(*) n FROM missions WHERE state='review'",approved:"SELECT count(*) n FROM missions WHERE state='approved'",uncertain:"SELECT count(*) n FROM missions WHERE state IN ('executing','uncertain')"}
};
export function readSource(key,path){
 if(!path)return {status:"not_configured"};
 let db;try{db=new DatabaseSync(path,{readOnly:true});db.exec("PRAGMA busy_timeout=1000; PRAGMA query_only=ON");
  return {status:"ok",values:Object.fromEntries(Object.entries(sourceQueries[key]).map(([name,sql])=>[name,count(db,sql)]))};
 }catch{return {status:"unavailable"};}finally{db?.close();}
}
export function orderMetrics(orders){
 const unique=[...new Map(orders.filter(o=>o.id&&!["DRAFT","CANCELED","EXPIRED"].includes(o.status)).map(o=>[o.id,o])).values()];
 const paid=unique.filter(o=>o.isPaid);
 if(paid.some(o=>o.total?.gross?.currency!=="TND"||!Number.isFinite(o.total.gross.amount)||o.total.gross.amount<0))throw Error("Invalid order amounts");
 return {placed:unique.length,paid:paid.length,revenue:paid.reduce((n,o)=>n+o.total.gross.amount,0)};
}
export function period(now=new Date()){
 const end=new Date(now);end.setUTCHours(0,0,0,0);
 return {from:new Date(+end-7*86400000).toISOString().slice(0,10),to:new Date(+end-86400000).toISOString().slice(0,10)};
}
export async function overview(user,config,request=fetch,now=new Date()){
 const range=period(now),sources={};
 for(const key of Object.keys(sourceQueries))if(user.permissions.has(key))sources[key]=readSource(key,config.paths[key]);
 const scoped=async(fn)=>{try{return {status:"ok",values:await fn()};}catch{return {status:"unavailable"};}};
 const deadline=AbortSignal.timeout(12000);
 const call=(url,opts={})=>request(url,{...opts,signal:opts.signal?AbortSignal.any([opts.signal,deadline]):deadline,redirect:"error"});
 const jobs=[];
 let orders;
 const getOrders=()=>orders??=loadOrders(config.saleor,range,call);
 if(user.permissions.has("commerce"))jobs.push((async()=>{sources.commerce=config.saleor?.saleorUrl&&config.saleor?.saleorToken?await scoped(async()=>orderMetrics(await getOrders())):{status:"not_configured"};})());
 if(user.permissions.has("marketing"))jobs.push((async()=>{sources.marketing=config.saleor?.saleorUrl&&config.saleor?.saleorToken&&config.marketing?.metaToken?await scoped(async()=>{
  const rows=summarize(await loadMeta(config.marketing,range,call),await getOrders());
  const spend=rows.reduce((n,r)=>n+r.spend,0),revenue=rows.filter(r=>r.id!=="unattributed").reduce((n,r)=>n+r.paidRevenue,0);
  return {spend,attributedRevenue:revenue,roas:spend>0?revenue/spend:null};
 }):{status:"not_configured"};})());
 await Promise.all(jobs);
 return {range,sources};
}
export function openAudit(path){
 const db=new DatabaseSync(path);db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS staff_audit(id TEXT PRIMARY KEY,username TEXT NOT NULL,module TEXT NOT NULL,route TEXT NOT NULL,state TEXT NOT NULL,status INTEGER,at INTEGER NOT NULL)");
 return {close:()=>db.close(),begin(username,module,route){const id=randomUUID();db.prepare("INSERT INTO staff_audit(id,username,module,route,state,at) VALUES(?,?,?,?,'pending',?)").run(id,username,module,route,Date.now());return id;},finish(id,status){db.prepare("UPDATE staff_audit SET state=?,status=? WHERE id=? AND state='pending'").run(status>=500?"uncertain":"responded",status,id);},recent(){return db.prepare("SELECT username,module,route,state,status,at FROM staff_audit ORDER BY at DESC LIMIT 100").all();}};
}
