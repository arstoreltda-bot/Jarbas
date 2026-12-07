/* Testes da escolha de modelos e das reservas do Gemini. Rodar: node tests/gemini.test.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const raiz = path.join(__dirname, "..");
const mem = {};
const ctx = { fetch: (...a) => ctx._fetch(...a), window: {}, console, Intl, Date, setTimeout, clearTimeout, AbortController, navigator: { onLine: true },
  localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } } };
vm.createContext(ctx);
for (const f of ["js/util.js", "js/gemini.js"]) vm.runInContext(fs.readFileSync(path.join(raiz, f), "utf8"), ctx, { filename: f });
const J = ctx.window.J, G = J.gemini;
J.sleep = () => Promise.resolve();
let ok = 0;
const igual = (a, b, nome) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, nome); ok++; };

/* migração: sai do 2.5-flash aposentado */
igual(G.modelo(), "gemini-flash-latest", "modelo padrão após migração");

const lista = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-3.6-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite", "gemini-flash-latest", "gemini-flash-lite-latest", "gemini-3.8-flash-tts", "gemini-2.5-flash-preview-tts", "gemini-3.8-pro", "gemini-3.8-flash-image"];
const fila = G.escolherModelos(lista);
igual(fila, ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-flash-latest", "gemini-flash-lite-latest", "gemini-3.6-flash", "gemini-3.1-flash-lite"], "fila com modelos novos");
igual(G.escolherModelos(["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-flash-latest"]), ["gemini-flash-latest", "gemini-2.5-flash-lite", "gemini-2.5-flash"], "2.5-flash por último");

/* G.json: 404 (aposentado) e 503 (ocupado) passam para o próximo; 503 em todos tenta de novo */
G.chave = () => "x";
function simular(respostas, demora = {}) {
  const chamadas = [];
  ctx._fetch = async (url) => {
    const m = url.match(/models\/([^:]+):/)[1]; chamadas.push(m);
    const st = (respostas[m] || []).shift() || 200;
    if (demora[m]) await new Promise((r) => setTimeout(r, demora[m]));
    if (st === 200) return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"acao":"conversa","resposta":"ok ' + m + '"}' }] } }] }) };
    return { ok: false, status: st, json: async () => ({ error: { message: st === 503 ? "This model is currently experiencing high demand" : "not found" } }) };
  };
  return chamadas;
}
(async () => {
  J.store.set("gemini.modelo", "gemini-2.5-flash");
  J.store.set("gemini.reservas", ["gemini-flash-lite-latest", "gemini-flash-latest"]);
  let ch = simular({ "gemini-2.5-flash": [404], "gemini-flash-lite-latest": [503] });
  let r = await G.json("s", [{ text: "oi" }]);
  igual(r.resposta, "ok gemini-flash-latest", "pula aposentado e ocupado");

  /* todos ocupados na 1ª volta, o Google se recupera na 2ª */
  J.store.set("gemini.modelo", "a-flash"); J.store.set("gemini.reservas", ["b-flash"]);
  ch = simular({ "a-flash": [503, 200], "b-flash": [503] });
  r = await G.json("s", [{ text: "oi" }]);
  igual(r.resposta, "ok a-flash", "tenta de novo quando todos estão ocupados");

  /* ocupado sempre: erro "ocupado" com mensagem própria */
  J.store.set("gemini.modelo", "c-flash"); J.store.set("gemini.reservas", ["d-flash"]);
  simular({ "c-flash": [503, 503, 503], "d-flash": [503, 503, 503] });
  try { await G.json("s", [{ text: "oi" }]); assert.fail("devia falhar"); }
  catch (e) { igual(e.tipo, "ocupado", "tipo ocupado"); assert.ok(/sobrecarregados/.test(G.explicar(e))); ok++; }
  /* corrida: o 1º demora; depois de G.PRESSA o 2º entra junto e ganha */
  G.PRESSA = 50;
  J.store.set("gemini.modelo", "lento-flash"); J.store.set("gemini.reservas", ["rapido-flash"]);
  simular({}, { "lento-flash": 1500 });
  const t0 = Date.now();
  r = await G.json("s", [{ text: "oi" }]);
  igual(r.resposta, "ok rapido-flash", "segundo modelo responde antes");
  assert.ok(Date.now() - t0 < 1000, "não esperou o lento"); ok++;
  igual(G.medida.modelo, "rapido-flash", "mede o tempo");
  console.log(`${ok} testes ok`);
})().catch((e) => { console.error("FALHOU:", e.message); process.exit(1); });
