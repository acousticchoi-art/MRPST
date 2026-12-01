import {NextRequest,NextResponse} from "next/server";
import {createHash} from "node:crypto";
import {backupTables,uuidPattern,isRecord,validateRows} from "@/lib/backup-restore";
import {getServerModuleAccess} from "@/lib/auth/server-access";

export const dynamic="force-dynamic";
export const revalidate=0;
export const runtime="nodejs";
export const maxDuration=60;

const privateHeaders={"Cache-Control":"private, no-store, max-age=0","Pragma":"no-cache","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const failure=(code:string,status:number,stage?:string)=>{
  // Never log backup contents, IDs, credentials, or raw database errors.
  console.warn("[backup]",code,status,stage??"authorization_or_legacy");
  return NextResponse.json({error:code},{status,headers:privateHeaders});
};
type Row=Record<string,unknown>;

// Signed-in user, existing RLS; no service-role key or new database privileges.
export async function POST(request:NextRequest){
  if(request.headers.get("x-mrpst-backup")!=="1" || request.headers.get("sec-fetch-site")==="cross-site")return failure("invalid_request",403);
  const access=await getServerModuleAccess("administration");
  if(!access.ok)return failure(access.status===401?"login_required":"access_denied",access.status);
  if(!access.roles.includes("super_admin"))return failure("access_denied",403);
  const {supabase}=access;

  // Every page is authorized by the same active super-admin check and RLS.
  // Do not request exact counts: PostgREST counts all remaining rows under
  // RLS for each page, which times out on academic_enrollments/grades.
  if(request.headers.get("x-mrpst-backup-mode")==="paged-v2"){
    let stage="parse";
    try{
      const raw=await request.text();
      if(Buffer.byteLength(raw,"utf8")>2048)return failure("invalid_request",400);
      const input:unknown=JSON.parse(raw);
      if(!isRecord(input)||(input.action!=="page"&&input.action!=="verify")||
        typeof input.table!=="string"||!backupTables.some(t=>t===input.table)||
        !(input.cursor===null||(typeof input.cursor==="string"&&uuidPattern.test(input.cursor)))||
        typeof input.limit!=="number"||!Number.isInteger(input.limit)||input.limit<1||input.limit>1000)
        return failure("invalid_request",400);
      const table=input.table,cursor=input.cursor as string|null,limit=input.limit;
      stage=input.action+"/"+table;
      if(table===backupTables[0]&&cursor===null)console.info("[backup] started",stage);
      let query=supabase.from(table).select("*").order("id",{ascending:true}).limit(limit);
      if(cursor!==null)query=query.gt("id",cursor);
      const {data,error}=await query;
      if(error?.code==="57014")return failure("database_timeout",503,stage+"/57014");
      if(error||!Array.isArray(data))
        return failure("read_failed",500,stage+"/"+(error&&/^[A-Z0-9]{1,16}$/.test(error.code??"")?error.code:"query_result"));
      const rows=validateRows(data);
      if(rows.length>limit)return failure("data_changed",409,stage+"/count");
      let previous=cursor??"";
      for(const row of rows){
        const id=String(row.id).toLowerCase();
        if(id<=previous.toLowerCase())return failure("data_changed",409,stage+"/order");
        previous=id;
      }
      const next=rows.length?String(rows[rows.length-1].id):cursor;
      const digest=createHash("sha256").update(JSON.stringify(rows),"utf8").digest("hex");
      const body=JSON.stringify({table,cursor,limit,length:rows.length,next,digest,...(input.action==="page"?{rows}:{})});
      if(Buffer.byteLength(body,"utf8")>2_500_000)return failure("backup_too_large",413,stage+"/size");
      return new NextResponse(body,{headers:{...privateHeaders,"Content-Type":"application/json; charset=utf-8"}});
    }catch{return failure("read_failed",500,stage+"/exception");}
  }
  if(request.headers.has("x-mrpst-backup-mode"))return failure("invalid_request",400,"unsupported_mode");
  const startedAt=new Date().toISOString();
  const tables:Record<string,Row[]>={};
  const rowCounts:Record<string,number>={};
  // Conservative cap for a buffered Vercel response. Never send a partial backup.
  const maxBytes=3_800_000;
  let dataBytes=0;
  async function readTable(table:typeof backupTables[number]){
    const rows:Row[]=[];
    let cursor:string|number|undefined,expected:number|null=null;
    const ids=new Set<string|number>();
    while(true){
      let query=supabase.from(table).select("*",{count:"exact"}).order("id",{ascending:true}).limit(500);
      if(cursor!==undefined)query=query.gt("id",cursor);
      const {data,error,count}=await query;
      if(error||!Array.isArray(data)||typeof count!=="number")throw Error("read_failed");
      if(expected===null)expected=count;
      if(count!==expected-rows.length||count>50000||data.length>count)throw Error("data_changed");
      for(const row of data as Row[]){
        const id=row.id;
        if((typeof id!=="string"&&typeof id!=="number")||ids.has(id))throw Error("read_failed");
        ids.add(id);cursor=id;
        dataBytes+=Buffer.byteLength(JSON.stringify(row),"utf8")+1;
        if(dataBytes>maxBytes)throw Error("backup_too_large");
        rows.push(row);
      }
      if(rows.length===expected)break;
      if(data.length===0)throw Error("read_failed");
    }
    const {count,error}=await supabase.from(table).select("id",{head:true,count:"exact"});
    if(error||count!==rows.length)throw Error("data_changed");
    return rows;
  }
  try{
    for(let i=0;i<backupTables.length;i+=5){
      const batch=backupTables.slice(i,i+5);
      const result=await Promise.all(batch.map(readTable));
      batch.forEach((table,j)=>{tables[table]=result[j];rowCounts[table]=result[j].length;});
    }
    const generated_at=new Date().toISOString();
    const body=JSON.stringify({
      format:"mrpst-operational-backup",version:2,generated_at,started_at:startedAt,
      scope:"selected business tables visible to the signed-in super administrator; not a database or authentication backup",
      consistent_snapshot:false,
      exclusions:["auth schema and credentials","account profiles and role assignments","authentication tokens","registration requests","audit logs","database schema and settings","storage file objects"],
      table_count:backupTables.length,row_counts:rowCounts,tables
    });
    if(Buffer.byteLength(body,"utf8")>maxBytes)return failure("backup_too_large",413);
    const stamp=generated_at.replace(/[:.]/g,"-");
    return new NextResponse(body,{headers:{...privateHeaders,"Content-Type":"application/json; charset=utf-8","Content-Disposition":`attachment; filename="mrpst-backup-${stamp}.json"`}});
  }catch(error){
    const code=error instanceof Error?error.message:"read_failed";
    return failure(code==="backup_too_large"?code:code==="data_changed"?code:"read_failed",code==="backup_too_large"?413:code==="data_changed"?409:500);
  }
}
