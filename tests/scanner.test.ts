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
 it('applies JPEG EXIF orientation before determining decode resize axes',()=>{
  const exif=new Uint8Array(32);exif.set([69,120,105,102,0,0],0);
  const metadata=new DataView(exif.buffer);exif.set([73,73],6);metadata.setUint16(8,42,true);metadata.setUint32(10,8,true);
  metadata.setUint16(14,1,true);metadata.setUint16(16,0x0112,true);metadata.setUint16(18,3,true);metadata.setUint32(20,1,true);metadata.setUint16(24,6,true);
  const bytes=new Uint8Array([255,216,255,225,0,34,...exif,255,194,0,11,8,4,76,3,32,1,1,17,0,255,217]);
  expect(imageDimensions(bytes)).toEqual({width:1100,height:800});
 });
 it('reads WebP VP8 frame masks and VP8L packed dimensions',()=>{
  const vp8=new Uint8Array(30);const view=new DataView(vp8.buffer);vp8.set([82,73,70,70],0);view.setUint32(4,22,true);vp8.set([87,69,66,80,86,80,56,32],8);view.setUint32(16,10,true);vp8.set([157,1,42],23);view.setUint16(26,800|0x4000,true);view.setUint16(28,1100|0x8000,true);
  expect(imageDimensions(vp8)).toEqual({width:800,height:1100});
  const lossless=vp8.slice();lossless.set([86,80,56,76],12);new DataView(lossless.buffer).setUint32(16,5,true);lossless[20]=47;new DataView(lossless.buffer).setUint32(21,(799|(1099<<14))>>>0,true);
  expect(imageDimensions(lossless)).toEqual({width:800,height:1100});
 });
 it('ignores embedded JPEG thumbnail bytes and rejects truncated segments',()=>{
  const bytes=new Uint8Array([255,216,255,225,0,8,255,192,0,0,0,0,255,255,194,0,11,8,4,76,3,32,1,1,17,0,255,217]);
  expect(imageDimensions(bytes)).toEqual({width:800,height:1100});
  expect(()=>imageDimensions(new Uint8Array([255,216,255,225,255,255,0,0]))).toThrow('unsupported');
 });

});
