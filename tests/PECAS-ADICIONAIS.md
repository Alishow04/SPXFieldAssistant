# Validação — peças recomendadas adicionais

## Regra funcional
- Lista opcional em `spx_equips/{id}.pecasRecomendadas`, salva pelo fluxo existente.
- Cada entrada contém código SPX (texto, preserva zeros e pontuação), descrição, quantidade inteira **por unidade de equipamento**, categoria opcional, código e descrição Fiedler quando identificados por correspondência exata em `parts_lookup.json`.
- Total = quantidade da peça × quantidade de equipamentos. Consolidação de adicionais por código SPX; categorias e descrições distintas são mantidas. Kits automáticos continuam separados e suas regras não mudam. Não repetir o mesmo reparo em ambas as listas.
- Importação: TSV, ponto e vírgula, pipe ou linhas "código descrição quantidade". Cabeçalho opcional. Para textos ambíguos, use delimitadores e corrija as linhas apontadas; confirmar só após prévia sem erros.
- O código Fiedler não é inventado. Quando não existe mapeamento, a descrição informada permanece.
- O resumo PLA/PDF e o CSV contêm adicionalmente as tabelas de detalhes por equipamento e consolidado. O cálculo de preços preexistente não recebe peças adicionais.

## Testes locais
```sh
node --test tests/*.test.js
```
Testes Node usam funções reais de index.html com Firestore e DOM simulados; sem credenciais ou escrita no banco.
Para teste de navegador opcional, instale Playwright e Chromium e execute `node tests/browser-compatibility.cjs`. A validação visual e a gravação em um Firestore de teste permanecem pendentes.

## Homologação manual antes do merge
1. Em ambiente de teste **isolado do banco de produção**, abra uma visita, insira bomba WCB, preencha os campos normais e adicione duas peças. Teste PN numérico com zeros, quantidade 2 e categoria.
2. Importe texto com uma linha inválida e confirme que o botão de confirmação não aparece. Corrija e confirme; verifique as linhas. Salve, recarregue e edite.
3. Cadastre outro equipamento com mesmo código; confira total consolidado, código Fiedler e TAG no PLA. Verifique o PDF com listas longas e CSV. Teste celular.
4. Cadastre uma válvula de PN conhecido e confira os kits automáticos; abra equipamento antigo sem adicionais, edite e salve. Duplique e sincronize kits, verificando que a lista adicional é mantida.
5. Confirme que o Firebase aceita o novo campo com as regras vigentes. Não modificar regras de acesso nem fazer migração sem necessidade.
6. Atenção: a versão antiga grava o documento inteiro; se o preview usar a mesma base de produção, editar o mesmo equipamento pela versão antiga depois de salvá-lo na branch poderá remover o novo campo. Por isso, homologar usando somente dados descartáveis/isolados antes de disponibilizar a versão.
