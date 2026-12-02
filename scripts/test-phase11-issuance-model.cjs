// Model-only test: no Supabase or PostgreSQL calls.
// Mirrors the proposed reserve/finalize contract, not the SQL implementation.
const assert=require("node:assert/strict");
function fixture(){
 const reservations=new Map(),links=new Map(),members=new Map(),profiles=new Set();
 function reserve({student,op,actor,email,active=true,allowed=true}){
  if(!allowed) return "denied";
  const existing=reservations.get(student);
  if(existing) return existing.op===op&&existing.actor===actor&&existing.email===email?"check_operation":"conflict";
  if(!active||links.has(student)||[...reservations.values()].some(r=>r.op===op))return "denied";
  reservations.set(student,{op,actor,email});return "create_authorized";
 }
 function finalize({student,op,actor,email,user,active=true,fail=false,collision=false}){
  const r=reservations.get(student);
  if(!r||r.op!==op||r.actor!==actor||r.email!==email)return "denied";
  if(links.has(student))return links.get(student)===user&&r.user===user?"already_committed":"conflict";
  if(!active||collision||profiles.has(user)||fail)return "denied";
  // Model transaction commit, all effects together.
  links.set(student,user);members.set(student,user);profiles.add(user);r.user=user;
  return "committed";
 }
 return {reserve,finalize,links,members,profiles};
}
const a={student:"s1",op:"o1",actor:"a1",email:"test@example.invalid"};
let count=0;
function test(name,fn){fn();count++;console.log("MODEL PASS: "+name);}
test("first reservation only authorizes once",()=>{const f=fixture();assert.equal(f.reserve(a),"create_authorized");assert.equal(f.reserve(a),"check_operation");});
test("different operation for same student blocked",()=>{const f=fixture();f.reserve(a);assert.equal(f.reserve({...a,op:"o2"}),"conflict");});
test("different actor blocked",()=>{const f=fixture();f.reserve(a);assert.equal(f.reserve({...a,actor:"a2"}),"conflict");});
test("changed email blocked",()=>{const f=fixture();f.reserve(a);assert.equal(f.reserve({...a,email:"other@example.invalid"}),"conflict");});
test("same operation cannot reserve another student",()=>{const f=fixture();f.reserve(a);assert.equal(f.reserve({...a,student:"s2"}),"denied");});
test("nonactive and unauthorized requests blocked",()=>{const f=fixture();assert.equal(f.reserve({...a,active:false}),"denied");assert.equal(f.reserve({...a,allowed:false}),"denied");});
test("lost reserve reply cannot authorize another create",()=>{const f=fixture();f.reserve(a);assert.equal(f.reserve(a),"check_operation");assert.equal(f.links.size,0);});
test("finalization without reservation denied",()=>{const f=fixture();assert.equal(f.finalize({...a,user:"u1"}),"denied");});
test("failed finalization leaves no modeled partial rows",()=>{const f=fixture();f.reserve(a);assert.equal(f.finalize({...a,user:"u1",fail:true}),"denied");assert.equal(f.links.size+f.members.size+f.profiles.size,0);});
test("library collision or status change blocks finalization",()=>{const f=fixture();f.reserve(a);assert.equal(f.finalize({...a,user:"u1",collision:true}),"denied");assert.equal(f.finalize({...a,user:"u1",active:false}),"denied");});
test("commit replay is idempotent and other identity conflicts",()=>{const f=fixture();f.reserve(a);assert.equal(f.finalize({...a,user:"u1"}),"committed");assert.equal(f.finalize({...a,user:"u1"}),"already_committed");assert.equal(f.finalize({...a,user:"u2"}),"conflict");assert.equal(f.links.size+f.members.size+f.profiles.size,3);});
console.log("Model-only tests passed: "+count);
