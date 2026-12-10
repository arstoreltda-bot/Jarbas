/* Testes do limite do ntfy grátis (avisos que chegariam sem tocar). Rodar: node tests/ntfy-limite.test.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const raiz = path.join(__dirname, "..");
const mem = {};
const ctx = { window: { addEventListener() {} }, console, Intl, Date, Math, navigator: {}, setInterval() {}, setTimeout, crypto: require("crypto").webcrypto,
  localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } }, location: { href: "https://x/" } };
ctx.window.crypto = ctx.crypto; ctx.window.location = ctx.location;
vm.createContext(ctx);
for (const f of ["js/util.js", "js/avisos.js"]) vm.runInContext(fs.readFileSync(path.join(raiz, f), "utf8"), ctx, { filename: f });
const S = ctx.window.J.avisos;
let ok = 0, falhas = 0;
function caso(nome, fn) { try { fn(); ok++; } catch (e) { falhas++; console.log("FALHOU:", nome, "\n ", e.message); } }
const MIN = 60000, T0 = Date.UTC(2026, 11, 10, 10, 0);
const it = (seq, min, nivel = 0) => ({ seq, quando: T0 + min * MIN, nivel });
/* mesmo cálculo do servidor (padrão do ntfy: canal 10 + 1 a cada 6 min; aparelho 5 + 1 por minuto) */
function servidorEntrega(lista) {
  const b = { c: { t: 10, u: null, B: 10, R: 6 * MIN }, v: { t: 5, u: null, B: 5, R: MIN } };
  return lista.slice().sort((x, y) => x.quando - y.quando).every((m) => ["c", "v"].every((k) => { const x = b[k]; if (x.u != null) x.t = Math.min(x.B, x.t + (m.quando - x.u) / x.R); x.u = m.quando; if (x.t < 1) return false; x.t -= 1; return true; }));
}
function aceitos(lista) { const p = S.plano(lista); return lista.filter((x) => p.aceitos.has(x.seq)); }

caso("poucos avisos passam todos", () => {
  const l = [it("a", 0), it("a r1", 1, 2), it("a r2", 2, 3), it("b", 120), it("b r1", 121, 2)];
  assert.strictEqual(aceitos(l).length, 5);
});
caso("manhã cheia: principais ficam, repetições são cortadas e tudo toca", () => {
  const l = [];
  ["tarefa1", "tarefa2", "tarefa3", "remedio", "fisio"].forEach((n, i) => { l.push(it(n, i)); l.push(it(n + "r1", i + 1, 2)); l.push(it(n + "r2", i + 2, 3)); });
  const a = aceitos(l);
  ["tarefa1", "tarefa2", "tarefa3", "remedio", "fisio"].forEach((n) => assert.ok(a.some((x) => x.seq === n), n + " cortado"));
  assert.ok(a.length < l.length, "deveria cortar repetições");
  assert.ok(servidorEntrega(a), "o servidor bloquearia algum");
});
caso("lembrete a cada 15 min o dia todo cabe no limite", () => {
  const l = []; for (let i = 0; i < 48; i++) l.push(it("p" + i, i * 15, 1));
  const a = aceitos(l); assert.ok(servidorEntrega(a)); assert.ok(a.length >= 40, "cortou demais: " + a.length);
});
caso("aviso principal ganha de lembrete periódico", () => {
  const l = []; for (let i = 0; i < 12; i++) l.push(it("p" + i, i, 1)); l.push(it("consulta", 6));
  const a = aceitos(l); assert.ok(a.some((x) => x.seq === "consulta")); assert.ok(servidorEntrega(a));
});
caso("o que o Jarbas aceita o servidor entrega (carga aleatória)", () => {
  for (let r = 0; r < 30; r++) {
    const l = []; for (let i = 0; i < 60; i++) l.push(it("x" + r + "-" + i, Math.floor(Math.random() * 600), Math.floor(Math.random() * 4)));
    assert.ok(servidorEntrega(aceitos(l)), "rodada " + r);
  }
});
console.log(`${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
