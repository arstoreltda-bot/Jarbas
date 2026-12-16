/* Testes do espelho no Calendário do iPhone (texto que vai para o Atalho "Jarbas Calendário").
   Rodar: node tests/calendario.test.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const raiz = path.join(__dirname, "..");
const mem = {};
const ctx = { window: {}, console, Intl, Date, navigator: {}, document: { createElement: () => ({ style: {}, append() {}, setAttribute() {} }) }, localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } } };
vm.createContext(ctx);
for (const f of ["js/util.js", "js/agenda.js"]) vm.runInContext(fs.readFileSync(path.join(raiz, f), "utf8"), ctx, { filename: f });
const J = ctx.window.J, A = J.agenda;
J.agora = () => ({ data: "2026-12-16", hora: "17:02" });
let ok = 0, falhas = 0;
function igual(nome, veio, esperado) { try { assert.deepStrictEqual(veio, esperado); ok++; } catch (e) { falhas++; console.log("FALHOU:", nome, "\n  veio:", JSON.stringify(veio), "\n  esperado:", JSON.stringify(esperado)); } }

igual("vazio", A.textoCalendario("2026-12-16", 60), "");
const c0 = A.carimbo();
A.salvar({ titulo: "Aulinha de música", data: "2026-12-22", inicio: "19:30", fim: "22:00" });
A.salvar({ titulo: "Casamento | Victor", data: "2026-12-19", diaInteiro: true, local: "Igreja\nCentral" });
A.salvar({ titulo: "passado", data: "2026-12-10", inicio: "10:00" });
A.salvar({ titulo: "Fisioterapia", data: "2026-12-17", inicio: "16:30", repetir: "semanal", ate: "2026-12-31" });
A.salvar({ titulo: "Longe", data: "2027-06-01", inicio: "09:00" });
igual("carimbo muda", A.carimbo() !== c0, true);
igual("linhas", A.textoCalendario("2026-12-16", 60).split("\n"), [
  "17/12/2026 16:30|17/12/2026 17:30|Fisioterapia",
  "19/12/2026 00:00|19/12/2026 23:59|Casamento Victor · Igreja Central",
  "22/12/2026 19:30|22/12/2026 22:00|Aulinha de música",
  "24/12/2026 16:30|24/12/2026 17:30|Fisioterapia",
  "31/12/2026 16:30|31/12/2026 17:30|Fisioterapia",
]);
const c1 = A.carimbo(); igual("carimbo estável", A.carimbo(), c1);
const f = A.lista().find((c) => c.titulo === "Fisioterapia"); A.pular(f.id, "2026-12-24");
igual("pular dia some", A.textoCalendario("2026-12-16", 60).includes("24/12/2026"), false);
igual("carimbo muda ao pular", A.carimbo() !== c1, true);
console.log(`${ok} ok, ${falhas} falha(s)`); process.exit(falhas ? 1 : 0);
