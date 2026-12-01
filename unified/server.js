import http from "node:http";
import {mkdir,readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {boundedHandler} from "../ops/http.js";
import {modules,parseUsers,authenticate,routeModule,safeLocation,rewriteModuleHtml,overview,openAudit} from "./core.js";
import {nav,home,auditPage} from "./view.js";
import {ranges,buildBI,buildDS} from "../analytics/metrics.js";
import {biView,dsView} from "../analytics/view.js";
import {entitlement,restrictUser} from "../saas/core.js";
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"same-origin","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
function send(res,status,body,type="text/plain; charset=utf-8",extra={}){res.writeHead(status,{...headers,"Content-Type":type,...extra});res.end(body);}
async function body(req){const chunks=[];let n=0;for await(const chunk of req){n+=chunk.length;if(n>32768)throw Error("Request too large");chunks.push(chunk);}return Buffer.concat(chunks);}
async function responseText(response){
 if(!response.body)return "";
 const reader=response.body.getReader();let n=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>4*1024*1024)throw Error("Module response too large");chunks.push(Buffer.from(value));}}
 catch(e){await reader.cancel().catch(()=>{});throw e;}
 return Buffer.concat(chunks).toString("utf8");
}
export function handler(config,request=fetch){
 let failures=0,windowStart=0;
 return boundedHandler(async(req,res)=>{
  const now=Date.now();if(now-windowStart>=60000){windowStart=now;failures=0;}
  if(failures>=60)return send(res,429,"Too many failed sign-ins","text/plain",{"Retry-After":"60"});
  let user=authenticate(req.headers.authorization,config.users);
  if(!user){if(req.headers.authorization)failures++;return send(res,401,"Authentication required","text/plain",{"WWW-Authenticate":'Basic realm="Zain Business Suite"'});}
  if(config.subscription){try{user=restrictUser(user,await entitlement(config.subscription,request));}catch{return send(res,503,"Subscription verification unavailable");}if(!user)return send(res,403,"Subscription inactive");}
  if(typeof req.url!=="string"||!req.url.startsWith("/")||req.url.startsWith("//")||req.url.length>4096||/[\\\r\n]/.test(req.url))return send(res,400,"Invalid request");
  const u=new URL(req.url,"http://localhost");
  // Disallow encoded or dot-segment aliases for privileged paths.
  if(req.url.split("?")[0]!==u.pathname||u.pathname.includes("%"))return send(res,400,"Invalid path");
  if(req.method==="GET"&&u.pathname==="/")return send(res,200,home(user,await overview(user,config,request),config),"text/html; charset=utf-8");
  if(req.method==="GET"&&u.pathname==="/audit"){if(!user.permissions.has("audit"))return send(res,403,"Audit access denied");return send(res,200,auditPage(user,config.audit.recent(),config),"text/html; charset=utf-8");}
  if(req.method==="GET"&&u.pathname==="/bi"){
   if(!user.permissions.has("bi"))return send(res,403,"BI access denied");
   let range;try{range=ranges(u.searchParams.get("from"),u.searchParams.get("to"),u.searchParams.get("compare")||"previous");}catch{return send(res,400,"Invalid comparison period");}
   return send(res,200,biView(user,await buildBI(config,range,request),config),"text/html; charset=utf-8");
  }
  if(req.method==="GET"&&u.pathname==="/data-science"){
   if(!user.permissions.has("ds"))return send(res,403,"Data Science access denied");
   const lead=Number(u.searchParams.get("lead")??7),safety=Number(u.searchParams.get("safety")??3);
   if(!Number.isSafeInteger(lead)||lead<1||lead>90||!Number.isSafeInteger(safety)||safety<0||safety>30)return send(res,400,"Invalid stock assumptions");
   return send(res,200,dsView(user,await buildDS(config,lead,safety,request),config,lead,safety),"text/html; charset=utf-8");
  }
  const route=routeModule(u.pathname,req.method);if(!route)return send(res,404,"Not found");
  const {key,target,spec}=route;if(!user.permissions.has(key))return send(res,403,"Module access denied");
  const upstream=config.upstreams[key];if(!upstream)return send(res,503,"Module non configuré");
  let input,auditId;
  if(req.method==="POST"){
   if(req.headers.origin!==config.origin||!req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded"))return send(res,403,"Invalid origin or form");
   try{input=await body(req);}catch{return send(res,413,"Form too large");}
   try{auditId=config.audit.begin(user.username,key,target);}catch{return send(res,503,"Audit unavailable; no action forwarded");}
  }
  let status=502;
  try{
   const out=await request("http://127.0.0.1:"+upstream.port+target+u.search,{method:req.method,headers:{Authorization:"Basic "+Buffer.from("admin:"+upstream.password).toString("base64"),...(input?{"Content-Type":"application/x-www-form-urlencoded"}:{})},...(input?{body:input}:{}),redirect:"manual",signal:AbortSignal.timeout(40000)});
   status=out.status;
   if(auditId)config.audit.finish(auditId,status);
   if(status===401||status===403)return send(res,503,"Module authentication or form rejected");
   if([301,302,303,307,308].includes(status)){
    const location=safeLocation(key,out.headers.get("location"));
    return send(res,303,"","text/plain",{Location:location});
   }
   const type=out.headers.get("content-type")||"";
   const value=await responseText(out);
   if(type.startsWith("text/html"))return send(res,status,rewriteModuleHtml(key,value,nav(user,key,config.saleorDashboard)),"text/html; charset=utf-8");
   if(!type.startsWith("text/plain"))return send(res,502,"Unexpected module response");
   return send(res,status,value,"text/plain; charset=utf-8");
  }catch{if(auditId){try{config.audit.finish(auditId,502);}catch{}}return send(res,502,"Module indisponible. Vérifiez le résultat dans le module avant toute nouvelle action.");}
 },{limit:16,service:"unified"});
}
function safeExternal(value,originOnly=false){if(!value)return "";const u=new URL(value);if(u.username||u.password||!(u.protocol==="https:"||u.protocol==="http:"&&["localhost","127.0.0.1"].includes(u.hostname))||originOnly&&u.href!==u.origin+"/")throw Error("Invalid URL");return originOnly?u.origin:u.href;}
async function start(){
 const e=process.env,origin=safeExternal(e.UNIFIED_ORIGIN,true);
 if(!origin||!e.UNIFIED_USERS_FILE)throw Error("Configure unified/.env");
 const users=parseUsers(await readFile(resolve(e.UNIFIED_USERS_FILE),"utf8")),dir=resolve(e.UNIFIED_STATE_DIR||"unified/state");await mkdir(dir,{recursive:true,mode:0o700});
 const upstreams={};
 for(const [key,spec] of Object.entries(modules)){
  const password=e[spec.password];if(!password)continue;
  const port=Number(e["UNIFIED_"+key.toUpperCase()+"_PORT"]||spec.port);
  if(password.length<16||!Number.isInteger(port)||port<1024||port>65535)throw Error("Invalid upstream configuration");
  upstreams[key]={port,password};
 }
 const serverPort=Number(e.UNIFIED_PORT||8793);
 if(!Number.isInteger(serverPort)||serverPort<1024||serverPort>65535||Object.values(upstreams).some(x=>x.port===serverPort)||new Set(Object.values(upstreams).map(x=>x.port)).size!==Object.values(upstreams).length)throw Error("Invalid or conflicting port");
 const saleor={saleorUrl:safeExternal(e.SALEOR_API_URL),saleorToken:e.SALEOR_APP_TOKEN,channel:e.SALEOR_CHANNEL||"default-channel"};
 const marketing={...saleor,version:e.META_API_VERSION,account:e.META_AD_ACCOUNT_ID,metaToken:e.META_MARKETING_TOKEN};
 if(marketing.metaToken&&(!/^v\d+\.\d+$/.test(marketing.version||"")||!/^\d{5,25}$/.test(marketing.account||"")))throw Error("Invalid Meta configuration");
 const paths=Object.fromEntries(Object.entries({crm:e.UNIFIED_CRM_DB,customer:e.UNIFIED_CUSTOMER_DB,logistics:e.UNIFIED_LOGISTICS_DB,agentic:e.UNIFIED_AGENT_DB}).map(([key,value])=>[key,value?resolve(value):null]));
 const managed=[e.SAAS_REGISTRY_URL,e.SAAS_TENANT,e.SAAS_INSTANCE_TOKEN];
 if(managed.some(Boolean)&&!managed.every(Boolean))throw Error("Incomplete SaaS configuration");
 const subscription=managed.every(Boolean)?{url:e.SAAS_REGISTRY_URL,tenant:e.SAAS_TENANT,token:e.SAAS_INSTANCE_TOKEN,portal:origin}:null;
 const config={origin,users,upstreams,paths,saleor,marketing,subscription,costFile:e.BI_COST_FILE?resolve(e.BI_COST_FILE):null,saleorDashboard:safeExternal(e.SALEOR_DASHBOARD_URL),audit:openAudit(resolve(dir,"audit.sqlite"))};
 const server=http.createServer(handler(config));server.requestTimeout=30000;server.headersTimeout=10000;server.setTimeout(45000);server.listen(serverPort,"127.0.0.1",()=>console.log("Zain Business Suite listening on localhost"));
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await start();
