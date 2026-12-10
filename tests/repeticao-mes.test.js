/* Testes da repetição mensal pelo dia da semana ("toda segunda quinta-feira do mês" = 2ª quinta de cada mês).
   Rodar: node tests/repeticao-mes.test.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const raiz = path.join(__dirname, "..");
const mem = {};
const ctx = { window: {}, console, Intl, Date, navigator: {}, document: { createElement: () => ({ style: {}, append() {}, setAttribute() {} }) }, localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } } };
vm.createContext(ctx);
for (const f of ["js/util.js", "js/cerebro.js", "js/agenda.js", "js/tarefas.js"]) vm.runInContext(fs.readFileSync(path.join(raiz, f), "utf8"), ctx, { filename: f });
const J = ctx.window.J, C = J.cerebro, A = J.agenda, T = J.tarefas;
J.agora = () => ({ data: "2026-12-10", hora: "10:27" }); // quinta-feira, 2ª quinta de dezembro
let ok = 0, falhas = 0;
const js = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x));
function igual(nome, veio, esperado) {
  try { assert.deepStrictEqual(js(veio), esperado); ok++; }
  catch (e) { falhas++; console.log("FALHOU:", nome, "\n  veio:", JSON.stringify(js(veio)), "\n  esperado:", JSON.stringify(esperado)); }
}
const QUI2 = { repetir: "mensal_sem", dias: [], diaSemana: 4, ordem: 2 };

/* ---------- entender a frase ---------- */
const rep = (t, e) => igual("repetição: " + t, C.repeticao(t), e);
rep("Jarbas, marca toda segunda, quinta-feira do mês às 19h", QUI2); // como veio da voz, com vírgula
rep("toda segunda quinta-feira do mês", QUI2);
rep("toda segunda quinta feira do mês reunião às 20h", QUI2);
rep("na segunda quinta do mês", QUI2);
rep("toda 2ª quinta do mês", QUI2);
rep("toda 2a quinta-feira de cada mês", QUI2);
rep("todo mês na segunda quinta-feira", QUI2);
rep("toda primeira segunda-feira do mês", { repetir: "mensal_sem", dias: [], diaSemana: 1, ordem: 1 });
rep("todo terceiro sábado do mês", { repetir: "mensal_sem", dias: [], diaSemana: 6, ordem: 3 });
rep("toda quarta sexta do mês", { repetir: "mensal_sem", dias: [], diaSemana: 5, ordem: 4 });
rep("toda última sexta do mês", { repetir: "mensal_ult", dias: [], diaSemana: 5, ordem: -1 });
rep("todo último domingo do mês", { repetir: "mensal_ult", dias: [], diaSemana: 0, ordem: -1 });
/* o que já funcionava continua igual */
rep("toda segunda e quinta", { repetir: "semanal", dias: [1, 4] });
rep("toda segunda-feira", { repetir: "semanal", dias: [1] });
rep("toda quinta-feira do mês", { repetir: "semanal", dias: [4] });
rep("todo dia 10", { repetir: "mensal", dias: [] });
rep("todo mês", { repetir: "mensal", dias: [] });
rep("de segunda a sexta", { repetir: "semanal", dias: [1, 2, 3, 4, 5] });

/* ---------- datas ---------- */
igual("2ª quinta de jan/2027", J.nesimoNoMes("2027-01", 4, 2), "2027-01-14");
igual("última sexta de jan/2027", J.nesimoNoMes("2027-01", 5, -1), "2027-01-29");
igual("5ª segunda de fev/2027 não existe", J.nesimoNoMes("2027-02", 1, 5), null);
igual("primeira hoje (ainda não passou 19h)", C.primeiraNoMes(QUI2, "19:00"), "2026-12-10");
igual("primeira: 8h já passou hoje", C.primeiraNoMes(QUI2, "08:00"), "2027-01-14");
igual("rótulo", J.rotuloNoMes("mensal_sem", "2026-12-10"), "toda segunda quinta-feira do mês");
igual("rótulo sábado", J.rotuloNoMes("mensal_sem", "2026-12-19"), "todo terceiro sábado do mês");
igual("rótulo última", J.rotuloNoMes("mensal_ult", "2026-12-25"), "toda última sexta-feira do mês");

/* ---------- compromisso: corrige o que a IA montou errado ---------- */
const comp = (t, c) => C.ajustarCompromisso(t, Object.assign({ titulo: "Reunião", inicio: "19:00" }, c));
igual("IA pôs toda segunda", (({ repetir, data }) => ({ repetir, data }))(comp("toda segunda, quinta-feira do mês às 19h", { data: "2026-12-14", repetir: "semanal" })), { repetir: "mensal_sem", data: "2026-12-10" });
igual("IA pôs todo dia 10", (({ repetir, data }) => ({ repetir, data }))(comp("toda segunda quinta-feira do mês às 19h", { data: "2026-12-10", repetir: "mensal" })), { repetir: "mensal_sem", data: "2026-12-10" });
igual("sem mexer quando não é ordinal", (({ repetir, data }) => ({ repetir, data }))(comp("toda segunda e quinta às 19h", { data: "2026-12-10", repetir: "semanal" })), { repetir: "semanal", data: "2026-12-10" });

/* série na agenda: só as 2ªs quintas, por 2 anos sem pular mês */
mem["jarbas.col.compromissos"] = "[]";
J.store.salvarLista("compromissos", []);
A.salvar(Object.assign(comp("toda segunda quinta-feira do mês às 19h", { data: "2026-12-14", repetir: "semanal" }), { lembrete: [60] }));
const datas = A.expandir("2026-12-01", "2027-06-30").map((o) => o.data);
igual("agenda: próximas 2ªs quintas", datas, ["2026-12-10", "2027-01-14", "2027-02-11", "2027-03-11", "2027-04-08", "2027-05-13", "2027-06-10"]);
igual("agenda: 2 anos depois", A.expandir("2028-12-01", "2028-12-31").map((o) => o.data), ["2028-12-14"]);
igual("agenda: rótulo", A.rotuloRepetir(A.lista()[0]), "toda segunda quinta-feira do mês");
J.store.salvarLista("compromissos", []);
A.salvar({ titulo: "Missa", data: "2026-12-25", inicio: "18:00", repetir: "mensal_ult", lembrete: -1 });
igual("agenda: última sexta", A.expandir("2026-12-01", "2027-04-30").map((o) => o.data), ["2026-12-25", "2027-01-29", "2027-02-26", "2027-03-26", "2027-04-30"]);
J.store.salvarLista("compromissos", []);
A.salvar({ titulo: "Conta", data: "2026-12-10", inicio: "09:00", repetir: "mensal", lembrete: -1 });
igual("agenda: todo dia 10 continua igual (e não pula mês depois de 2 anos)", A.expandir("2028-11-01", "2029-01-31").map((o) => o.data), ["2028-11-10", "2028-12-10", "2029-01-10"]);

/* ---------- tarefa ---------- */
const tf = C.ajustarTarefa("me lembra de pagar o condomínio toda segunda quinta-feira do mês às 19h", { titulo: "Pagar o condomínio", prazo: "2026-12-14", horas: ["19:00"], repetir: "semanal", dias: [1] }, false);
igual("tarefa: ajustada", { repetir: tf.repetir, dias: tf.dias, prazo: tf.prazo }, { repetir: "mensal_sem", dias: [], prazo: "2026-12-10" });
const n = T.normalizar(tf);
const dias = T.vezes(n, "2026-12-01", "2027-03-31").map((x) => x.data);
igual("tarefa: vezes", dias, ["2026-12-10", "2027-01-14", "2027-02-11", "2027-03-11"]);
igual("tarefa: rótulo", T.rotuloRepetir(n), "toda segunda quinta-feira do mês");

console.log(`${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
