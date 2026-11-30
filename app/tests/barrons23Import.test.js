import {it,expect} from 'vitest';
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import crypto from 'node:crypto';import {spawnSync} from 'node:child_process';
import {acceptedSource,barrons23Policy,sourceInventorySize} from '../scripts/accepted-source.mjs';
const app=path.resolve(import.meta.dirname,'..');
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
it('uses a separate 596-position policy without weakening the historical inventory requirement',()=>{
 expect(sourceInventorySize('source-import-20-per-section-v1')).toBe(1192);
 expect(sourceInventorySize(barrons23Policy)).toBe(596);
 expect(()=>sourceInventorySize('unknown')).toThrow('Unsupported');
});
it('requires fresh approvals, a balanced sample, and every numbered position for the two new tests',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hspt-barrons23-test-')),review=path.join(dir,'review');
 const read=n=>JSON.parse(fs.readFileSync(path.join(dir,n),'utf8'));
 const write=(n,x)=>fs.writeFileSync(path.join(dir,n),JSON.stringify(x,null,2)+'\n');
 try{
  const source=path.join(app,'content/staging/barrons-tests-2-3-v1');
  for(const name of ['bank.json','checks.json','inventory.json','source-import.json'])fs.copyFileSync(path.join(source,name),path.join(dir,name));
  const result=spawnSync(process.execPath,[path.join(app,'scripts/prepare-source-review.mjs'),dir,review],{encoding:'utf8'});
  expect(result.status,result.stderr).toBe(0);
  expect(()=>acceptedSource(dir,review,app)).toThrow('approval is incomplete');
  const manifest=read('review/manifest.json');expect(manifest.sample).toHaveLength(100);
  for(const section of ['verbal','quantitative','reading','mathematics','language'])for(const form of ['barrons-2','barrons-3'])expect(manifest.sample.filter(x=>x.section===section&&x.sourceForm===form)).toHaveLength(10);
  // Synthetic decisions exist only inside this temporary test directory.
  const decisions=read('review/decisions.json');decisions.reviewer='Synthetic gate test, not a content reviewer';decisions.date='2026-11-29';decisions.items.forEach(x=>x.decision='approve');write('review/decisions.json',decisions);
  expect(acceptedSource(dir,review,app).bank).toHaveLength(read('bank.json').length);
  const inventory=read('inventory.json');inventory.items[0].id='barrons-4-001';write('inventory.json',inventory);
  const policy=read('source-import.json');policy.inventorySha256=hash(path.join(dir,'inventory.json'));write('source-import.json',policy);
  manifest.policySha256=hash(path.join(dir,'source-import.json'));write('review/manifest.json',manifest);decisions.manifestSha256=hash(path.join(review,'manifest.json'));write('review/decisions.json',decisions);
  expect(()=>acceptedSource(dir,review,app)).toThrow('Unexpected Barrons source position');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
