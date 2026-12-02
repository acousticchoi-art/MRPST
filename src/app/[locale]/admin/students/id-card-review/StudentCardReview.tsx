"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
const W=1011,H=638;
function renderSample(logo:HTMLImageElement):string{
 const canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas unavailable");
 const navy="#173b60",gold="#c6a564",muted="#526779";
 const text=(value:string,x:number,y:number,size:number,color:string,bold=false)=>{ctx.font=`${bold?"700":"400"} ${size}px Arial,sans-serif`;ctx.fillStyle=color;ctx.fillText(value,x,y);};
 ctx.fillStyle="#f7f9fc";ctx.fillRect(0,0,W,H);
 ctx.fillStyle=navy;ctx.fillRect(0,0,W,160);ctx.fillStyle=gold;ctx.fillRect(0,160,W,6);
 ctx.fillStyle="#ffffff";ctx.beginPath();ctx.arc(79,78,54,0,Math.PI*2);ctx.fill();
 const factor=Math.min(90/logo.naturalWidth,90/logo.naturalHeight);
 const lw=logo.naturalWidth*factor,lh=logo.naturalHeight*factor;
 ctx.drawImage(logo,79-lw/2,78-lh/2,lw,lh);
 text("Myanmar Reformed Presbyterian",152,51,34,"#ffffff",true);
 text("School of Theology",152,90,34,"#ffffff",true);
 text("STUDENT ID CARD",152,130,24,"#e7cd92",true);
 ctx.fillStyle="#e1e7ee";ctx.fillRect(42,195,254,314);
 ctx.fillStyle="#a3b3c4";ctx.beginPath();ctx.arc(169,289,57,0,Math.PI*2);ctx.fill();
 ctx.beginPath();ctx.moveTo(77,483);ctx.lineTo(77,425);ctx.quadraticCurveTo(77,355,169,355);ctx.quadraticCurveTo(261,355,261,425);ctx.lineTo(261,483);ctx.closePath();ctx.fill();
 text("FULL NAME",330,218,20,muted,true);text("Sample Student",330,259,43,navy,true);
 const rows=[["STUDENT NO.","00000"],["PROGRAM","Theology"],["ADMISSION YEAR","YYYY"],["ISSUED ON","YYYY-MM-DD"],["CARD NO.","SAMPLE ONLY"]];
 rows.forEach(([label,value],i)=>{text(label,330,310+i*43,20,muted,true);text(value,580,310+i*43,27,navy,true);});
 ctx.save();ctx.translate(W/2,H/2);ctx.rotate(-0.27);ctx.globalAlpha=.20;ctx.font="bold 116px Arial,sans-serif";ctx.textAlign="center";ctx.fillStyle="#a91f24";ctx.fillText("SAMPLE",0,42);ctx.restore();
 ctx.fillStyle=navy;ctx.fillRect(0,534,W,H-534);ctx.fillStyle=gold;ctx.fillRect(0,534,W,5);
 text("Valid until graduation",42,578,30,"#ffffff",true);
 text("SAMPLE — NOT VALID",42,615,23,"#f3dca7",true);
 return canvas.toDataURL("image/png");
}
export default function StudentCardReview({locale}:{locale:string}){
 const [src,setSrc]=useState("");const [failed,setFailed]=useState(false);const [imageReady,setImageReady]=useState(false);
 useEffect(()=>{let active=true;const logo=new Image();logo.onload=()=>{if(!active)return;try{setSrc(renderSample(logo));}catch{setFailed(true);}};logo.onerror=()=>{if(active)setFailed(true);};logo.src="/mrpst-logo.png";return()=>{active=false;};},[]);
 const t=locale==="ko"?{title:"학생증 디자인 검토",back:"학생 관리로 돌아가기",note:"가상 학생 정보로 제작한 견본입니다. 공식 발급본이 아닙니다.",download:"견본 PNG 저장",print:"견본 인쇄 / PDF 저장",wait:"견본 생성 중…",error:"로고 또는 이미지 생성에 실패했습니다. 페이지를 다시 열어 주세요.",scale:"A4 · 100% 실제 크기 · 맞춤 인쇄 끄기 · 85.60 × 53.98mm"}:locale==="my"?{title:"ကျောင်းသားကတ် နမူနာ",back:"ကျောင်းသားစာရင်းသို့",note:"နမူနာသာဖြစ်သည်။ တရားဝင်ကတ် မဟုတ်ပါ။",download:"နမူနာ PNG သိမ်းရန်",print:"နမူနာ ပုံနှိပ်ရန် / PDF",wait:"နမူနာ ပြင်ဆင်နေသည်…",error:"ပုံဖန်တီး၍ မရပါ။ ထပ်မံကြိုးစားပါ။",scale:"A4 · 100% · 85.60 × 53.98mm"}:{title:"Student ID card design review",back:"Back to student management",note:"Synthetic design sample only. Not an issued student ID.",download:"Download sample PNG",print:"Print sample / Save PDF",wait:"Preparing sample…",error:"Unable to create sample image. Reload the page.",scale:"A4 · actual size 100% · disable fit-to-page · 85.60 × 53.98mm"};
 return <main className="idcard-review">
  <div className="idcard-controls"><Link href={`/${locale}/admin/students`}>{t.back}</Link><h1>{t.title}</h1><p>{t.note}</p>
   {src?<div className="idcard-actions"><a className="btn primary" href={src} download="MRPST-student-id-SAMPLE.png">{t.download}</a><button type="button" className="btn secondary" disabled={!imageReady} onClick={()=>{if(imageReady)window.print();}}>{t.print}</button></div>:<p role="status">{failed?t.error:t.wait}</p>}<p>{t.scale}</p>
  </div>
  {src&&<div className="idcard-print-sheet"><img className="idcard-sample-image" src={src} onLoad={()=>setImageReady(true)} onError={()=>{setImageReady(false);setFailed(true);setSrc("");}} alt="MRPST synthetic student ID card, SAMPLE NOT VALID" width={W} height={H}/></div>}
 </main>;
}
