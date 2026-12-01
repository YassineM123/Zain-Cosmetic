import http from "node:http";
import {mkdir,lstat} from "node:fs/promises";
import {resolve} from "node:path";
import {safeEqual,openStore} from "../crm/lib.js";
import {boundedHandler} from "../ops/http.js";
import {openMissions,runMission,beautyTurn,salesProposal,adsProposal,executeSales,executeAds,proposalHash} from "./engine.js";
import {render} from "./view.js";
const e=process.env;
if(!e.AGENT_ADMIN_PASSWORD||e.AGENT_ADMIN_PASSWORD.length<16||!e.AGENT_FORM_SECRET||e.AGENT_FORM_SECRET.length<32||!e.AGENT_ORIGIN||!e.SALEOR_API_URL)throw Error("Configure agentic/.env");
const origin=new URL(e.AGENT_ORIGIN),url=new URL(e.SALEOR_API_URL);
const safeUrl=u=>!u.username&&!u.password&&(u.protocol==="https:"||u.protocol==="http:"&&["localhost","127.0.0.1"].includes(u.hostname));
if(!safeUrl(origin)||origin.href!==origin.origin+"/"||!safeUrl(url))throw Error("Invalid URL");
const saleor={url:url.href,channel:e.SALEOR_CHANNEL||"default-channel"},ai={key:e.OPENAI_API_KEY,model:e.OPENAI_MODEL};
const meta={version:e.META_API_VERSION,whatsapp:{account:e.WHATSAPP_PHONE_ID,token:e.WHATSAPP_TOKEN},messenger:{account:e.FACEBOOK_PAGE_ID,token:e.FACEBOOK_PAGE_TOKEN},instagram:{account:e.INSTAGRAM_ACCOUNT_ID,token:e.INSTAGRAM_PAGE_TOKEN}};
const ads={version:e.META_API_VERSION,account:e.META_AD_ACCOUNT_ID,metaToken:e.META_MARKETING_TOKEN,saleorUrl:url.href,saleorToken:e.SALEOR_APP_TOKEN,channel:saleor.channel,writeToken:e.META_AD_WRITE_TOKEN,allowPause:e.AGENT_ALLOW_AD_PAUSE==="yes"};
if((ads.metaToken||ads.writeToken||Object.values(meta).some(x=>x?.token))&&!/^v\d+\.\d+$/.test(meta.version||""))throw Error("Invalid Meta API version");
if((ads.metaToken||ads.writeToken)&&!/^\d{5,25}$/.test(ads.account||""))throw Error("Invalid Meta account");
for(const key of ["whatsapp","messenger","instagram"])if(meta[key].token&&!/^\d{3,40}$/.test(meta[key].account||""))throw Error("Invalid channel account");
const config={saleor,ai,meta},dir=resolve(e.AGENT_STATE_DIR||"agentic/state");await mkdir(dir,{recursive:true,mode:0o700});
const store=openMissions(resolve(dir,"missions.sqlite"));
let crm=null;
if(e.AGENT_CRM_DB){const path=resolve(e.AGENT_CRM_DB);if(!(await lstat(path)).isFile())throw Error("Existing CRM database required");crm=openStore(path);}
const auth="Basic "+Buffer.from("admin:"+e.AGENT_ADMIN_PASSWORD).toString("base64");
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
function send(res,status,body,type="text/plain; charset=utf-8",extra={}){res.writeHead(status,{...headers,"Content-Type":type,...extra});res.end(body);}
async function raw(req){let size=0;const chunks=[];for await(const b of req){size+=b.length;if(size>8192)throw Error("Body too large");chunks.push(b);}return Buffer.concat(chunks).toString("utf8");}
const redirect=(res,id)=>send(res,303,"","text/plain",{Location:"/agent-admin?id="+encodeURIComponent(id)});
let windowStart=0,requests=0;
const server=http.createServer(boundedHandler(async(req,res)=>{
 try{
  const u=new URL(req.url,"http://localhost");
  if(u.pathname==="/agent-api/beauty"){
   if(req.method!=="POST"||req.headers.origin!==origin.origin||!req.headers["content-type"]?.startsWith("application/json"))return send(res,403,"Forbidden");
   const now=Date.now();if(now-windowStart>=60000){windowStart=now;requests=0;}if(++requests>12)return send(res,429,"Try later","text/plain",{"Retry-After":"60"});
   const input=JSON.parse(await raw(req));if(input.consent!==true)return send(res,400,"Consent required");
   const result=await beautyTurn({question:input.question,budget:input.budget??null},config);
   return send(res,200,JSON.stringify(result),"application/json");
  }
  if(!safeEqual(req.headers.authorization,auth))return send(res,401,"Authentication required","text/plain",{"WWW-Authenticate":'Basic realm="Zain Agents"'});
  if(req.method==="GET"&&u.pathname==="/agent-admin"){
   const id=u.searchParams.get("id"),mission=id?store.get(id):null;
   return send(res,200,render({list:store.list(),mission,events:mission?store.events(id):[],contacts:crm?crm.list({}).filter(x=>x.last_inbound>0).map(x=>({id:x.id,channel:x.channel,name:x.name})):[],csrf:e.AGENT_FORM_SECRET,adsReady:!!(ads.metaToken&&ads.saleorToken),canPause:!!(ads.allowPause&&ads.writeToken)}),"text/html; charset=utf-8");
  }
  if(req.method!=="POST"||u.pathname!=="/agent-admin/action"||!req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded"))return send(res,404,"Not found");
  const form=new URLSearchParams(await raw(req));if(!safeEqual(form.get("csrf"),e.AGENT_FORM_SECRET))return send(res,403,"Forbidden");
  const action=form.get("action"),id=form.get("id");
  if(action==="sales"){
   if(!crm||form.get("consent")!=="yes")return send(res,400,"CRM and sanitized preference confirmation required");
   const mission=await runMission(store,"sales",()=>salesProposal(crm,Number(form.get("contact")),form.get("preference"),config));return redirect(res,mission.id);
  }
  if(action==="ads"){
   if(!ads.metaToken||!ads.saleorToken)return send(res,400,"Marketing read access not configured");
   const mission=await runMission(store,"ads",()=>adsProposal(ads,{from:form.get("from"),to:form.get("to")},{minSpend:Number(form.get("minSpend")),targetRoas:Number(form.get("targetRoas"))}));return redirect(res,mission.id);
  }
  const mission=store.get(id);if(!mission)return send(res,404,"Mission not found");
  if(action==="reject"){store.reject(id);return redirect(res,id);}
  if(action==="approve"){
   if(form.get("confirmed")!=="yes"||mission.kind==="ads"&&(!ads.allowPause||!ads.writeToken))return send(res,400,"Explicit approval or write configuration missing");
   store.approve(id,form.get("hash"),form.get("campaign"));return redirect(res,id);
  }
  if(action==="execute"){
   if(form.get("confirmed")!=="yes")return send(res,400,"Confirm execution");
   if(mission.kind==="sales"){if(!crm)return send(res,400,"CRM unavailable");await executeSales(store,id,crm,config);}
   else await executeAds(store,id,ads);
   return redirect(res,id);
  }
  return send(res,400,"Invalid action");
 }catch{return send(res,503,"Request unavailable. Review mission history before retrying.");}
},{limit:8,service:"agentic"}));
server.requestTimeout=30000;server.headersTimeout=10000;server.setTimeout(45000);server.listen(Number(e.AGENT_PORT||8792),"127.0.0.1",()=>console.log("Agentic service listening on localhost"));
