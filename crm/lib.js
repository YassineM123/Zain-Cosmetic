import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
export const stages=["new","qualified","ordered","closed"];
export const channels=["whatsapp","messenger","instagram"];
const idOk=x=>typeof x==="string"&&/^[0-9]{3,40}$/.test(x);
const textOk=x=>typeof x==="string"&&x.trim().length>0&&x.length<=4000;
export const safeEqual=(a,b)=>typeof a==="string"&&typeof b==="string"&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export const signature=(raw,secret)=>"sha256="+createHmac("sha256",secret).update(raw).digest("hex");
export function verifyWebhook(raw,header,secret){return typeof secret==="string"&&secret.length>0&&safeEqual(signature(raw,secret),header);}
function eventTime(value,now){const n=Number(value);if(!Number.isFinite(n)||n<=0)return null;const ms=n<1e12?n*1000:n;return ms<=now+60000?Math.min(ms,now):null;}
export function parseMessages(payload,accounts,now=Date.now()){
 const out=[];
 const push=(channel,account,peer,id,text,time,name)=>{
  const at=eventTime(time,now);
  if(!accounts[channel]||account!==accounts[channel]||!idOk(peer)||typeof id!=="string"||!id||id.length>512||at===null)return;
  out.push({channel,account,peer,id,text:textOk(text)?text:"[Contenu non textuel — consulter le canal d’origine]",at,name:typeof name==="string"?name.slice(0,200):""});
 };
 for(const entry of payload.entry||[]){
  if(payload.object==="whatsapp_business_account"){
   for(const change of entry.changes||[]){
    const value=change.value||{};
    if(change.field!=="messages")continue;
    for(const m of value.messages||[])push("whatsapp",value.metadata?.phone_number_id,m.from,m.id,m.type==="text"?m.text?.body:null,m.timestamp,value.contacts?.find(c=>c.wa_id===m.from)?.profile?.name);
   }
  }else if(["page","instagram"].includes(payload.object)){
   const channel=payload.object==="page"?"messenger":"instagram";
   for(const m of entry.messaging||[]){
    if(!m.message||m.message.is_echo||m.message.is_deleted||m.recipient?.id!==entry.id)continue;
    push(channel,entry.id,m.sender?.id,m.message.mid,m.message.text,m.timestamp,"");
   }
  }
 }
 return out;
}
export function openStore(path){
 const db=new DatabaseSync(path);
 db.exec("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
 db.exec(`
 CREATE TABLE IF NOT EXISTS contacts(id INTEGER PRIMARY KEY,channel TEXT NOT NULL,account TEXT NOT NULL,peer TEXT NOT NULL,name TEXT NOT NULL DEFAULT '',email TEXT NOT NULL DEFAULT '',stage TEXT NOT NULL DEFAULT 'new',notes TEXT NOT NULL DEFAULT '',last_inbound INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL,UNIQUE(channel,account,peer));
 CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,contact_id INTEGER NOT NULL REFERENCES contacts(id),provider_id TEXT NOT NULL,direction TEXT NOT NULL,body TEXT NOT NULL,at INTEGER NOT NULL,UNIQUE(contact_id,provider_id));
 CREATE TABLE IF NOT EXISTS actions(key TEXT PRIMARY KEY,contact_id INTEGER NOT NULL REFERENCES contacts(id),kind TEXT NOT NULL,status TEXT NOT NULL,reference TEXT NOT NULL DEFAULT '',created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS messages_contact ON messages(contact_id,at);
 CREATE INDEX IF NOT EXISTS contacts_recent ON contacts(updated DESC);
 `);
 const tx=fn=>{db.exec("BEGIN IMMEDIATE");try{const result=fn();db.exec("COMMIT");return result;}catch(e){db.exec("ROLLBACK");throw e;}};
 const get=id=>db.prepare("SELECT * FROM contacts WHERE id=?").get(id);
 return {
  close:()=>db.close(),get,
  receive(events){return tx(()=>{let inserted=0;for(const m of events){
   db.prepare("INSERT INTO contacts(channel,account,peer,name,updated) VALUES(?,?,?,?,?) ON CONFLICT(channel,account,peer) DO NOTHING").run(m.channel,m.account,m.peer,m.name,m.at);
   const c=db.prepare("SELECT id FROM contacts WHERE channel=? AND account=? AND peer=?").get(m.channel,m.account,m.peer);
   const r=db.prepare("INSERT INTO messages(contact_id,provider_id,direction,body,at) VALUES(?,?,'in',?,?) ON CONFLICT(contact_id,provider_id) DO NOTHING").run(c.id,m.id,m.text,m.at);
   if(r.changes){inserted++;db.prepare("UPDATE contacts SET last_inbound=max(last_inbound,?),updated=max(updated,?),name=CASE WHEN name='' THEN ? ELSE name END WHERE id=?").run(m.at,m.at,m.name,c.id);}
  }return inserted;});},
  list({channel="",stage="",q=""}={}){return db.prepare("SELECT * FROM contacts WHERE (?='' OR channel=?) AND (?='' OR stage=?) AND (?='' OR instr(lower(name||' '||peer||' '||email),lower(?))>0) ORDER BY updated DESC LIMIT 200").all(channel,channel,stage,stage,q,q);},
  messages(id){return db.prepare("SELECT * FROM (SELECT * FROM messages WHERE contact_id=? ORDER BY at DESC,id DESC LIMIT 200) ORDER BY at,id").all(id);},
  actions(id){return db.prepare("SELECT * FROM actions WHERE contact_id=? ORDER BY created DESC LIMIT 50").all(id);},
  update(id,form,now=Date.now()){
   if(!stages.includes(form.stage)||typeof form.name!=="string"||form.name.length>200||typeof form.notes!=="string"||form.notes.length>4000||typeof form.email!=="string"||form.email.length>254||(form.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)))throw new Error("Invalid contact fields");
   return db.prepare("UPDATE contacts SET name=?,email=?,stage=?,notes=?,updated=? WHERE id=?").run(form.name.trim(),form.email.trim().toLowerCase(),form.stage,form.notes.trim(),now,id).changes;
  },
  begin(id,key,kind,now=Date.now()){
   if(!/^[a-f0-9-]{36}$/.test(key)||!["reply","draft"].includes(kind))throw new Error("Invalid action");
   return db.prepare("INSERT INTO actions(key,contact_id,kind,status,created) VALUES(?,?,?,'pending',?) ON CONFLICT(key) DO NOTHING").run(key,id,kind,now).changes===1;
  },
  finish(id,key,kind,reference,body,now=Date.now()){return tx(()=>{
   const result=db.prepare("UPDATE actions SET status='sent',reference=? WHERE key=? AND contact_id=? AND kind=? AND status='pending'").run(reference,key,id,kind);
   if(!result.changes)throw new Error("Action not pending");
   if(kind==="reply")db.prepare("INSERT INTO messages(contact_id,provider_id,direction,body,at) VALUES(?,?,'out',?,?) ON CONFLICT(contact_id,provider_id) DO NOTHING").run(id,reference,body,now);
   db.prepare("UPDATE contacts SET updated=max(updated,?) WHERE id=?").run(now,id);
  });},
  uncertain(id,key){db.prepare("UPDATE actions SET status='uncertain' WHERE contact_id=? AND key=? AND status='pending'").run(id,key);},
 };
}
export const mayReply=(contact,now=Date.now())=>contact.last_inbound>0&&now>=contact.last_inbound&&now-contact.last_inbound<24*3600000;
export const newAction=()=>randomUUID();
export async function sendReply(contact,body,config,request=fetch,now=Date.now()){
 if(!mayReply(contact,now)||!textOk(body))throw new Error("Reply outside permitted window or invalid text");
 const provider=config[contact.channel];
 if(!provider?.token||provider.account!==contact.account)throw new Error("Channel not configured");
 const wa=contact.channel==="whatsapp";
 if(wa&&body.length>4096||!wa&&body.length>1000)throw new Error("Message too long");
 const payload=wa?{messaging_product:"whatsapp",to:contact.peer,type:"text",text:{body}}:{recipient:{id:contact.peer},message:{text:body},...(contact.channel==="messenger"?{messaging_type:"RESPONSE"}:{})};
 const response=await request("https://graph.facebook.com/"+config.version+"/"+provider.account+"/messages",{method:"POST",headers:{Authorization:"Bearer "+provider.token,"Content-Type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000),redirect:"error"});
 if(!response.ok)throw new Error("Meta did not acknowledge reply");
 const data=await response.json(),id=wa?data.messages?.[0]?.id:data.message_id;
 if(data.error||typeof id!=="string"||!id)throw new Error("Meta did not acknowledge reply");
 return id;
}
export const draftQuery=`mutation CrmDraft($input:DraftOrderCreateInput!){draftOrderCreate(input:$input){order{id number status} errors{field message code}}}`;
export const catalogQuery=`query CrmCatalog($channel:String!,$after:String){products(first:50,after:$after,channel:$channel){pageInfo{hasNextPage endCursor} edges{node{name isAvailable variants{id name quantityAvailable pricing{price{gross{amount currency}}}}}}}}`;
export const historyQuery=`query CrmHistory($channel:String!,$email:String!,$after:String){orders(first:50,after:$after,channel:$channel,where:{userEmail:{eq:$email}}){pageInfo{hasNextPage endCursor} edges{node{id number created status isPaid total{gross{amount currency}}}}}}`;
export async function gql(config,query,variables,request=fetch){
 const response=await request(config.url,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+config.token},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(10000),redirect:"error"});
 if(!response.ok)throw new Error("Saleor unavailable");
 const data=await response.json();if(data.errors?.length||!data.data)throw new Error("Saleor rejected request");return data.data;
}
async function pages(config,query,vars,field,request){
 const rows=[],seen=new Set();let after=null;
 for(let page=0;page<100;page++){
  const data=(await gql(config,query,{...vars,after},request))[field];
  if(!Array.isArray(data?.edges)||!data.pageInfo)throw new Error("Invalid Saleor page");
  rows.push(...data.edges.map(e=>e.node));
  if(!data.pageInfo.hasNextPage)return rows;
  after=data.pageInfo.endCursor;if(!after||seen.has(after))throw new Error("Invalid cursor");seen.add(after);
 }throw new Error("Saleor result limit exceeded");
}
export async function catalog(config,request=fetch){
 const rows=await pages(config,catalogQuery,{channel:config.channel},"products",request);
 return rows.flatMap(p=>p.isAvailable?(p.variants||[]).flatMap(v=>{
  const m=v.pricing?.price?.gross;
  return m?.currency==="TND"&&Number.isFinite(m.amount)&&m.amount>=0&&v.quantityAvailable>0?[{id:v.id,name:p.name+" — "+v.name,price:m.amount,stock:v.quantityAvailable}]:[];
 }):[]);
}
export async function history(config,email,request=fetch){
 if(!email)return {orders:[],paid:0,revenue:0,segment:"Prospect"};
 const orders=await pages(config,historyQuery,{channel:config.channel,email},"orders",request);
 const unique=[...new Map(orders.map(o=>[o.id,o])).values()].filter(o=>!["DRAFT","CANCELED"].includes(o.status));
 const paid=unique.filter(o=>o.isPaid);
 if(paid.some(o=>o.total?.gross?.currency!=="TND"||!Number.isFinite(o.total.gross.amount)))throw new Error("Invalid order currency");
 return {orders:unique,paid:paid.length,revenue:paid.reduce((sum,o)=>sum+o.total.gross.amount,0),segment:paid.length>=3?"Fidèle":paid.length?"Client":"Prospect"};
}
export async function createDraft(contact,items,config,key,request=fetch){
 if(!contact.email||!items.length||items.length>20)throw new Error("Customer email and products required");
 const variants=await catalog(config,request),seen=new Set();
 for(const item of items){
  const v=variants.find(x=>x.id===item.variantId);
  if(!v||seen.has(v.id)||!Number.isSafeInteger(item.quantity)||item.quantity<1||item.quantity>Math.min(v.stock,99))throw new Error("Unavailable product or quantity");
  seen.add(v.id);
 }
 const input={channelId:config.channelId,userEmail:contact.email,lines:items,externalReference:"zain-crm-"+key,metadata:[{key:"zain_social_channel",value:contact.channel}]};
 const data=await gql(config,draftQuery,{input},request),p=data.draftOrderCreate;
 if(!p?.order?.id||p.errors?.length||p.order.status!=="DRAFT")throw new Error("Saleor did not confirm a draft");
 return p.order;
}
