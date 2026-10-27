import {describe,it,expect} from 'vitest';
import {imageDimensions} from '../src/components/Scanner';

function png(width:number,height:number){
 const bytes=new Uint8Array(24);const view=new DataView(bytes.buffer);
 bytes.set([137,80,78,71,13,10,26,10],0);bytes.set([73,72,68,82],12);
 view.setUint32(16,width);view.setUint32(20,height);return bytes;
}
describe('image header bounds before decoding',()=>{
 it('reads PNG dimensions even from a sliced backing buffer',()=>{
  const buffer=new Uint8Array(40);buffer.set(png(800,1100),6);
  expect(imageDimensions(buffer.subarray(6,30))).toEqual({width:800,height:1100});
 });
 it('rejects compressed-image dimensions above20MP before invoking any browser decoder',()=>{
  expect(()=>imageDimensions(png(100000,100000))).toThrow('20 megapixels');
 });
 it('rejects empty or unsupported headers',()=>{
  expect(()=>imageDimensions(new Uint8Array())).toThrow('unsupported');
  expect(()=>imageDimensions(new Uint8Array([255,216,255]))).toThrow('unsupported');
 });
 it('reads JPEG SOF dimensions while skipping metadata',()=>{
  const bytes=new Uint8Array([255,216,255,224,0,4,0,0,255,192,0,11,8,4,76,3,32,1,1,17,0,255,217]);
  expect(imageDimensions(bytes)).toEqual({width:800,height:1100});
 });
 it('reads WebP VP8X canvas bounds and rejects oversized canvases',()=>{
  const bytes=new Uint8Array(30);const view=new DataView(bytes.buffer);
  bytes.set([82,73,70,70],0);view.setUint32(4,22,true);bytes.set([87,69,66,80,86,80,56,88],8);
  view.setUint32(16,10,true);bytes[24]=31;bytes[25]=3;bytes[27]=75;bytes[28]=4;
  expect(imageDimensions(bytes)).toEqual({width:800,height:1100});
  bytes[26]=15;bytes[29]=15;expect(()=>imageDimensions(bytes)).toThrow('20 megapixels');
 });
});
