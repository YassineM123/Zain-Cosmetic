import {DatabaseSync} from "node:sqlite";
import {randomBytes,createHash} from "node:crypto";
const digest=v=>createHash("sha256").update(v).digest("hex");
const token=()=>randomBytes(32).toString("hex");
export const validToken=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
export function emailAddress(value){if(typeof value!=="string")throw Error("Invalid email");const email=value.trim().toLowerCase();if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.split("@").length!==2)throw Error("Invalid email");return email;}
function field(value,min,max){if(typeof value!=="string"||value.trim().length<min||value.length>max)throw Error("Invalid field");return value.trim();}
export function openCustomerStore(path){
 const db=new DatabaseSync(path);db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS tickets(reference TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL,message TEXT NOT NULL,created INTEGER NOT NULL,resolved INTEGER NOT NULL DEFAULT 0); CREATE TABLE IF NOT EXISTS newsletter(email TEXT PRIMARY KEY,status TEXT NOT NULL,confirm_hash TEXT UNIQUE,unsubscribe_hash TEXT UNIQUE,requested INTEGER NOT NULL,confirmed INTEGER);");
 return {close:()=>db.close(),
 contact(input,now=Date.now()){const reference=randomBytes(12).toString("hex");db.prepare("INSERT INTO tickets(reference,name,email,message,created) VALUES(?,?,?,?,?)").run(reference,field(input.name,1,120),emailAddress(input.email),field(input.message,5,3000),now);return reference;},
 tickets(){return db.prepare("SELECT * FROM tickets WHERE resolved=0 ORDER BY created LIMIT 200").all();},
 resolve(reference){return db.prepare("UPDATE tickets SET resolved=1 WHERE reference=? AND resolved=0").run(reference).changes===1;},
 requestNewsletter(input,now=Date.now()){
  if(input.consent!==true)throw Error("Consent required");const email=emailAddress(input.email);
  const previous=db.prepare("SELECT status,requested FROM newsletter WHERE email=?").get(email);
  if(previous&&(previous.status==="active"||now-previous.requested<15*60000))return null;
  const confirm=token(),unsubscribe=token();
  db.prepare("INSERT INTO newsletter(email,status,confirm_hash,unsubscribe_hash,requested) VALUES(?,'pending',?,?,?) ON CONFLICT(email) DO UPDATE SET status='pending',confirm_hash=excluded.confirm_hash,unsubscribe_hash=excluded.unsubscribe_hash,requested=excluded.requested,confirmed=NULL").run(email,digest(confirm),digest(unsubscribe),now);
  return {email,confirm,unsubscribe};
 },
 confirm(value,now=Date.now()){return validToken(value)&&db.prepare("UPDATE newsletter SET status='active',confirmed=?,confirm_hash=NULL WHERE status='pending' AND confirm_hash=? AND requested>=?").run(now,digest(value),now-86400000).changes===1;},
 unsubscribe(value){return validToken(value)&&db.prepare("UPDATE newsletter SET status='unsubscribed',confirm_hash=NULL WHERE unsubscribe_hash=? AND status!='unsubscribed'").run(digest(value)).changes===1;},
 activeCount(){return db.prepare("SELECT count(*) AS n FROM newsletter WHERE status='active'").get().n;},
 activeEmails(){return db.prepare("SELECT email,confirmed FROM newsletter WHERE status='active' ORDER BY confirmed DESC LIMIT 200").all();}
 };
}
export async function sendConfirmation(entry,config,request=fetch){
 const confirm=new URL("/customer-api/confirm?token="+entry.confirm,config.origin),unsubscribe=new URL("/customer-api/unsubscribe?token="+entry.unsubscribe,config.origin);
 const response=await request("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+config.key,"Content-Type":"application/json"},body:JSON.stringify({from:config.from,to:[entry.email],subject:"Confirmez votre inscription Zain Cosmetic",text:"Confirmez votre inscription (24h) : "+confirm.href+"\n\nAnnuler ou se désinscrire : "+unsubscribe.href+"\nSi vous n’avez rien demandé, ignorez ce message."}),signal:AbortSignal.timeout(8000),redirect:"error"});
 if(!response.ok||typeof (await response.json()).id!=="string")throw Error("Email provider unavailable");
}
