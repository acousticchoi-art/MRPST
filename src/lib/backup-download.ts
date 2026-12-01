import {backupTables,validateBackup,validateRows,isRecord,uuidPattern,type Row} from "./backup-restore";

export const backupFileLimit=64_000_000;
type Table=typeof backupTables[number];
type Page={table:Table;cursor:string|null;limit:number;length:number;next:string|null;digest:string;rows?:Row[]};
type ManifestPage={length:number;digest:string};
const sha256=async(rows:Row[])=>{
 if(!globalThis.crypto?.subtle)throw Error("crypto_unavailable");
 return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(rows))))).map(n=>n.toString(16).padStart(2,"0")).join("");
};
export class BackupDownloadError extends Error{
 constructor(code:string,public readonly diagnostic:string){super(code);this.name="BackupDownloadError";}
}
const errorCode=(error:unknown)=>error instanceof Error?error.message:"read_failed";
const digestPattern=/^[0-9a-f]{64}$/;
const validId=(x:unknown):x is string=>typeof x==="string"&&uuidPattern.test(x);

// Existing version 2 files remain readable. Newly downloaded files have a
// per-page SHA-256 manifest; check it before offering restore.
export async function verifyBackupIntegrity(value:unknown){
 const checked=validateBackup(value);
 if(!isRecord(value)||value.integrity===undefined)return checked;
 const integrity=value.integrity;
 if(!isRecord(integrity)||integrity.algorithm!=="SHA-256"||!isRecord(integrity.pages)||Object.keys(integrity.pages).length!==backupTables.length)throw Error("invalid_file");
 for(const table of backupTables){
  const pages=integrity.pages[table],rows=checked.tables[table];
  if(!Array.isArray(pages)||pages.length===0||pages.length>50001)throw Error("invalid_file");
  let offset=0;
  for(const page of pages){
   if(!isRecord(page)||typeof page.length!=="number"||!Number.isInteger(page.length)||page.length<0||page.length>1000||typeof page.digest!=="string"||!digestPattern.test(page.digest)||offset+page.length>rows.length||
      (page.length===0&&(rows.length!==0||pages.length!==1)))throw Error("invalid_file");
   if(await sha256(rows.slice(offset,offset+page.length))!==page.digest)throw Error("invalid_file");
   offset+=page.length;
  }
  if(offset!==rows.length)throw Error("invalid_file");
 }
 return checked;
}

export async function downloadOperationalBackup(progress:(phase:"download"|"verify",completed:number,total:number)=>void){
 const controller=new AbortController();
 const started_at=new Date().toISOString();
 const tables:Record<string,Row[]>={};
 const row_counts:Record<string,number>={};
 const requests:Record<string,Page[]>={};
 const manifest:Record<string,ManifestPage[]>={};
 let bytes=0;
 async function requestOnce(table:Table,cursor:string|null,limit:number,action:"page"|"verify"):Promise<Page>{
  const timeout=new AbortController();
  const stop=()=>timeout.abort();
  if(controller.signal.aborted)throw Error("read_failed");
  controller.signal.addEventListener("abort",stop,{once:true});
  const timer=setTimeout(stop,75000);
  try{
   const response=await fetch("/api/admin/backup",{method:"POST",cache:"no-store",credentials:"same-origin",headers:{"x-mrpst-backup":"1","x-mrpst-backup-mode":"paged-v2","Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({table,cursor,limit,action}),signal:timeout.signal});
   const status=response.status;
   const diagnostic=action+"/"+table+"/HTTP "+status;
   if(!response.ok){
    const body=await response.json().catch(()=>null);
    const safeCode=isRecord(body)&&typeof body.error==="string"&&/^[a-z_]{1,40}$/.test(body.error)?body.error:"";
    const code=status===401||status===403?"access_denied":status===413?"backup_too_large":status===409?"data_changed":safeCode==="database_timeout"?"database_timeout":status===429||status>=500?"server_unavailable":"read_failed";
    throw new BackupDownloadError(code,diagnostic+(safeCode?"/"+safeCode:""));
   }
   let v:unknown;
   try{v=await response.json();}catch{throw new BackupDownloadError("invalid_response",diagnostic+"/non_json");}
   if(!isRecord(v)||v.table!==table||v.cursor!==cursor||v.limit!==limit||typeof v.length!=="number"||!Number.isInteger(v.length)||v.length<0||v.length>limit||typeof v.digest!=="string"||!digestPattern.test(v.digest)||
     (v.length===0?v.next!==cursor:!validId(v.next)||(cursor!==null&&String(v.next).toLowerCase()<=cursor.toLowerCase())))throw Error("data_changed");
   if(action==="page"){
    const rows=validateRows(v.rows);
    if(rows.length!==v.length|| (rows.length>0&&rows[rows.length-1].id!==v.next))throw Error("data_changed");
    let previous=cursor??"";
    for(const row of rows){const id=String(row.id).toLowerCase();if(id<=previous.toLowerCase())throw Error("data_changed");previous=id;}
    if(await sha256(rows)!==v.digest)throw Error("data_changed");
   }
   return v as unknown as Page;
  }catch(error){
   if(error instanceof BackupDownloadError)throw error;
   const code=timeout.signal.aborted?"timeout":error instanceof TypeError?"network":errorCode(error);
   throw new BackupDownloadError(code,action+"/"+table+"/"+code);
  }finally{clearTimeout(timer);controller.signal.removeEventListener("abort",stop);}
 }
 // Read-only requests can safely be retried after transient connection failures.
 async function request(table:Table,cursor:string|null,limit:number,action:"page"|"verify"):Promise<Page>{
  for(let attempt=0;;attempt++){
   try{return await requestOnce(table,cursor,limit,action);}
   catch(error){
    if(controller.signal.aborted||attempt>=2||!["network","timeout","server_unavailable","invalid_response","database_timeout"].includes(errorCode(error)))throw error;
    await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
   }
  }
 }
 // At most two concurrent table readers on slow connections; never retry a mutation.
 async function run(phase:"download"|"verify",work:(table:Table)=>Promise<void>){
  let index=0,done=0;
  progress(phase,done,backupTables.length);
  await Promise.all(Array.from({length:2},async()=>{
   while(index<backupTables.length&&!controller.signal.aborted){
    const table=backupTables[index++];
    try{await work(table);}catch(error){if(error instanceof BackupDownloadError)throw error;throw new BackupDownloadError(errorCode(error),phase+"/"+table+"/"+errorCode(error));}
    progress(phase,++done,backupTables.length);
   }
  }));
 }
 try{
  await run("download",async table=>{
   const rows:Row[]=[],pages:Page[]=[],digests:ManifestPage[]=[];
   let cursor:string|null=null,limit=1000;
   // Explicit empty terminal page, even after a short page: a server row cap
   // or a short response alone cannot be mistaken for end of table.
   while(true){
    let page:Page;
    try{page=await request(table,cursor,limit,"page");}
    catch(e){if(e instanceof Error&&["backup_too_large","database_timeout"].includes(e.message)&&limit>1){limit=Math.max(1,Math.floor(limit/2));continue;}throw e;}
    if(!page.rows)throw Error("data_changed");
    bytes+=new TextEncoder().encode(JSON.stringify(page.rows)).length;
    if(bytes>backupFileLimit||rows.length+page.rows.length>50000)throw Error("backup_too_large");
    rows.push(...page.rows);
    const {rows:discard,...metadata}=page;pages.push(metadata);
    if(page.length>0||rows.length===0)digests.push({length:page.length,digest:page.digest});
    if(page.length===0)break;
    if(page.next===null)throw Error("data_changed");
    cursor=page.next;
   }
   tables[table]=rows;row_counts[table]=rows.length;requests[table]=pages;manifest[table]=digests;
  });
  // A second independent read detects count changes and same-count edits.
  await run("verify",async table=>{
   for(const page of requests[table]){
    const actual=await request(table,page.cursor,page.limit,"verify");
    if(actual.length!==page.length||actual.next!==page.next||actual.digest!==page.digest)throw Error("data_changed");
   }
  });
  const body={format:"mrpst-operational-backup",version:2,generated_at:new Date().toISOString(),started_at,
   scope:"selected business tables visible to the signed-in super administrator; not a database or authentication backup",
   consistent_snapshot:false,verification:"two-pass keyset traversal with explicit terminal pages, page lengths and SHA-256 comparison; not a transaction snapshot",
   exclusions:["auth schema and credentials","account profiles and role assignments","authentication tokens","registration requests","audit logs","database schema and settings","storage file objects"],
   table_count:backupTables.length,row_counts,tables,integrity:{algorithm:"SHA-256",pages:manifest}};
  try{await verifyBackupIntegrity(body);}catch(error){throw new BackupDownloadError(errorCode(error),"final_validation/"+errorCode(error));}
  const blob=new Blob([JSON.stringify(body)],{type:"application/json;charset=utf-8"});
  if(blob.size>backupFileLimit)throw Error("backup_too_large");
  return blob;
 }catch(error){controller.abort();throw error;}
}
