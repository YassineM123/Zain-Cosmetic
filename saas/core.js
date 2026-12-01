import {DatabaseSync} from "node:sqlite";
import {createHash,timingSafeEqual} from "node:crypto";
import {permissions} from "../unified/core.js";
export const plans=Object.freeze({starter:Object.freeze(["overview","commerce","customer","logistics","audit"]),growth:Object.freeze(["overview","commerce","customer","logistics","audit","crm","marketing","bi"]),pro:Object.freeze([...permissions])});
const slugOk=s=>typeof s==="string"&&/^[a-z][a-z0-9-]{2,39}$/.test(s);
const hashOk=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const text=(v,max)=>{if(typeof v!=="string"||!v.trim()||v.length>max||/[\x00-\x1f]/.test(v))throw Error("Invalid field");return v.trim();};
export const tokenHash=v=>createHash("sha256").update(v).digest("hex");
function origin(value){const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.href!==u.origin+"/"||u.port||!u.hostname.includes("."))throw Error("HTTPS DNS origin required");return u.origin;}
function date(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw Error("Invalid date");return v;}
function contract(i){if(!Object.hasOwn(plans,i.plan))throw Error("Invalid plan");const from=date(i.from),until=date(i.until);if(until<from)throw Error("Invalid period");return {plan:i.plan,from,until};}
export function openRegistry(path){
 const db=new DatabaseSync(path);db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON");
 db.exec(`CREATE TABLE IF NOT EXISTS tenants(slug TEXT PRIMARY KEY,name TEXT NOT NULL,shop_origin TEXT NOT NULL UNIQUE,portal_origin TEXT NOT NULL UNIQUE,deployment TEXT NOT NULL UNIQUE,token_hash TEXT NOT NULL UNIQUE,plan TEXT NOT NULL,starts TEXT NOT NULL,ends TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('pending','active','suspended')),proof TEXT NOT NULL DEFAULT '',created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS registry_events(id INTEGER PRIMARY KEY,slug TEXT NOT NULL REFERENCES tenants(slug),actor TEXT NOT NULL,action TEXT NOT NULL,at INTEGER NOT NULL);`);
 const tx=fn=>{db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}};
 const row=slug=>db.prepare("SELECT * FROM tenants WHERE slug=?").get(slug);
 const event=(slug,actor,action)=>db.prepare("INSERT INTO registry_events(slug,actor,action,at) VALUES(?,?,?,?)").run(slug,text(actor,64),action,Date.now());
 const safe=r=>{if(!r)return null;const {token_hash,...rest}=r;return rest;};
 return {close:()=>db.close(),get:slug=>safe(row(slug)),list:()=>db.prepare("SELECT slug,name,shop_origin,portal_origin,deployment,plan,starts,ends,status,created FROM tenants ORDER BY created DESC,slug LIMIT 200").all(),events:slug=>db.prepare("SELECT actor,action,at FROM registry_events WHERE slug=? ORDER BY id DESC LIMIT 100").all(slug),
 create(i,actor){return tx(()=>{if(!slugOk(i.slug)||!slugOk(i.deployment)||!hashOk(i.tokenHash))throw Error("Invalid identity");const shop=origin(i.shop),portal=origin(i.portal),sub=contract(i);
 if(shop===portal||db.prepare("SELECT slug FROM tenants WHERE shop_origin IN (?,?) OR portal_origin IN (?,?)").get(shop,portal,shop,portal))throw Error("Origin already registered");
 db.prepare("INSERT INTO tenants(slug,name,shop_origin,portal_origin,deployment,token_hash,plan,starts,ends,status,created) VALUES(?,?,?,?,?,?,?,?,?,'pending',?)").run(i.slug,text(i.name,100),shop,portal,i.deployment,i.tokenHash,sub.plan,sub.from,sub.until,Date.now());event(i.slug,actor,"created");return safe(row(i.slug));});},
 activate(slug,proof,actor){return tx(()=>{const r=row(slug),p=text(proof,500);if(!r||!["pending","suspended"].includes(r.status)||p.length<20)throw Error("Acceptance proof required");db.prepare("UPDATE tenants SET status='active',proof=? WHERE slug=?").run(p,slug);event(slug,actor,"activated");});},
 suspend(slug,actor){return tx(()=>{if(row(slug)?.status!=="active")throw Error("Invalid transition");db.prepare("UPDATE tenants SET status='suspended' WHERE slug=?").run(slug);event(slug,actor,"suspended");});},
 renew(slug,i,actor){return tx(()=>{if(!row(slug))throw Error("Unknown tenant");const s=contract(i);db.prepare("UPDATE tenants SET plan=?,starts=?,ends=? WHERE slug=?").run(s.plan,s.from,s.until,slug);event(slug,actor,"subscription updated");});},
 rotate(slug,value,actor){return tx(()=>{if(!row(slug)||!hashOk(value))throw Error("Invalid token hash");db.prepare("UPDATE tenants SET token_hash=? WHERE slug=?").run(value,slug);event(slug,actor,"token rotated");});},
 entitlement(slug,token,portal,now=new Date()){
 if(!slugOk(slug)||typeof token!=="string"||!/^[a-f0-9]{64}$/.test(token))return null;const r=row(slug);
 if(!r||!timingSafeEqual(Buffer.from(r.token_hash,"hex"),Buffer.from(tokenHash(token),"hex"))||portal!==r.portal_origin)return null;
 const today=now.toISOString().slice(0,10),active=r.status==="active"&&today>=r.starts&&today<=r.ends;
 return {tenant:r.slug,portal:r.portal_origin,name:r.name,plan:r.plan,active,permissions:active?[...plans[r.plan]]:[],until:r.ends};
 }};
}
export async function entitlement(config,request=fetch){
 if(!slugOk(config.tenant)||!/^[a-f0-9]{64}$/.test(config.token||""))throw Error("Invalid credential");
 const url=new URL(config.url);if(url.username||url.password||url.pathname!=="/"||url.search||url.hash||url.protocol!=="https:"&&!(url.protocol==="http:"&&["localhost","127.0.0.1"].includes(url.hostname)))throw Error("Invalid registry origin");
 const res=await request(new URL("/entitlement",url).href,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+config.token},body:JSON.stringify({tenant:config.tenant,portal:config.portal}),signal:AbortSignal.timeout(5000),redirect:"error"});
 if(!res.ok)throw Error("Subscription verification failed");const d=await res.json();
 if(d.tenant!==config.tenant||d.portal!==config.portal||typeof d.name!=="string"||!d.name.trim()||d.name.length>100||typeof d.active!=="boolean"||!Object.hasOwn(plans,d.plan)||!Array.isArray(d.permissions)||d.permissions.some(p=>!plans[d.plan].includes(p))||new Set(d.permissions).size!==d.permissions.length||d.active&&(!d.permissions.includes("overview")||date(d.until)<new Date().toISOString().slice(0,10)))throw Error("Invalid entitlement");
 return d;
}
export function restrictUser(user,lease){if(!lease.active)return null;return {...user,tenantName:lease.name,permissions:new Set([...user.permissions].filter(p=>lease.permissions.includes(p)))};}
