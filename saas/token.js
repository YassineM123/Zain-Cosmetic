import {randomBytes} from "node:crypto";
import {tokenHash} from "./core.js";
const token=randomBytes(32).toString("hex");
console.log("Instance secret (store privately): "+token+"\nRegistry SHA-256: "+tokenHash(token));
