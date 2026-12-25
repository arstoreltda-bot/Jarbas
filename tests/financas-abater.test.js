/* Gasto que é de uma conta fixa: dá baixa parcial na conta em vez de virar gasto a mais (v1.19.0).
   Rodar: node tests/financas-abater.test.js — valores inventados, nenhum dado real. */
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
const hoje = "2026-12-08";
J.agora = () => ({ data: hoje, hora: "10:00" });
J.agenda = { paraIA: () => [] };
J.vibrar = () => {};
let relogio = Date.parse("2026-12-08T13:00:00Z");
ctx.Date.now = () => relogio;
const avanca = (ms = 1000) => { relogio += ms; };
let ok = 0, falhas = 0;
async function caso(nome, fn) { try { await fn(); ok++; } catch (e) { falhas++; console.log("FALHOU:", nome, "\n ", e.message); } }
const igual = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);
const falado = [];
const io = { dizer: async (t) => { falado.push(t); }, porVoz: false, ouvirDeNovo() {} };
const R = (t) => C.rapido(t);
async function diz(t) { avanca(); const r = R(t); assert.ok(r, `"${t}" deveria ser entendida sem a IA`); await F.executar(Object.assign(r, { _texto: t }), io); return falado[falado.length - 1]; }
const fixa = (nome) => F.plano("2026-12", false).fixas.find((x) => x.nome === nome);
const lancs = () => J.store.lista("lancamentos");
const gastoMes = () => F.resumo("2026-12").gasto;

function inicio(extra) {
  J.store.set("fin.meses", { "2026-12": { rendas: [{ id: "r1", nome: "Salário", valor: 3000 }],
    fixas: [{ id: "c", nome: "Gasolina Carro", valor: 200, pago: false, dia: 0 }, { id: "m", nome: "Gasolina Moto", valor: 60, pago: false, dia: 0 }, { id: "s", nome: "Seguro da moto", valor: 150, pago: false, dia: 8 }, { id: "a", nome: "Academia", valor: 90, pago: false, dia: 10 }].concat(extra || []),
    cartao: { valor: 400, pago: false }, poupanca: { valor: 200, pago: false } } });
  J.store.set("fin.config", Object.assign(F.cfg(), { alertas: false }));
  J.store.salvarLista("lancamentos", []);
  J.store.set("fin.ultima", null);
}

(async () => {
  /* ---------- quem é quem ---------- */
  inicio();
  await caso("'gasolina do carro' é da conta Gasolina Carro", () => igual(F.contaDoGasto("2026-12", "gasolina do carro").conta.id, "c"));
  await caso("'Gasolina carro' (como a IA escreve) também", () => igual(F.contaDoGasto("2026-12", "Gasolina carro").conta.id, "c"));
  await caso("'gasolina da moto' é da Gasolina Moto, não do seguro", () => igual(F.contaDoGasto("2026-12", "gasolina da moto").conta.id, "m"));
  await caso("só 'gasolina': dúvida entre carro e moto", () => { const r = F.contaDoGasto("2026-12", "gasolina"); igual([r.conta, r.duvida.map((x) => x.id).sort()], [null, ["c", "m"]]); });
  await caso("'lanche' não é de conta nenhuma", () => { const r = F.contaDoGasto("2026-12", "lanche"); igual([r.conta, r.duvida.length], [null, 0]); });
  await caso("'conserto da moto' não confunde com o seguro (palavra curta)", () => { const r = F.contaDoGasto("2026-12", "conserto da moto"); igual([r.conta, r.duvida.length], [null, 0]); });

  /* ---------- o caso do senhor: metade da gasolina do carro ---------- */
  inicio();
  const livre0 = F.resumo("2026-12").saldo;
  await caso("gastei 100 de gasolina do carro: abate 100 de 200, não vira gasto a mais", async () => {
    const f = await diz("gastei 100 de gasolina do carro");
    assert.match(f, /abati R\$\s100 da conta fixa Gasolina Carro/); assert.match(f, /faltam R\$\s100/); assert.match(f, /Restam R\$/);
    igual([F.abatido(fixa("Gasolina Carro")), fixa("Gasolina Carro").pago, lancs().length, gastoMes()], [100, false, 0, 0]);
  });
  await caso("não soma duas vezes: o livre para gastar não muda", () => igual(F.resumo("2026-12").saldo, livre0));
  await caso("contas a pagar mostram só o que falta da conta", () => { const rs = F.resumo("2026-12"); const x = rs.aPagar.find((y) => y.id === "c"); igual([x.valor, x.total, x.abatido], [100, 200, 100]); });
  await caso("já pago sobe 100", () => { const rs = F.resumo("2026-12"); igual(rs.jaPago, 100); });
  await caso("a segunda metade completa a conta e marca como paga", async () => {
    const f = await diz("gastei 100 na gasolina do carro"); assert.match(f, /Gasolina Carro completa/);
    igual([fixa("Gasolina Carro").pago, F.abatido(fixa("Gasolina Carro")), lancs().length], [true, 200, 0]);
  });
  await caso("desfaz tira só a última baixa", async () => { await diz("desfaz"); igual([fixa("Gasolina Carro").pago, F.abatido(fixa("Gasolina Carro"))], [false, 100]); });
  await caso("'não, foi 80' corrige a baixa", async () => { await diz("gastei 100 de gasolina do carro"); await diz("não, foi 80"); igual([F.abatido(fixa("Gasolina Carro")), fixa("Gasolina Carro").pago, lancs().length], [180, false, 0]); });
  await caso("'é gasto a mais' depois da baixa: devolve para a conta e lança o gasto", async () => {
    const f = await diz("é gasto a mais"); assert.match(f, /ficou como gasto a mais/);
    igual([F.abatido(fixa("Gasolina Carro")), lancs().length, gastoMes()], [100, 1, 80]);
  });

  /* ---------- passou do que faltava ---------- */
  inicio();
  await caso("faltam 50 e gastou 70: completa a conta e 20 ficam como gasto a mais", async () => {
    await diz("gastei 150 de gasolina do carro");
    const f = await diz("gastei 70 de gasolina do carro"); assert.match(f, /O que passou da conta, R\$\s20, ficou como gasto a mais/);
    igual([fixa("Gasolina Carro").pago, fixa("Gasolina Carro").valor, lancs().map((l) => l.valor)], [true, 200, [20]]);
  });
  await caso("desfaz depois disso tira a baixa e o gasto a mais", async () => { await diz("desfaz"); igual([F.abatido(fixa("Gasolina Carro")), fixa("Gasolina Carro").pago, lancs().length], [150, false, 0]); });

  /* ---------- dúvida: pergunta ao senhor ---------- */
  inicio();
  await caso("só 'gasolina': lança e pergunta de qual conta ou se é a mais", async () => {
    const f = await diz("gastei 50 de gasolina"); assert.match(f, /é da conta fixa Gasolina (Carro|Moto).*ou é um gasto a mais, senhor\?/); assert.match(f, /Restam R\$/);
    igual([lancs().length, F.abatido(fixa("Gasolina Carro"))], [1, 0]);
  });
  await caso("'é da gasolina carro': sai dos gastos e abate da conta", async () => {
    const f = await diz("é da gasolina carro"); assert.match(f, /abati R\$\s50 da conta fixa Gasolina Carro/);
    igual([lancs().length, F.abatido(fixa("Gasolina Carro")), gastoMes()], [0, 50, 0]);
  });
  await caso("'é da despesa fixa' sem dizer qual, com duas: pergunta qual", async () => {
    await diz("gastei 30 de gasolina"); const f = await diz("é da despesa fixa"); assert.match(f, /De qual conta, senhor: Gasolina (Carro|Moto) ou Gasolina (Carro|Moto)\?/); igual(lancs().length, 1);
    await diz("foi da gasolina moto"); igual([lancs().length, F.abatido(fixa("Gasolina Moto"))], [0, 30]);
  });
  await caso("'é gasto a mais' na dúvida: fica como gasto", async () => { await diz("gastei 20 de gasolina"); const f = await diz("é gasto a mais"); assert.match(f, /fica como gasto a mais/); igual([lancs().length, gastoMes()], [1, 20]); });
  await caso("respostas entendidas sem IA", () => {
    for (const t of ["é da despesa fixa", "foi da conta fixa", "é da conta fixa gasolina carro", "abate da conta", "sim, é da despesa fixa", "da despesa fixa"]) igual([t, R(t) && R(t).acao, R(t) && R(t).destino], [t, "gasto_destino", "conta"]);
    for (const t of ["é gasto a mais", "foi a mais", "gasto a mais", "é extra", "não é da conta fixa", "deixa como gasto a mais", "a mais"]) igual([t, R(t) && R(t).acao, R(t) && R(t).destino], [t, "gasto_destino", "extra"]);
  });

  /* ---------- conta já completa ---------- */
  inicio([{ id: "x", nome: "Estacionamento", valor: 40, pago: true }]);
  await caso("conta já paga: fica como gasto a mais e avisa", async () => { const f = await diz("gastei 15 no estacionamento"); assert.match(f, /já está completa neste mês, então ficou como gasto a mais/); igual(lancs().length, 1); });
  await caso("'é da despesa fixa' mesmo assim: a conta aumenta", async () => { await diz("é da despesa fixa"); igual([lancs().length, fixa("Estacionamento").valor, fixa("Estacionamento").pago], [0, 55, true]); });

  /* ---------- pedidos diretos ---------- */
  inicio();
  await caso("frase do senhor: 'descontar 100 a gasolina do carro'", () => igual(R("descontar R$ 100 a gasolina do carro").gastos[0].conta, "gasolina do carro"));
  await caso("'desconta 100 da gasolina do carro'", async () => { igual(R("desconta 100 da gasolina do carro").acao, "gasto_lancar"); await diz("desconta 100 da gasolina do carro"); igual([F.abatido(fixa("Gasolina Carro")), lancs().length], [100, 0]); });
  await caso("'dá baixa de 30 na despesa fixa gasolina moto'", async () => { await diz("dá baixa de 30 na despesa fixa gasolina moto"); igual(F.abatido(fixa("Gasolina Moto")), 30); });
  await caso("IA manda o gasto com a conta", async () => { await F.executar({ acao: "gasto_lancar", gastos: [{ valor: "R$ 40", descricao: "Combustível", conta: "Gasolina Carro" }] }, io); igual([F.abatido(fixa("Gasolina Carro")), lancs().length], [140, 0]); });
  await caso("gasto comum continua gasto comum", async () => { await diz("gastei 25 no lanche"); igual([lancs().length, gastoMes()], [1, 25]); });
  await caso("pagar a conta inteira de uma vez continua 'marcada como paga'", async () => { const f = await diz("paguei 150 do seguro da moto"); assert.match(f, /Marquei como paga a conta fixa Seguro da moto/); igual(fixa("Seguro da moto").pago, true); });
  await caso("'ainda não paguei a gasolina carro' zera as baixas", async () => { await diz("ainda não paguei a gasolina carro"); igual([F.abatido(fixa("Gasolina Carro")), fixa("Gasolina Carro").pago], [0, false]); });

  /* ---------- corrigir um gasto que já foi lançado (o lançamento de hoje) ---------- */
  inicio();
  await caso("gasto antigo lançado como avulso passa para a conta (botão do lançamento)", () => {
    const l = F.lancar({ tipo: "despesa", valor: 100, descricao: "Gasolina", data: hoje });
    const a = F.moverParaConta(l.id, "c");
    igual([a.usado, a.falta, lancs().length, F.abatido(fixa("Gasolina Carro")), gastoMes()], [100, 100, 0, 100, 0]);
  });
  await caso("por voz: 'abate a gasolina de hoje da despesa fixa gasolina carro'", async () => {
    J.store.salvarLista("lancamentos", []); F.lancar({ tipo: "despesa", valor: 50, descricao: "Gasolina", data: hoje });
    const f = await diz("abate a gasolina de hoje da despesa fixa gasolina carro"); assert.match(f, /abati R\$\s50 da conta fixa Gasolina Carro/);
    igual([lancs().length, F.abatido(fixa("Gasolina Carro"))], [0, 150]);
  });
  await caso("IA conhece o que já foi abatido", () => { const c = F.paraIA().fixas.find((x) => x.nome === "Gasolina Carro"); igual([c.jaAbatido, c.falta], [150, 50]); });

  /* ---------- vale para todas as contas, também com "paguei" (v1.20.1) ---------- */
  inicio([{ id: "o", nome: "Ônibus", valor: 80, pago: false }]);
  await caso("'paguei o ônibus 20' com 80 separados: abate 20, não quita", async () => { const f = await diz("paguei o ônibus 20"); assert.match(f, /abati R\$\s20 da conta fixa Ônibus/); igual([fixa("Ônibus").valor, fixa("Ônibus").pago, F.abatido(fixa("Ônibus")), lancs().length], [80, false, 20, 0]); });
  await caso("'paguei a academia, 30': abate 30 de 90", async () => { await diz("paguei a academia, 30"); igual([fixa("Academia").valor, fixa("Academia").pago, F.abatido(fixa("Academia"))], [90, false, 30]); });
  await caso("IA manda conta_paga com parte do valor: abate", async () => { await F.executar({ acao: "conta_paga", conta: { nome: "Ônibus", valor: 10 } }, io); igual([F.abatido(fixa("Ônibus")), fixa("Ônibus").pago], [30, false]); });
  await caso("'paguei 25 no uber' sem conta Uber: gasto comum", async () => { await diz("gastei 25 no uber"); igual(lancs().length, 1); });
  await caso("pagando o resto completa a conta", async () => { await diz("paguei o ônibus 50"); igual([fixa("Ônibus").pago, F.abatido(fixa("Ônibus"))], [true, 80]); });
  await caso("conta inteira com valor diferente continua quitando", async () => { await diz("paguei o seguro da moto 155"); igual([fixa("Seguro da moto").pago, fixa("Seguro da moto").valor], [true, 155]); });
  await caso("'paguei o seguro da moto' sem valor: quita", async () => { await diz("ainda não paguei o seguro da moto"); await diz("paguei o seguro da moto"); igual(fixa("Seguro da moto").pago, true); });

  inicio([{ id: "o", nome: "Ônibus", valor: 80, pago: false }]);
  await caso("'paguei o ônibus' e depois 'não, foi 16': vira baixa de 16", async () => { await diz("paguei o ônibus"); await diz("não, foi 16"); igual([fixa("Ônibus").valor, fixa("Ônibus").pago, F.abatido(fixa("Ônibus"))], [80, false, 16]); });

  /* ---------- dizer quanto resta (v1.20.2) ---------- */
  inicio([{ id: "o", nome: "Ônibus", valor: 80, pago: false }]);
  for (const t of ["faltam 60 do ônibus", "o ônibus tem 60 restantes", "ainda tenho 60 do ônibus", "sobraram 60 do ônibus", "o ônibus está com 60 sobrando"]) await caso(`entende: ${t}`, () => igual([R(t).acao, R(t).conta.restante], ["conta_restante", 60]));
  await caso("'o ônibus tem 60 restantes': 20 usados, não fica paga", async () => { const f = await diz("o ônibus tem 60 restantes"); assert.match(f, /restam R\$\s60/); igual([fixa("Ônibus").valor, fixa("Ônibus").pago, F.abatido(fixa("Ônibus"))], [80, false, 20]); });
  await caso("'já usei 30 do ônibus'", async () => { await diz("já usei 30 do ônibus"); igual([F.abatido(fixa("Ônibus")), F.restante(fixa("Ônibus"))], [30, 50]); });
  await caso("conta quitada por engano (16 de 80, pago): 'faltam 64 do ônibus' volta para 80 com 16 usados", async () => {
    J.store.set("fin.config", Object.assign(F.cfg(), { fixas: [{ nome: "Ônibus", valor: 80 }] }));
    F.alterarPlano("2026-12", (q) => { const y = q.fixas.find((z) => z.id === "o"); y.valor = 16; y.pago = true; delete y.abates; });
    await diz("faltam 64 do ônibus"); igual([fixa("Ônibus").valor, fixa("Ônibus").pago, F.abatido(fixa("Ônibus"))], [80, false, 16]);
  });
  await caso("IA manda conta_paga sem valor, mas ele disse o número: abate", async () => {
    F.alterarPlano("2026-12", (q) => { const y = q.fixas.find((z) => z.id === "o"); y.valor = 80; y.pago = false; delete y.abates; });
    await F.executar({ acao: "conta_paga", conta: { nome: "Ônibus", valor: null }, _texto: "gastei 16 reais do ônibus" }, io); igual([fixa("Ônibus").pago, F.abatido(fixa("Ônibus"))], [false, 16]);
  });
  await caso("definirUsado pela tela: 16 de 80", () => { const a = F.definirUsado("2026-12", "o", 16, 80); igual([a.falta, a.pago], [64, false]); });

  /* ---------- frase longa com dois números (v1.20.3) ---------- */
  inicio([{ id: "o", nome: "Ônibus", valor: 80, pago: false }]);
  await caso("IA manda conta_paga 80 para 'tenho 80 separado pro ônibus e gastei 16': abate 16", async () => {
    await F.executar({ acao: "conta_paga", conta: { nome: "Ônibus", valor: 80 }, _texto: "Jarbas, eu tenho R$80 separado para o ônibus. Eu gastei R$16." }, io);
    igual([fixa("Ônibus").valor, fixa("Ônibus").pago, F.abatido(fixa("Ônibus"))], [80, false, 16]);
  });
  await caso("IA manda gasto_lancar 80 com a conta, mas ele disse 'gastei 20': abate 20", async () => {
    await F.executar({ acao: "gasto_lancar", gastos: [{ valor: 80, descricao: "Ônibus", conta: "Ônibus" }], _texto: "tinha 80 do ônibus e gastei 20" }, io);
    igual([F.abatido(fixa("Ônibus")), fixa("Ônibus").pago], [36, false]);
  });
  await caso("'paguei o seguro da moto' (sem número) continua quitando", async () => { await F.executar({ acao: "conta_paga", conta: { nome: "Seguro da moto", valor: 150 }, _texto: "paguei o seguro da moto" }, io); igual(fixa("Seguro da moto").pago, true); });
  await caso("valorGasto", () => igual([F.valorGasto("eu tenho 82 separado, gastei 16"), F.valorGasto("abasteci 139,50 no carro"), F.valorGasto("tenho 82")], [16, 139.5, 0]));

  /* ---------- reparo do que já tinha sido quitado errado ---------- */
  inicio([{ id: "o", nome: "Ônibus", valor: 16, pago: true }, { id: "v", nome: "Convênio", valor: 359, pago: true }]);
  J.store.set("fin.config", Object.assign(F.cfg(), { fixas: [{ nome: "Ônibus", valor: 80 }, { nome: "Convênio", valor: 360 }, { nome: "Gasolina Carro", valor: 200 }] }));
  await caso("ônibus quitado com 16 (padrão 80) volta para 80 com 16 já abatidos", () => { const r = F.repararQuitadas("2026-12"); igual(r.map((x) => x.nome), ["Ônibus"]); igual([fixa("Ônibus").valor, fixa("Ônibus").pago, F.abatido(fixa("Ônibus"))], [80, false, 16]); });
  await caso("conta paga com valor quase igual ao padrão não mexe", () => igual([fixa("Convênio").valor, fixa("Convênio").pago], [359, true]));
  await caso("rodar de novo não muda nada", () => igual(F.repararQuitadas("2026-12").length, 0));

  console.log(`${ok} ok, ${falhas} falha(s)`);
  if (falhas) process.exitCode = 1;
})();
