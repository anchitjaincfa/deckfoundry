// Runs in cloud builds only. All inference assets are served from our own origin.
import {copyFile,mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url);
const tesseractRoot=path.dirname(require.resolve('tesseract.js/package.json'));
const coreRoot=path.dirname(require.resolve('tesseract.js-core/package.json',{paths:[tesseractRoot]}));
const languageRoot=path.dirname(require.resolve('@tesseract.js-data/eng/package.json'));
const output=path.resolve('public/ocr');
await mkdir(path.join(output,'core'),{recursive:true});
await mkdir(path.join(output,'lang'),{recursive:true});
const files=[
 [path.join(tesseractRoot,'dist/worker.min.js'),path.join(output,'worker.min.js')],
 [path.join(languageRoot,'4.0.0_best_int/eng.traineddata.gz'),path.join(output,'lang/eng.traineddata.gz')],
];
for(const name of await readdir(coreRoot)){
 if(/^tesseract-core.*\.(?:wasm|js)$/.test(name))files.push([path.join(coreRoot,name),path.join(output,'core',name)]);
}
if(files.length<6)throw new Error('Tesseract core asset bundle is incomplete.');
const manifest=[];
for(const [from,to] of files){
 await copyFile(from,to);
 const data=await readFile(to);
 manifest.push({file:path.relative(output,to),bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});
}
for(const [root,name] of [[tesseractRoot,'tesseract.LICENSE'],[coreRoot,'tesseract-core.LICENSE']]){
 for(const candidate of ['LICENSE','LICENSE.md','LICENSE.txt']){
  try{await copyFile(path.join(root,candidate),path.join(output,name));break}catch{}
 }
}
await writeFile(path.join(output,'manifest.json'),JSON.stringify({engine:'tesseract.js',version:'7.0.0',language:'eng 4.0.0_best_int',assets:manifest},null,2));
console.log('Prepared '+manifest.length+' self-hosted OCR assets.');
