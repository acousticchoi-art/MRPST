// LOCAL DISPOSABLE TEST ONLY. Never point at a cloud project or a tunneled database.
// This script intentionally refuses to run with existing MRPST tables.
const {spawnSync}=require('node:child_process');
const path=require('node:path');
if(process.env.MRPST_FIXTURE_ONLY!=='YES'||!process.env.MRPST_FIXTURE_LOCAL_PG_PASSWORD)
 throw Error('Set explicit local fixture flag and local PostgreSQL password.');
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));
env.PGPASSWORD=process.env.MRPST_FIXTURE_LOCAL_PG_PASSWORD;
env.PGOPTIONS='-c mrpst.fixture_only=yes';
const base=path.resolve(__dirname,'../docs/sql');
const files=[
 'local-fixtures/phase11-minimum-schema.sql',
 'phase11-admin-audit-constraint-review.sql',
 'phase11-student-account-reservation-review.sql',
 'phase11-student-id-card-storage-review.sql',
 'phase11-student-card-admin-status-review.sql',
 'phase11-student-own-card-review.sql'
];
for(const file of files){
 const r=spawnSync('psql',['-X','--no-password','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','54322','-U','postgres','-d','postgres','-f',path.join(base,file)],{env,stdio:'inherit'});
 if(r.error||r.status!==0)throw Error('Fixture stopped at '+file+'; inspect disposable local DB, do not retry against production.');
}
console.log('Local schema fixture applied. Seed using local-only script; no production data.');
