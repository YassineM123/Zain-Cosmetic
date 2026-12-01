import http from "node:http";
import {boundedHandler} from "../ops/http.js";
import {mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import {openStore,parseMessages,verifyWebhook,safeEqual,stages,channels,mayReply,newAction,sendReply,catalog,history,createDraft} from "./lib.js";
import {render} from "./view.js";
const e=process.env;
const must=["CRM_ADMIN_PASSWORD","CRM_FORM_SECRET","META_APP_SECRET","META_VERIFY_TOKEN","META_API_VERSION","SALEOR_API_URL","SALEOR_APP_TOKEN","SALEOR_CHANNEL_ID"];
if(must.some(k=>!e[k])||e.CRM_ADMIN_PASSWORD.length<16||e.CRM_FORM_SECRET.length<32||e.META_VERIFY_TOKEN.length<24||!/^v\d+\.\d+$/.test(e.META_API_VERSION))throw new Error("Configure CRM environment first");
const url=new URL(e.SALEOR_API_URL);
if(url.protocol!=="https:"&&!(url.protocol==="http:"&&["localhost","127.0.0.1"].includes(url.hostname)))throw new Error("Saleor HTTPS required");
const meta={version:e.META_API_VERSION,whatsapp:{account:e.WHATSAPP_PHONE_ID,token:e.WHATSAPP_TOKEN},messenger:{account:e.FACEBOOK_PAGE_ID,token:e.FACEBOOK_PAGE_TOKEN},instagram:{account:e.INSTAGRAM_ACCOUNT_ID,token:e.INSTAGRAM_PAGE_TOKEN}};
const accounts=Object.fromEntries(channels.map(k=>[k,meta[k].account]));
for(const k of channels)if(meta[k].account&&!/^\d{3,40}$/.test(meta[k].account))throw new Error("Invalid channel account ID");
const saleor={url:url.href,token:e.SALEOR_APP_TOKEN,channel:e.SALEOR_CHANNEL||"default-channel",channelId:e.SALEOR_CHANNEL_ID};
const dir=resolve(e.CRM_STATE_DIR||"crm/state");await mkdir(dir,{recursive:true,mode:0o700});
const store=openStore(resolve(dir,"crm.sqlite"));
const auth="Basic "+Buffer.from("admin:"+e.CRM_ADMIN_PASSWORD).toString("base64");
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
function send(res,status,body,type="text/plain; charset=utf-8",extra={}){res.writeHead(status,{...headers,"Content-Type":type,...extra});res.end(body);}
async function raw(req,limit){let n=0;const chunks=[];for await(const chunk of req){n+=chunk.length;if(n>limit)throw new Error("Body too large");chunks.push(chunk);}return Buffer.concat(chunks);}
const redirect=(res,id)=>send(res,303,"","text/plain",{Location:"/?id="+id});
const server=http.createServer(boundedHandler(async(req,res)=>{
 try{
  const u=new URL(req.url,"http://localhost");
  if(u.pathname==="/webhooks/meta"){
   if(req.method==="GET"){
    const ok=u.searchParams.get("hub.mode")==="subscribe"&&safeEqual(u.searchParams.get("hub.verify_token"),e.META_VERIFY_TOKEN);
    return send(res,ok?200:403,ok?(u.searchParams.get("hub.challenge")||""):"Forbidden");
   }
   if(req.method==="POST"){
    const b=await raw(req,1024*1024);
    if(!verifyWebhook(b,req.headers["x-hub-signature-256"],e.META_APP_SECRET))return send(res,403,"Invalid signature");
    store.receive(parseMessages(JSON.parse(b.toString("utf8")),accounts));
    return send(res,200,"OK");
   }
   return send(res,405,"Method not allowed");
  }
  if(!safeEqual(req.headers.authorization,auth))return send(res,401,"Authentication required","text/plain",{"WWW-Authenticate":'Basic realm="Zain CRM"'});
  if(req.method==="GET"&&u.pathname==="/"){
   const filters={channel:u.searchParams.get("channel")||"",stage:u.searchParams.get("stage")||"",q:(u.searchParams.get("q")||"").slice(0,200)};
   const list=store.list(filters),id=Number(u.searchParams.get("id")),contact=Number.isSafeInteger(id)&&id>0?store.get(id):null;
   let items=[],stats=null,warning="";
   if(contact){
    const result=await Promise.allSettled([catalog(saleor),history(saleor,contact.email)]);
    if(result[0].status==="fulfilled")items=result[0].value;else warning="Catalogue Saleor indisponible. ";
    if(result[1].status==="fulfilled")stats=result[1].value;else warning+="Historique Saleor indisponible.";
   }
   return send(res,200,render({list,contact,filters,items,stats,warning,messages:contact?store.messages(id):[],actions:contact?store.actions(id):[],csrf:e.CRM_FORM_SECRET}),"text/html; charset=utf-8");
  }
  if(req.method!=="POST"||!["/contact","/reply","/draft"].includes(u.pathname))return send(res,404,"Not found");
  if(!req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded"))return send(res,415,"Invalid content type");
  const form=new URLSearchParams((await raw(req,32768)).toString("utf8"));
  if(!safeEqual(form.get("csrf"),e.CRM_FORM_SECRET))return send(res,403,"Invalid form");
  const id=Number(form.get("id")),contact=Number.isSafeInteger(id)&&id>0?store.get(id):null;
  if(!contact)return send(res,404,"Contact not found");
  if(u.pathname==="/contact"){
   store.update(id,Object.fromEntries(form));return redirect(res,id);
  }
  const kind=u.pathname==="/reply"?"reply":"draft",key=form.get("key")||"";
  const body=(form.get("body")||"").trim();
  if(kind==="reply"&&(!mayReply(contact)||!body||body.length>(contact.channel==="whatsapp"?4000:1000)))return send(res,400,"Invalid reply or 24-hour window closed");
  const items=form.getAll("variant").map((variantId,i)=>({variantId,quantity:Number(form.getAll("quantity")[i])})).filter(x=>x.variantId);
  if(kind==="draft"&&(!contact.email||!items.length||items.length>20||items.some(x=>!Number.isSafeInteger(x.quantity)||x.quantity<1||x.quantity>99)))return send(res,400,"Invalid draft fields");
  if(!store.begin(id,key,kind))return send(res,409,"Action already recorded. Review history before retrying.");
  try{
   const reference=kind==="reply"?await sendReply(contact,body,meta):(await createDraft(contact,items,saleor,key)).id;
   store.finish(id,key,kind,reference,body);return redirect(res,id);
  }catch{store.uncertain(id,key);return send(res,502,"External result uncertain. Check Meta or Saleor before submitting again. Return to the CRM to inspect the action.");}
 }catch{if(!res.headersSent)send(res,400,"Request could not be processed");else res.end();}
},{limit:16,service:"crm",log:e.OPS_REQUEST_LOG==="1"}));
server.requestTimeout=30000;server.headersTimeout=10000;
server.keepAliveTimeout=5000;
server.maxHeadersCount=64;
server.setTimeout(30000);
server.listen(Number(e.CRM_PORT||8788),"127.0.0.1",()=>console.log("Zain CRM listening on localhost"));
