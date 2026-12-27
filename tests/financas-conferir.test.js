/* Conferir o mês: por que o saldo está negativo e o que está contado duas vezes (v1.21.0).
   Rodar: node tests/financas-conferir.test.js — valores inventados, nenhum dado real. */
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
function inicio() {
  J.store.set("fin.meses", { "2026-12": { rendas: [{ id: "r1", nome: "Salário", valor: 1000 }],
    fixas: [{ id: "c", nome: "Gasolina Carro", valor: 200, pago: false }, { id: "o", nome: "Ônibus", valor: 80, pago: false }],
    cartao: { valor: 0, pago: false }, poupanca: { valor: 100, pago: false } } });
  J.store.set("fin.config", Object.assign(F.cfg(), { alertas: false, rendas: [{ nome: "Salário", valor: 1000 }], fixas: [{ nome: "Gasolina Carro", valor: 200 }, { nome: "Ônibus", valor: 80 }], poupanca: 100 }));
  J.store.salvarLista("lancamentos", []); J.store.set("fin.ultima", null); J.store.set("fin.conferidos", []);
}
const saldo = () => F.resumo("2026-12").saldo;
(async () => {
  inicio();
  await caso("mês limpo: livre 620, nada suspeito", () => { const k = F.conferir("2026-12"); igual([k.rs.livre, k.suspeitos.length], [620, 0]); });
  await caso("gasolina nos Gastos e 'já usado' igual na conta: aponta contado duas vezes", () => {
    F.lancar({ tipo: "despesa", valor: 100, descricao: "Gasolina do carro" }); F.definirUsado("2026-12", "c", 100, 200);
    const k = F.conferir("2026-12"); igual([k.suspeitos.length, k.suspeitos[0].tipo, k.suspeitos[0].jaAbatido, k.duplo], [1, "conta", true, 100]);
    assert.match(k.suspeitos[0].texto, /contado duas vezes/);
  });
  await caso("não apaga nada sozinho", () => igual(lancs().length, 1));
  await caso("com o toque dele: tira dos Gastos e o saldo volta", () => { const antes = saldo(); F.resolverSuspeita(F.conferir("2026-12").suspeitos[0]); igual([lancs().length, saldo() - antes], [0, 100]); });
  await caso("'guardei 100 na poupança' com a poupança já no plano: aponta", () => {
    F.guardar("poupanca", 100); const k = F.conferir("2026-12"); igual([k.suspeitos.length, k.suspeitos[0].tipo], [1, "poupanca"]);
    const antes = saldo(); F.resolverSuspeita(k.suspeitos[0]); igual([saldo() - antes, F.plano("2026-12").poupanca.pago], [100, true]);
  });
  await caso("mesmo gasto duas vezes no mesmo dia: aponta; 'são dois gastos' ignora", () => {
    F.lancar({ tipo: "despesa", valor: 30, descricao: "Lanche" }); F.lancar({ tipo: "despesa", valor: 30, descricao: "lanche" });
    const k = F.conferir("2026-12"); igual(k.suspeitos.map((s) => s.tipo), ["duplicado"]); F.ignorarSuspeita(k.suspeitos[0].chave); igual(F.conferir("2026-12").suspeitos.length, 0);
  });
  inicio();
  await caso("respondeu 'gasto a mais' na dúvida: não aponta depois", async () => {
    F.definirUsado("2026-12", "c", 50, 200); avanca(); await F.executar({ acao: "gasto_lancar", gastos: [{ valor: 40, descricao: "gasolina" }] }, io);
    avanca(); await F.executar({ acao: "gasto_destino", destino: "extra" }, io);
    igual(F.conferir("2026-12").suspeitos.length, 0);
  });
  inicio();
  await caso("renda abaixo do padrão aparece na explicação", () => { F.alterarPlano("2026-12", (q) => { q.rendas[0].valor = 800; }); assert.match(F.conferir("2026-12").obs.join(" "), /Faltou lançar R\$\s200/); });
  await caso("conta acima do padrão aparece na explicação", () => { F.alterarPlano("2026-12", (q) => { q.fixas[1].valor = 120; }); assert.match(F.conferir("2026-12").obs.join(" "), /Ônibus está com R\$\s120,00/); });
  await caso("por voz: 'por que meu saldo está negativo?'", async () => {
    for (const t of ["por que meu saldo está negativo?", "porque meu saldo tá negativo", "onde está contando errado", "o que eu tô gastando a mais"]) igual([t, (R(t) || {}).filtro && R(t).filtro.foco], [t, "conferir"]);
    await diz("por que meu saldo está negativo?"); assert.match(falado.pop(), /Renda R\$.*livre de R\$/);
  });
  /* ---------- previsão não é dívida (v1.21.1) ---------- */
  inicio();
  await caso("livre todo gasto: 'acabou, não está negativo', sem vermelho", async () => {
    F.lancar({ tipo: "despesa", valor: 620, descricao: "Mercado", data: "2026-12-06" });
    const rs = F.resumo("2026-12"), fp = F.frasePrevisao(rs);
    igual([rs.saldo, fp.tom], [0, "alerta"]); assert.match(fp.texto, /não está negativo/); assert.doesNotMatch(fp.texto, /vermelho/);
    assert.match(F.responder({ foco: "previsao" }), /não está negativo/);
    assert.match(F.responder({ foco: "hoje" }), /acabou.*sem ficar negativo/);
  });
  await caso("'por que passou 66 reais a mais em vermelho?' explica que é previsão", async () => {
    const t = "por que passou 66 reais a mais em vermelho?"; igual(R(t).filtro.foco, "conferir");
    const f = await diz(t); assert.match(f, /não está negativo/);
  });
  inicio();
  await caso("um gasto grande avulso não vira média diária", () => {
    F.lancar({ tipo: "despesa", valor: 600, descricao: "Mercado", data: "2026-12-06" });
    const rs = F.resumo("2026-12"), fp = F.frasePrevisao(rs); igual([rs.mediaDia, fp.tom], [0, "pos"]);
  });
  inicio();
  await caso("gastos do dia a dia acima do ritmo: alerta amarelo com a média, sem dizer que já está negativo", () => {
    for (const d of ["2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"]) F.lancar({ tipo: "despesa", valor: 40, descricao: "Lanche", data: d });
    const rs = F.resumo("2026-12"), fp = F.frasePrevisao(rs);
    igual([rs.mediaDia, rs.saldo, fp.tom], [40, 460, "alerta"]);
    assert.match(fp.texto, /^Restam R\$\s460,00, o senhor não está negativo. Atenção: se o senhor seguir com a média de R\$\s40,00 por dia, o mês fecha R\$\s620,00 no vermelho/);
  });
  inicio();
  await caso("passou do livre de verdade: diz quanto passou", () => {
    F.lancar({ tipo: "despesa", valor: 650, descricao: "Mercado", data: "2026-12-06" });
    const fp = F.frasePrevisao(F.resumo("2026-12")); igual(fp.tom, "neg"); assert.match(fp.texto, /passaram R\$\s30,00 do livre/);
  });
  console.log(`${ok} ok, ${falhas} falha(s)`);
  if (falhas) process.exitCode = 1;
})();
