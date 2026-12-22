const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const data=JSON.parse(fs.readFileSync('parts_lookup.json','utf8'));
const html=fs.readFileSync('index.html','utf8');
const src=html.slice(html.indexOf('function normalizeRepairLookupCode(code)'),html.indexOf('// QUANTIDADE SUGERIDA — persistência'));
const ctx=vm.createContext({repairPartsLookup:{...data,'H12345':{cod_fai:'99'},'000123':{cod_fai:'98'}}});
vm.runInContext(src,ctx);
const run=expr=>vm.runInContext(expr,ctx);
test('exact matches preserve plus and leading zeros, unknown variants never resolve',()=>{
 assert.equal(run("lookupRepairPart('126889+').cod_fai"),'88189');
 assert.equal(run("lookupRepairPart(' h175821 ').cod_fai"),'88909');
 assert.equal(run("lookupRepairPart('000123').cod_fai"),'98');
 assert.equal(run("lookupRepairPart('123')"),null);
 assert.equal(run("lookupRepairPart('H12345+')"),null);
 assert.equal(run("lookupRepairPart('126889')"),null);
 assert.equal(run("lookupRepairPart('H320474')"),null);
 assert.equal(run("normalizeRepairLookupCode('H208999')"),'H208999');
 assert.equal(run("normalizeRepairCode('H208999')"),'H208999');
 assert.equal(run("normalizeRepairCode('H-208999')"),'H208999');
 assert.equal(run("lookupRepairPart('88189 - KIT VED. (126889+)').cod_fai"),'88189');
 assert.equal(run("lookupRepairPart('88888 - KIT VED. (126889+)')"),null);
 assert.equal(run("lookupRepairPart('CU41 24V DC')"),null);
});
test('public catalog has strictly three fields including SPX key',()=>{
 for(const [pn,entry] of Object.entries(data)){
  assert.equal(pn,pn.trim().toUpperCase());
  assert.deepEqual(Object.keys(entry).sort(),['cod_fai','descricao']);
  assert.match(entry.cod_fai,/^\d+$/);
  assert.doesNotMatch(entry.descricao,/\bINUTILIZADO\b/i);
 }
});
