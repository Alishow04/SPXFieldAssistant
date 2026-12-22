/* Peças adicionais: independente dos kits automáticos e da rotina de preços. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SfaAdditionalParts = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const MAX_ROWS = 500;
  const text = value => String(value ?? '').trim();
  const code = value => text(value).toUpperCase();
  const validCode = value => /^[A-Z0-9][A-Z0-9.\/+_()-]{0,79}$/.test(code(value)) &&
    /\d/.test(code(value)) && !/^0+$/.test(code(value));
  const html = value => text(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const positiveInt = value => /^\d+$/.test(text(value)) && Number(value) > 0 && Number.isSafeInteger(Number(value)) && Number(value) <= 999999;
  let catalog = new Map();

  function setCatalog(data) {
    catalog = new Map();
    const entries = Array.isArray(data)
      ? data.map(item => [item?.cod_spx ?? item?.codigo ?? item?.code, item])
      : Object.entries(data || {});
    for (const [key, item] of entries) {
      const pn = code(key);
      if (!validCode(pn)) continue;
      const info = { cod_fai: text(item?.cod_fai), descricao: text(item?.descricao) };
      if (catalog.has(pn)) {
        const old = catalog.get(pn);
        if (!old || old.cod_fai !== info.cod_fai || old.descricao !== info.descricao) catalog.set(pn, null);
      } else catalog.set(pn, info);
    }
  }
  function lookup(pn) { return catalog.get(code(pn)) || null; }
  function normalize(row) {
    const codigo = code(row?.codigo);
    const info = lookup(codigo);
    const descricao = text(row?.descricao) || info?.descricao || '';
    const categoria = text(row?.categoria);
    if (!validCode(codigo)) throw new Error('Código SPX inválido (informe um código com pelo menos um dígito).');
    if (!descricao || descricao.length > 500) throw new Error('Informe uma descrição de até 500 caracteres.');
    if (!positiveInt(row?.qtd)) throw new Error('Quantidade deve ser um inteiro de 1 a 999999.');
    if (categoria.length > 120) throw new Error('Categoria deve ter até 120 caracteres.');
    return { codigo, descricao, qtd: Number(row.qtd), categoria,
      cod_fai: info?.cod_fai || '', descricao_fiedler: info?.descricao || '' };
  }
  function rowsOf(e) { return Array.isArray(e?.pecasRecomendadas) ? e.pecasRecomendadas : []; }
  function enrich(p) {
    const info = lookup(p.codigo);
    return { ...p, cod_fai: info?.cod_fai || text(p.cod_fai), descricao_fiedler: info?.descricao || text(p.descricao_fiedler) };
  }
  function detail(equipList) {
    return equipList.flatMap((e, index) => rowsOf(e).flatMap(p => {
      if (!validCode(p?.codigo) || !positiveInt(p?.qtd)) return [];
      const count = Number(e.qtd);
      const equipQty = Number.isSafeInteger(count) && count > 0 ? count : 1;
      return [{ ...enrich(p), codigo: code(p.codigo), qtd: Number(p.qtd), total: Number(p.qtd) * equipQty,
        equipamentoQtd: equipQty, equipamento: index + 1, pn: text(e.pn), modelo: text(e.modelo), tag: text(e.tag), setor: text(e.setor) }];
    }));
  }
  function consolidate(equipList) {
    const map = new Map();
    for (const p of detail(equipList)) {
      if (!map.has(p.codigo)) map.set(p.codigo, { codigo: p.codigo, qtd: 0, descriptions: new Set(), categories: new Set(), fai: new Set(), catalogDescriptions: new Set() });
      const g = map.get(p.codigo);
      g.qtd += p.total;
      if (p.descricao) g.descriptions.add(p.descricao);
      if (p.categoria) g.categories.add(p.categoria);
      if (p.cod_fai) g.fai.add(p.cod_fai);
      if (p.descricao_fiedler) g.catalogDescriptions.add(p.descricao_fiedler);
    }
    return [...map.values()].map(g => ({ codigo: g.codigo, qtd: g.qtd, tipo: 'Peças adicionais',
      descricao: [...g.descriptions].join(' / '), categoria: [...g.categories].join(' / '),
      cod_fai: g.fai.size === 1 ? [...g.fai][0] : '',
      descricao_fiedler: [...g.catalogDescriptions].join(' / '),
      conflitoFiedler: g.fai.size > 1 })).sort((a,b) => a.codigo.localeCompare(b.codigo, 'pt-BR'));
  }

  // Aceita TSV, CSV com ponto e vírgula, barras verticais ou texto "PN descrição qtd".
  // Campos com aspas são aceitos nos formatos delimitados; linhas ambíguas nunca são incluídas automaticamente.
  function splitDelimited(line, sep) {
    const result = []; let value = '', quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') {
        if (quoted && line[i+1] === '"') { value += '"'; i++; }
        else if (quoted || !value.trim()) quoted = !quoted;
        else value += c;
      } else if (c === sep && !quoted) { result.push(value.trim()); value = ''; }
      else value += c;
    }
    if (quoted) throw new Error('Aspas não fechadas.');
    result.push(value.trim());
    return result;
  }
  function parseImport(raw) {
    const rows = [], errors = [];
    const source = String(raw ?? '');
    if (source.length > 300000) return { rows, errors: ['Texto muito longo. Importe em lotes menores.'] };
    for (const [i, original] of source.split(/\r?\n/).entries()) {
      const line = original.trim();
      if (!line) continue;
      if (/^(?:c[oó]d(?:igo)?\.?\s*(?:spx)?|part\s*number|pn|item\s*code)\s*(?:[;|\t]|\s{2,})/i.test(line)) continue;
      try {
        let fields;
        const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : line.includes('|') ? '|' : null;
        if (sep) fields = splitDelimited(line, sep);
        else {
          const match = line.match(/^(\S+)\s+(.+?)\s+(\d+)$/);
          if (!match) throw new Error('Use código, descrição e quantidade.');
          fields = match.slice(1);
        }
        if (fields.length < 3 || fields.length > 4) throw new Error('Esperadas 3 ou 4 colunas.');
        rows.push(normalize({ codigo: fields[0], descricao: fields[1], qtd: fields[2], categoria: fields[3] }));
        if (rows.length > MAX_ROWS) return { rows: [], errors: ['Limite de 500 peças por cadastro.'] };
      } catch (err) { errors.push('Linha ' + (i+1) + ': ' + err.message); }
    }
    return { rows, errors };
  }

  function editor() { return document.getElementById('additional-parts-editor'); }
  function addRow(p = {}) {
    const container = document.getElementById('additional-parts-rows');
    if (container.children.length >= MAX_ROWS) throw new Error('Limite de 500 peças por equipamento.');
    const row = document.createElement('div');
    row.className = 'ap-row';
    row.innerHTML = `
      <label>Cód. SPX<input data-ap="codigo" maxlength="80" placeholder="Ex.: 001234" value="${html(p.codigo)}"></label>
      <label>Descrição<input data-ap="descricao" maxlength="500" value="${html(p.descricao)}"></label>
      <label>Qtd/un.<input data-ap="qtd" type="number" min="1" max="999999" step="1" value="${html(p.qtd ?? 1)}"></label>
      <label>Categoria (opcional)<input data-ap="categoria" maxlength="120" placeholder="Ex.: Parte sanitária" value="${html(p.categoria)}"></label>
      <button type="button" class="btn btn-ghost btn-sm ap-remove" aria-label="Remover peça">Remover</button>
      <div class="ap-lookup" aria-live="polite"></div>`;
    const refresh = () => {
      const pn = row.querySelector('[data-ap="codigo"]').value;
      const found = lookup(pn);
      row.querySelector('.ap-lookup').textContent = found
        ? 'Fiedler: ' + (found.cod_fai || 'sem código') + (found.descricao ? ' — ' + found.descricao : '')
        : pn.trim() ? 'Código Fiedler não localizado na tabela' : '';
    };
    row.querySelector('[data-ap="codigo"]').addEventListener('input', refresh);
    row.querySelector('[data-ap="codigo"]').addEventListener('change', () => {
      const desc = row.querySelector('[data-ap="descricao"]');
      if (!desc.value.trim()) desc.value = lookup(row.querySelector('[data-ap="codigo"]').value)?.descricao || '';
    });
    row.querySelector('.ap-remove').addEventListener('click', () => row.remove());
    row.refreshLookup = refresh;
    container.append(row);
    refresh();
  }
  function refreshEditor() { document.querySelectorAll('#additional-parts-rows .ap-row').forEach(row => row.refreshLookup?.()); }
  function resetEditor(e) {
    const host = editor();
    document.getElementById('additional-parts-rows').replaceChildren();
    document.getElementById('additional-parts-import').value = '';
    document.getElementById('additional-parts-preview').replaceChildren();
    host.open = rowsOf(e).length > 0;
    // Preserve existing saved mapping even if catalog is offline; use it only for the same exact code.
    rowsOf(e).forEach(p => addRow(p));
    host.dataset.saved = JSON.stringify(rowsOf(e));
  }
  function collectEditor() {
    const host = editor();
    const original = JSON.parse(host.dataset.saved || '[]');
    const result = [];
    if (document.getElementById('additional-parts-import').value.trim()) throw new Error('Confirme a importação de peças ou limpe o texto antes de salvar.');
    for (const [i, row] of [...document.querySelectorAll('#additional-parts-rows .ap-row')].entries()) {
      const values = Object.fromEntries([...row.querySelectorAll('[data-ap]')].map(el => [el.dataset.ap, el.value]));
      if (!text(values.codigo) && !text(values.descricao) && !text(values.categoria) && text(values.qtd) === '1') continue;
      try {
        const p = normalize(values);
        const saved = original.find(o => code(o.codigo) === p.codigo);
        if (!lookup(p.codigo) && saved) {
          p.cod_fai = text(saved.cod_fai); p.descricao_fiedler = text(saved.descricao_fiedler);
        }
        result.push(p);
      } catch (err) { host.open = true; row.querySelector('input').focus(); throw new Error('Peça ' + (i+1) + ': ' + err.message); }
    }
    return result;
  }
  function previewImport() {
    const input = document.getElementById('additional-parts-import');
    const preview = document.getElementById('additional-parts-preview');
    const original = input.value;
    const { rows, errors } = parseImport(original);
    preview.innerHTML = `<div role="status">${rows.length} linha(s) válida(s).</div>
      ${errors.length ? '<ul class="ap-errors">' + errors.map(e => '<li>'+html(e)+'</li>').join('') + '</ul>' : ''}
      ${rows.length ? '<div class="ap-table-wrap">' + table(['Cód. SPX','Descrição','Qtd/un.','Categoria','Cód. Fiedler'], rows.map(p=>[p.codigo,p.descricao,p.qtd,p.categoria,p.cod_fai || '—'])) + '</div>' : ''}`;
    if (!rows.length || errors.length) return;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'btn btn-primary btn-sm'; button.textContent = 'Confirmar adição de ' + rows.length + ' peça(s)';
    button.addEventListener('click', () => {
      if (input.value !== original) { preview.textContent = 'Texto alterado. Gere uma nova prévia.'; return; }
      if (document.getElementById('additional-parts-rows').children.length + rows.length > MAX_ROWS) {
        preview.textContent = 'Limite de 500 peças por equipamento. Remova linhas antes de importar.'; return;
      }
      rows.forEach(addRow); input.value = ''; preview.replaceChildren();
    });
    preview.append(button);
  }
  function table(headers, rows) {
    return '<table class="ap-table"><thead><tr>' + headers.map(h=>'<th>'+html(h)+'</th>').join('') + '</tr></thead><tbody>' +
      rows.map(r=>'<tr>'+r.map(v=>'<td>'+html(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  }
  function faiLabel(p) { return p.conflitoFiedler ? 'Conflito — verificar' : p.cod_fai || '—'; }
  function renderDetail(equipList, single = false) {
    const data = detail(equipList);
    if (!data.length) return '';
    const headers = [...(single ? [] : ['Equipamento / TAG / Setor']), 'Cód. SPX','Cód. Fiedler','Descrição','Categoria','Qtd/un.','Qtd total'];
    return '<section class="ap-report"><h3>Peças recomendadas adicionais' + (single ? '' : ' por equipamento') + '</h3><div class="ap-table-wrap">' +
      table(headers, data.map(p => [...(single ? [] : [[p.equipamento+'. '+[p.pn,p.modelo].filter(Boolean).join(' — '),p.tag,p.setor].filter(Boolean).join(' | ')]), p.codigo,faiLabel(p),p.descricao,p.categoria || '—',p.qtd,p.total])) + '</div></section>';
  }
  function renderSummary(parts) {
    if (!parts.length) return '';
    return '<section class="ap-report"><h3>Consolidado — peças adicionais</h3><div class="ap-table-wrap">' +
      table(['Cód. SPX','Cód. Fiedler','Descrição','Categoria','Qtd total'],parts.map(p=>[p.codigo,faiLabel(p),p.descricao,p.categoria || '—',p.qtd])) +
      '</div></section>';
  }
  function csvSections(equipList) {
    const d = detail(equipList);
    if (!d.length) return [];
    return [[], ['Peças adicionais por equipamento'], ['# Equipamento','Part Number','Modelo','TAG','Setor','Cód. SPX','Cód. Fiedler','Descrição','Categoria','Qtd/un.','Qtd equipamentos','Qtd total'],
      ...d.map(p=>[p.equipamento,p.pn,p.modelo,p.tag,p.setor,p.codigo,p.cod_fai,p.descricao,p.categoria,p.qtd,p.equipamentoQtd,p.total]),
      [], ['Consolidado — peças adicionais'], ['Cód. SPX','Cód. Fiedler','Descrição','Categoria','Qtd total'],
      ...consolidate(equipList).map(p=>[p.codigo,faiLabel(p),p.descricao,p.categoria,p.qtd])];
  }
  return { setCatalog, lookup, normalize, parseImport, detail, consolidate, addRow, resetEditor, refreshEditor, collectEditor, previewImport, renderDetail, renderSummary, csvSections };
});
