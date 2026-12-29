(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.SfaQuoteBridge=api;})(globalThis,function(){
'use strict';
const schema='sfa-quote-v1', allowed=['auto','mac','free'];
const str=(v,max=500)=>String(v??'').trim().slice(0,max);
const code=v=>str(v,100).toUpperCase();
const positive=v=>Number.isSafeInteger(Number(v))&&Number(v)>0&&Number(v)<=1000000;
const validCode=v=>/^[A-Z0-9][A-Z0-9.+/_-]{0,99}$/.test(v);
function validate(p){
 if(!p||p.schema!==schema||!p.visit||!Array.isArray(p.lines)||!p.lines.length||p.lines.length>500)throw Error('Transferência inválida: são permitidas de 1 a 500 linhas.');
 const visit={id:str(p.visit.id,150),client:str(p.visit.client),city:str(p.visit.city),state:str(p.visit.state,30),ecs:str(p.visit.ecs,100)};
 if(!visit.id)throw Error('Visita não identificada.');
 const keys=new Set();
 const lines=p.lines.map((r,i)=>{
  if(!r||!validCode(code(r.code))||!positive(r.qty)||!str(r.equipId,150)||!str(r.key,1000)||!allowed.includes(r.destination))throw Error('Linha inválida: '+(i+1));
  const key=str(r.key,1000);if(keys.has(key))throw Error('Linhas de origem duplicadas.');keys.add(key);
  return {key,equipId:str(r.equipId,150),model:str(r.model,200),tag:str(r.tag,200),pn:str(r.pn,100),sector:str(r.sector,200),category:str(r.category,200),code:code(r.code),description:str(r.description),fai:str(r.fai,100),faiDescription:str(r.faiDescription),qty:Number(r.qty),destination:r.destination};
 });
 return {schema,visit,lines};
}
function build(v,equipments,normalize,lookup,additional){
 const visit={id:String(v.id),client:v.cliente,city:v.cidade,state:v.estado,ecs:v.ecs},lines=[],warnings=[];
 for(const e of equipments){
  const n=positive(e.qtd)?Number(e.qtd):1,occ=new Map();
  function add(kind,raw,category,qty,desc='',fai='',faiDescription=''){
   if(!str(raw))return;
   const c=kind==='extra'?code(raw):normalize(raw);
   if(!validCode(c||'')||!positive(qty)){warnings.push([e.modelo,e.tag,category,raw].filter(Boolean).join(' · '));return;}
   const mapped=lookup(c)||{}, k=JSON.stringify([kind,category,c]),index=(occ.get(k)||0)+1;occ.set(k,index);
   lines.push({key:JSON.stringify([String(v.id),String(e.id),kind,category,c,index]),equipId:String(e.id),model:e.modelo,tag:e.tag,pn:e.pn,sector:e.setor,category,code:c,description:desc||mapped.descricao||category,fai:fai||mapped.cod_fai||'',faiDescription:faiDescription||mapped.descricao||'',qty,destination:'auto'});
  }
  const kits=String(e.tipo||'').toLowerCase().includes('bomba')?[[e.bombaKitSelo,'Kit Selo Completo'],[e.bombaKitFixacao,'Kit Fixação'],[e.bombaKitOring,'Kit O-ring']]:[[e.kitReparo||e.kit,'Kit Vedação'],[e.unidadeControle,'Unidade de Controle'],[e.kitAdaptador,'Kit Adaptador']];
  kits.forEach(([raw,cat])=>add('kit',raw,cat,n));
  additional([e]).forEach(p=>add('extra',p.codigo,p.categoria||'Peça adicional',p.total,p.descricao,p.cod_fai,p.descricao_fiedler));
 }
 return {packet:lines.length?validate({schema,visit,lines}):null,warnings};
}
function eligible(record){return !!record&&Number.isFinite(record.list)&&record.list>=0&&Number.isFinite(record.discount)&&record.discount>=0&&record.discount<=100;}
function destination(line,find){return line.destination==='auto'?(eligible(find(line.code))?'mac':'free'):line.destination;}
function origin(p,r){return {schema,visitId:p.visit.id,client:p.visit.client,city:p.visit.city,state:p.visit.state,ecs:p.visit.ecs,key:r.key,equipId:r.equipId,model:r.model,tag:r.tag,pn:r.pn,sector:r.sector,category:r.category,code:r.code,description:r.description,fai:r.fai,faiDescription:r.faiDescription,qty:r.qty};}
function sourceText(o){return o?[o.model||o.pn||o.equipId,o.tag&&'TAG '+o.tag,o.sector,o.category,o.fai&&'FAI '+o.fai].filter(Boolean).join(' · '):'';}
return {schema,validate,build,eligible,destination,origin,sourceText};
});