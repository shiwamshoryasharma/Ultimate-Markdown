import { svgImage } from './svgImage'
const MAX_IMAGE=2*1024*1024
export async function readImage(url:string,signal:AbortSignal):Promise<string> {
  const response=await fetch(url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.any([signal,AbortSignal.timeout(6000)])})
  if(!response.ok||!/^image\/(png|jpeg|gif|webp|svg\+xml)(;|$)/i.test(response.headers.get('content-type')||'')){await response.body?.cancel();throw new Error('Image bytes unavailable')}
  const reader=response.body?.getReader(),chunks:Uint8Array<ArrayBuffer>[]=[];let size=0
  if(reader)try{while(true){const{done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_IMAGE){await reader.cancel();throw new Error('Image size limit')}chunks.push(new Uint8Array(value))}}finally{reader.releaseLock()}
  const blob=new Blob(chunks,{type:response.headers.get('content-type')!.split(';')[0]})
  if (blob.type === 'image/svg+xml') {
    const root = new DOMParser().parseFromString(await blob.text(),'image/svg+xml').documentElement
    const data = root.localName === 'svg' && svgImage(root)
    if (!data) throw new Error('Unsupported SVG')
    return data
  }
  return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(r.error);r.readAsDataURL(blob)})
}
