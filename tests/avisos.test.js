/* Testes dos avisos pedidos no agendamento. Rodar: node tests/avisos.test.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const raiz = path.join(__dirname, "..");
const ctx = { window: {}, console, Intl, Date, navigator: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
vm.createContext(ctx);
for (const f of ["js/util.js", "js/cerebro.js"]) vm.runInContext(fs.readFileSync(path.join(raiz, f), "utf8"), ctx, { filename: f });
const J = ctx.window.J, C = J.cerebro;
J.agora = () => ({ data: "2026-12-03", hora: "09:50" });
J.agenda = { paraIA: () => [] };

/* minutos antes -> "AAAA-MM-DD HH:MM" de cada aviso */
function quando(c, mins) {
  if (mins == null || mins === -1) return mins;
  const ini = J.instante(c.data, c.inicio || "08:00");
  return mins.map((m) => new Date(ini - m * 60000 - 3 * 3600000).toISOString().slice(0, 16).replace("T", " "));
}
const fisio = { titulo: "Fisioterapia", data: "2026-12-09", inicio: "17:00" };
let ok = 0, falhas = 0;
function caso(nome, texto, c, esperado, soAvisos) {
  const r = JSON.parse(JSON.stringify(quando(c, C.avisosPedidos(texto, c, soAvisos)) ?? null));
  try { assert.deepStrictEqual(r, esperado); ok++; }
  catch (e) { falhas++; console.log("FALHOU:", nome, "\n  texto:", texto, "\n  veio:", JSON.stringify(r), "\n  esperado:", JSON.stringify(esperado)); }
}
const tres = ["2026-12-08 07:00", "2026-12-09 07:00", "2026-12-09 14:00"];

/* a frase do Alison e variações: sempre exatamente os 3 avisos */
caso("frase exata", "fisioterapia 09/12 às 17h, avisos no dia anterior às 7h, no mesmo dia às 7h e às 14h", fisio, tres);
caso("frase falada", "Será fisioterapia, vai ser às 9/12 às 17. Faz um agendamento, um lembrete para mim, né? No dia anterior às 7 da manhã, depois no mesmo dia às 7 da manhã e às 14 da tarde.", fisio, tres);
caso("2 da tarde", "agenda fisioterapia dia 9 às 17h, me avisa no dia anterior às 7 da manhã e no mesmo dia às 7 da manhã e às 2 da tarde", fisio, tres);
caso("véspera", "marca fisioterapia 9/12 17h com lembrete na véspera às 7h, e no dia às 7h e às 14h", fisio, tres);
caso("um dia antes", "fisioterapia 09/12 às 17 horas, lembrete um dia antes às 7h, no dia às 7h e 14h", fisio, tres);
caso("horário antes do dia", "fisioterapia 09/12 às 17h, avisos às 7h no dia anterior e às 7h e às 14h no mesmo dia", fisio, tres);
caso("lembrete antes do compromisso", "me lembra da fisioterapia dia 9 às 17h no dia anterior às 7h, no mesmo dia às 7h e às 14h", fisio, tres);
caso("só o dia do compromisso", "fisioterapia 09/12 às 17h, me avisa às 7h e às 14h", fisio, ["2026-12-09 07:00", "2026-12-09 14:00"]);
caso("dia 8 explícito", "fisioterapia dia 9 às 17h, avisos dia 8 às 7h e dia 9 às 7h e às 14h", fisio, tres);
caso("datas com barra", "fisioterapia 09/12 às 17h, lembretes 08/12 às 7h, 09/12 às 7h e 14h", fisio, tres);
caso("7h30", "fisioterapia 09/12 às 17h, aviso no mesmo dia às 7:30 e às 14h30", fisio, ["2026-12-09 07:30", "2026-12-09 14:30"]);
caso("meio-dia", "fisioterapia 09/12 às 17h, me avisa no dia ao meio-dia", fisio, ["2026-12-09 12:00"]);

/* resposta à pergunta "quanto tempo antes?" */
caso("resposta", "no dia anterior às 7 da manhã, no mesmo dia às 7 da manhã e às 14 da tarde", fisio, tres, true);
caso("resposta curta", "às 7h e às 14h", fisio, ["2026-12-09 07:00", "2026-12-09 14:00"], true);

/* tempo antes continua igual */
caso("1 hora antes", "fisioterapia 09/12 às 17h com lembrete 1 hora antes", fisio, ["2026-12-09 16:00"]);
caso("1h antes", "fisioterapia 09/12 às 17h, aviso 1 dia antes e 1h antes", fisio, ["2026-12-08 17:00", "2026-12-09 16:00"]);
caso("2 dias antes às 9h45", "reunião 29/11 às 10h, aviso 2 dias antes às 9h45", { data: "2026-11-29", inicio: "10:00" }, ["2026-11-27 09:45"]);
caso("misto", "fisioterapia 09/12 às 17h, avisos no dia anterior às 20h e 30 minutos antes", fisio, ["2026-12-08 20:00", "2026-12-09 16:30"]);
caso("na hora", "fisioterapia 09/12 às 17h, me avisa na hora", fisio, ["2026-12-09 17:00"]);
caso("resposta 15 min", "15 minutos antes", fisio, ["2026-12-09 16:45"], true);

/* sem aviso / não falou / deixa para a IA */
caso("sem aviso", "fisioterapia 09/12 às 17h sem lembrete", fisio, -1);
caso("não falou", "fisioterapia 09/12 às 17h", fisio, null);
caso("não falou com fim", "fisioterapia 09/12 das 17h às 18h", fisio, null);
caso("a cada", "fisioterapia 09/12 às 17h, me avisa a cada 1 hora", fisio, null);
caso("daqui", "fisioterapia 09/12 às 17h, me avisa daqui a 30 minutos", fisio, null);

/* corrigiu o horário antes de confirmar: os avisos continuam nos horários ditos */
{
  const d = C.avisosDetalhe("fisioterapia 09/12 às 17h, avisos no dia anterior às 7h, no mesmo dia às 7h e às 14h", fisio);
  const novo = { data: "2026-12-09", inicio: "18:00" };
  const r = JSON.parse(JSON.stringify(quando(novo, C.recalcularAvisos(d.itens, novo))));
  try { assert.deepStrictEqual(r, tres); ok++; } catch (e) { falhas++; console.log("FALHOU: corrigir horário", JSON.stringify(r)); }
}

/* modo sem internet: o horário dos avisos não vira o fim do compromisso */
const ag = J.agora; J.agora = () => ({ data: "2026-12-03", hora: "09:50" });
J.gemini = { temChave: () => false };
const loc = C.local("fisioterapia 09/12 às 17h, avisos no dia anterior às 7h, no mesmo dia às 7h e às 14h", null);
try {
  assert.strictEqual(loc.acao, "agendar"); assert.strictEqual(loc.compromisso.data, "2026-12-09");
  assert.strictEqual(loc.compromisso.inicio, "17:00"); assert.strictEqual(loc.compromisso.fim, "");
  assert.strictEqual(loc.compromisso.titulo, "fisioterapia");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(quando(loc.compromisso, loc.compromisso.lembrete))), tres); ok++;
} catch (e) { falhas++; console.log("FALHOU: sem internet", JSON.stringify(loc)); }
J.agora = ag;

console.log(`${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
