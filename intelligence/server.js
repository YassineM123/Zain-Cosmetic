import http from "node:http";
import {boundedHandler} from "../ops/http.js";
import {safeEqual} from "../crm/lib.js";
import {runAgents,generateBrief} from "./agents.js";
const e=process.env;
if(!e.INTELLIGENCE_PASSWORD||e.INTELLIGENCE_PASSWORD.length<16||!e.INTELLIGENCE_FORM_SECRET||e.INTELLIGENCE_FORM_SECRET.length<32||!e.SALEOR_API_URL||!e.SALEOR_APP_TOKEN)throw Error("Configure intelligence/.env");
const url=new URL(e.SALEOR_API_URL);
if(url.protocol!=="https:"&&!(url.protocol==="http:"&&["localhost","127.0.0.1"].includes(url.hostname)))throw Error("Saleor HTTPS required");
const config={url:url.href,token:e.SALEOR_APP_TOKEN,channel:e.SALEOR_CHANNEL||"default-channel"};
const model={key:e.OPENAI_API_KEY,model:e.OPENAI_MODEL};
const auth="Basic "+Buffer.from("admin:"+e.INTELLIGENCE_PASSWORD).toString("base64");
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'","Referrer-Policy":"no-referrer"};
const escape=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=v=>v===null?"Données insuffisantes":v.toLocaleString("fr-TN",{maximumFractionDigits:2});
function send(res,status,body,type="text/plain; charset=utf-8",extra={}){res.writeHead(status,{...headers,"Content-Type":type,...extra});res.end(body);}
function render(report,brief="",warning=""){
 const d=report.demand;
 return '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Zain Intelligence</title><style>body{font:16px system-ui;background:#f6f5ef;color:#202820;margin:0}main{max-width:1000px;margin:auto;padding:24px}section{background:white;padding:18px;margin:16px 0;border-radius:8px}table{width:100%;border-collapse:collapse}td,th{padding:10px;text-align:left;border-bottom:1px solid #ddd}button{padding:12px;background:#416b50;color:white;border:0;cursor:pointer}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}small{display:block;line-height:1.6}</style><main><h1>Zain Intelligence</h1><p>Agents métier · lecture seule · données Saleor</p><section><h2>Agent prévisions</h2><p>Commandes actuellement payées créées sur les 28 derniers jours UTC : <b>'+d.observed+'</b></p><p>Projection sur 7 jours : <b>'+escape(fmt(d.expectedSevenDays))+'</b></p><p>Erreur absolue moyenne de validation (commandes/jour) : '+escape(fmt(d.holdoutMae))+'</p><small>Moyenne historique, pas une garantie de ventes. Au moins 10 commandes payées nécessaires. Les remboursements et variations de demande ne sont pas modélisés.</small></section><section><h2>Agent stock</h2><p>'+report.stock.length+' variantes suivies à 5 unités disponibles ou moins.</p><table><thead><tr><th>Produit</th><th>Variante</th><th>Disponible</th></tr></thead><tbody>'+report.stock.map(s=>'<tr><td>'+escape(s.name)+'</td><td>'+escape(s.variant)+'</td><td>'+s.available+'</td></tr>').join("")+'</tbody></table><small>Disponibilité du canal, pas inventaire physique. Vérifier avant réapprovisionnement.</small></section><section><h2>Agent synthèse IA</h2>'+(model.key&&model.model?'<form method="post" action="/brief"><input type="hidden" name="csrf" value="'+escape(e.INTELLIGENCE_FORM_SECRET)+'"><button>Générer une synthèse IA</button></form>':'<p>Modèle externe non configuré. Les agents stock et prévisions restent disponibles.</p>')+(warning?'<p role="alert">'+escape(warning)+'</p>':'')+(brief?'<pre>'+escape(brief)+'</pre>':'')+'<small>Aucune action automatique, aucune donnée personnelle transmise. Validation humaine nécessaire.</small></section></main></html>';
}
let busy=false;
const server=http.createServer(boundedHandler(async(req,res)=>{
 if(!safeEqual(req.headers.authorization,auth))return send(res,401,"Authentication required","text/plain",{"WWW-Authenticate":'Basic realm="Zain Intelligence"'});
 const u=new URL(req.url,"http://localhost"),brief=req.method==="POST"&&u.pathname==="/brief";
 if(!brief&&!(req.method==="GET"&&u.pathname==="/"))return send(res,404,"Not found");
 if(busy)return send(res,429,"Une analyse est déjà en cours");
 busy=true;
 try{
  if(brief){
   if(!req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded"))return send(res,415,"Invalid form");
   let size=0;const chunks=[];
   for await(const chunk of req){size+=chunk.length;if(size>2048)return send(res,413,"Form too large");chunks.push(chunk);}
   if(!safeEqual(new URLSearchParams(Buffer.concat(chunks).toString("utf8")).get("csrf"),e.INTELLIGENCE_FORM_SECRET))return send(res,403,"Invalid form");
  }
  const report=await runAgents(config);
  let summary="",warning="";
  if(brief){try{summary=await generateBrief(report,model);}catch{warning="Synthèse IA indisponible. Les données Saleor restent visibles.";}}
  return send(res,200,render(report,summary,warning),"text/html; charset=utf-8");
 }catch{return send(res,503,"Données indisponibles. Vérifiez la connexion Saleor.");}
 finally{busy=false;}
},{limit:16,service:"intelligence",log:e.OPS_REQUEST_LOG==="1"}));
server.requestTimeout=30000;server.headersTimeout=10000;
server.keepAliveTimeout=5000;
server.maxHeadersCount=64;
server.setTimeout(30000);
server.listen(Number(e.INTELLIGENCE_PORT||8789),"127.0.0.1",()=>console.log("Zain Intelligence listening on localhost"));
