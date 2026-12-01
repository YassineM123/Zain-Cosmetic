import assert from "node:assert/strict";
import http from "node:http";
import {once} from "node:events";
import {scryptSync} from "node:crypto";
import {chromium} from "playwright";
import {parseUsers,openAudit} from "../unified/core.js";
import {handler} from "../unified/server.js";
const salt="b".repeat(32),password="browser-test-password",username="operator";
const users=parseUsers(JSON.stringify([{username,salt,hash:scryptSync(password,Buffer.from(salt,"hex"),64).toString("hex"),permissions:["overview","crm","audit"]}]));
const audit=openAudit(":memory:");
let calls=0;
const config={users,origin:"",upstreams:{crm:{port:8788,password:"fake-service-secret"}},paths:{},saleorDashboard:"",audit};
const upstream=async(url,opts)=>{
 assert.equal(opts.headers.Authorization,"Basic "+Buffer.from("admin:fake-service-secret").toString("base64"));
 if(opts.method==="POST"){assert.equal(new URL(url).pathname,"/reply");assert.equal(new URLSearchParams(opts.body.toString()).get("csrf"),"fixture");assert.equal(new URLSearchParams(opts.body.toString()).get("body"),"Test");calls++;return new Response("",{status:303,headers:{Location:"/?id=1"}});}
 return new Response('<!doctype html><html lang="fr"><style>body{font:16px system-ui}</style><h1>CRM test</h1><form method="post" action="/reply"><input type="hidden" name="csrf" value="fixture"><label>Réponse<textarea name="body"></textarea></label><button>Envoyer</button></form></html>',{headers:{"Content-Type":"text/html"}});
};
const server=http.createServer(handler(config,upstream));server.listen(0,"127.0.0.1");await once(server,"listening");config.origin="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},httpCredentials:{username,password}});
 await page.goto(config.origin);
 await page.getByRole("heading",{name:"Vue générale",exact:true}).waitFor();
 assert.equal(await page.getByRole("navigation").getByRole("link",{name:"Agentic AI"}).count(),0);
 await page.getByRole("navigation").getByRole("link",{name:"CRM omnicanal"}).click();
 await page.getByRole("heading",{name:"CRM test"}).waitFor();
 await page.getByLabel("Réponse").fill("Test");
 await page.getByRole("button",{name:"Envoyer"}).click();
 await page.waitForURL(url=>url.pathname==="/modules/crm/"&&url.searchParams.get("id")==="1");
 assert.equal(calls,1);
 await page.getByRole("navigation").getByRole("link",{name:"Journal d’audit"}).click();
 await page.getByRole("heading",{name:"Journal d’audit"}).waitFor();
 await page.getByRole("cell",{name:"operator",exact:true}).waitFor();
 await page.getByRole("cell",{name:"303",exact:true}).waitFor();
 await page.getByRole("navigation").getByRole("link",{name:"Vue générale"}).click();
 await page.getByRole("heading",{name:"Vue générale",exact:true}).waitFor();
 console.log("PASS: unified portal mobile navigation, authenticated module form and audit.");
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));audit.close();}
