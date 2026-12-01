import http from "node:http";
import {boundedHandler} from "../ops/http.js";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {equalSecret,sha256,dateRange,purchaseEvent,summarize,loadMeta,loadOrders,saleor,orderQuery,sendPurchase} from "./lib.js";
const e=process.env;
const required=["MARKETING_ADMIN_PASSWORD","SALEOR_WEBHOOK_TOKEN","SALEOR_API_URL","SALEOR_APP_TOKEN","META_API_VERSION","META_AD_ACCOUNT_ID","META_PIXEL_ID","META_MARKETING_TOKEN","META_CAPI_TOKEN"];
if(required.some(key=>!e[key])||e.MARKETING_ADMIN_PASSWORD.length<16||e.SALEOR_WEBHOOK_TOKEN.length<32||!/^v\d+\.\d+$/.test(e.META_API_VERSION)||!/^\d{5,25}$/.test(e.META_AD_ACCOUNT_ID)||!/^\d{5,25}$/.test(e.META_PIXEL_ID))throw new Error("Missing or invalid marketing configuration. See README.");
const apiUrl=new URL(e.SALEOR_API_URL);
if(apiUrl.protocol!=="https:"&&!(apiUrl.protocol==="http:"&&["localhost","127.0.0.1"].includes(apiUrl.hostname)))throw new Error("Use HTTPS for non-local Saleor API.");
const config={version:e.META_API_VERSION,account:e.META_AD_ACCOUNT_ID,pixel:e.META_PIXEL_ID,metaToken:e.META_MARKETING_TOKEN,capiToken:e.META_CAPI_TOKEN,saleorUrl:apiUrl.href,saleorToken:e.SALEOR_APP_TOKEN,channel:e.SALEOR_CHANNEL||"default-channel",testCode:e.META_TEST_EVENT_CODE};
const state=resolve(e.MARKETING_STATE_DIR||"marketing-server/state",config.testCode?"test":"live");
await mkdir(state,{recursive:true,mode:0o700});
const pending=new Set();
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=value=>value===null?"—":Number(value).toLocaleString("fr-TN",{maximumFractionDigits:3});
function send(res,status,body,type="text/plain; charset=utf-8"){
 res.writeHead(status,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'","Referrer-Policy":"no-referrer"});res.end(body);
}
async function rawBody(req){
 const chunks=[];let size=0;
 for await(const chunk of req){size+=chunk.length;if(size>16384)throw new Error("Body too large.");chunks.push(chunk);}
 return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function dashboard(range,rows,error){
 return '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Zain Marketing Intelligence</title><style>body{font:15px system-ui;margin:0;background:#f7f8f2;color:#202820}main{max-width:1200px;margin:40px auto;padding:24px}h1{margin:0 0 8px}form{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:25px 0}input,button{padding:10px;border:1px solid #9fae98;border-radius:6px}button{background:#273d28;color:white}section{display:flex;gap:14px;flex-wrap:wrap}article{flex:1;min-width:140px;padding:18px;background:white;border-radius:10px}article b{display:block;font-size:24px;margin-top:8px}.table{overflow:auto;background:white;margin-top:22px;border-radius:10px}table{border-collapse:collapse;width:100%;white-space:nowrap}td,th{text-align:left;padding:12px;border-bottom:1px solid #e3e7df}small{display:block;line-height:1.7;margin-top:20px}</style><main><h1>Zain Marketing Intelligence</h1><p>Meta Ads × Saleor · Tunisie</p><form method="get"><label>Du <input type="date" name="from" value="'+esc(range.from)+'" required></label><label>Au <input type="date" name="to" value="'+esc(range.to)+'" required></label><button>Actualiser</button></form>'+ (error?'<p role="alert">'+esc(error)+'</p>':renderRows(rows))+'<small>Attribution par identifiant de campagne UTM déclaré au checkout (pas une attribution Meta vérifiée). Les commandes sont regroupées par date de création et statut de paiement actuel. CA payé brut, hors ajustement des remboursements et coûts produits/logistique. CA après Ads n’est pas un bénéfice net. ROAS et CPA ne sont pas calculés sans dépenses attribuées. Les dates Meta suivent le fuseau du compte publicitaire.</small></main></html>';
}
function renderRows(rows){
 const sum=k=>rows.reduce((a,r)=>a+r[k],0),spend=sum("spend"),revenue=rows.filter(r=>r.id!=="unattributed").reduce((a,r)=>a+r.paidRevenue,0);
 const metrics=[["Dépenses",fmt(spend)+" DT"],["Commandes payées",fmt(sum("paid"))],["CA payé attribué",fmt(revenue)+" DT"],["ROAS attribué",spend>0?fmt(revenue/spend):"—"]];
 return '<section>'+metrics.map(([label,value])=>'<article>'+esc(label)+'<b>'+esc(value)+'</b></article>').join("")+'</section><div class="table"><table><thead><tr>'+["Campagne","Dépenses DT","Impressions","Clics","Commandes","Payées","CA payé DT","ROAS","CPA payé DT","CA après Ads DT"].map(c=>'<th>'+esc(c)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.name)+(r.id==="unattributed"?"":" ("+esc(r.id)+")")+'</td>'+[r.spend,r.impressions,r.clicks,r.placed,r.paid,r.paidRevenue,r.roas,r.spend>0?r.cpa:null,r.id==="unattributed"?null:r.afterAds].map(v=>'<td>'+esc(fmt(v))+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
}
async function webhook(req,res){
 if(!equalSecret(req.headers.authorization,"Bearer "+e.SALEOR_WEBHOOK_TOKEN))return send(res,401,"Unauthorized");
 const payload=await rawBody(req);
 const event=payload.data?.event||payload.data?.object||payload;
 if(event.__typename!=="OrderFullyPaid"||typeof event.order?.id!=="string"||event.order.id.length>200||typeof event.issuedAt!=="string")return send(res,400,"Invalid event");
 const key=sha256(event.order.id);const file=resolve(state,key+".sent");
 if(pending.has(key))return send(res,503,"Retry");
 pending.add(key);
 try{
   try{await readFile(file);return send(res,200,"Already acknowledged");}catch(error){if(error.code!=="ENOENT")throw error;}
   const {order}=await saleor(config,orderQuery,{id:event.order.id});
   if(!order||order.channel?.slug!==config.channel)return send(res,200,"Skipped");
   const conversion=purchaseEvent(order,event.issuedAt);if(!conversion)return send(res,200,"Skipped");
   await sendPurchase(config,conversion);await writeFile(file,"sent\n",{flag:"wx",mode:0o600});
   return send(res,200,"Acknowledged");
 }finally{pending.delete(key);}
}
const server=http.createServer(boundedHandler(async(req,res)=>{
 try{
 const url=new URL(req.url,"http://localhost");
 if(req.method==="POST"&&url.pathname==="/webhooks/saleor")return await webhook(req,res);
 if(req.method!=="GET"||url.pathname!=="/")return send(res,404,"Not found");
 const auth="Basic "+Buffer.from("admin:"+e.MARKETING_ADMIN_PASSWORD).toString("base64");
 if(!equalSecret(req.headers.authorization,auth)){res.writeHead(401,{"WWW-Authenticate":'Basic realm="Zain Marketing"',"Cache-Control":"no-store"});return res.end("Authentication required");}
 const today=new Date().toISOString().slice(0,10),start=new Date(Date.now()-6*86400000).toISOString().slice(0,10);
 let range={from:url.searchParams.get("from")||start,to:url.searchParams.get("to")||today};
 try{range=dateRange(range.from,range.to);const [campaigns,orders]=await Promise.all([loadMeta(config,range),loadOrders(config,range)]);return send(res,200,dashboard(range,summarize(campaigns,orders),null),"text/html; charset=utf-8");}
 catch{return send(res,503,dashboard(range,[],"Données indisponibles. Vérifiez les dates, les accès et la devise TND."),"text/html; charset=utf-8");}
 }catch{if(!res.headersSent)send(res,503,"Request failed; retry later");else res.end();}
},{limit:16,service:"marketing-server",log:e.OPS_REQUEST_LOG==="1"}));
server.requestTimeout=15000;server.headersTimeout=10000;
server.keepAliveTimeout=5000;
server.maxHeadersCount=64;
server.setTimeout(30000);
server.listen(Number(e.MARKETING_PORT||8787),"127.0.0.1",()=>console.log("Marketing dashboard listening on localhost"));
