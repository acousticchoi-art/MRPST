// Offline, synthetic backup regression tests. No credentials or database calls.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {createHash,webcrypto}=require("node:crypto");
const ts=require("typescript");
globalThis.crypto??=webcrypto;
function compile(name,dependencies={}){
 const file=path.join(__dirname,"../src/lib",name+".ts");
 const code=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 const m={exports:{}};
 new Function("require","module","exports",code)(id=>{if(!(id in dependencies))throw Error("Unexpected dependency "+id);return dependencies[id];},m,m.exports);
 return m.exports;
}
const restore=compile("backup-restore");
const {downloadOperationalBackup,verifyBackupIntegrity}=compile("backup-download",{"./backup-restore":restore});
const counts={academic_calendar_events:10,academic_courses:228,academic_enrollments:17162,academic_grades:16483,academic_instructors:48,academic_teaching_assignments:643,academic_terms:39,academic_timetable_entries:739,departments:2,facility_inventory:1,facility_maintenance:4,facility_vehicle_logs:18,facility_vehicles:1,finance_accounts:43,finance_funds:3,finance_periods:2,journal_entries:425,journal_lines:850,library_books:1,library_members:1,meetings:1,student_graduations:147,student_status_history:5,students:435,website_contents:20};
const rows=Object.fromEntries(restore.backupTables.map(table=>[table,Array.from({length:counts[table]||0},(_,i)=>{
 const id="00000000-0000-0000-0000-"+(i+1).toString(16).padStart(12,"0");
 const columns=restore.restoreColumns[table];
 const row=columns?Object.fromEntries(columns.split(" ").map(key=>[key,null])):{id,payload:"a".repeat(290)};
 row.id=id;
 if(table==="academic_grades"){row.score=i%101;row.remarks="Synthetic test only: "+"မြန်မာ ".repeat(13);}
 return row;
})]));
let mode="normal",calls=0,adaptive=0,transient=0,timeoutPages=0;
const digest=data=>createHash("sha256").update(JSON.stringify(data)).digest("hex");
globalThis.fetch=async(url,options)=>{
 assert.equal(url,"/api/admin/backup");assert.equal(options.headers["x-mrpst-backup-mode"],"paged-v2");
 const {table,cursor,limit,action}=JSON.parse(options.body);
 calls++;
 if(mode==="denied")return Response.json({error:"access_denied"},{status:403});
 if(mode==="network")throw new TypeError("offline");
 if(mode==="transient"&&table==="academic_enrollments"&&transient++===0)throw new TypeError("temporary disconnect");
 if(mode==="adaptive"&&table==="academic_enrollments"&&limit===1000){adaptive++;return Response.json({error:"backup_too_large"},{status:413});}
 const all=rows[table];const start=cursor===null?0:all.findIndex(r=>r.id===cursor)+1;
 assert(cursor===null||start>0);
 let page=all.slice(start,start+limit);
 if(mode==="short_cap")page=all.slice(start,start+Math.min(250,limit));
 if(mode==="database_timeout"&&table==="academic_enrollments"&&limit===1000){timeoutPages++;return Response.json({error:"database_timeout"},{status:503});}
 if(mode==="new_tail"&&table==="academic_enrollments"&&action==="verify"&&page.length===0)page=[{...all[all.length-1],id:"ffffffff-ffff-ffff-ffff-ffffffffffff"}];
 if(mode==="duplicate"&&table==="academic_grades"&&action==="page"&&page.length>1)page=[page[0],page[0],...page.slice(2)];
 if(mode==="edit"&&table==="academic_grades"&&action==="verify"&&page.length)page=[{...page[0],score:999},...page.slice(1)];
 if(mode==="missing"&&table==="academic_enrollments"&&action==="page"&&page.length)page=page.slice(1);
 return Response.json({table,cursor,limit,length:page.length,next:page.length?page[page.length-1].id:cursor,digest:digest(page),...(action==="page"?{rows:page}:{})});
};
(async()=>{
 let blob=await downloadOperationalBackup(()=>{});
 const backup=JSON.parse(await blob.text());
 assert.equal(backup.table_count,44);assert.equal(Object.values(backup.row_counts).reduce((a,b)=>a+b,0),37311);
 assert(blob.size>3800000);assert.equal(backup.consistent_snapshot,false);
 assert.deepEqual(backup.tables,rows);
 await verifyBackupIntegrity(backup);
 console.log("BACKUP TEST PASS: 44 tables, 37311 synthetic rows, "+blob.size+" bytes, "+calls+" requests, exact data comparison");
 backup.tables.academic_grades[0].score=999;
 await assert.rejects(()=>verifyBackupIntegrity(backup),/invalid_file/);
 console.log("BACKUP TEST PASS: changed file digest rejected");
 for(const test of ["edit","missing","duplicate","denied","network","new_tail"]){
  mode=test;
  await assert.rejects(()=>downloadOperationalBackup(()=>{}),error=>Boolean(error&&error.message&&error.diagnostic));
  console.log("BACKUP TEST PASS: "+test+" rejected, no file returned");
 }
 mode="transient";
 blob=await downloadOperationalBackup(()=>{});
 assert(transient>1);assert.deepEqual(JSON.parse(await blob.text()).tables,rows);
 console.log("BACKUP TEST PASS: temporary network failure retried without data loss");
 mode="adaptive";
 blob=await downloadOperationalBackup(()=>{});
 assert(adaptive>0);assert.deepEqual(JSON.parse(await blob.text()).tables,rows);
 console.log("BACKUP TEST PASS: oversized page reduced and complete backup preserved");
 mode="short_cap";
 blob=await downloadOperationalBackup(()=>{});
 assert.deepEqual(JSON.parse(await blob.text()).tables,rows);
 console.log("BACKUP TEST PASS: short server pages traversed through explicit empty terminal page");
 mode="database_timeout";
 blob=await downloadOperationalBackup(()=>{});
 assert(timeoutPages>0);assert.deepEqual(JSON.parse(await blob.text()).tables,rows);
 console.log("BACKUP TEST PASS: database timeout handled by smaller read pages");
})().catch(error=>{console.error(error);process.exitCode=1;});
