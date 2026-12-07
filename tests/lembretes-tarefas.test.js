/* Testes dos lembretes de tarefas: repetição (seg a sex), horário e "tira o lembrete" sem apagar a tarefa.
   Rodar: node tests/lembretes-tarefas.test.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const raiz = path.join(__dirname, "..");
const ctx = { window: {}, console, Intl, Date, navigator: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
vm.createContext(ctx);
for (const f of ["js/util.js", "js/cerebro.js"]) vm.runInContext(fs.readFileSync(path.join(raiz, f), "utf8"), ctx, { filename: f });
const J = ctx.window.J, C = J.cerebro;
J.agora = () => ({ data: "2026-12-07", hora: "13:47" }); // segunda-feira
let ok = 0, falhas = 0;
const js = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x));
function igual(nome, veio, esperado) {
  try { assert.deepStrictEqual(js(veio), esperado); ok++; }
  catch (e) { falhas++; console.log("FALHOU:", nome, "\n  veio:", JSON.stringify(js(veio)), "\n  esperado:", JSON.stringify(esperado)); }
}
const SEGSEX = { repetir: "semanal", dias: [1, 2, 3, 4, 5] };

/* ---------- repetição ---------- */
const rep = (t, e) => igual("repetição: " + t, C.repeticao(t), e);
rep("Coloca lembrete todos os dias, apenas de segunda a sexta-feira às 7 da manhã", SEGSEX);
rep("Eu pedi para ele colocar lembrete todos os dias, apenas de segunda a sexta-feira às 7 da manhã", SEGSEX);
rep("me lembra das compras de segunda a sexta às 7h", SEGSEX);
rep("todo dia de segunda à sexta às 7", SEGSEX);
rep("segunda a sexta 7h", SEGSEX);
rep("só nos dias úteis às 7h", SEGSEX);
rep("todos os dias menos sábado e domingo às 7h", SEGSEX);
rep("todo dia exceto fim de semana", SEGSEX);
rep("de segunda até sexta", SEGSEX);
rep("de segunda a sábado às 6h", { repetir: "semanal", dias: [1, 2, 3, 4, 5, 6] });
rep("todo dia exceto domingo", { repetir: "semanal", dias: [1, 2, 3, 4, 5, 6] });
rep("toda terça e quinta às 8h", { repetir: "semanal", dias: [2, 4] });
rep("às segundas, quartas e sextas", { repetir: "semanal", dias: [1, 3, 5] });
rep("toda segunda", { repetir: "semanal", dias: [1] });
rep("nos fins de semana às 9h", { repetir: "semanal", dias: [0, 6] });
rep("todo dia às 7", { repetir: "diario", dias: [] });
rep("todos os dias às 7 da manhã", { repetir: "diario", dias: [] });
rep("diariamente", { repetir: "diario", dias: [] });
rep("de domingo a domingo", { repetir: "diario", dias: [] });
rep("todo dia 10", { repetir: "mensal", dias: [] });
rep("todo mês", { repetir: "mensal", dias: [] });
rep("comprar ração amanhã às 7h", null);
rep("só uma vez, amanhã", { repetir: "", dias: [] });

/* ---------- horários ---------- */
const hs = (t, e) => igual("horas: " + t, C.horasTarefa(t), e);
hs("de segunda a sexta-feira às 7 da manhã", ["07:00"]);
hs("às 7h", ["07:00"]);
hs("às 19:30", ["19:30"]);
hs("às 8h e às 20h", ["08:00", "20:00"]);
hs("às 8 e às 8 da noite", ["08:00", "20:00"]);
hs("às 2 da tarde", ["14:00"]);
hs("às 7 e meia", ["07:30"]);
hs("ao meio-dia", ["12:00"]);
hs("30 minutos antes", []);
hs("todo dia 10", []);
hs("lembrete 1 hora antes", []);

/* ---------- pediu para tirar o lembrete? ---------- */
const tira = (t, e) => igual("tirar? " + t, C.pedeTirarLembrete(t), e);
/* frases do print */
tira("Cancela esse lembrete.", true);
tira("Não quero apagar tarefa, eu quero apagar esse lembrete.", true);
tira("Jarbas, eu ainda tô vendo o lembrete no Compras Breu. Não quero lembrete mais.", true);
/* variações */
tira("arranca o lembrete", true);
tira("tira o lembrete do Breu", true);
tira("tira esse lembrete daí", true);
tira("remove o aviso das compras", true);
tira("exclui o lembrete", true);
tira("apaga só o lembrete", true);
tira("desliga o lembrete do Breu", true);
tira("desativa o alarme da ração", true);
tira("não quero mais esse lembrete", true);
tira("não preciso mais de lembrete no Breu", true);
tira("não precisa mais me lembrar do Breu", true);
tira("para de me avisar do Breu", true);
tira("não me avisa mais do Breu", true);
tira("cancela o lembrete mas deixa a tarefa", true);
tira("pode tirar o aviso, a tarefa fica", true);
tira("não quero lembrete nenhum", true);
tira("deixa sem lembrete", true);
tira("chega de lembrete", true);
/* não é tirar lembrete */
tira("apaga a tarefa Breu", false);
tira("exclui a tarefa e o lembrete", false);
tira("coloca lembrete de segunda a sexta às 7h", false);
tira("muda o lembrete para as 8h", false);
tira("tira o lembrete das 7 e coloca às 8", false);
tira("anota comprar ração amanhã às 8h sem lembrete", false);
tira("quais lembretes eu tenho hoje?", false);
tira("cancela", false);
tira("não", false);
tira("desmarca a reunião de amanhã", false);

/* ---------- qual lembrete tirar ---------- */
const base = {
  tarefas: [
    { id: "t1", titulo: "Breu", lista: "Compras", temAviso: true },
    { id: "t2", titulo: "Pagar o boleto da luz", lista: "", temAviso: true },
    { id: "t3", titulo: "Tirar o lixo", lista: "Casa", temAviso: true },
  ],
  listas: [{ id: "l1", titulo: "Compras", temAviso: false }, { id: "l2", titulo: "Casa", temAviso: false }],
  compromissos: [{ id: "c1", titulo: "Fisioterapia", temAviso: true }],
  periodicos: [{ id: "p1", titulo: "Beber água" }],
};
const qual = (nome, t, extra, e) => igual("qual: " + nome, C.tirarLembrete(t, Object.assign({}, base, extra || {})), e);
const tarefa = (id) => ({ acao: "tirar_lembrete", alvos: [{ tipo: "tarefa", id }] });
qual("print 1: esse lembrete (Jarbas falava do Breu)", "Cancela esse lembrete.", { recentes: ["Alterado, senhor: Breu, de segunda a sexta às 7h (a próxima amanhã)."] }, tarefa("t1"));
qual("print 2: na pergunta de apagar a tarefa", "Não quero apagar tarefa, eu quero apagar esse lembrete.", { foco: [{ tipo: "tarefa", id: "t1" }] }, tarefa("t1"));
qual("print 3: Compras Breu", "Jarbas, eu ainda tô vendo o lembrete no Compras Breu. Não quero lembrete mais.", {}, tarefa("t1"));
qual("nome", "tira o lembrete do Breu", {}, tarefa("t1"));
qual("nome com outra tarefa em foco", "tira o lembrete do Breu", { foco: [{ tipo: "tarefa", id: "t2" }] }, tarefa("t1"));
qual("parte do nome", "tira o aviso do boleto da luz", {}, tarefa("t2"));
qual("não confunde 'tirar' com 'Tirar o lixo'", "pode tirar o lembrete do Breu", {}, tarefa("t1"));
qual("Tirar o lixo pelo nome", "tira o lembrete de tirar o lixo", {}, tarefa("t3"));
qual("esse lembrete, foco", "arranca esse lembrete", { foco: [{ tipo: "tarefa", id: "t2" }] }, tarefa("t2"));
qual("compromisso", "tira o lembrete da fisioterapia", {}, { acao: "tirar_lembrete", alvos: [{ tipo: "compromisso", id: "c1" }] });
qual("lembrete repetido", "para de me lembrar de beber água", {}, { acao: "tirar_lembrete", alvos: [{ tipo: "periodico", id: "p1" }] });
qual("sem saber qual: pergunta", "cancela o lembrete", {}, { acao: "tirar_lembrete", alvos: [], candidatos: [
  { tipo: "tarefa", id: "t1", titulo: "Breu" }, { tipo: "tarefa", id: "t2", titulo: "Pagar o boleto da luz" }, { tipo: "tarefa", id: "t3", titulo: "Tirar o lixo" },
  { tipo: "compromisso", id: "c1", titulo: "Fisioterapia" }, { tipo: "periodico", id: "p1", titulo: "Beber água" }] });
qual("só um lembrete ativo", "cancela esse lembrete", { tarefas: [{ id: "t1", titulo: "Breu", lista: "Compras", temAviso: true }], compromissos: [], periodicos: [] }, tarefa("t1"));
qual("resposta à pergunta 'de qual?'", "do Breu", { forcar: true, candidatos: [{ tipo: "tarefa", id: "t1" }, { tipo: "tarefa", id: "t2" }] }, tarefa("t1"));
qual("pedido de apagar a tarefa não entra", "apaga a tarefa Breu", {}, null);
qual("pedido de criar não entra", "coloca lembrete no Breu de segunda a sexta às 7h", {}, null);

/* ---------- a tarefa que a IA montou é corrigida pelo que ele disse ---------- */
const aj = (nome, t, tarefa0, edicao, e) => igual("ajuste: " + nome, C.ajustarTarefa(t, Object.assign({}, tarefa0), edicao), e);
const FRASE = "Coloca lembrete todos os dias, apenas de segunda a sexta-feira às 7 da manhã";
aj("IA pôs todo dia", FRASE, { titulo: "Breu", horas: ["07:00"], repetir: "diario", dias: [], lembrete: null }, false,
  { titulo: "Breu", horas: ["07:00"], repetir: "semanal", dias: [1, 2, 3, 4, 5], lembrete: [0] });
aj("IA esqueceu a hora e os dias", FRASE, { titulo: "Breu", repetir: "", lembrete: null }, false,
  { titulo: "Breu", repetir: "semanal", dias: [1, 2, 3, 4, 5], horas: ["07:00"], lembrete: [0] });
aj("IA pôs sem aviso", FRASE, { titulo: "Breu", horas: ["07:00"], repetir: "semanal", dias: [1, 2, 3, 4, 5], lembrete: -1 }, false,
  { titulo: "Breu", horas: ["07:00"], repetir: "semanal", dias: [1, 2, 3, 4, 5], lembrete: [0] });
aj("edição na tarefa existente", "coloca lembrete no Breu todos os dias, só de segunda a sexta às 7 da manhã", { horas: ["07:00"] }, true,
  { horas: ["07:00"], repetir: "semanal", dias: [1, 2, 3, 4, 5], lembrete: [0], prazo: "2026-12-07" });
aj("IA errou a hora", "lembrete de segunda a sexta às 7 da manhã", { titulo: "Breu", horas: ["19:00"], repetir: "semanal", dias: [1, 2, 3, 4, 5] }, false,
  { titulo: "Breu", horas: ["07:00"], repetir: "semanal", dias: [1, 2, 3, 4, 5], lembrete: [0] });
aj("tempo antes é da IA", "comprar breu de segunda a sexta às 7h com lembrete 30 minutos antes", { titulo: "Comprar breu", horas: ["07:00"], repetir: "semanal", dias: [1, 2, 3, 4, 5], lembrete: [30] }, false,
  { titulo: "Comprar breu", horas: ["07:00"], repetir: "semanal", dias: [1, 2, 3, 4, 5], lembrete: [30] });
aj("sem falar de lembrete: continua perguntando", "comprar breu de segunda a sexta às 7h", { titulo: "Comprar breu", horas: ["07:00"], lembrete: null }, false,
  { titulo: "Comprar breu", horas: ["07:00"], lembrete: null, repetir: "semanal", dias: [1, 2, 3, 4, 5] });
aj("não quero lembrete mais (edição)", "Jarbas, eu ainda tô vendo o lembrete no Compras Breu. Não quero lembrete mais.", { titulo: "Breu" }, true, { titulo: "Breu", lembrete: -1 });
aj("criar sem lembrete", "anota comprar ração amanhã às 8h sem lembrete", { titulo: "Comprar ração", prazo: "2026-12-08", horas: ["08:00"], lembrete: null }, false,
  { titulo: "Comprar ração", prazo: "2026-12-08", horas: ["08:00"], lembrete: -1 });
aj("uma vez só: não mexe", "comprar ração amanhã às 8h", { titulo: "Comprar ração", prazo: "2026-12-08", horas: ["08:00"], repetir: "", lembrete: null }, false,
  { titulo: "Comprar ração", prazo: "2026-12-08", horas: ["08:00"], repetir: "", lembrete: null });

console.log(`${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
