/* Testes da fala (voz do iPhone travada). Rodar: node tests/voz.test.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const raiz = path.join(__dirname, "..");

/* speechSynthesis falso: "travado" = aceita a fala mas não fala nada até um cancel() */
function montar({ travado = 0, semEventos = false } = {}) {
  const ouvintes = { doc: {}, win: {} };
  const sint = {
    falas: [], cancelados: 0, travado, speaking: false, pending: false, paused: false,
    speak(u) {
      this.falas.push(u.text); this.ultima = u;
      if (this.travado > 0) { this.travado--; this.speaking = true; return; } // diz que fala, mas fica mudo
      this.speaking = true;
      setTimeout(() => { if (!semEventos && u.onstart) u.onstart({}); }, 10);
      setTimeout(() => { this.speaking = false; if (u.onend) u.onend({}); }, 500);
    },
    cancel() { this.cancelados++; this.speaking = false; this.falas.push("<cancel>"); },
    resume() { this.paused = false; },
    getVoices: () => [],
  };
  sint.reais = () => sint.falas.filter((f) => f !== "<cancel>").length;
  class U { constructor(t) { this.text = t; } }
  const mem = {};
  const ctx = {
    console, Date, Intl, setTimeout, clearTimeout, setInterval, clearInterval, Promise,
    navigator: {}, AudioContext: class { constructor() { this.state = "running"; } resume() { return Promise.resolve(); } }, SpeechSynthesisUtterance: U, speechSynthesis: sint,
    localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => (mem[k] = String(v)), removeItem: (k) => delete mem[k] },
    document: { hidden: false, addEventListener: (n, f) => (ouvintes.doc[n] = f) },
  };
  ctx.window = ctx; ctx.window.addEventListener = (n, f) => (ouvintes.win[n] = f);
  vm.createContext(ctx);
  for (const f of ["js/util.js", "js/voz.js"]) vm.runInContext(fs.readFileSync(path.join(raiz, f), "utf8"), ctx, { filename: f });
  ctx.window.J.gemini = { temChave: () => false };
  return { V: ctx.window.J.voz, sint, ctx, ouvintes };
}

let ok = 0, falhas = 0;
async function caso(nome, fn) {
  try { await fn(); ok++; } catch (e) { falhas++; console.log("FALHOU:", nome, "\n ", e.message); }
}

(async () => {
  await caso("fala normal: uma vez só", async () => {
    const { V, sint } = montar();
    await V.falar("Bom dia, senhor. Sua agenda está livre.");
    assert.deepStrictEqual(sint.falas.filter((f) => f !== "<cancel>"), ["Bom dia, senhor. Sua agenda está livre."]);
  });

  await caso("voz travada (primeira do dia): destrava e fala de novo", async () => {
    const { V, sint } = montar({ travado: 1 });
    await V.falar("Bom dia, senhor. Sua agenda está livre.");
    assert.strictEqual(sint.falas.filter((f) => f !== "<cancel>").length, 2, "devia tentar falar de novo");
    assert.ok(sint.cancelados >= 2, "devia limpar a fila presa");
  });

  await caso("toque depois de voltar ao app destrava a voz de novo", async () => {
    const { V, sint, ctx, ouvintes } = montar();
    V.destravar(); const c1 = sint.cancelados, f1 = sint.reais();
    V.destravar(); assert.strictEqual(sint.reais(), f1, "sem sair do app não repete");
    ctx.document.hidden = true; ouvintes.doc.visibilitychange();
    ctx.document.hidden = false; ouvintes.doc.visibilitychange();
    V.destravar();
    assert.strictEqual(sint.reais(), f1 + 1, "devia destravar de novo após o segundo plano");
    assert.ok(sint.cancelados > c1, "devia limpar a fila");
  });

  await caso("app reaberto da memória também destrava", async () => {
    const { V, sint, ouvintes } = montar();
    V.destravar(); const f1 = sint.reais();
    ouvintes.win.pageshow({ persisted: true });
    V.destravar();
    assert.strictEqual(sint.reais(), f1 + 1);
  });

  await caso("sem evento de início mas terminou: não repete", async () => {
    const { V, sint } = montar({ semEventos: true });
    await V.falar("Sim, senhor.");
    assert.strictEqual(sint.falas.filter((f) => f !== "<cancel>").length, 1);
  });

  await caso("mudo: não fala", async () => {
    const { V, sint } = montar();
    V.destravar(); const f1 = sint.falas.length;
    V.ligada = () => false;
    await V.falar("Teste");
    assert.strictEqual(sint.falas.length, f1);
  });

  await caso("preparo: fala 'sim' com volume zero e não é cortado logo em seguida", async () => {
    const { V, sint } = montar();
    V.destravar();
    const u = sint.ultima;
    assert.strictEqual(u.text, "sim"); assert.strictEqual(u.volume, 0);
    const c = sint.cancelados; V.calar();
    assert.strictEqual(sint.cancelados, c, "o calar não pode cortar o preparo");
  });

  await caso("resposta que ficou muda: fala no próximo toque, dentro do toque", async () => {
    const { V, sint } = montar({ travado: 2 });
    let avisou = 0; V.onMuda = () => avisou++;
    await V.falar("Bom dia, senhor. Sua agenda está livre.");
    assert.strictEqual(avisou, 1, "devia avisar para tocar na tela");
    sint.travado = 0;
    const antes = sint.falas.filter((f) => f !== "<cancel>").length;
    V.destravar(); // toque na tela
    const depois = sint.falas.filter((f) => f !== "<cancel>");
    assert.strictEqual(depois.length, antes + 1, "devia falar já, no mesmo toque");
    assert.strictEqual(depois[depois.length - 1], "Bom dia, senhor. Sua agenda está livre.");
    await new Promise((r) => setTimeout(r, 700));
    const n = sint.falas.length; V.destravar();
    assert.strictEqual(sint.falas.length, n, "não repete de novo");
  });

  console.log(`voz: ${ok} ok, ${falhas} falha(s)`);
  process.exit(falhas ? 1 : 0);
})();
