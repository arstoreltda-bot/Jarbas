/* Testes das finanças (v2). Rodar: node tests/financas.test.js
   Valores inventados: nenhum dado real do Alison entra aqui. */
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
let hoje = "2026-12-07";
J.agora = () => ({ data: hoje, hora: "10:00" });
J.agenda = { paraIA: () => [] };
J.vibrar = () => {};
let ok = 0, falhas = 0;
function caso(nome, fn) { try { fn(); ok++; } catch (e) { falhas++; console.log("FALHOU:", nome, "\n ", e.message); } }
const igual = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);

/* ---------- mês financeiro ---------- */
caso("migração põe o salário no dia 5", () => igual(F.inicio(), 5));
caso("dia 7/12 é Dezembro", () => igual(F.mesDe("2026-12-07"), "2026-12"));
caso("dia 4/12 ainda é Novembro", () => igual(F.mesDe("2026-12-04"), "2026-11"));
caso("dia 5/12 começa Dezembro", () => igual(F.mesDe("2026-12-05"), "2026-12"));
caso("período de Dezembro", () => igual(F.periodo("2026-12"), { de: "2026-12-05", ate: "2027-01-04" }));
caso("salário dia 30: 30/05 é Junho", () => { const c = F.cfg(); c.inicio = 30; J.store.set("fin.config", c); igual(F.mesDe("2026-05-30"), "2026-06"); igual(F.periodo("2026-06"), { de: "2026-05-30", ate: "2026-06-29" }); c.inicio = 5; J.store.set("fin.config", c); });
caso("dia 1: mês normal", () => { const c = F.cfg(); c.inicio = 1; J.store.set("fin.config", c); igual(F.periodo("2026-02"), { de: "2026-02-01", ate: "2026-02-28" }); c.inicio = 5; J.store.set("fin.config", c); });

/* ---------- frases entendidas sem a IA ---------- */
const R = (t) => C.rapido(t);
caso("gastei 25 no lanche", () => { const r = R("gastei 25 no lanche"); igual([r.acao, r.gastos[0].valor, r.gastos[0].descricao], ["gasto_lancar", 25, "lanche"]); });
caso("guardei pro casamento", () => { const r = R("Guardei 170 pro casamento do Victor"); igual([r.acao, r.gastos[0].valor, r.gastos[0].descricao, r.desfazer], ["meta_guardar", 170, "casamento do victor", false]); });
caso("guardei na poupança", () => { const r = R("guardei 100 reais na poupança"); igual([r.acao, r.gastos[0].descricao], ["meta_guardar", "poupança"]); });
caso("tirei do cofrinho", () => { const r = R("tirei 50 do cofrinho da viagem"); igual([r.acao, r.desfazer, r.gastos[0].descricao], ["meta_guardar", true, "viagem"]); });
caso("peguei 20 de uber não é cofrinho", () => igual(R("peguei 20 de uber"), null));
caso("amor vai me passar", () => { const r = R("O amor vai me passar 19,90 do iCloud"); igual([r.acao, r.gastos[0].valor, r.gastos[0].descricao, r.gastos[0].categoria], ["receber_add", 19.9, "amor", "icloud"]); });
caso("fulano me deve", () => { const r = R("o Gabriel me deve 30"); igual([r.acao, r.gastos[0].descricao], ["receber_add", "gabriel"]); });
caso("posso gastar 120 num tênis", () => igual(R("Posso gastar 120 num tênis?"), { acao: "financas_ver", filtro: { foco: "simular", valor: 120 } }));
caso("dá pra comprar", () => igual(R("dá pra comprar uma calça de 89,90?").filtro, { foco: "simular", valor: 89.9 }));
caso("quanto posso gastar hoje", () => igual(R("Quanto eu posso gastar hoje?").filtro.foco, "hoje"));
caso("quanto ainda posso gastar", () => igual(R("quanto ainda posso gastar?").filtro.foco, "saldo"));
caso("como vou fechar o mês", () => igual(R("como vou fechar o mês?").filtro.foco, "previsao"));
caso("quanto já guardei", () => igual(R("quanto eu já guardei?").filtro.foco, "guardado"));
caso("como estão minhas finanças", () => igual(R("como estão minhas finanças?").filtro.foco, "resumo"));
caso("como foi o mês passado", () => igual(R("como foi o mês passado?").filtro, { foco: "resumo", mes: "2026-11" }));
caso("quanto falta pagar", () => igual(R("quanto falta pagar?").filtro.foco, "contas"));
caso("quem me deve", () => igual(R("quem me deve?").filtro.foco, "receber"));

/* ---------- um mês inventado ---------- */
J.store.set("fin.meses", { "2026-12": { rendas: [{ id: "r1", nome: "Salário", valor: 3000 }], fixas: [{ id: "f1", nome: "Internet", valor: 100, pago: true, dia: 10 }, { id: "f2", nome: "Seguro da moto", valor: 150, pago: false, dia: 8 }], cartao: { valor: 500, pago: false }, poupanca: { valor: 250, pago: false } } });
J.store.salvarLista("lancamentos", []);
F.lancar({ valor: 100, descricao: "Mercado", data: "2026-12-05" });
F.lancar({ valor: 50, descricao: "Lanche", data: "2026-12-06" });
F.lancar({ valor: 30, descricao: "Uber", data: "2026-12-07" });
caso("paguei o seguro (sem valor)", () => igual(R("paguei o seguro da moto"), { acao: "conta_paga", conta: { nome: "Seguro da moto", valor: null } }));
caso("já guardei a poupança", () => igual(R("já guardei a poupança").acao, "conta_paga"));
caso("paguei algo que não é conta vai para a IA", () => igual(R("paguei o pastel"), null));
caso("conta da planilha", () => { const rs = F.resumo("2026-12"); igual([rs.renda, rs.fixas, rs.livre, rs.gasto, rs.saldo], [3000, 250, 2000, 180, 1820]); });
caso("quanto pode gastar hoje", () => {
  const rs = F.resumo("2026-12"); // 31 dias; faltam 29 contando hoje; antes de hoje gastou 150
  igual([rs.diasTotal, rs.diasRest, rs.hojePode], [31, 29, Math.round(((2000 - 150) / 29 - 30) * 100) / 100]);
});
caso("previsão no 3º dia", () => { const rs = F.resumo("2026-12"); igual(rs.previsto, Math.round((2000 - (180 / 3) * 31) * 100) / 100); });
caso("conta vencendo amanhã vira alerta", () => assert.ok(F.insights("2026-12").some((i) => /Seguro da moto vence amanhã/.test(i.texto))));
caso("simular gasto que cabe", () => assert.match(F.responder({ foco: "simular", valor: 120 }), /^Pode, senhor: depois disso ainda restam R\$\s1\.700,00/));
caso("simular gasto que não cabe", () => assert.match(F.responder({ foco: "simular", valor: 5000 }), /^Não recomendo/));

/* ---------- cofrinhos e a receber (pela execução) ---------- */
const falado = [];
const io = { dizer: async (t) => { falado.push(t); }, porVoz: false, ouvirDeNovo() {} };
(async () => {
  await F.executar(R("guardei 200 pro casamento do Victor"), io);
  caso("cria cofrinho e guarda", () => { const m = F.metas(); igual([m.length, m[0].nome, F.saldoMeta(m[0].id)], [1, "Casamento do Victor", 200]); assert.match(falado.pop(), /Criei o cofrinho/); });
  caso("guardar desconta do livre", () => igual(F.resumo("2026-12").saldo, 1620));
  await F.executar(R("guardei 50 no casamento"), io);
  caso("guarda no mesmo cofrinho", () => { igual(F.saldoMeta(F.metas()[0].id), 250); assert.match(falado.pop(), /Já são R\$\s250,00/); });
  await F.executar(R("tirei 30 do cofrinho do casamento"), io);
  caso("tira do cofrinho", () => igual(F.saldoMeta(F.metas()[0].id), 220));
  await F.executar(R("a Ana vai me passar 40 do presente"), io);
  caso("anota a receber", () => igual(F.aReceber().map((x) => [x.nome, x.valor, x.obs]), [["Ana", 40, "presente"]]));
  const antes = F.resumo("2026-12").renda;
  await F.executar(R("a Ana me passou"), io);
  caso("recebeu: entra no mês", () => { igual([F.aReceber().length, F.resumo("2026-12").renda - antes], [0, 40]); assert.match(falado.pop(), /Ana pagou R\$\s40,00/); });
  await F.executar(R("paguei o seguro da moto"), io);
  caso("conta paga por voz", () => { igual(F.plano("2026-12").fixas[1].pago, true); });
  caso("poupança guardada soma no cofrinho", () => { F.marcarPaga("2026-12", "poupanca", true); igual(F.saldoPoupanca(), 250); });
  caso("ajuste do saldo real", () => { const c = F.cfg(); c.poupancaAjuste = 50; J.store.set("fin.config", c); igual(F.saldoPoupanca(), 300); });
  caso("resposta do guardado", () => assert.match(F.responder({ foco: "guardado" }), /^O senhor tem R\$\s520,00 guardados/));
  /* ---------- todo mês novo já vem preenchido; mudanças valem daqui para frente ---------- */
  J.store.set("fin.config", Object.assign(F.cfg(), { rendas: [{ nome: "Salário", valor: 3000 }], fixas: [{ nome: "Internet", valor: 100, dia: 10 }, { nome: "Seguro da moto", valor: 150, dia: 8 }, { nome: "Celular", valor: 80, dia: 0 }], cartao: 500, poupanca: 250 }));
  caso("janeiro (ainda não começou) mostra a prévia sem gravar", () => { const r = F.resumo("2027-01"); igual([r.renda, r.fixas, r.cartao, r.poupanca, !!F.plano("2027-01", false)], [3000, 330, 500, 250, false]); });
  J.store.set("fin.meses", Object.assign(J.store.get("fin.meses"), { "2026-12": Object.assign(J.store.get("fin.meses")["2026-12"], { fixas: J.store.get("fin.meses")["2026-12"].fixas.concat([{ id: "f3", nome: "Celular", valor: 80, pago: true }]) }) }));
  caso("frase: conta do celular aumentou", () => igual(R("a conta do celular aumentou para 90"), { acao: "conta_alterar", conta: { nome: "celular", valor: 90 } }));
  caso("frase: salário agora é", () => igual(R("meu salário agora é 3100").acao, "conta_alterar"));
  caso("frase: fatura veio", () => igual(R("a fatura do cartão veio 650,40"), { acao: "conta_alterar", conta: { nome: "fatura do cartão", valor: 650.4 } }));
  caso("frase: conta que não existe vai para a IA", () => igual(R("a conta da academia aumentou para 90"), null));
  await F.executar(R("a conta do celular aumentou para 90"), io);
  caso("muda neste mês e mantém pago", () => { const f = F.plano("2026-12").fixas.find((x) => x.nome === "Celular"); igual([f.valor, f.pago], [90, true]); assert.match(falado.pop(), /passou de R\$\s80,00 para R\$\s90,00, neste mês e nos próximos/); });
  caso("padrão atualizado", () => igual(F.cfg().fixas.find((x) => x.nome === "Celular").valor, 90));
  hoje = "2027-01-05";
  caso("no dia 5 o mês novo abre preenchido com o valor novo", () => { const p = F.plano(F.mesAtual(), true); igual([F.mesAtual(), p.fixas.find((x) => x.nome === "Celular").valor, p.fixas.every((x) => !x.pago), p.cartao.valor, p.poupanca.valor, p.rendas[0].valor], ["2027-01", 90, true, 500, 250, 3000]); });
  hoje = "2026-12-07";
  J.store.set("fin.meses", Object.assign(J.store.get("fin.meses"), { "2027-02": { rendas: [], fixas: [{ id: "x", nome: "Celular", valor: 90, pago: false }], cartao: { valor: 500, pago: false }, poupanca: { valor: 250, pago: false } } }));
  await F.executar({ acao: "conta_alterar", conta: { nome: "Celular", valor: 95 } }, io);
  caso("meses seguintes já abertos também mudam", () => igual(["2027-01", "2027-02"].map((m) => F.plano(m).fixas.find((x) => x.nome === "Celular").valor), [95, 95]));
  await F.executar({ acao: "conta_alterar", conta: { nome: "Streaming", valor: 30, nova: true } }, io);
  caso("conta nova pela IA", () => igual([F.plano("2026-12").fixas.some((x) => x.nome === "Streaming"), F.cfg().fixas.some((x) => x.nome === "Streaming")], [true, true]));
  F.definirItem("2026-12", { qual: "cartao", valor: 700 }, false);
  caso("só este mês: padrão não muda", () => igual([F.plano("2026-12").cartao.valor, F.cfg().cartao], [700, 500]));
  hoje = "2026-12-10";
  caso("dias seguidos sem gastar", () => { /* 08, 09 e hoje sem nada */ assert.ok(F.insights("2026-12").some((i) => /^3 dias seguidos sem gastos/.test(i.texto))); });
  /* ---------- alertas de gastos ---------- */
  hoje = "2027-01-10";
  J.store.set("fin.meses", Object.assign(J.store.get("fin.meses"), { "2027-01": { rendas: [{ id: "r", nome: "Salário", valor: 1100 }], fixas: [], cartao: { valor: 0, pago: false }, poupanca: { valor: 100, pago: false } } }));
  /* livre = 1000; mês 05/01 a 04/02 (31 dias), hoje é o 6º dia */
  const gastar = (v) => { F.lancar({ valor: v, descricao: "Teste", data: hoje }); return F.checarAlerta(); };
  caso("até 50% não avisa (gasto normal)", () => igual(gastar(60), null));
  caso("gasto alto no dia avisa uma vez", () => { const a = gastar(100); assert.match(a.titulo, /Gasto alto hoje/); igual(gastar(1), null); });
  hoje = "2027-01-11";
  caso("50%", () => { const a = gastar(340); igual([a.titulo, a.tom], ["Metade do dinheiro livre já foi", "info"]); assert.match(a.texto, /ainda estamos em \d+% do mês/); });
  caso("não repete o mesmo nível", () => igual(gastar(1), null));
  caso("pula direto para 90% sem avisar 75% depois", () => { const a = gastar(400); igual(a.titulo, "O dinheiro livre está acabando"); hoje = "2027-01-12"; igual(gastar(5), null); });
  caso("acabou", () => { const a = gastar(100); igual([a.titulo, a.tom], ["O dinheiro livre do mês acabou", "neg"]); });
  caso("excesso", () => { const a = gastar(150); igual(a.titulo, "Excesso de gastos"); assert.match(a.texto, /acima do limite/); });
  caso("alertas desligados", () => { const c = F.cfg(); c.alertas = false; J.store.set("fin.config", c); igual(gastar(500), null); c.alertas = true; J.store.set("fin.config", c); });
  await F.executar(R("gastei 200 no mercado"), io);
  caso("voz: mês já no vermelho, gasto todo além", () => assert.match(falado.pop(), /Anotado, senhor: Mercado, R\$\s200,00\. Atenção, senhor: o dinheiro livre do mês já tinha acabado.*De onde saiu essa diferença/));

  /* ---------- gastou mais do que tinha: tinha 100, gastou 192 ---------- */
  hoje = "2027-03-10";
  J.store.set("fin.meses", Object.assign(J.store.get("fin.meses"), { "2027-03": { rendas: [{ id: "r", nome: "Salário", valor: 600 }], fixas: [{ id: "a", nome: "Aluguel", valor: 500, pago: true }], cartao: { valor: 0, pago: false }, poupanca: { valor: 0, pago: false } } }));
  J.store.set("fin.alertas", {});
  caso("frases de empréstimo", () => {
    igual(R("peguei emprestado com o João"), { acao: "divida_add", gastos: [{ valor: null, descricao: "joão" }] });
    igual(R("peguei 92 emprestado com a Ana").gastos[0], { valor: 92, descricao: "ana" });
    igual(R("o Pedro me emprestou 50").gastos[0], { valor: 50, descricao: "pedro" });
    igual(R("foi no cartão"), { acao: "gasto_cartao" });
    igual(R("quanto eu devo?").filtro.foco, "devo");
  });
  await F.executar(R("gastei 192 no presente"), io);
  caso("alerta: tinha 100, gastou 192", () => { const t = falado.pop(); assert.match(t, /o senhor tinha só R\$\s100,00 livres e este gasto foi de R\$\s192,00\. São R\$\s92,00 a mais do que o senhor tem/); assert.match(t, /De onde saiu essa diferença/); });
  caso("guarda o excesso para a resposta", () => igual(F.ultimoExcesso().valor, 92));
  await F.executar(R("peguei emprestado com o João"), io);
  caso("vira dívida com o valor da diferença", () => { igual(F.aDevolver().map((x) => [x.nome, x.valor]), [["João", 92]]); assert.match(falado.pop(), /deve R\$\s92,00 a João/); });
  caso("dívida aparece nas observações", () => assert.ok(F.insights("2027-03").some((i) => /deve R\$\s92,00: João/.test(i.texto))));
  await F.executar(R("foi no cartão"), io);
  caso("foi no cartão: sai do mês e vai para a fatura seguinte", () => { igual([F.resumo("2027-03").gasto, F.resumo("2027-04").noCartao], [0, 192]); assert.match(falado.pop(), /entra na fatura de abril/); });
  hoje = "2027-04-06";
  await F.executar(R("devolvi o dinheiro do João"), io);
  caso("devolveu: quita e sai do mês", () => { igual([F.aDevolver().length, F.resumo("2027-04").gasto], [0, 92]); assert.match(falado.pop(), /Dívida quitada/); });
  /* ---------- metas com plano e simulador ---------- */
  hoje = "2026-12-07";
  caso("simular 200 x 12", () => { const x = F.simular({ mensal: 200, meses: 12 }); igual([x.total, x.depositado, x.juros], [2400, 2400, 0]); });
  caso("quanto por mês para 5 mil em 24 meses", () => igual(F.mensalPara(5000, 24, 0), 208.34));
  caso("meses para 1000 a 300 por mês", () => igual(F.mesesPara(1000, 300, 0), 4));
  caso("marcos", () => igual([F.marco(100, 600, 2400), F.marco(1100, 1300, 2400), F.marco(2300, 2400, 2400), F.marco(10, 20, 2400)], [25, 50, 100, 0]));
  caso("frase: cria meta", () => igual(R("cria a meta casa de 200 por mês por 12 meses"), { acao: "meta_criar", meta: { nome: "casa", mensal: 200, meses: 12 } }));
  caso("frase: quero juntar 5 mil em 2 anos", () => igual(R("quero juntar 5 mil pra viagem em 2 anos"), { acao: "meta_criar", meta: { nome: "viagem", alvo: 5000, meses: 24 } }));
  caso("frase: quanto vai dar", () => igual(R("quanto vai dar se eu guardar 300 por mês durante 1 ano?").filtro, { foco: "simular_meta", valor: 300, meses: 12 }));
  caso("simulação falada, sem rendimento", () => { const t = F.responder({ foco: "simular_meta", valor: 300, meses: 12 }); assert.match(t, /junta R\$\s3\.600,00\. Com R\$\s100,00 a mais por mês, seriam R\$\s4\.800,00/); assert.match(t, /rendendo na poupança, cerca de R\$\s3\.7\d\d,\d\d \(estimativa\)/); });
  await F.executar(R("cria a meta casa de 200 por mês por 12 meses"), io);
  const casa = () => F.metas().find((m) => m.nome === "Casa");
  caso("meta criada com plano", () => { const m = casa(); igual([m.mensal, m.meses, m.alvo, m.inicio], [200, 12, 2400, "2026-12"]); assert.match(falado.pop(), /meta Casa, R\$\s200,00 por mês durante 12 meses\. Em novembro de 2027 o senhor terá R\$\s2\.400,00/); });
  caso("plano: atrasado no 1º mês sem guardar", () => { const p = F.planoMeta(casa()); igual([p.decorridos, p.previsto, p.dif, p.fim], [1, 200, -200, "2027-11"]); });
  await F.executar(R("guardei 700 pra casa"), io);
  caso("guardar cruza 25%: comemora", () => { assert.match(falado.pop(), /Marco de 25% da meta Casa alcançado/); igual(F.planoMeta(casa()).dif, 500); });
  await F.executar(R("quero juntar 5 mil pra viagem em 2 anos"), io);
  caso("meta por valor final calcula a parcela", () => { const v = F.metas().find((m) => m.nome === "Viagem"); igual([v.mensal, v.meses, v.alvo], [208.34, 24, 5000]); });
  /* ---------- rendimento: só do mês em que foi ligado em diante ---------- */
  caso("simular com juros só a partir do 3º mês", () => { const a = F.simular({ mensal: 100, meses: 3, taxa: 1, jurosDesde: 3 }); igual(a.total, 300); const b = F.simular({ mensal: 100, meses: 3, taxa: 1, jurosDesde: 1 }); igual(b.total, Math.round((100 * 1.01 * 1.01 + 100 * 1.01 + 100) * 100) / 100); });
  hoje = "2027-02-10"; // casa começou em dez/26; já tem 700 guardados em dez
  F.guardar(casa().id, 200, false, "2027-01-10");
  caso("sem taxa: saldo é só o guardado", () => igual(F.saldoMeta(casa().id), 900));
  await F.executar({ acao: "meta_criar", meta: { nome: "casa", taxa: "poupanca" } }, io);
  caso("liga rendimento deste mês em diante", () => { const m = casa(); igual([m.taxa, m.taxaDesde, m.mensal, m.meses, m.inicio], [0.65, "2027-02", 200, 12, "2026-12"]); assert.match(falado.pop(), /rendendo cerca de 0,65% ao mês a partir de fevereiro/); });
  caso("não rende para trás", () => igual([F.saldoMeta(casa().id), F.rendimentoMeta(casa().id)], [900, 0]));
  hoje = "2027-03-10";
  caso("fechou fevereiro: rende sobre o saldo", () => igual(F.rendimentoMeta(casa().id), Math.round(900 * 0.0065 * 100) / 100));
  caso("se ligar desde o começo, rende desde lá", () => { F.alterarMeta(casa().id, { taxaDesde: "2026-12" }); const esp = Math.round(((700 * 1.0065 + 200) * 1.0065 * 1.0065 - 900) * 100) / 100; igual(F.rendimentoMeta(casa().id), esp); });
  console.log(`${ok} ok, ${falhas} falha(s)`);
  if (falhas) process.exitCode = 1;
})();
