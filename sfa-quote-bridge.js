(function(){
'use strict';
const B=window.SfaQuoteBridge;
function node(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
function btn(text,fn,primary=false){const b=node('button',text,'btn '+(primary?'btn-primary':'btn-ghost'));b.type='button';b.onclick=fn;return b;}
function style(d){Object.assign(d.style,{width:'min(1000px,94vw)',maxHeight:'88dvh',overflow:'auto',padding:'22px',border:'1px solid #49779c',borderRadius:'16px',background:'var(--surface,#fff)',color:'var(--text,#142232)',boxShadow:'0 12px 60px #0006'});}
function select(value){const s=node('select');for(const [v,t] of [['auto','Automático (Central)'],['mac','MAC Peças'],['free','Cálculo Livre']]){const o=node('option',t);o.value=v;s.append(o);}s.value=value;return s;}
function open(v,equipments,normalize,lookup,additional){
 const {packet,warnings}=B.build(v,equipments,normalize,lookup,additional);
 const old=document.getElementById('sfa-quote-transfer');if(old)old.remove();
 const d=node('dialog');d.id='sfa-quote-transfer';style(d);d.addEventListener('close',()=>d.remove());document.body.append(d);
 d.append(node('h2','Orçar peças recomendadas'),node('p',[v.cliente,v.cidade,v.estado,v.ecs].filter(Boolean).join(' · ')),node('p','Revise as quantidades totais por equipamento. Kits fixos: uma unidade por equipamento; peças adicionais: quantidade por unidade × equipamentos. O destino automático consulta a lista MAC na Central.'));
 if(warnings.length)d.append(node('p','Não transferidos (códigos a consultar): '+warnings.join('; ')));
 if(!packet){d.append(node('p','Nenhuma peça com código válido.'),btn('Fechar',()=>d.close()));d.showModal();return;}
 const area=node('div');Object.assign(area.style,{overflowX:'auto',maxHeight:'48vh',overflowY:'auto'});const table=node('table');table.style.width='100%';const h=node('tr');for(const t of ['Incluir','Equipamento / categoria','Código SPX','Descrição','FAI','Qtd. total','Destino'])h.append(node('th',t));table.append(h);
 const controls=packet.lines.map(r=>{const tr=node('tr'),check=node('input'),qty=node('input'),dest=select(r.destination);check.type='checkbox';check.checked=true;qty.type='number';qty.min='1';qty.max='1000000';qty.step='1';qty.value=r.qty;qty.style.width='75px';for(const item of [check,[r.model||r.pn,r.tag&&'TAG '+r.tag,r.sector,r.category].filter(Boolean).join(' · '),r.code,r.description,r.fai||'—',qty,dest]){const td=node('td');td.style.padding='6px';td.style.borderBottom='1px solid #8884';if(typeof item==='string')td.textContent=item;else td.append(item);tr.append(td);}table.append(tr);return {r,check,qty,dest};});area.append(table);d.append(area);
 const controlsBar=node('div');controlsBar.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin:12px 0';controlsBar.append(btn('Marcar todos',()=>controls.forEach(x=>x.check.checked=true)),btn('Desmarcar todos',()=>controls.forEach(x=>x.check.checked=false)),btn('Todos → MAC',()=>controls.forEach(x=>x.dest.value='mac')),btn('Todos → Livre',()=>controls.forEach(x=>x.dest.value='free')),btn('Todos → Automático',()=>controls.forEach(x=>x.dest.value='auto')));d.append(controlsBar);
 const info=node('p','');info.setAttribute('role','status');d.append(info);
 function selected(){return B.validate({...packet,lines:controls.filter(x=>x.check.checked).map(x=>({...x.r,qty:Number(x.qty.value),destination:x.dest.value}))});}
 function action(fn){return async()=>{try{await fn(selected());}catch(e){info.textContent=e.message;}};}
 let pending=null;
 d.addEventListener('close',()=>{if(pending)pending();});
 const actions=node('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin-top:14px';
 actions.append(btn('Enviar à Central',action(p=>{
  let remembered='';try{remembered=localStorage.getItem('sfa-central-quote-url')||'';}catch{}
  const previewOrigins=["https://spx-field-assistant-v3-git-feature-o-ba3623-alishow04s-projects.vercel.app","https://spx-field-assistant-v2-git-feature-o-6d1190-alishow04s-projects.vercel.app"];
  const preview=previewOrigins.includes(location.origin);
  const value=preview?"https://hub-fiedler-spx-git-feature-orcament-3af255-alishow04s-projects.vercel.app/modules/central/index.html":prompt('Informe a URL completa da Central de Orçamentos (HUB / módulo Central). Somente envie ao endereço corporativo conhecido.',remembered);if(!value)return;
  const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password)throw Error('Use o endereço HTTPS da Central.');
  if(!confirm('Enviar códigos, quantidades e identificação da visita para '+url.origin+'? Confira se este é o HUB oficial ou o preview autorizado.'))return;
  if(!preview)try{localStorage.setItem('sfa-central-quote-url',url.href);}catch{}
  const token=crypto.randomUUID(),target=window.open(url.href,'_blank');if(!target)throw Error('Pop-up bloqueado. Use Copiar transferência ou Baixar JSON.');
  if(pending)pending();
  let timer,timeout;const stop=()=>{clearInterval(timer);clearTimeout(timeout);window.removeEventListener('message',receive);pending=null;};
  const receive=e=>{if(e.source!==target||e.origin!==url.origin||e.data?.token!==token)return;if(e.data.type==='sfa-quote-ready'){target.postMessage({type:'sfa-quote-data',token,packet:p},url.origin);}if(e.data.type==='sfa-quote-received'){stop();info.textContent='Recebido na Central. Confirme a importação lá.';}};
  window.addEventListener('message',receive);const hello=()=>{if(!target.closed)target.postMessage({type:'sfa-quote-hello',token},url.origin);};timer=setInterval(hello,800);timeout=setTimeout(()=>{stop();info.textContent='Sem confirmação da Central. Confira o módulo/preview ou use a transferência por JSON.';},45000);pending=stop;hello();info.textContent='Aguardando confirmação da Central…';
 }),true),btn('Copiar transferência',action(async p=>{await navigator.clipboard.writeText(JSON.stringify(p));info.textContent='Copiado. Na Central, use Importar do SFA e cole a transferência.';})),btn('Baixar JSON',action(p=>{const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));const a=node('a');a.href=url;a.download='SFA-pecas-recomendadas.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);info.textContent='Arquivo gerado. Abra-o na Central; contém dados da visita.';})),btn('Fechar',()=>d.close()));d.append(actions);d.showModal();
}
window.SfaQuoteSfa={open};
})();