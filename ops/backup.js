import {createHash} from "node:crypto";
import {createReadStream,createWriteStream} from "node:fs";
import {mkdir,lstat,readdir,readFile,writeFile,copyFile,chmod,realpath,rename,rm} from "node:fs/promises";
import {resolve,join,relative,isAbsolute,dirname} from "node:path";
import {pipeline} from "node:stream/promises";
import {spawn} from "node:child_process";
import {DatabaseSync} from "node:sqlite";
import {pathToFileURL,fileURLToPath} from "node:url";

const repo=fileURLToPath(new URL("../",import.meta.url));
async function regular(path){
 const stat=await lstat(path);
 if(!stat.isFile()||stat.isSymbolicLink())throw Error("Not a regular file: "+path);
 return stat;
}
async function hash(path){
 const h=createHash("sha256");for await(const chunk of createReadStream(path))h.update(chunk);
 return h.digest("hex");
}
async function listFiles(dir,prefix=""){
 const paths=[];
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const name=prefix+entry.name;
  if(entry.isSymbolicLink())throw Error("Symlink not allowed in backup");
  if(entry.isDirectory())paths.push(...await listFiles(join(dir,entry.name),name+"/"));
  else if(entry.isFile())paths.push(name);
  else throw Error("Unsupported backup entry");
 }
 return paths.sort();
}
export async function writeManifest(dir){
 const names=(await listFiles(dir)).filter(x=>x!=="manifest.json");
 if(!names.length)throw Error("Empty backup");
 const files=[];
 for(const path of names){const file=join(dir,path),stat=await regular(file);files.push({path,size:stat.size,sha256:await hash(file)});}
 await writeFile(join(dir,"manifest.json"),JSON.stringify({version:1,createdAt:new Date().toISOString(),files},null,2)+"\n",{flag:"wx",mode:0o600});
}
export async function verifyBackup(dir){
 await regular(join(dir,"manifest.json"));
 const manifest=JSON.parse(await readFile(join(dir,"manifest.json"),"utf8"));
 if(manifest.version!==1||!Array.isArray(manifest.files)||!manifest.files.length)throw Error("Invalid manifest");
 const actual=(await listFiles(dir)).filter(x=>x!=="manifest.json");
 const expected=new Set();
 for(const entry of manifest.files){
  if(typeof entry.path!=="string"||!actual.includes(entry.path)||expected.has(entry.path)||!/^[a-f0-9]{64}$/.test(entry.sha256))throw Error("Invalid or missing manifest entry");
  expected.add(entry.path);
  const file=join(dir,entry.path),stat=await regular(file);
  if(stat.size!==entry.size||await hash(file)!==entry.sha256)throw Error("Backup verification failed: "+entry.path);
 }
 if(expected.size!==actual.length)throw Error("Unexpected backup files");
 return expected.size;
}
export async function snapshotCrm(source,target){
 await regular(source);
 const db=new DatabaseSync(source,{readOnly:true});
 try{db.exec("PRAGMA busy_timeout=5000");db.prepare("VACUUM INTO ?").run(target);}finally{db.close();}
 await chmod(target,0o600);
 const copy=new DatabaseSync(target,{readOnly:true});
 try{if(copy.prepare("PRAGMA integrity_check").get().integrity_check!=="ok")throw Error("CRM integrity check failed");}finally{copy.close();}
}
async function commandToFile(args,target){
 const child=spawn("docker",["compose",...args],{cwd:join(repo,"saleor-backend"),stdio:["ignore","pipe","inherit"]});
 const done=new Promise((ok,fail)=>{child.once("error",fail);child.once("close",code=>code===0?ok():fail(Error("Docker command failed: "+code)));});
 try{await Promise.all([pipeline(child.stdout,createWriteStream(target,{flags:"wx",mode:0o600})),done]);}catch(e){child.kill();throw e;}
 if(!(await regular(target)).size)throw Error("Empty export");
}
async function copyMarkers(source,target){
 const info=await lstat(source);
 if(!info.isDirectory()||info.isSymbolicLink())throw Error("Invalid marketing state directory");
 await mkdir(target,{mode:0o700});
 for(const entry of await readdir(source,{withFileTypes:true})){
  const src=join(source,entry.name),dst=join(target,entry.name);
  if(entry.isDirectory()&&["live","test"].includes(entry.name))await copyMarkers(src,dst);
  else if(entry.isFile()&&/^[a-f0-9]{64}\.sent$/.test(entry.name)){await regular(src);await copyFile(src,dst);await chmod(dst,0o600);}
  else throw Error("Unexpected marketing state entry: "+entry.name);
 }
}
async function createBackup(destination){
 if(process.env.BACKUP_MAINTENANCE!=="confirmed")throw Error("Pause external writes and workers; set BACKUP_MAINTENANCE=confirmed only after verification");
 const parent=await realpath(dirname(resolve(destination)));
 const final=join(parent,resolve(destination).split(/[\\/]/).pop());
 const rel=relative(await realpath(repo),final);
 if(!rel||(!rel.startsWith("..")&&!isAbsolute(rel)))throw Error("Backup destination must be outside repository");
 try{await lstat(final);throw Error("Destination already exists");}catch(e){if(e.code!=="ENOENT")throw e;}
 const partial=final+".partial";
 await mkdir(partial,{mode:0o700});
 try{
  await commandToFile(["exec","-T","db","pg_dump","-U","saleor","-Fc","saleor"],join(partial,"saleor.dump"));
  await commandToFile(["exec","-T","api","tar","-C","/app/media","-cf","-","."],join(partial,"media.tar"));
  if(process.env.BACKUP_CRM_DB)await snapshotCrm(resolve(process.env.BACKUP_CRM_DB),join(partial,"crm.sqlite"));
  if(process.env.BACKUP_CUSTOMER_DB)await snapshotCrm(resolve(process.env.BACKUP_CUSTOMER_DB),join(partial,"customer.sqlite"));
  if(process.env.BACKUP_LOGISTICS_DB)await snapshotCrm(resolve(process.env.BACKUP_LOGISTICS_DB),join(partial,"logistics.sqlite"));
  if(process.env.BACKUP_AGENT_DB)await snapshotCrm(resolve(process.env.BACKUP_AGENT_DB),join(partial,"missions.sqlite"));
  if(process.env.BACKUP_UNIFIED_DB)await snapshotCrm(resolve(process.env.BACKUP_UNIFIED_DB),join(partial,"audit.sqlite"));
  if(process.env.BACKUP_MARKETING_STATE)await copyMarkers(resolve(process.env.BACKUP_MARKETING_STATE),join(partial,"marketing"));
  await writeManifest(partial);
  await verifyBackup(partial);
  await rename(partial,final);
  console.log("Verified backup created:",final);
 }catch(e){await rm(partial,{recursive:true,force:true});throw e;}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [mode,dir,...extra]=process.argv.slice(2);
 try{
  if(!dir||extra.length||!["create","verify"].includes(mode))throw Error("Usage: node ops/backup.js create|verify DIRECTORY");
  if(mode==="create")await createBackup(dir);else console.log("Verified files:",await verifyBackup(resolve(dir)));
 }catch(e){console.error(e.message);process.exitCode=1;}
}
