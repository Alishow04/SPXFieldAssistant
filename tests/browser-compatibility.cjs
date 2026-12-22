/* Run from repository root with Playwright and Chromium installed:
   node tests/browser-compatibility.cjs [index.html]
   Firebase writes are mocked; no production data is accessed. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
(async () => {
  const root = process.cwd();
  const entry = process.argv[2] || 'index.html';
  const server = http.createServer((req,res)=>{
    const p = new URL(req.url,'http://localhost').pathname;
    if(p==='/firebase.js') {res.setHeader('Content-Type','text/javascript');return res.end('');}
    const file = path.join(root,p==='/'?entry:p);
    if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.statusCode=404;return res.end('');}
    res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');
    res.end(fs.readFileSync(file));
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let browser;
  try{
    browser = await chromium.launch({...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}),headless:true,args:['--no-sandbox']});
    const page = await browser.newPage({viewport:{width:1200,height:900},acceptDownloads:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:')?r.continue():r.abort());
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.evaluate(()=>{
      // Disable login overlay only in this isolated test (no identity or network access).
      document.querySelectorAll('#loginScreen,.login-screen').forEach(e=>e.style.display='none');
      window.Chart=class { destroy(){} };
      window.fsSave=async(col,item)=>{window.lastSave=JSON.parse(JSON.stringify({col,item}));};
      visits=[{id:'v',cliente:'Cliente teste',cidade:'Blumenau',estado:'SC',data:'2026-12-22'}];window.visits=visits;
      currentVisitId='v';
      equipments=[];window.equipments=equipments;
      SfaAdditionalParts.setCatalog({'001234':{cod_fai:'7788',descricao:'O-ring EPDM'}});
      openEquipModal();selectEquipType('valvula');
      document.getElementById('e-familia').value='APV';
      document.getElementById('e-pn').value='H208999';
      document.getElementById('e-kit').value='H123456';
      document.getElementById('e-qtd').value='3';
      document.getElementById('additional-parts-editor').open=true;
      document.getElementById('additional-parts-import').value='001234;O-ring;2;Sanitária\nINVALID';
      SfaAdditionalParts.previewImport();
    });
    assert.equal(await page.locator('#additional-parts-preview button').count(),0);
    await page.evaluate(()=>{document.getElementById('additional-parts-import').value='001234;O-ring;2;Sanitária';SfaAdditionalParts.previewImport();});
    assert.equal(await page.locator('#additional-parts-rows .ap-row').count(),0);
    await page.locator('#additional-parts-preview button').evaluate(b=>b.click());
    assert.equal(await page.locator('#additional-parts-rows .ap-row').count(),1);
    await page.evaluate(()=>saveEquip());
    const saved=await page.evaluate(()=>lastSave);
    assert.equal(saved.col,'spx_equips');
    assert.equal(saved.item.kit,'H123456');
    assert.equal(saved.item.pecasRecomendadas[0].cod_fai,'7788');
    assert.equal(saved.item.pecasRecomendadas[0].qtd,2);
    await page.evaluate(()=>{
      equipments=[lastSave.item,{id:'legacy',visitId:'v',pn:'H2',tipo:'Válvula',qtd:1,kit:'H123456'}];window.equipments=equipments;
      lookupEquipmentData=()=>{};
      openEquipModal(lastSave.item.id);
    });
    assert.equal(await page.locator('#additional-parts-rows [data-ap="codigo"]').inputValue(),'001234');
    await page.evaluate(()=>{
      closeModal('modal-equip',true);
      openEquipView(lastSave.item.id);
    });
    assert.match(await page.locator('#equip-view-content').innerText(),/Peças recomendadas adicionais/);
    await page.evaluate(()=>{
      closeModal('modal-equip-view',true);
      renderReport('v');
    });
    const summary=await page.locator('#report-container').innerText();
    assert.match(summary,/001234/);assert.match(summary,/7788/);assert.match(summary,/H123456/);
    assert.equal(await page.locator('#report-container .ap-report').count(),2);
    assert.equal(await page.evaluate(()=>buildRecommendedParts(equipments).adicionais[0].qtd),6);
    assert.equal(await page.evaluate(()=>buildRecommendedParts(equipments).valvulas[0].qtd),4);
    assert.equal(await page.evaluate(()=>calcularQtdPecasSugeridas(equipments,'v').find(p=>p.label==='Peças adicionais').value),6);
    const downloadPromise=page.waitForEvent('download');
    await page.evaluate(()=>exportCSV());
    const download=await downloadPromise;
    const csv=fs.readFileSync(await download.path(),'utf8');
    assert.match(csv,/001234;7788;O-ring;Sanitária;2;3;6/);
    assert.match(csv,/Consolidado — peças adicionais/);
    assert.match(csv,/H123456/);
    await page.emulateMedia({media:'print'});
    await page.evaluate(()=>document.body.classList.add('report-print-mode'));
    await page.pdf({path:'/tmp/sfa-additional-test.pdf',format:'A4',landscape:true,printBackground:true});
    await page.emulateMedia({media:'screen'});
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>{document.body.classList.remove('report-print-mode');openEquipModal(lastSave.item.id);});
    const mobile=await page.locator('#additional-parts-editor').evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth}));
    assert.ok(mobile.scroll<=mobile.width+2,JSON.stringify(mobile));
    await page.evaluate(()=>{openEquipModal('legacy');});
    assert.equal(await page.locator('#additional-parts-rows .ap-row').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Browser: import confirmation, save mock, edit, quick view, report, CSV, PDF generation, mobile containment and legacy equipment OK.');
  }finally{if(browser) await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
