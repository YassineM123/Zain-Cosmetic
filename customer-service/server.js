import http from "node:http";
import {mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import {safeEqual} from "../crm/lib.js";
import {boundedHandler} from "../ops/http.js";
import {openCustomerStore,validToken,sendConfirmation} from "./lib.js";
const e=process.env;
if(!e.CUSTOMER_ADMIN_PASSWORD||e.CUSTOMER_ADMIN_PASSWORD.length<16||!e.CUSTOMER_FORM_SECRET||e.CUSTOMER_FORM_SECRET.length<32||!e.CUSTOMER_ORIGIN)throw Error("Configure customer-service/.env");
const origin=new URL(e.CUSTOMER_ORIGIN);
if(origin.href!==origin.origin+"/"||origin.username||origin.password||(origin.protocol!=="https:"&&!(origin.protocol==="http:"&&["localhost","127.0.0.1"].includes(origin.hostname))))throw Error("Invalid storefront origin");
const state=resolve(e.CUSTOMER_STATE_DIR||"customer-service/state");await mkdir(state,{recursive:true,mode:0o700});
const store=openCustomerStore(resolve(state,"customer.sqlite"));
const auth="Basic "+Buffer.from("admin:"+e.CUSTOMER_ADMIN_PASSWORD).toString("base64");
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const html=(title,body)=>'<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>'+esc(title)+'</title><style>body{font:16px system-ui;margin:32px auto;padding:20px;max-width:900px;background:#f4f3eb}article{background:white;padding:16px;margin:12px 0;overflow-wrap:anywhere}button{padding:10px}pre{white-space:pre-wrap}</style><h1>'+esc(title)+'</h1>'+body+'</html>';
function send(res,status,body,type="text/plain; charset=utf-8",extra={}){res.writeHead(status,{...headers,"Content-Type":type,...extra});res.end(body);}
async function read(req){let size=0;const chunks=[];for await(const b of req){size+=b.length;if(size>16384)throw Error("Body too large");chunks.push(b);}return Buffer.concat(chunks).toString("utf8");}
let windowStart=0,count=0;
function allow(){const now=Date.now();if(now-windowStart>=60000){windowStart=now;count=0;}return ++count<=30;}
const server=http.createServer(boundedHandler(async(req,res)=>{
 const u=new URL(req.url,"http://localhost"),path=u.pathname;
 try{
  if(path.startsWith("/customer-admin")){
   if(!safeEqual(req.headers.authorization,auth))return send(res,401,"Authentication required","text/plain",{"WWW-Authenticate":'Basic realm="Zain Customer"'});
   if(path==="/customer-admin"&&req.method==="GET"){
    const content='<p>Abonnés confirmés : '+store.activeCount()+'</p><details><summary>200 dernières adresses confirmées</summary><ul>'+store.activeEmails().map(x=>'<li>'+esc(x.email)+'</li>').join('')+'</ul></details><h2>Demandes ouvertes</h2>'+store.tickets().map(t=>'<article><h3>'+esc(t.reference)+'</h3><p>'+esc(t.name)+' · '+esc(t.email)+'</p><pre>'+esc(t.message)+'</pre><form method="post" action="/customer-admin/resolve"><input type="hidden" name="csrf" value="'+esc(e.CUSTOMER_FORM_SECRET)+'"><input type="hidden" name="reference" value="'+esc(t.reference)+'"><button>Marquer traitée</button></form></article>').join("");
    return send(res,200,html("Service client",content),"text/html; charset=utf-8");
   }
   if(path==="/customer-admin/resolve"&&req.method==="POST"&&req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded")){
    const form=new URLSearchParams(await read(req));if(!safeEqual(form.get("csrf"),e.CUSTOMER_FORM_SECRET))return send(res,403,"Forbidden");store.resolve(form.get("reference"));return send(res,303,"","text/plain",{Location:"/customer-admin"});
   }
   return send(res,404,"Not found");
  }
  if(["/customer-api/confirm","/customer-api/unsubscribe"].includes(path)){
   const action=path.endsWith("/confirm")?"confirm":"unsubscribe",title=action==="confirm"?"Confirmer mon abonnement":"Me désinscrire";
   if(req.method==="GET"){const value=u.searchParams.get("token");if(!validToken(value))return send(res,400,"Lien invalide");return send(res,200,html(title,'<form method="post" action="'+path+'"><input type="hidden" name="token" value="'+esc(value)+'"><button>'+title+'</button></form>'),"text/html; charset=utf-8");}
   if(req.method==="POST"&&req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded")){const value=new URLSearchParams(await read(req)).get("token");const done=store[action](value);return send(res,done?200:400,html(title,done?"Votre demande est enregistrée.":"Lien invalide, expiré ou déjà utilisé."),"text/html; charset=utf-8");}
   return send(res,405,"Method not allowed");
  }
  if(!["/customer-api/contact","/customer-api/newsletter"].includes(path)||req.method!=="POST")return send(res,404,"Not found");
  if(req.headers.origin!==origin.origin||!req.headers["content-type"]?.startsWith("application/json"))return send(res,403,"Forbidden");
  if(!allow())return send(res,429,"Try later","text/plain",{"Retry-After":"60"});
  const input=JSON.parse(await read(req));
  if(path.endsWith("/contact"))return send(res,201,JSON.stringify({ok:true,reference:store.contact(input)}),"application/json");
  if(!e.RESEND_API_KEY||!e.NEWSLETTER_FROM)return send(res,503,"Email not configured");
  const entry=store.requestNewsletter(input);
  if(entry){try{await sendConfirmation(entry,{origin:origin.origin,key:e.RESEND_API_KEY,from:e.NEWSLETTER_FROM});}catch{return send(res,503,"Email unavailable");}}
  return send(res,202,JSON.stringify({ok:true}),"application/json");
 }catch{return send(res,400,"Invalid request");}
},{limit:16,service:"customer"}));
server.requestTimeout=15000;server.headersTimeout=10000;server.setTimeout(30000);server.listen(Number(e.CUSTOMER_PORT||8790),"127.0.0.1",()=>console.log("Customer service listening on localhost"));
