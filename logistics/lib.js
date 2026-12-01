import {DatabaseSync} from "node:sqlite";
import {randomUUID,createHmac} from "node:crypto";
import {gql,safeEqual} from "../crm/lib.js";

export const queries={
 orders:`query LogisticsOrders($channel:String!,$after:String){orders(first:30,after:$after,channel:$channel){pageInfo{hasNextPage endCursor} edges{node{id number status isPaid total{gross{amount currency}} fulfillments{id status trackingNumber}}}}}`,
 order:`query LogisticsOrder($id:ID!){order(id:$id){id number status isPaid channel{slug} total{gross{amount currency}} shippingAddress{firstName lastName streetAddress1 streetAddress2 city cityArea postalCode countryArea country{code} phone} fulfillments{id status trackingNumber lines{quantity orderLine{productName variantName}}}}}`,
 owner:`query LogisticsOwner($id:ID!){me{id isStaff} order(id:$id){id status channel{slug} user{id}}}`,
 tracking:`mutation LogisticsTracking($id:ID!,$input:FulfillmentUpdateTrackingInput!){orderFulfillmentUpdateTracking(id:$id,input:$input){fulfillment{id trackingNumber} errors{code}}}`
};
const orderStates=["PARTIALLY_FULFILLED","FULFILLED"];
const nextStates={registered:["in_transit","delivered","failed","returned"],in_transit:["delivered","failed","returned"],failed:["in_transit","delivered","returned"],delivered:["returned"],returned:[]};
const returnTransitions={requested:["approved","rejected"],approved:["received","rejected"],received:["closed"],rejected:[],closed:[]};
const identifier=v=>typeof v==="string"&&v.length>0&&v.length<=250&&!/[\r\n\x00]/.test(v);
const field=(v,max,min=1)=>{if(typeof v!=="string"||v.trim().length<min||v.length>max)throw Error("Invalid field");return v.trim();};
export async function listOrders(config,after=null,request=fetch){
 const {orders}=await gql(config,queries.orders,{channel:config.channel,after},request);
 if(!Array.isArray(orders?.edges)||!orders.pageInfo||orders.pageInfo.hasNextPage&&(!orders.pageInfo.endCursor||orders.pageInfo.endCursor===after))throw Error("Invalid order list");
 return {orders:orders.edges.map(e=>e.node).filter(o=>!["DRAFT","CANCELED","EXPIRED"].includes(o.status)),pageInfo:orders.pageInfo};
}
export async function readOrder(config,id,request=fetch){
 if(!identifier(id))throw Error("Invalid order");
 const {order}=await gql(config,queries.order,{id},request);
 if(order?.id!==id||order.channel?.slug!==config.channel||order.total?.gross?.currency!=="TND")throw Error("Order not available");
 return order;
}
export async function verifyOwner(config,id,token,request=fetch){
 if(!identifier(id)||typeof token!=="string"||!token||token.length>4096)throw Error("Unauthorized");
 const {me,order}=await gql({...config,token},queries.owner,{id},request);
 if(!me?.id||me.isStaff!==false||order?.id!==id||order.channel?.slug!==config.channel||order.user?.id!==me.id||["DRAFT","CANCELED","EXPIRED"].includes(order.status))throw Error("Unauthorized");
 return {user:me.id,status:order.status};
}
export function eligibleFulfillment(order,id){
 const fulfillment=order.fulfillments?.find(f=>f.id===id);
 if(!orderStates.includes(order.status)||fulfillment?.status!=="FULFILLED"||!order.shippingAddress||order.shippingAddress.country?.code!=="TN")throw Error("Fulfillment not eligible");
 return fulfillment;
}
export async function syncTracking(config,shipment,request=fetch){
 const order=await readOrder(config,shipment.order_id,request),fulfillment=eligibleFulfillment(order,shipment.fulfillment_id);
 if(!shipment.tracking)throw Error("Tracking missing");
 if(fulfillment.trackingNumber===shipment.tracking)return true;
 if(fulfillment.trackingNumber)throw Error("Existing Saleor tracking differs");
 const {orderFulfillmentUpdateTracking:p}=await gql(config,queries.tracking,{id:fulfillment.id,input:{trackingNumber:shipment.tracking,notifyCustomer:false}},request);
 if(!Array.isArray(p?.errors)||p.errors.length||p.fulfillment?.id!==fulfillment.id||p.fulfillment.trackingNumber!==shipment.tracking)throw Error("Tracking not confirmed");
 return true;
}
export function openLogistics(path){
 const db=new DatabaseSync(path);db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON");
 db.exec(`
 CREATE TABLE IF NOT EXISTS shipments(id TEXT PRIMARY KEY, order_id TEXT NOT NULL, fulfillment_id TEXT NOT NULL UNIQUE, carrier TEXT NOT NULL, tracking TEXT, state TEXT NOT NULL, changed INTEGER NOT NULL, consent INTEGER NOT NULL DEFAULT 0, consent_note TEXT NOT NULL DEFAULT '', UNIQUE(carrier,tracking));
 CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY, shipment_id TEXT NOT NULL REFERENCES shipments(id), state TEXT NOT NULL, at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS notices(shipment_id TEXT NOT NULL REFERENCES shipments(id),state TEXT NOT NULL,status TEXT NOT NULL,reference TEXT NOT NULL DEFAULT '',PRIMARY KEY(shipment_id,state));
 CREATE TABLE IF NOT EXISTS returns(id TEXT PRIMARY KEY, order_id TEXT NOT NULL, reason TEXT NOT NULL,state TEXT NOT NULL,created INTEGER NOT NULL,changed INTEGER NOT NULL,note TEXT NOT NULL DEFAULT '');
 CREATE UNIQUE INDEX IF NOT EXISTS open_return ON returns(order_id) WHERE state NOT IN ('rejected','closed');
 `);
 const tx=fn=>{db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}};
 const get=id=>db.prepare("SELECT * FROM shipments WHERE id=?").get(id);
 const byFulfillment=id=>db.prepare("SELECT * FROM shipments WHERE fulfillment_id=?").get(id);
 return {close:()=>db.close(),get,byFulfillment,
 shipments(orderId){return db.prepare("SELECT * FROM shipments WHERE order_id=? ORDER BY changed DESC").all(orderId);},
 begin(order,fulfillment,carrier,now=Date.now()){
  const id=randomUUID();
  if(!identifier(order)||!identifier(fulfillment))throw Error("Invalid order");
  db.prepare("INSERT INTO shipments(id,order_id,fulfillment_id,carrier,state,changed) VALUES(?,?,?,?,'pending',?)").run(id,order,fulfillment,field(carrier,80),now);return get(id);
 },
 register(id,tracking,now=Date.now()){
  const result=db.prepare("UPDATE shipments SET tracking=?,state='registered',changed=? WHERE id=? AND state IN ('pending','uncertain')").run(field(tracking,150),now,id);if(result.changes!==1)throw Error("Invalid shipment state");return get(id);
 },
 uncertain(id){db.prepare("UPDATE shipments SET state='uncertain' WHERE id=? AND state='pending'").run(id);},
 consent(id,enabled,note){const proof=enabled?field(note,500,5):"";if(!db.prepare("UPDATE shipments SET consent=?,consent_note=? WHERE id=?").run(enabled?1:0,proof,id).changes)throw Error("Shipment missing");},
 event(id,{eventId,state,at},now=Date.now()){
  if(!identifier(eventId)||!Object.hasOwn(nextStates,state)||!Number.isSafeInteger(at)||at<=0||at>now+60000)throw Error("Invalid event");
  return tx(()=>{
   const shipment=get(id);if(!shipment||!shipment.tracking)throw Error("Shipment missing");
   const prior=db.prepare("SELECT * FROM events WHERE id=?").get(eventId);
   if(prior){if(prior.shipment_id!==id||prior.state!==state||prior.at!==at)throw Error("Event ID collision");return {changed:false,shipment};}
   // Late events and stale regressions never overwrite a confirmed state.
   const changed=at>=shipment.changed&&nextStates[shipment.state]?.includes(state);
   db.prepare("INSERT INTO events VALUES(?,?,?,?)").run(eventId,id,state,at);
   if(changed)db.prepare("UPDATE shipments SET state=?,changed=? WHERE id=?").run(state,at,id);
   return {changed:!!changed,shipment:get(id)};
  });
 },
 reserveNotice(id,state){
  return tx(()=>{const shipment=get(id);if(!shipment?.consent||shipment.state!==state||!["in_transit","delivered"].includes(state))return false;
   return db.prepare("INSERT INTO notices(shipment_id,state,status) VALUES(?,?,'pending') ON CONFLICT DO NOTHING").run(id,state).changes===1;});
 },
 noticeResult(id,state,status,reference=""){if(!["accepted","uncertain"].includes(status))throw Error("Invalid notice status");db.prepare("UPDATE notices SET status=?,reference=? WHERE shipment_id=? AND state=? AND status='pending'").run(status,reference,id,state);},
 notices(id){return db.prepare("SELECT state,status,reference FROM notices WHERE shipment_id=?").all(id);},
 requestReturn(orderId,reason,now=Date.now()){
  if(!identifier(orderId))throw Error("Invalid order");
  const id=randomUUID();db.prepare("INSERT INTO returns(id,order_id,reason,state,created,changed) VALUES(?,?,?,'requested',?,?)").run(id,orderId,field(reason,1000,5),now,now);return id;
 },
 returns(orderId){return db.prepare("SELECT * FROM returns WHERE order_id=? ORDER BY created DESC").all(orderId);},
 returnQueue(){return db.prepare("SELECT * FROM returns WHERE state NOT IN ('closed','rejected') ORDER BY created LIMIT 100").all();},
 advanceReturn(id,state,note,now=Date.now()){
  return tx(()=>{const row=db.prepare("SELECT * FROM returns WHERE id=?").get(id);if(!row||!returnTransitions[row.state]?.includes(state))throw Error("Invalid return transition");db.prepare("UPDATE returns SET state=?,note=?,changed=? WHERE id=?").run(state,field(note,1000,5),now,id);});
 }
 };
}
export function verifyCarrier(raw,signature,secret){
 return typeof secret==="string"&&secret.length>=32&&safeEqual("sha256="+createHmac("sha256",secret).update(raw).digest("hex"),signature);
}
export async function bookShipment(order,fulfillment,shipment,config,request=fetch){
 fulfillment=eligibleFulfillment(order,fulfillment.id);
 if(!order.isPaid||fulfillment.trackingNumber)throw Error("Booking requires paid eligible fulfillment without tracking");
 if(!config.url||!config.token)throw Error("Carrier adapter not configured");
 const url=new URL(config.url);if(url.protocol!=="https:"||url.username||url.password)throw Error("Carrier HTTPS required");
 const address=order.shippingAddress;if(!address.phone||!address.streetAddress1||!address.city||!address.postalCode||!fulfillment.lines?.length)throw Error("Incomplete shipping data");
 const body={reference:shipment.id,orderReference:order.number,carrier:shipment.carrier,recipient:{name:[address.firstName,address.lastName].join(" "),phone:address.phone,address:[address.streetAddress1,address.streetAddress2].filter(Boolean).join(", "),city:address.city,region:address.countryArea||address.cityArea,postalCode:address.postalCode,country:"TN"},items:fulfillment.lines.map(l=>({name:l.orderLine?.productName,variant:l.orderLine?.variantName,quantity:l.quantity}))};
 // COD settlement is deliberately not inferred or transmitted; adapter must have a separately agreed settlement workflow.
 const response=await request(url.href,{method:"POST",headers:{Authorization:"Bearer "+config.token,"Content-Type":"application/json","Idempotency-Key":shipment.id},body:JSON.stringify(body),signal:AbortSignal.timeout(10000),redirect:"error"});
 if(!response.ok)throw Error("Carrier did not acknowledge shipment");
 const data=await response.json();if(data.reference!==shipment.id)throw Error("Carrier reference mismatch");
 return field(data.trackingNumber,150);
}
export async function notifyShipment(store,shipment,config,saleor,request=fetch){
 const template=config.templates?.[shipment.state];if(!template||!config.token||!config.phoneId||!config.version||!store.reserveNotice(shipment.id,shipment.state))return false;
 try{
  const order=await readOrder(saleor,shipment.order_id,request);
  eligibleFulfillment(order,shipment.fulfillment_id);
  const phone=(order.shippingAddress?.phone||"").replace(/[\s+-]/g,"");
  if(!/^216\d{8}$/.test(phone)||!store.get(shipment.id)?.consent||store.get(shipment.id)?.state!==shipment.state)throw Error("Invalid recipient or consent revoked");
  const body={messaging_product:"whatsapp",to:phone,type:"template",template:{name:template,language:{code:config.language},components:[{type:"body",parameters:[{type:"text",text:String(order.number)},{type:"text",text:shipment.tracking}]}]}};
  const response=await request("https://graph.facebook.com/"+config.version+"/"+config.phoneId+"/messages",{method:"POST",headers:{Authorization:"Bearer "+config.token,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(10000),redirect:"error"});
  if(!response.ok)throw Error("Meta unavailable");const data=await response.json(),id=data.messages?.[0]?.id;if(!identifier(id))throw Error("Meta did not acknowledge");
  store.noticeResult(shipment.id,shipment.state,"accepted",id);return true;
 }catch{store.noticeResult(shipment.id,shipment.state,"uncertain");return false;}
}
export function publicDetails(store,orderId){
 return {shipments:store.shipments(orderId).filter(s=>s.tracking).map(s=>({carrier:s.carrier,tracking:s.tracking,state:s.state,changed:s.changed})),returns:store.returns(orderId).map(r=>({id:r.id,state:r.state,created:r.created,changed:r.changed}))};
}
