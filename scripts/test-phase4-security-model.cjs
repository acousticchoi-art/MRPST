// Pure policy-model regression; NOT a PostgreSQL/RLS execution test.
function check(condition,label){if(!condition)throw Error("FAIL "+label);checks++;}
let checks=0;
const make=(id,roles,active=true,view=null,manage=null,adminView=null)=>({id,roles,active,view,manage,adminView});
const has=(a,r)=>a.roles.includes(r);
const staff=a=>has(a,"super_admin")||has(a,"administrator");
const gradeRole=a=>staff(a)||has(a,"academic_officer");
const access=a=>a.active&&(has(a,"super_admin")||(a.view??(has(a,"administrator")||has(a,"academic_officer")||has(a,"faculty"))));
const manages=a=>access(a)&&(!a.roles.every(r=>r==="student"))&&(staff(a)||(a.manage??has(a,"academic_officer")));
const grades=a=>manages(a)&&gradeRole(a);
const oldGrade=a=>a.active&&gradeRole(a)&&(!has(a,"administrator")||manages(a));
const delegates=(a,t)=>a.active&&has(a,"administrator")&&(a.adminView??true)&&a.id!==t.id&&!staff(t);
const lookup=(a,t)=>a.id===t.id||(a.active&&(has(a,"super_admin")||delegates(a,t)));
const profile=(a,t)=>a.id===t.id||(a.active&&has(a,"super_admin"))||delegates(a,t);
const roleRead=(a,t)=>a.active&&(a.id===t.id||has(a,"super_admin")||delegates(a,t));
const cases=[
 [make("s",["super_admin"]),true,true],
 [make("a",["administrator"],true,true,false),true,true],
 [make("a2",["administrator"],true,false,false),false,false],
 [make("o",["academic_officer"]),true,true],
 [make("o2",["academic_officer"],true,true,false),false,false],
 [make("o3",["academic_officer"],true,false,false),false,false],
 [make("o4",["academic_officer"],true,true,true),true,true],
 [make("f",["faculty"]),false,false],
 [make("f2",["faculty"],true,true,true),true,false],
 [make("t",["student"],true,true,true),false,false],
 [make("s0",["super_admin"],false),false,false],
 [make("a0",["administrator"],false),false,false],
 [make("o0",["academic_officer"],false),false,false],
 [make("f0",["faculty"],false),false,false]
];
for(const [a,m,g] of cases){check(manages(a)===m,a.id+" manage");check(grades(a)===g,a.id+" grade");check(!grades(a)||a.active,a.id+" inactive grade");}
const s=cases[0][0],a=cases[1][0],f=cases[7][0],t=cases[9][0],s0=cases[10][0];
for(const target of cases.map(x=>x[0])){check(lookup(s,target),"super lookup");check(profile(s,target),"super profile");check(roleRead(s,target),"super roles");check(lookup(f,target)===(f.id===target.id),"faculty lookup");check(lookup(t,target)===(t.id===target.id),"student lookup");check(!roleRead(s0,target),"inactive former super roles");check(profile(s0,target)===(s0.id===target.id),"inactive former super profiles");check(lookup(a,target)===(a.id===target.id||!staff(target)),"admin delegation");}
const existing=[make("a",["administrator"],true,true,false),make("f1",["faculty"]),make("f2",["faculty"]),make("f3",["faculty"]),make("t",["student"]),make("s1",["super_admin"]),make("s2",["super_admin"])];
for(const u of existing)check(grades(u)===oldGrade(u),"existing grade permission");
let allowed=0,denied=0;
for(const actor of existing)for(const target of existing){if(lookup(actor,target))allowed++;else denied++;}
check(allowed===23&&denied===26,"existing 49 account pairs");
check(!lookup(make("limited",["administrator"],true,null,null,false),f),"admin without administration access");
check(profile(s0,s0)&&!roleRead(s0,s0),"own status remains readable");
console.log("POLICY MODEL PASS "+checks+" assertions; 14 synthetic roles/states, 7 existing-role models, 49 lookup pairs. No PostgreSQL execution.");
