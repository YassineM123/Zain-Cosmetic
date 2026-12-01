import {randomBytes,scryptSync} from "node:crypto";
import {permissions} from "./core.js";
const [username,...allowed]=process.argv.slice(2);
if(!/^[a-zA-Z0-9_.-]{1,64}$/.test(username||"")||!allowed.includes("overview")||allowed.some(x=>!permissions.includes(x)))throw Error("Usage: node unified/staff-hash.js username overview [module ...]");
if(process.stdin.isTTY)throw Error("Supply password on stdin, not command line");
let password="";for await(const chunk of process.stdin){password+=chunk;if(password.length>260)throw Error("Password too long");}
password=password.replace(/\r?\n$/,"");
if(password.length<16||password.length>256)throw Error("Password must be 16–256 characters");
const salt=randomBytes(16);
console.log(JSON.stringify({username,salt:salt.toString("hex"),hash:scryptSync(password,salt,64).toString("hex"),permissions:allowed}));
