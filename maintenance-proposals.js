(function(){
'use strict';
const M=window.MaintenanceProposal,B=window.SfaQuoteBridge;
const n=(tag,t,cls)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;if(cls)e.className=cls;return e;};
const button=(t,fn,cls='btn btn-ghost')=>{const e=n('button',t,cls);e.type='button';e.onclick=fn;return e;};
const brl=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v/100);
const date=v=>new Date(v).toLocaleString('pt-BR');
const str=(v,max=500)=>String(v??'').trim().slice(0,max);
let cfg,state=null,owner=null,host=null;
function isAdmin(){return !!window.currentUser&&['admin','superadmin'].includes(window.currentRole);}
function key(){return 'sfa-maintenance-local-v1:'+owner;}
function history(){try{const x=JSON.parse(localStorage.getItem(key())||'[]');return Array.isArray(x)?x:[];}catch{return [];}}
function writeHistory(h){localStorage.setItem(key(),JSON.stringify(h));}
function reset(){state=null;owner=null;cfg=null;document.querySelectorAll('dialog.sfa-maint-review').forEach(d=>d.close());if(host)host.replaceChildren();}
function choose(id){if(state?.visitId===id)return;if(state?.dirty&&!confirm('Trocar a visita descartará o rascunho de trabalho não salvo. Continuar?'))return false;
 const v=cfg.visits.find(x=>String(x.id)===String(id));if(!v){state=null;return true;}
 const eq=cfg.equipments.filter(e=>String(e.visitId)===String(v.id)),built=B.build(v,eq,cfg.normalize,cfg.lookup,cfg.additional);
 state={visitId:String(v.id),lines:built.packet?.lines||[],warnings:built.warnings,prices:Object.create(null),included:new Set((built.packet?.lines||[]).map(r=>r.key)),ref:'',validity:'',dirty:false,version:null};return true;
}
function current(){return cfg.visits.find(v=>String(v.id)===state?.visitId);}
function download(data,name,type='application/json'){const u=URL.createObjectURL(new Blob([data],{type})),a=n('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function totals(){const active=state.lines.filter(r=>state.included.has(r.key));const priced=active.filter(r=>state.prices[r.key]);const complete=priced.filter(r=>{const p=state.prices[r.key];return p.ipi&&p.leadTime;});return {active,priced,complete,sum:M.total(priced.map(r=>state.prices[r.key]))};}
function snapshot(){
 const v=current(),t=totals();if(!v||!t.active.length)throw Error('Selecione pelo menos uma peça.');
 return {schema:M.backupSchema,id:crypto.randomUUID(),visitId:state.visitId,client:str(v.cliente),location:[v.cidade,v.estado].filter(Boolean).join('/'),ecs:str(v.ecs,100),reference:str(state.ref,100),validity:str(state.validity,100),createdAt:new Date().toISOString(),revision:Math.max(0,...history().filter(x=>x.visitId===state.visitId).map(x=>Number(x.revision)||0))+1,lines:t.active.map(r=>({origin:{...r},price:state.prices[r.key]||null})),complete:t.active.length===t.complete.length,subtotalCents:t.sum};
}
function save(){
 if(!isAdmin())throw Error('Acesso restrito.');
 const p=snapshot();if(p.lines.some(x=>!x.price||!x.price.ipi||!x.price.leadTime)){if(!confirm('Há preços ou condições pendentes. Salvar somente como rascunho de proposta?'))return;}
 else if(p.lines.some(x=>x.price.kind==='draft')&&!confirm('Existem preços oriundos de rascunhos da Central. Salvar a revisão local com essa indicação?'))return;
 const h=history();if(h.length>=100)throw Error('Limite local de 100 revisões. Exporte o histórico antes de liberar espaço.');
 writeHistory([...h,p]);state.dirty=false;state.version=p;draw('Revisão local '+p.revision+' salva. Nenhum dado foi enviado ao Firestore.');
}
function printProposal(p){
 if(!isAdmin())return;
 const w=window.open('','_blank');if(!w)throw Error('Permita pop-ups para imprimir.');
 const d=w.document;d.title='Proposta de manutenção';
 const css=d.createElement('style');css.textContent='@page{size:A4;margin:13mm}body{font:12px Arial,sans-serif;color:#18324c;margin:0}h1{font-size:23px;color:#0054a6;margin:4px 0 12px}h2{font-size:14px;color:#0054a6;border-bottom:2px solid #0054a6;padding-bottom:5px;margin-top:20px}table{border-collapse:collapse;width:100%;font-size:11px}th,td{padding:7px 4px;text-align:left;border-bottom:1px solid #d8e2ed;overflow-wrap:anywhere}th{background:#edf3f9}tr{break-inside:avoid}thead{display:table-header-group}.meta{line-height:1.7}.amount{text-align:right}button{margin:12px 0;padding:10px}@media print{button{display:none}h2{break-after:avoid}}';d.head.append(css);
 const add=(tag,text,parent=d.body)=>{const e=d.createElement(tag);e.textContent=text;parent.append(e);return e;};
 const final=p.complete&&p.revision>0&&!p.lines.some(x=>x.price?.kind==='draft');
 add('div','FIEDLER AUTOMAÇÃO INDUSTRIAL | SPX');add('h1',final?'Proposta de manutenção':'PRÉVIA — Proposta de manutenção');
 const meta=add('div',[p.client,p.location].filter(Boolean).join(' — '));meta.className='meta';
 add('div','ECS: '+(p.ecs||'Não informado')+' | Referência: '+(p.reference||'Não informada')+' | Revisão: '+(p.revision||'Rascunho'));
 add('div','Emissão: '+date(p.createdAt)+' | Validade: '+(p.validity||'A definir'));
 const map=new Map();for(const x of p.lines){const o=x.origin;if(!map.has(o.equipId))map.set(o.equipId,[]);map.get(o.equipId).push(x);}
 for(const group of map.values()){
  const o=group[0].origin;add('h2',[o.model||o.pn,o.pn&&'PN '+o.pn,o.tag&&'TAG '+o.tag,o.sector].filter(Boolean).join(' · '));const t=add('table',''),head=d.createElement('thead'),hr=d.createElement('tr');head.append(hr);t.append(head);['Cód. SPX / FAI','Peça','Qtd.','Unit. R$','Total R$','IPI','Prazo'].forEach(k=>add('th',k,hr));const body=d.createElement('tbody');t.append(body);
  for(const {origin:r,price:p} of group){const tr=d.createElement('tr');body.append(tr);[r.code+(p?.fai||r.fai?' / '+(p?.fai||r.fai):''),p?.description||r.description||r.category,String(p?.qty||r.qty),p?brl(p.unitCents):'Pendente',p?brl(p.totalCents):'Pendente',p?.ipi||'Pendente',p?.leadTime||'Pendente'].forEach(x=>add('td',x,tr));}
  add('p','Subtotal do equipamento (antes do IPI): '+brl(M.total(group.filter(x=>x.price).map(x=>x.price))));
 }
 add('h2','Total da proposta (antes do IPI): '+brl(p.subtotalCents));add('p','Valores de venda em reais. IPI discriminado por item; totais preservam o arredondamento da Central.');
 const b=add('button','Imprimir / salvar PDF');b.onclick=()=>w.print();
}
function restore(p){
 if(!isAdmin()||!state||p.visitId!==state.visitId)throw Error('Revisão de outra visita.');
 if(str(current()?.ecs,100).toUpperCase()!==str(p.ecs,100).toUpperCase())throw Error('O ECS da visita mudou. Importe novamente os preços da Central.');
 if(state.dirty&&!confirm('Usar essa revisão como base e descartar as alterações não salvas?'))return;
 const rows=new Map(state.lines.map(r=>[r.key,r])),prices=Object.create(null),included=new Set();let skipped=0;
 for(const x of p.lines){const r=rows.get(x.origin.key);if(!r||r.equipId!==x.origin.equipId||r.code!==x.origin.code){skipped++;continue;}included.add(r.key);if(x.price&&(!r.fai||!x.price.fai||r.fai===x.price.fai))prices[r.key]={...x.price};else if(x.price)skipped++;}
 state.prices=prices;state.included=included;state.ref=p.reference||'';state.validity=p.validity||'';state.version=null;state.dirty=true;draw('Revisão usada como base. '+(skipped?skipped+' item(ns) precisam de nova conferência. ':'')+'Salve como nova revisão, sem alterar a anterior.');
}
function draw(message=''){
 if(!host||!isAdmin())return;host.replaceChildren();
 const top=n('div',null,'card'),label=n('label','Visita / cliente'),sel=n('select');sel.style.cssText='width:100%;margin:6px 0';
 const placeholder=n('option','Selecione a visita');placeholder.value='';sel.append(placeholder);
 [...cfg.visits].sort((a,b)=>String(a.cliente).localeCompare(String(b.cliente),'pt-BR')).forEach(v=>{const o=n('option',[v.cliente,[v.cidade,v.estado].filter(Boolean).join('/'),v.ecs].filter(Boolean).join(' — '));o.value=String(v.id);sel.append(o);});sel.value=state?.visitId||'';sel.onchange=()=>{try{choose(sel.value);draw();}catch(e){draw(e.message);}};label.append(sel);top.append(label,n('p','Ambiente de validação: os valores e revisões salvos aqui ficam somente neste navegador, por usuário. O histórico oficial de cálculo permanece na Central. Não há gravação de preços no Firestore.'));host.append(top);
 const info=n('p',message);info.setAttribute('role','status');host.append(info);const run=fn=>()=>{try{fn();}catch(e){info.textContent=e.message;}};
 if(!state)return;const v=current();if(!v){host.append(n('p','Visita não localizada.'));return;}
 const t=totals(),summary=n('div',null,'stats-row');summary.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px';
 for(const [value,label] of [[String(t.active.length),'Peças selecionadas'],[String(t.priced.length),'Com preço'],[String(t.active.length-t.complete.length),'Pendências'],[brl(t.sum),'Total antes do IPI']]){const c=n('div',null,'stat-card');c.append(n('div',value,'stat-val'),n('div',label,'stat-label'));summary.append(c);}host.append(summary);
 const action=n('div',null,'card'),bar=n('div');bar.style.cssText='display:flex;gap:8px;flex-wrap:wrap;align-items:center';const file=n('input');file.type='file';file.accept='.json,application/json';file.hidden=true;file.onchange=async()=>{try{const f=file.files[0];if(!f)return;if(f.size>1500000)throw Error('Arquivo muito grande.');if(!isAdmin())return;showReview(M.validate(JSON.parse(await f.text())));}catch(e){info.textContent=e.message;}finally{file.value='';}};
 bar.append(button('Importar preços da Central',()=>file.click(),'btn btn-primary'),file,button('Orçar peças da visita',()=>cfg.quote(state.visitId)),button('Salvar revisão local',run(save)),button('Prévia / PDF',run(()=>printProposal(state.version&&!state.dirty?state.version:{...snapshot(),revision:0}))),button('Exportar JSON',run(()=>download(JSON.stringify(state.version&&!state.dirty?state.version:{...snapshot(),revision:0},null,2),'SFA-proposta-manutencao.json'))));action.append(bar);
 const fields=n('div');fields.style.cssText='display:flex;gap:10px;flex-wrap:wrap;margin-top:10px';
 for(const [prop,label] of [['ref','Referência / PRO (opcional)'],['validity','Validade da proposta (opcional)']]){const l=n('label',label),i=n('input');i.type='text';i.maxLength=100;i.value=state[prop];i.oninput=()=>{state[prop]=i.value;state.dirty=true;};l.append(i);fields.append(l);}action.append(fields);host.append(action);
 if(state.warnings.length)host.append(n('p','Itens sem código válido: '+state.warnings.join('; ')));
 const groups=new Map();state.lines.forEach(r=>{if(!groups.has(r.equipId))groups.set(r.equipId,[]);groups.get(r.equipId).push(r);});
 for(const group of groups.values()){
  const o=group[0],card=n('div',null,'card');card.append(n('h3',[o.model||o.pn,o.pn&&'PN '+o.pn,o.tag&&'TAG '+o.tag,o.sector].filter(Boolean).join(' · ')));
  const scroll=n('div');scroll.style.overflowX='auto';const table=n('table');table.style.cssText='width:100%;min-width:820px;border-collapse:collapse';const h=n('tr');['Incluir','SPX / FAI','Descrição','Qtd.','Origem do preço','Unit. R$','Total R$','IPI / Prazo'].forEach(x=>h.append(n('th',x)));table.append(h);
  group.forEach(r=>{const p=state.prices[r.key],check=n('input');check.type='checkbox';check.checked=state.included.has(r.key);check.onchange=()=>{check.checked?state.included.add(r.key):state.included.delete(r.key);state.dirty=true;draw();};const tr=n('tr');for(const x of [check,r.code+' / '+(p?.fai||r.fai||'—'),p?.description||r.description,String(p?.qty||r.qty)+(p&&p.qty!==r.qty?' (recom. '+r.qty+')':''),p?(p.scope==='mac'?'MAC Peças':'Cálculo Livre')+' · '+(p.revision||'Rascunho'):'A orçar',p?brl(p.unitCents):'—',p?brl(p.totalCents):'—',p?[p.ipi||'IPI pendente',p.leadTime||'Prazo pendente'].join(' · '):'—']){const td=n('td');td.style.cssText='padding:8px;border-bottom:1px solid #8884;vertical-align:top';if(typeof x==='string')td.textContent=x;else td.append(x);tr.append(td);}table.append(tr);});scroll.append(table);card.append(scroll);const included=group.filter(r=>state.included.has(r.key)&&state.prices[r.key]);card.append(n('p','Subtotal antes do IPI: '+brl(M.total(included.map(r=>state.prices[r.key])))));host.append(card);
 }
 const hist=n('div',null,'card');hist.append(n('h3','Revisões salvas neste navegador'));const records=history().filter(p=>p.visitId===state.visitId).sort((a,b)=>b.revision-a.revision);
 if(!records.length)hist.append(n('p','Nenhuma revisão salva.'));
 for(const p of records){const row=n('div');row.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-bottom:1px solid #8884;padding:8px';row.append(n('span','R'+p.revision+' · '+date(p.createdAt)+' · '+brl(p.subtotalCents)+' · '+(p.complete?'Completa':'Pendente')),button('Usar como base',run(()=>restore(p))),button('PDF',run(()=>printProposal(p))),button('JSON',run(()=>download(JSON.stringify(p,null,2),'SFA-proposta-R'+p.revision+'.json'))));hist.append(row);}
 if(records.length)hist.append(button('Excluir histórico local desta visita',run(()=>{if(confirm('Excluir as revisões locais desta visita? Exporte os JSONs antes.')){writeHistory(history().filter(x=>x.visitId!==state.visitId));state.version=null;draw('Histórico local excluído.');}})));host.append(hist);
}
function showReview(p){
 const v=current();if(!v)throw Error('Selecione a visita.');
 const review=M.review(p,v,state.lines),d=n('dialog');Object.assign(d.style,{width:'min(950px,95vw)',maxHeight:'85dvh',overflow:'auto',padding:'20px',border:'1px solid #49779c',borderRadius:'12px',background:'var(--surface,#fff)',color:'var(--text,#142232)'});d.className='sfa-maint-review';document.body.append(d);d.addEventListener('close',()=>d.remove());
 d.append(n('h2','Conferir preços recebidos'),n('p',(p.scope==='mac'?'MAC Peças':'Cálculo Livre')+' · '+(p.revision||'Rascunho')+' · '+date(p.exportedAt)));
 if(!v.ecs&&p.ecs)d.append(n('p','A visita não tem ECS cadastrado; os preços foram calculados no ECS '+p.ecs+'.'));
 const controls=[];for(const x of review){const {r}=x,l=n('label'),check=n('input');check.type='checkbox';check.checked=x.valid&&!state.prices[r.key]&&!x.qtyChanged;check.disabled=!x.valid;const old=state.prices[r.key];l.style.cssText='display:flex;gap:8px;padding:8px;border-bottom:1px solid #8884;align-items:center';l.append(check,n('span',[r.code,x.expected?.model,x.expected?.tag,'Qtd. '+r.qty,brl(r.totalCents),!x.valid?'Origem/FAI divergente':x.qtyChanged?'Quantidade diferente da recomendada':'',old?'Substituir '+brl(old.totalCents)+' (confirme)':''].filter(Boolean).join(' · ')));d.append(l);controls.push({check,r});}
 const status=n('p');d.append(status,button('Confirmar preços selecionados',()=>{try{if(!isAdmin()||state.visitId!==p.visitId)throw Error('Visita ou sessão mudou.');const selected=controls.filter(x=>x.check.checked&&!x.check.disabled).map(x=>x.r);if(!selected.length)throw Error('Selecione ao menos um preço.');state.prices=M.merge(state.prices,p,selected);state.dirty=true;d.close();draw(selected.length+' preço(s) recebido(s). A revisão anterior permanece intacta.');}catch(e){status.textContent=e.message;}},'btn btn-primary'),button('Cancelar',()=>d.close()));d.showModal();
}
function render(config,visitId){
 host=document.getElementById('maintenance-content');if(!host)return;
 if(!isAdmin()){reset();host.replaceChildren(n('p','Acesso restrito a administradores.'));return;}
 const uid=String(window.currentUser.uid);if(owner!==uid){reset();owner=uid;host=document.getElementById('maintenance-content');}cfg=config;
 try{if(visitId)choose(String(visitId));draw();}catch(e){host.replaceChildren(n('p',e.message));}
}
window.SfaMaintenance={render,reset};
})();