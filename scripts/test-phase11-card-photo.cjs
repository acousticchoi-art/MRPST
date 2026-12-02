// Synthetic local test only. No Supabase access, no student data or network calls.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const sharp=require('sharp');
const ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'../src/lib/student-card/photo-review.ts'),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
const mod={exports:{}};
new Function('require','module','exports',js)(name=>name==='server-only'?{}:require(name),mod,mod.exports);
const {normalizePortrait,readBoundedBody,MAX_INPUT,MAX_PORTRAIT}=mod.exports;
let passed=0;
async function test(name,fn){await fn();console.log('PASS:',name);passed++;}
async function outputCheck(input){const out=await normalizePortrait(input);const m=await sharp(out).metadata();assert.equal(m.format,'jpeg');assert.equal(m.width,480);assert.equal(m.height,600);assert.ok(out.length>0&&out.length<=MAX_PORTRAIT);assert.equal(m.exif,undefined);assert.equal(m.xmp,undefined);return out;}
async function main(){
 console.log('Sharp version:',sharp.versions.sharp);
 const fixture=()=>sharp({create:{width:640,height:800,channels:3,background:'#6789ab'}});
 await test('JPEG decode and output dimensions',async()=>outputCheck(await fixture().jpeg().toBuffer()));
 await test('PNG decode and JPEG conversion',async()=>outputCheck(await fixture().png().toBuffer()));
 await test('WebP decode and JPEG conversion',async()=>outputCheck(await fixture().webp().toBuffer()));
 await test('EXIF/orientation metadata stripped',async()=>{const input=await fixture().withMetadata({orientation:6}).jpeg().toBuffer();assert.ok((await sharp(input).metadata()).exif);await outputCheck(input);});
 await test('transparent PNG flattened',async()=>{const out=await outputCheck(await sharp({create:{width:640,height:800,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).png().toBuffer());const pixel=await sharp(out).extract({left:0,top:0,width:1,height:1}).raw().toBuffer();assert.ok(pixel.every(x=>x>=250));});
 await test('empty input rejected',async()=>assert.rejects(normalizePortrait(Buffer.alloc(0))));
 await test('unsupported SVG rejected',async()=>assert.rejects(normalizePortrait(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'))));
 await test('false JPEG signature rejected',async()=>assert.rejects(normalizePortrait(Buffer.from([255,216,255,0,1,2,3]))));
 await test('oversized file rejected',async()=>assert.rejects(normalizePortrait(Buffer.alloc(MAX_INPUT+1))));
 await test('decoded pixel limit enforced',async()=>{const input=await sharp({create:{width:4001,height:4000,channels:3,background:'#ffffff'}}).png().toBuffer();assert.ok(input.length<MAX_INPUT);await assert.rejects(normalizePortrait(input));});
 await test('exact stream limit accepted',async()=>{const b=Buffer.alloc(1024,42);assert.deepEqual(await readBoundedBody(new Request('http://localhost',{method:'POST',body:b}),1024),b);});
 await test('oversized stream rejected',async()=>assert.rejects(readBoundedBody(new Request('http://localhost',{method:'POST',body:Buffer.alloc(1025)}),1024)));
 await test('empty body rejected',async()=>assert.rejects(readBoundedBody(new Request('http://localhost',{method:'POST'}))));
 await test('complex photo remains within cap',async()=>{const raw=Buffer.alloc(480*600*3);let x=1234567;for(let i=0;i<raw.length;i++){x=(Math.imul(1664525,x)+1013904223)>>>0;raw[i]=x>>>24;}const input=await sharp(raw,{raw:{width:480,height:600,channels:3}}).png().toBuffer();await outputCheck(input);});
 console.log(`${passed} tests passed`);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
