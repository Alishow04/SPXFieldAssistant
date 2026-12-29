(function(root,factory){const a=factory();if(typeof module==='object'&&module.exports)module.exports=a;else root.MaintenanceProposal=a;})(globalThis,function(){
'use strict';
const schema='sfa-maintenance-prices-v1',backupSchema='sfa-maintenance-proposal-v1';
const s=(v,n=500)=>String(v??'').trim().slice(0,n);
const code=v=>s(v,100).toUpperCase();
const int=(v,max=1000000)=>Number.isSafeInteger(v)&&v>0&&v<=max;
const money=v=>Number.isSafeInteger(v)&&v>=0&&v<=Number.MAX_SAFE_INTEGER/500;
const cents=n=>Math.round((n+Number.EPSILON)*100);
const iso=v=>typeof v==='string'&&!Number.isNaN(Date.parse(v));
function validate(p){
 if(!p||p.schema!==schema||!['mac','free'].includes(p.scope)||!iso(p.exportedAt)||!Array.isArray(p.lines)||!p.lines.length||p.lines.length>500)throw Error('Arquivo de preços inválido.');
 const visitId=s(p.visitId,150),ecs=s(p.ecs,100),sessionId=s(p.sessionId,150),revision=s(p.revision,100),kind=p.kind;
 if(!visitId||!['draft','revision'].includes(kind)||(kind==='revision'&&(!sessionId||!revision)))throw Error('Origem comercial inválida.');
 const keys=new Set();
 const lines=p.lines.map(r=>{
  if(!r||!s(r.key,1000)||!s(r.equipId,150)||!(/^[A-Z0-9][A-Z0-9.+/_-]{0,99}$/.test(code(r.code)))||!int(r.qty)||!money(r.unitCents)||!money(r.totalCents)||Math.abs(r.totalCents-r.unitCents*r.qty)>Math.ceil(r.qty/2)+1)throw Error('Linha de preço inválida.');
  const key=s(r.key,1000);if(keys.has(key))throw Error('Há mais de um preço para a mesma linha de origem.');keys.add(key);
  const ipi=s(r.ipi,30);if(ipi&&!/^(?:\d+(?:[.,]\d+)?|isento|não aplicável)$/i.test(ipi))throw Error('IPI deve ser percentual, isento ou não aplicável.');
  if(ipi&&/^\d/.test(ipi)&&Number(ipi.replace(',','.'))>100)throw Error('IPI inválido.');
  return {key,equipId:s(r.equipId,150),code:code(r.code),description:s(r.description),fai:s(r.fai,100),qty:r.qty,unitCents:r.unitCents,totalCents:r.totalCents,ipi,leadTime:s(r.leadTime,300)};
 });
 return {schema,scope:p.scope,kind,visitId,ecs,sessionId,revision,exportedAt:new Date(p.exportedAt).toISOString(),lines};
}
function makePacket({scope,kind,visitId,ecs,sessionId,revision,rows,calc,registration,exportedAt=new Date().toISOString(),recorded}){
 const lines=[],warnings=[];
 for(const r of rows){
  const o=r.sfaOrigin;if(!o||String(o.visitId)!==String(visitId))continue;
  const label=s(r.code)||o.code;
  if(code(r.code)!==code(o.code)){warnings.push(label+' · PN alterado');continue;}
  const c=calc(r),qty=Number(r.qty),f=registration(r);
  if(!c.valid||!int(qty)||!Number.isFinite(c.unit)||!Number.isFinite(c.total)||c.unit<0||c.total<0){warnings.push(label+' · preço pendente');continue;}
  const actual=recorded?.find(x=>x.uid===r.uid&&code(x.partNo)===code(r.code)&&x.qty===qty);
  if(kind==='revision'&&(!actual||!Number.isFinite(actual.totalUnitario)||!Number.isFinite(actual.totalGeral)||Math.abs(actual.totalUnitario-c.unit)>0.005||Math.abs(actual.totalGeral-c.total)>0.005)){warnings.push(label+' · valor da revisão não confirmado');continue;}
  if(o.fai&&f?.fai&&String(o.fai)!==String(f.fai)){warnings.push(label+' · FAI divergente');continue;}
  const ipi=s(r.ipi,30);if(ipi&&(!/^(?:\d+(?:[.,]\d+)?|isento|não aplicável)$/i.test(ipi)||(/^\d/.test(ipi)&&Number(ipi.replace(',','.'))>100))){warnings.push(label+' · IPI inválido');continue;}
  lines.push({key:o.key,equipId:o.equipId,code:r.code,description:r.description||o.description,fai:f?.fai||o.fai||'',qty,unitCents:cents(actual?.totalUnitario??c.unit),totalCents:cents(actual?.totalGeral??c.total),ipi,leadTime:s(r.leadTime,300)||(scope==='mac'?'80/90 dias, após confirmação do pedido.':'')});
 }
 return {packet:lines.length?validate({schema,scope,kind,visitId,ecs,sessionId,revision,exportedAt,lines}):null,warnings};
}
function review(p,visit,lines){
 p=validate(p);if(String(visit.id)!==p.visitId)throw Error('O arquivo pertence a outra visita.');
 if(s(visit.ecs,100)&&s(visit.ecs,100).toUpperCase()!==p.ecs.toUpperCase())throw Error('O ECS do preço não corresponde ao ECS da visita.');
 const map=new Map(lines.map(x=>[x.key,x]));
 return p.lines.map(r=>{const expected=map.get(r.key);return {r,expected,valid:!!expected&&String(expected.equipId)===r.equipId&&code(expected.code)===r.code&&(!expected.fai||!r.fai||String(expected.fai)===r.fai),qtyChanged:!!expected&&expected.qty!==r.qty};});
}
function merge(existing,p,selected){
 const next={...existing};for(const r of selected)next[r.key]={...r,scope:p.scope,kind:p.kind,sessionId:p.sessionId,revision:p.revision,ecs:p.ecs,exportedAt:p.exportedAt};return next;
}
function total(prices){return prices.reduce((n,r)=>n+r.totalCents,0);}
return {schema,backupSchema,validate,makePacket,review,merge,total,cents};
});