// Server-only photo processing. Local review routes must authorize before calling.
import "server-only";
import sharp from "sharp";
export const MAX_INPUT=2*1024*1024;
export const MAX_PORTRAIT=153600;
export async function readBoundedBody(request:Request,limit=MAX_INPUT){
 const reader=request.body?.getReader();if(!reader)throw Error("Missing image");
 const chunks:Uint8Array[]=[];let length=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;
  length+=value.byteLength;if(length>limit){await reader.cancel();throw Error("Image too large");}
  chunks.push(value);
 }}finally{reader.releaseLock();}
 if(!length)throw Error("Empty image");
 return Buffer.concat(chunks,length);
}
export async function normalizePortrait(input:Buffer){
 if(!input.length||input.length>MAX_INPUT)throw Error("Invalid image size");
 const jpeg=input[0]===255&&input[1]===216&&input[2]===255;
 const png=input.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 const webp=input.subarray(0,4).toString("ascii")==="RIFF"&&input.subarray(8,12).toString("ascii")==="WEBP";
 if(!jpeg&&!png&&!webp)throw Error("Unsupported image");
 const image=sharp(input,{limitInputPixels:16000000,failOn:"warning",animated:false});
 const metadata=await image.metadata();
 if(!["jpeg","png","webp"].includes(metadata.format??"")||(metadata.pages??1)!==1||!metadata.width||!metadata.height)throw Error("Invalid image");
 // JPEG encoder strips source EXIF by default. Apply orientation before center crop.
 for(const quality of [85,72,60,45]){
  const output=await image.clone().rotate().resize(480,600,{fit:"cover",position:"centre"}).flatten({background:"#ffffff"}).jpeg({quality}).toBuffer();
  if(output.length<=MAX_PORTRAIT)return output;
 }
 throw Error("Portrait exceeds output limit");
}
