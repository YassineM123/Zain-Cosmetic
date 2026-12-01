import http from "node:http";
import {mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {boundedHandler} from "../ops/http.js";
import {safeEqual} from "../crm/lib.js";
import {openRegistry} from "./core.js";
import {render} from "./view.js";
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"same-origin","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
function send(res,status,body,type="text/plain; charset=utf-8",extra={}){res.writeHead(status,{...headers,"Content-Type":type,...extra});res.end(body);}
async function raw(req){let size=0;const chunks=[];for await(const b of req){size+=b.length;if(size>16384)throw Error("Request too large");chunks.push(b);}return Buffer.concat(chunks).toString("utf8");}
export function handler(c){
 const auth="Basic "+Buffer.from(c.username+":"+c.password).toString("base64");
 return boundedHandler(async(req,res)=>{
 try{
 const u=new URL(req.url,"http://localhost");if(!req.url.startsWith("/")||req.url.startsWith("//")||req.url.length>2048||req.url.split("?")[0]!==u.pathname)return send(res,400,"Invalid route");
 if(u.pathname==="/entitlement"){
 if(req.method!=="POST"||!req.headers["content-type"]?.startsWith("application/json"))return send(res,405,"Invalid method");
 const token=req.headers.authorization?.startsWith("Bearer ")?req.headers.authorization.slice(7):"",i=JSON.parse(await raw(req)),lease=c.registry.entitlement(i.tenant,token,i.portal);
 return lease?send(res,200,JSON.stringify(lease),"application/json"):send(res,403,"Unknown instance");}
 if(!safeEqual(req.headers.authorization,auth))return send(res,401,"Authentication required","text/plain",{"WWW-Authenticate":'Basic realm="Zain SaaS Super Admin"'});
 if(req.method==="GET"&&u.pathname==="/")return send(res,200,render(c.registry,u.searchParams.get("tenant"),c.csrf),"text/html; charset=utf-8");
 if(req.method!=="POST"||u.pathname!=="/action")return send(res,404,"Not found");
 if(req.headers.origin!==c.origin||!req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded"))return send(res,403,"Invalid origin");
 const i=Object.fromEntries(new URLSearchParams(await raw(req)));if(!safeEqual(i.csrf,c.csrf))return send(res,403,"Invalid form");
 const r=c.registry,a=c.username;
 if(i.action==="create")r.create(i,a);
 else if(i.confirmed!=="yes")return send(res,400,"Confirmation required");
 else if(i.action==="activate")r.activate(i.slug,i.proof,a);
 else if(i.action==="suspend")r.suspend(i.slug,a);
 else if(i.action==="renew")r.renew(i.slug,i,a);
 else if(i.action==="rotate")r.rotate(i.slug,i.tokenHash,a);
 else return send(res,400,"Invalid action");
 return send(res,303,"","text/plain",{Location:"/?tenant="+encodeURIComponent(i.slug)});
 }catch{return send(res,400,"Invalid request or conflicting record");}
 },{limit:16,service:"saas"});
}
async function start(){
 const e=process.env;if(!/^[a-zA-Z0-9_.-]{1,64}$/.test(e.SAAS_ADMIN_USER||"")||!e.SAAS_ADMIN_PASSWORD||e.SAAS_ADMIN_PASSWORD.length<24||!e.SAAS_FORM_SECRET||e.SAAS_FORM_SECRET.length<32||!e.SAAS_ORIGIN)throw Error("Configure saas/.env");
 const u=new URL(e.SAAS_ORIGIN);if(u.href!==u.origin+"/"||u.username||u.password||u.protocol!=="https:"&&!(u.protocol==="http:"&&["localhost","127.0.0.1"].includes(u.hostname)))throw Error("Invalid origin");
 const dir=resolve(e.SAAS_STATE_DIR||"saas/state");await mkdir(dir,{recursive:true,mode:0o700});const registry=openRegistry(resolve(dir,"registry.sqlite"));
 const server=http.createServer(handler({registry,origin:u.origin,username:e.SAAS_ADMIN_USER,password:e.SAAS_ADMIN_PASSWORD,csrf:e.SAAS_FORM_SECRET}));server.requestTimeout=15000;server.headersTimeout=10000;server.setTimeout(20000);server.listen(Number(e.SAAS_PORT||8794),"127.0.0.1",()=>console.log("SaaS registry listening on localhost"));
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await start();
