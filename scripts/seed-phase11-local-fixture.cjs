// LOCAL DISPOSABLE TEST ONLY. No production credentials or records.
const {createClient}=require('@supabase/supabase-js');
const {randomUUID}=require('node:crypto');
const assert=require('node:assert/strict');
const url='http://127.0.0.1:54321';
const key=process.env.MRPST_FIXTURE_LOCAL_SERVICE_KEY;
const accounts=[
 {alias:'manager',role:'super_admin',active:true},
 {alias:'reader',role:'faculty',active:true},
 {alias:'inactive',role:'administrator',active:false},
 {alias:'unlinked',role:'student',active:true}
];
const passwords=accounts.map(a=>process.env['MRPST_FIXTURE_PASSWORD_'+a.alias.toUpperCase()]);
if(process.env.MRPST_FIXTURE_ONLY!=='YES'||!key||passwords.some(p=>!p||p.length<12)||new Set(passwords).size!==4)
 throw Error('Explicit local flag, local service key and four distinct test passwords required.');
if(process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_URL!==url)
 throw Error('Configured application URL is not the local fixture.');
const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
function ok(r,label){if(r.error)throw Error(label+' failed');return r.data;}
async function main(){
 const users=ok(await admin.auth.admin.listUsers({page:1,perPage:1}),'Auth preflight');
 assert.equal(users.users.length,0,'Expected empty local Auth');
 const students=await admin.from('students').select('id',{count:'exact',head:true});if(students.error||students.count!==0)throw Error('Expected empty fixture students');
 const buckets=ok(await admin.storage.listBuckets(),'Storage preflight');assert.equal(buckets.length,0,'Expected empty fixture storage');
 const ids={};
 for(let i=0;i<accounts.length;i++){
  const a=accounts[i],email=a.alias+'@mrpst-fixture.test',token=randomUUID();
  ok(await admin.from('mrpst_auth_user_creation_tokens').insert({token,email}),'Provisioning token');
  const created=ok(await admin.auth.admin.createUser({email,password:passwords[i],email_confirm:true,user_metadata:{mrpst_admin_provisioning_token:token}}),'Fixture Auth creation');
  if(!created.user?.id)throw Error('Fixture identity absent');
  const id=created.user.id;ids[a.alias]=id;
  const cleaned=ok(await admin.auth.admin.updateUserById(id,{user_metadata:{mrpst_admin_provisioning_token:null}}),'Token cleanup');
  if(cleaned.user?.user_metadata?.mrpst_admin_provisioning_token!=null)throw Error('Fixture token cleanup unconfirmed');
  ok(await admin.from('user_profiles').insert({user_id:id,full_name:'FIXTURE '+a.alias,email,preferred_locale:'en',is_active:a.active}),'Fixture profile');
  ok(await admin.from('user_roles').insert({user_id:id,role:a.role,assigned_by:ids.manager}),'Fixture role');
 }
 ok(await admin.from('user_module_permissions').insert({user_id:ids.reader,module_key:'students',can_view:true,can_manage:false,assigned_by:ids.manager}),'Read-only override');
 const samples=[
  ['99001','FIXTURE Student A','active','theology','Theology',1],
  ['99002','FIXTURE Student B','active','ece','Early Childhood Education',1],
  ['99003','FIXTURE Student C','active','theology','Theology',3],
  ['99004','FIXTURE On Leave','leave','theology','Theology',3],
  ['99005','FIXTURE Graduated','graduated','theology','Theology',8],
  ['99006','FIXTURE Withdrawn','withdrawn','ece','Early Childhood Education',2]
 ].map(([number,name,status,code,program,semester])=>({student_number:number,full_name:name,student_status:status,program_code:code,program,current_semester:semester,admission_year:2025,created_by:ids.manager}));
 ok(await admin.from('students').insert(samples),'Synthetic students');
 ok(await admin.storage.createBucket('student-card-photos',{public:false,fileSizeLimit:153600,allowedMimeTypes:['image/jpeg']}),'Private fixture bucket');
 console.log('Seeded 4 synthetic Auth users and 6 unlinked student records; 1 private test bucket. No passwords printed.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
