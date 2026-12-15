import type {Point} from './types.ts';
import {reliable} from './analysis.ts';
export const MODEL_VERSION='pose_landmarker_full/float16/1';
let worker:Worker|null=null;let sequence=0;
type Result={poses:Point[][];inferenceMs:number};
const pending=new Map<number,{resolve:(v:Result)=>void;reject:(e:Error)=>void;timer:ReturnType<typeof setTimeout>}>();
function reset(reason:string){worker?.terminate();worker=null;for(const p of pending.values()){clearTimeout(p.timer);p.reject(new Error(reason));}pending.clear();}
function getWorker(){
 if(worker)return worker;
 worker=new Worker(new URL('./pose.worker.ts',import.meta.url),{type:'module'});
 worker.onmessage=e=>{const p=pending.get(e.data.id);if(!p)return;clearTimeout(p.timer);pending.delete(e.data.id);if(e.data.error)p.reject(new Error(e.data.error));else p.resolve(e.data);};
 worker.onerror=()=>reset('姿态识别线程无法启动，请检查本地运行环境与模型文件。');return worker;
}
export async function detect(canvas:HTMLCanvasElement):Promise<Result>{const bitmap=await createImageBitmap(canvas);return new Promise((resolve,reject)=>{
 const id=++sequence;const timer=setTimeout(()=>reset('识别超过 45 秒，请重试或换用电脑浏览器。'),45000);
 pending.set(id,{resolve,reject,timer});try{getWorker().postMessage({id,bitmap},[bitmap]);}catch(error){bitmap.close();pending.delete(id);clearTimeout(timer);reject(error);}
});}

// Close crops can keep the person detector from finding a box. Retry with
// space around the photo, then put every landmark back in the original frame.
export function unpad(poses: Point[][], left: number, top: number, width: number, height: number) {
  return poses.map(pose => pose.map(p => ({...p, x: (p.x - left) / width, y: (p.y - top) / height})));
}

export async function detectPhoto(canvas: HTMLCanvasElement): Promise<Result> {
  const first = await detect(canvas);
  if (first.poses.length) return first;
  const padded = document.createElement('canvas');
  const side = padded.width = padded.height = Math.min(1280, 2 * Math.max(canvas.width, canvas.height));
  const scale = .5 / Math.max(canvas.width, canvas.height);
  const width = canvas.width * scale, height = canvas.height * scale;
  const left = (1 - width) / 2, top = (1 - height) / 4;
  const ctx = padded.getContext('2d')!;
  ctx.fillStyle = '#888';
  ctx.fillRect(0, 0, side, side);
  ctx.drawImage(canvas, left * side, top * side, width * side, height * side);
  const retry = await detect(padded);
  const poses = unpad(retry.poses, left, top, width, height);
  // Don't accept a lone detection in the padding or collapse a group into one person.
  if (poses.length === 1 && ![0, 11, 12].some(id => reliable(poses[0][id]))) return first;
  return {poses, inferenceMs: first.inferenceMs + retry.inferenceMs};
}
