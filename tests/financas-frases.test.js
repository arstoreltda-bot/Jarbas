/* Bateria de frases de dinheiro (texto, voz transcrita e IA errando ou fora do ar).
   Rodar: node tests/financas-frases.test.js — valores inventados, nenhum dado real. */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const raiz = path.join(__dirname, "..");
const mem = {};
const ctx = { window: {}, console, Intl, Date, Math, JSON, navigator: {}, setTimeout: () => 0, clearTimeout() {},
  document: { addEventListener() {}, hidden: true, getElementById: () => null },
  localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; }, key: (i) => Object.keys(mem)[i], get length() { return Object.keys(mem).length; } } };
vm.createContext(ctx);
for (const f of ["js/util.js", "js/financas.js", "js/cerebro.js"]) vm.runInContext(fs.readFileSync(path.join(raiz, f), "utf8"), ctx, { filename: f });
const J = ctx.window.J, F = J.financas, C = J.cerebro;
let hoje = "2026-12-08";
J.agora = () => ({ data: hoje, hora: "10:00" });
J.agenda = { paraIA: () => [] };
J.vibrar = () => {};
F.ativo = true;
let ok = 0, falhas = 0;
async function caso(nome, fn) { try { await fn(); ok++; } catch (e) { falhas++; console.log("FALHOU:", nome, "\n ", e.message); } }
const igual = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);
const falado = [];
const io = { dizer: async (t) => { falado.push(t); }, porVoz: false, ouvirDeNovo() {} };
const R = (t) => C.rapido(t);
/* o que a frase vira e o que acontece de fato */
async function diz(t) { const r = R(t); assert.ok(r, `"${t}" deveria ser entendida sem a IA`); await F.executar(Object.assign(r, { _texto: t }), io); return falado[falado.length - 1]; }
const ultimo = () => J.store.lista("lancamentos").slice(-1)[0];
const fixa = (nome) => F.plano("2026-12", false).fixas.find((x) => x.nome === nome);
let relogio = Date.parse("2026-12-08T13:00:00Z");
ctx.Date.now = () => relogio; // criadoEm usa new Date(): cada lançamento ganha um instante novo
const NativeDate = Date;
function avanca(ms = 1000) { relogio += ms; }

(async () => {
  J.store.set("fin.meses", { "2026-12": { rendas: [{ id: "r1", nome: "Salário", valor: 3000 }, { id: "r2", nome: "Vale", valor: 500 }],
    fixas: [{ id: "f1", nome: "Claro", valor: 80, pago: false, dia: 10 }, { id: "f2", nome: "Seguro da moto", valor: 150, pago: false, dia: 8 }, { id: "f3", nome: "Convênio", valor: 350, pago: false, dia: 15 }],
    cartao: { valor: 500, pago: false }, poupanca: { valor: 250, pago: false } } });
  J.store.set("fin.config", Object.assign(F.cfg(), { alertas: false }));
  J.store.salvarLista("lancamentos", []);

  /* ---------- valores ditos de vários jeitos ---------- */
  const V = (t) => { const r = R(t); return r && r.gastos ? r.gastos.map((g) => [g.valor, g.descricao]) : r; };
  const valores = [
    ["gastei 25 no lanche", [[25, "lanche"]]],
    ["Gastei R$ 25,50 no mercado.", [[25.5, "mercado"]]],
    ["gastei r$25 no lanche", [[25, "lanche"]]],
    ["gastei 25 reais no lanche", [[25, "lanche"]]],
    ["gastei 25,5 no lanche", [[25.5, "lanche"]]],
    ["gastei 25.50 no lanche", [[25.5, "lanche"]]],
    ["gastei 25 e 50 no mercado", [[25.5, "mercado"]]],
    ["gastei 25 reais e 50 centavos no mercado", [[25.5, "mercado"]]],
    ["gastei 1.200 no conserto da moto", [[1200, "conserto da moto"]]],
    ["gastei 1.200,50 no conserto", [[1200.5, "conserto"]]],
    ["gastei 2 mil na moto", [[2000, "moto"]]],
    ["gastei mil reais no aluguel", [[1000, "aluguel"]]],
    ["gastei 30 conto de gasolina", [[30, "gasolina"]]],
    ["gastei 15 pila no açaí", [[15, "açaí"]]],
    ["Jarbas, gastei 18 no almoço!", [[18, "almoço"]]],
    ["ei jarbas gastei 18 no almoço", [[18, "almoço"]]],
    ["GASTEI 18 NO ALMOÇO", [[18, "almoço"]]],
    ["gastei  18   no almoço", [[18, "almoço"]]],
    ["paguei 32 de uber", [[32, "uber"]]],
    ["comprei uma calça de 69,90", [[69.9, "calça"]]],
    ["comprei pão por 12", [[12, "pão"]]],
    ["lança 40 de farmácia", [[40, "farmácia"]]],
    ["anota um gasto de 22 no pão", [[22, "pão"]]],
    ["coloca um gasto de 60 na pizza", [[60, "pizza"]]],
    ["gastei 25 no lanche e 10 no café", [[25, "lanche"], [10, "café"]]],
    ["gastei 25 no lanche, e 10 no café", null],
  ];
  for (const [t, esp] of valores) await caso(`valor: ${t}`, () => { const v = V(t); if (esp === null) assert.ok(v === null || Array.isArray(v)); else igual(v, esp); });
  await caso("data: ontem e anteontem", () => { igual(R("gastei 45 com gasolina ontem").gastos[0].data, "2026-12-07"); igual(R("gastei 50 na farmácia anteontem").gastos[0].data, "2026-12-06"); });
  await caso("gastei 0 não lança nada sozinho", () => igual(R("gastei 0 no almoço"), null));
  await caso("número por extenso fica com a IA", () => igual(R("gastei vinte reais no lanche"), null));

  /* ---------- lançar e corrigir ---------- */
  await caso("lança o lanche", async () => { const f = await diz("gastei 25 no lanche"); assert.match(f, /Anotado, senhor: Lanche, R\$\s25,00/); igual(ultimo().valor, 25); });
  avanca();
  await caso("não, foi 50: corrige o mesmo lançamento", async () => { const n = J.store.lista("lancamentos").length; const f = await diz("não, foi 50"); assert.match(f, /Lanche passou de R\$\s25,00 para R\$\s50,00/); igual([J.store.lista("lancamentos").length, ultimo().valor], [n, 50]); });
  avanca();
  await caso("na verdade foi 45", async () => { await diz("na verdade foi 45"); igual(ultimo().valor, 45); });
  await caso("errei, era 40", async () => { await diz("errei, era 40"); igual(ultimo().valor, 40); });
  await caso("corrige o último para 35", async () => { await diz("corrige o último para 35"); igual(ultimo().valor, 35); });
  avanca();
  await caso("gastei 32 no uber, depois corrige o lanche pelo nome", async () => { await diz("gastei 32 no uber"); avanca(); const f = await diz("o lanche foi 30 e não 35"); assert.match(f, /Lanche passou de R\$\s35,00 para R\$\s30,00/); igual(F.acharLanc("uber").valor, 32); });
  avanca();
  await caso("apaga o uber", async () => { const f = await diz("apaga o uber"); assert.match(f, /Apaguei, senhor: Uber/); igual(F.acharLanc("uber"), null); });
  avanca();
  await caso("apaga o último gasto", async () => { await diz("gastei 12 no café"); avanca(); await diz("apaga o último gasto"); igual(F.acharLanc("café"), null); assert.ok(F.acharLanc("lanche")); });
  avanca();
  await caso("gastei 25 sem dizer com o quê: pergunta e depois nomeia", async () => { const f = await diz("gastei 25"); assert.match(f, /Com o quê foi, senhor/); avanca(); const g = await diz("foi no açaí"); assert.match(g, /anotado como Açaí/); igual([ultimo().descricao, ultimo().valor, ultimo().categoria !== ""], ["Açaí", 25, true]); });
  avanca();
  await caso("vários gastos numa frase", async () => { const f = await diz("gastei 10 no pão e 8 no leite"); assert.match(f, /Anotei 2 lançamentos/); });
  await caso("receita: recebi 150 de extra", async () => { const f = await diz("recebi 150 de extra"); assert.match(f, /entrada de R\$\s150,00/); });
  await caso("salário não vira entrada extra (já está no mês)", () => igual(R("caiu 3000 do salário"), null));

  /* ---------- contas fixas ---------- */
  avanca();
  await caso("a Claro foi para 90 (mês e próximos)", async () => { const f = await diz("a Claro foi para 90"); assert.match(f, /Claro passou de R\$\s80,00 para R\$\s90,00/); igual(fixa("Claro").valor, 90); igual(F.cfg().fixas.find((x) => x.nome === "Claro").valor, 90); });
  avanca();
  await caso("não, foi 95: corrige a conta, não cria gasto", async () => { const n = J.store.lista("lancamentos").length; const f = await diz("não, foi 95"); assert.match(f, /Claro agora é R\$\s95,00/); igual([fixa("Claro").valor, J.store.lista("lancamentos").length], [95, n]); });
  await caso("desfaz volta o valor anterior", async () => { await diz("desfaz"); igual(fixa("Claro").valor, 80); });
  for (const t of ["a conta da Claro aumentou para 90", "a Claro agora é 90", "a fatura da Claro foi pra 90", "a claro foi para 90 reais", "muda a claro para 90", "a claro veio 90", "a Claro ficou em 90"]) await caso(`entende: ${t}`, () => igual(R(t), { acao: "conta_alterar", conta: { nome: R(t).conta.nome, valor: 90 } }));
  await caso("conta que não existe: pergunta antes de criar", async () => { await F.executar({ acao: "conta_alterar", conta: { nome: "Netflix", valor: 40 } }, io); assert.match(falado.pop(), /Não encontrei Netflix.*Quer que eu adicione/); assert.ok(!fixa("Netflix")); });
  avanca();
  await caso("paguei a claro", async () => { const f = await diz("paguei a claro"); assert.match(f, /Claro marcada como paga/); igual(fixa("Claro").pago, true); });
  avanca();
  await caso("ainda não paguei a claro", async () => { await diz("ainda não paguei a claro"); igual(fixa("Claro").pago, false); });
  await caso("desmarca a claro", () => igual(R("desmarca a claro").desfazer, true));
  avanca();
  await caso("paguei o convênio 360 (valor diferente)", async () => { await diz("paguei o convênio 360"); igual([fixa("Convênio").pago, fixa("Convênio").valor], [true, 360]); });
  avanca();
  await caso("paguei 150 do seguro da moto: marca a conta, não vira gasto", async () => { const n = J.store.lista("lancamentos").length; const f = await diz("paguei 150 do seguro da moto"); assert.match(f, /Marquei como paga a conta fixa Seguro da moto/); igual([fixa("Seguro da moto").pago, J.store.lista("lancamentos").length], [true, n]); });
  avanca();
  await caso("desfaz depois de pagar conta: desmarca", async () => { await diz("desfaz"); igual(fixa("Seguro da moto").pago, false); });
  avanca();
  await caso("apaga o último GASTO depois de pagar conta: apaga o gasto, não mexe na conta", async () => { await diz("gastei 11 na bala"); avanca(); await diz("paguei a claro"); avanca(); await diz("apaga o último gasto"); igual([F.acharLanc("bala"), fixa("Claro").pago], [null, true]); await diz("desmarca a claro"); });
  await caso("meu salário agora é 3100", async () => { await diz("meu salário agora é 3100"); igual(F.plano("2026-12", false).rendas[0].valor, 3100); });
  await caso("a fatura veio 650", async () => { await diz("a fatura do cartão veio 650"); igual(F.plano("2026-12", false).cartao.valor, 650); });

  /* ---------- empréstimos e a receber ---------- */
  avanca();
  await caso("peguei 92 emprestado com o João", async () => { await diz("peguei 92 emprestado com o João"); igual(F.aDevolver().map((x) => [x.nome, x.valor]), [["João", 92]]); });
  avanca();
  await caso("não, foi 90 corrige a dívida", async () => { await diz("não, foi 90"); igual(F.aDevolver()[0].valor, 90); });
  await caso("devolvi 50 pro João (parcial)", async () => { const f = await diz("devolvi 50 pro João"); assert.match(f, /Ainda faltam R\$\s40,00/); });
  await caso("devolvi o dinheiro do João", async () => { const f = await diz("devolvi o dinheiro do João"); assert.match(f, /Dívida quitada/); });
  await caso("o amor vai me passar 19,90", async () => { await diz("o amor vai me passar 19,90 do iCloud"); igual(F.aReceber()[0].valor, 19.9); });
  await caso("o amor me passou", async () => { const f = await diz("o amor me passou"); assert.match(f, /Amor pagou R\$\s19,90/); });

  /* ---------- metas ---------- */
  await caso("cria a meta e guarda", async () => { await diz("cria a meta viagem de 100 por mês por 10 meses"); await diz("guardei 100 na viagem"); igual(F.saldoMeta(F.acharMeta("viagem").id), 100); });
  avanca();
  await caso("não, foi 120 corrige o que guardou", async () => { await diz("não, foi 120"); igual(F.saldoMeta(F.acharMeta("viagem").id), 120); });

  /* ---------- perguntas ---------- */
  for (const [t, foco] of [["quanto tenho", "saldo"], ["quanto eu ainda tenho pra gastar", "saldo"], ["qual meu saldo", "saldo"], ["quanto sobrou", "saldo"], ["quanto posso gastar hoje", "hoje"], ["quais contas faltam pagar", "contas"], ["quanto eu gastei com uber", "gastos"], ["quem me deve", "receber"], ["quanto eu devo", "devo"]])
    await caso(`pergunta: ${t}`, () => igual(R(t).filtro.foco, foco));

  /* ---------- não confundir com outras coisas ---------- */
  for (const t of ["apaga o lembrete do remédio", "cancela o compromisso de amanhã", "desfaz", "peguei 20 de uber", "a reunião foi para 15h", "marca dentista dia 10 às 14h", "apaga a tarefa comprar pão"])
    await caso(`não é dinheiro: ${t}`, () => { relogio += 3600 * 1000; const r = R(t); assert.ok(!r || !F.trata(r.acao) || (t === "peguei 20 de uber" && r === null), JSON.stringify(r)); });

  /* ---------- a IA responde errado ---------- */
  await caso("IA manda valor em texto", async () => { avanca(); await F.executar({ acao: "gasto_lancar", gastos: [{ valor: "R$ 25,50", descricao: "Padaria", data: hoje }] }, io); igual(ultimo().valor, 25.5); });
  await caso("IA manda '25 reais e 50 centavos'", async () => { avanca(); await F.executar({ acao: "gasto_lancar", gastos: [{ valor: "25 reais e 50 centavos", descricao: "Feira" }] }, io); igual(ultimo().valor, 25.5); });
  await caso("IA manda '1.200'", async () => { avanca(); await F.executar({ acao: "gasto_lancar", gastos: [{ valor: "1.200", descricao: "Pneu" }] }, io); igual(ultimo().valor, 1200); });
  await caso("IA põe o valor na descrição", async () => { avanca(); await F.executar({ acao: "gasto_lancar", gastos: [{ valor: 30, descricao: "Gasolina 30 reais" }] }, io); igual(ultimo().descricao, "Gasolina"); });
  await caso("IA manda data 'ontem'", async () => { avanca(); await F.executar({ acao: "gasto_lancar", gastos: [{ valor: 9, descricao: "Pão", data: "ontem" }] }, io); igual(ultimo().data, "2026-12-07"); });
  await caso("IA manda data no futuro", async () => { avanca(); await F.executar({ acao: "gasto_lancar", gastos: [{ valor: 9, descricao: "Pão", data: "2027-05-01" }] }, io); igual(ultimo().data, hoje); });
  await caso("IA manda valor negativo", async () => { avanca(); await F.executar({ acao: "gasto_lancar", gastos: [{ valor: -15, descricao: "Lanche" }] }, io); igual(ultimo().valor, 15); });
  await caso("IA manda 'gasto' em vez de 'gastos'", async () => { avanca(); await F.executar({ acao: "gasto_lancar", gasto: { valor: 7, descricao: "Bala" } }, io); igual(ultimo().descricao, "Bala"); });
  await caso("IA sem valor: pergunta, não lança", async () => { const n = J.store.lista("lancamentos").length; await F.executar({ acao: "gasto_lancar", gastos: [{ valor: null, descricao: "Lanche" }] }, io); assert.match(falado.pop(), /De quanto foi/); igual(J.store.lista("lancamentos").length, n); });
  await caso("IA com valor lixo: pergunta, não lança", async () => { const n = J.store.lista("lancamentos").length; await F.executar({ acao: "gasto_lancar", gastos: [{ valor: "abc", descricao: "Lanche" }] }, io); igual(J.store.lista("lancamentos").length, n); });
  await caso("IA manda conta com nome que não existe", async () => { await F.executar({ acao: "conta_paga", conta: { nome: "Luz" } }, io); assert.match(falado.pop(), /Não encontrei a conta Luz/); });
  await caso("IA manda apagar id que não existe", async () => { const n = J.store.lista("lancamentos").length; await F.executar({ acao: "gasto_apagar", ids: ["nao-existe"] }, io); igual(J.store.lista("lancamentos").length, n); assert.match(falado.pop(), /Qual lançamento/); });
  await caso("IA manda correção com valor em texto", async () => { avanca(); await F.executar({ acao: "gasto_lancar", gastos: [{ valor: 20, descricao: "Sorvete" }] }, io); avanca(); await F.executar({ acao: "gasto_corrigir", valor: "R$ 22" }, io); igual(ultimo().valor, 22); });
  await caso("IA manda ação de finanças vazia", async () => { await F.executar({ acao: "financas_ver" }, io); assert.ok(falado.pop()); });

  /* ---------- sem IA (sem internet ou sem cota): tudo acima foi entendido pelo próprio app ---------- */
  await caso("frases comuns não precisam da IA", () => { for (const t of ["gastei 25 no lanche", "não, foi 50", "apaga o último gasto", "a Claro foi para 90", "paguei a claro", "quanto posso gastar hoje", "guardei 100 na viagem", "peguei 50 emprestado com a Maria"]) assert.ok(R(t), t); });

  /* ---------- mês novo: falar antes de abrir a tela de Finanças ---------- */
  await caso("mês que ainda não foi aberto já entende as contas do padrão", async () => {
    const c = F.cfg(); c.fixas = [{ nome: "Claro", valor: 80, dia: 10 }]; c.rendas = [{ nome: "Salário", valor: 3000 }]; J.store.set("fin.config", c);
    hoje = "2027-01-06"; avanca(3600 * 1000);
    const f = await diz("a Claro foi para 90"); assert.match(f, /Claro passou de R\$\s80,00 para R\$\s90,00/);
    assert.match(F.responder({ foco: "saldo" }), /R\$/); hoje = "2026-12-08";
  });

  console.log(`${ok} ok, ${falhas} falha(s)`);
  if (falhas) process.exitCode = 1;
})();
