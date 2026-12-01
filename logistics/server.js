import http from "node:http";
import {mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import {randomUUID} from "node:crypto";
import {safeEqual} from "../crm/lib.js";
import {boundedHandler} from "../ops/http.js";
import {openLogistics,listOrders,readOrder,verifyOwner,eligibleFulfillment,bookShipment,syncTracking,verifyCarrier,notifyShipment,publicDetails} from "./lib.js";
import {render} from "./view.js";
const e=process.env;
if(!e.LOGISTICS_ADMIN_PASSWORD||e.LOGISTICS_ADMIN_PASSWORD.length<16||!e.LOGISTICS_FORM_SECRET||e.LOGISTICS_FORM_SECRET.length<32||!e.SALEOR_API_URL||!e.SALEOR_APP_TOKEN||!e.LOGISTICS_ORIGIN)throw Error("Configure logistics/.env");
const origin=new URL(e.LOGISTICS_ORIGIN),url=new URL(e.SALEOR_API_URL);
const allowed=u=>u.protocol==="https:"||u.protocol==="http:"&&["localhost","127.0.0.1"].includes(u.hostname);
if(!allowed(origin)||origin.href!==origin.origin+"/"||!allowed(url)||url.username||url.password)throw Error("Invalid origin or Saleor URL");
const saleor={url:url.href,token:e.SALEOR_APP_TOKEN,channel:e.SALEOR_CHANNEL||"default-channel"},carrier={url:e.CARRIER_BRIDGE_URL,token:e.CARRIER_BRIDGE_TOKEN};
const meta={token:e.WHATSAPP_TOKEN,phoneId:e.WHATSAPP_PHONE_ID,version:e.META_API_VERSION,language:e.WHATSAPP_TEMPLATE_LANGUAGE||"fr",templates:{in_transit:e.WHATSAPP_TRANSIT_TEMPLATE,delivered:e.WHATSAPP_DELIVERED_TEMPLATE}};
if(meta.token&&(!/^\d{3,40}$/.test(meta.phoneId||"")||!/^v\d+\.\d+$/.test(meta.version||"")||Object.values(meta.templates).some(t=>t&&!/^[a-z0-9_]+$/.test(t))))throw Error("Invalid WhatsApp configuration");
const dir=resolve(e.LOGISTICS_STATE_DIR||"logistics/state");await mkdir(dir,{recursive:true,mode:0o700});
const store=openLogistics(resolve(dir,"logistics.sqlite"));
const auth="Basic "+Buffer.from("admin:"+e.LOGISTICS_ADMIN_PASSWORD).toString("base64");
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
function send(res,status,body,type="text/plain; charset=utf-8",extra={}){res.writeHead(status,{...headers,"Content-Type":type,...extra});res.end(body);}
const json=(res,status,data)=>send(res,status,JSON.stringify(data),"application/json");
const redirect=(res,id)=>send(res,303,"","text/plain",{Location:"/logistics-admin?order="+encodeURIComponent(id)});
async function raw(req){let size=0;const chunks=[];for await(const b of req){size+=b.length;if(size>16384)throw Error("Body too large");chunks.push(b);}return Buffer.concat(chunks);}
async function applyEvent(id,event){const r=store.event(id,event);if(r.changed)await notifyShipment(store,r.shipment,meta,saleor);return r;}
const server=http.createServer(boundedHandler(async(req,res)=>{
 const u=new URL(req.url,"http://localhost"),path=u.pathname;
 try{
  if(path==="/logistics-webhook/carrier"&&req.method==="POST"){
   const bytes=await raw(req);if(!verifyCarrier(bytes,req.headers["x-carrier-signature"],e.CARRIER_WEBHOOK_SECRET))return send(res,403,"Invalid signature");
   const event=JSON.parse(bytes.toString("utf8")),shipment=store.get(event.shipmentId);
   if(!shipment||shipment.carrier!==event.carrier||shipment.tracking!==event.trackingNumber)return send(res,404,"Shipment not found");
   await applyEvent(shipment.id,{eventId:event.eventId,state:event.state,at:event.at});return json(res,200,{ok:true});
  }
  if(path==="/logistics-api/details"||path==="/logistics-api/return"){
   if(req.method!=="POST"||req.headers.origin!==origin.origin||!req.headers["content-type"]?.startsWith("application/json"))return send(res,403,"Forbidden");
   const input=JSON.parse((await raw(req)).toString("utf8")),token=req.headers.authorization?.startsWith("Bearer ")?req.headers.authorization.slice(7):"";
   let owner;try{owner=await verifyOwner(saleor,input.orderId,token);}catch{return send(res,403,"Order unavailable");}
   if(path.endsWith("/return")){
    if(!["FULFILLED","PARTIALLY_FULFILLED","PARTIALLY_RETURNED"].includes(owner.status))return send(res,400,"Order not eligible for return");
    const returnId=store.requestReturn(input.orderId,input.reason);
    return json(res,201,{...publicDetails(store,input.orderId),returnId});
   }
   return json(res,200,publicDetails(store,input.orderId));
  }
  if(!path.startsWith("/logistics-admin"))return send(res,404,"Not found");
  if(!safeEqual(req.headers.authorization,auth))return send(res,401,"Authentication required","text/plain",{"WWW-Authenticate":'Basic realm="Zain Logistics"'});
  if(req.method==="GET"&&path==="/logistics-admin"){
   const after=u.searchParams.get("after")||null,id=u.searchParams.get("order");let orders=[],pageInfo=null,order=null,warning="";
   try{const page=await listOrders(saleor,after);orders=page.orders;pageInfo=page.pageInfo;if(id)order=await readOrder(saleor,id);}catch{warning="Données Saleor indisponibles. Aucune commande fictive affichée.";}
   const shipments=order?store.shipments(order.id):[];
   return send(res,200,render({orders,pageInfo,order,shipments,notices:Object.fromEntries(shipments.map(s=>[s.id,store.notices(s.id)])),returns:order?store.returns(order.id):[],queue:store.returnQueue(),warning,csrf:e.LOGISTICS_FORM_SECRET,bridge:!!(carrier.url&&carrier.token),whatsapp:!!meta.token}),"text/html; charset=utf-8");
  }
  if(req.method!=="POST"||path!=="/logistics-admin/action"||!req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded"))return send(res,404,"Not found");
  const form=new URLSearchParams((await raw(req)).toString("utf8"));if(!safeEqual(form.get("csrf"),e.LOGISTICS_FORM_SECRET))return send(res,403,"Forbidden");
  const action=form.get("action"),orderId=form.get("order"),id=form.get("shipment");
  const order=await readOrder(saleor,orderId);
  if(action==="register"||action==="book"){
   const fulfillment=eligibleFulfillment(order,form.get("fulfillment")),name=(form.get("carrier")||"").trim();
   if(!name||name.length>80||store.byFulfillment(fulfillment.id))return send(res,409,"Shipment exists or carrier invalid");
   if(action==="book"&&(!carrier.url||!carrier.token||fulfillment.trackingNumber||!order.isPaid||form.get("approved")!=="yes"))return send(res,400,"Booking requires a paid order, no existing tracking, adapter and staff confirmation");
   const tracking=(form.get("tracking")||"").trim();
   if(action==="register"&&(form.get("approved")!=="yes"||!tracking||tracking.length>150||fulfillment.trackingNumber&&fulfillment.trackingNumber!==tracking))return send(res,400,"Invalid or conflicting tracking");
   const shipment=store.begin(orderId,fulfillment.id,name);
   try{
    const confirmed=action==="book"?await bookShipment(order,fulfillment,shipment,carrier):tracking;
    store.register(shipment.id,confirmed);
   }catch{store.uncertain(shipment.id);return send(res,502,"Shipment result uncertain. Reconcile with carrier before any new booking.");}
   return redirect(res,orderId);
  }
  if(action==="return"){const r=store.returns(orderId).find(x=>x.id===form.get("return"));if(!r)return send(res,404,"Return not found");store.advanceReturn(r.id,form.get("state"),form.get("note"));return redirect(res,orderId);}
  if(action==="staff-return"){
   if(!["FULFILLED","PARTIALLY_FULFILLED","PARTIALLY_RETURNED"].includes(order.status))return send(res,400,"Order not eligible");store.requestReturn(orderId,form.get("reason"));return redirect(res,orderId);
  }
  const shipment=store.get(id);if(!shipment||shipment.order_id!==orderId)return send(res,404,"Shipment not found");
  if(action==="reconcile"){
   eligibleFulfillment(order,shipment.fulfillment_id);
   if(form.get("approved")!=="yes")return send(res,400,"Carrier proof required");
   store.register(id,form.get("tracking"));
  }else if(action==="sync"){await syncTracking(saleor,shipment);}
  else if(action==="consent"){store.consent(id,form.get("consent")==="yes",form.get("note")||"");}
  else if(action==="event"){
   if(form.get("approved")!=="yes")return send(res,400,"Carrier evidence required");
   await applyEvent(id,{eventId:randomUUID(),state:form.get("state"),at:Date.now()});
  }else return send(res,400,"Invalid action");
  return redirect(res,orderId);
 }catch{return send(res,400,"Request failed. Check fields, provider and existing records before retrying.");}
},{limit:16,service:"logistics"}));
server.requestTimeout=30000;server.headersTimeout=10000;server.setTimeout(40000);server.listen(Number(e.LOGISTICS_PORT||8791),"127.0.0.1",()=>console.log("Logistics listening on localhost"));
