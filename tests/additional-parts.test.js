const test = require('node:test');
const assert = require('node:assert/strict');
const parts = require('../additional-parts');

test('exact catalog match supports numeric, zero-padded and non-H identifiers', () => {
  parts.setCatalog({'001234': {cod_fai:'7788', descricao:'O-ring'}, '1234': {cod_fai:'9'}, 'JK123456': {cod_fai:'10'}, '126889+': {cod_fai:'11'}});
  assert.equal(parts.lookup('001234').cod_fai,'7788');
  assert.equal(parts.lookup('1234').cod_fai,'9');
  assert.equal(parts.lookup('jk123456').cod_fai,'10');
  assert.equal(parts.lookup('126889+').cod_fai,'11');
  assert.equal(parts.lookup('126889'),null);
  assert.equal(parts.normalize({codigo:'001234',qtd:2}).descricao,'O-ring');
});
test('import TSV, semicolon, plain text, optional category and invalid line handling', () => {
  const parsed = parts.parseImport('Código SPX;Descrição;Quantidade;Categoria\n001234;O-ring;2;Sanitária\n126889+\tSelo\t3\nJK123456 Retentor bomba 4\nINVALID');
  assert.equal(parsed.rows.length,3);
  assert.equal(parsed.rows[0].categoria,'Sanitária');
  assert.equal(parsed.rows[2].qtd,4);
  assert.equal(parsed.errors.length,1);
  assert.equal(parts.parseImport('001234;O-ring;0').errors.length,1);
  assert.equal(parts.parseImport('001234;O-ring;1.5').errors.length,1);
  assert.equal(parts.parseImport('001234;"Selo; completo";2').rows[0].descricao,'Selo; completo');
});
test('legacy equipment, mixed codes, consolidation and serialization roundtrip', () => {
  const a = parts.normalize({codigo:'001234',descricao:'O-ring SPX',qtd:2,categoria:'Sanitária'});
  const eq = [{pn:'P1',qtd:3,kit:'H123456',pecasRecomendadas:[a]},
    {pn:'P2',qtd:1,pecasRecomendadas:[{...a,qtd:4,categoria:'Mecânica'}]},
    {pn:'LEGACY',qtd:2,kit:'H123456'}];
  const restored = JSON.parse(JSON.stringify(eq));
  assert.equal(parts.detail(restored).length,2);
  assert.equal(parts.detail(restored)[0].total,6);
  assert.equal(parts.consolidate(restored)[0].qtd,10);
  assert.match(parts.consolidate(restored)[0].categoria,/Sanitária.*Mecânica/);
  assert.equal(parts.csvSections([eq[2]]).length,0);
  assert.equal(parts.consolidate([eq[2]]).length,0);
  assert.match(parts.renderDetail(restored),/P1/);
  assert.match(parts.renderSummary(parts.consolidate(restored)),/10/);
  assert.equal(eq[0].kit,'H123456');
});
test('unknown code keeps manual description, invalid rows rejected, output escaped', () => {
  assert.equal(parts.normalize({codigo:'999999',descricao:'<img onerror=x>',qtd:1}).cod_fai,'');
  for (const qtd of [-1,0,1.5,'2x','',1000000]) assert.throws(()=>parts.normalize({codigo:'999999',descricao:'x',qtd}));
  const eq = [{pecasRecomendadas:[{codigo:'999999',descricao:'<img onerror=x>',qtd:1}]}];
  assert.match(parts.renderDetail(eq),/&lt;img/);
  assert.doesNotMatch(parts.renderDetail(eq),/<img/);
});
test('ambiguous catalog match never guesses Fiedler code', () => {
  parts.setCatalog([{cod_spx:'A1234',cod_fai:'1'},{cod_spx:'a1234',cod_fai:'2'}]);
  assert.equal(parts.lookup('A1234'),null);
});
