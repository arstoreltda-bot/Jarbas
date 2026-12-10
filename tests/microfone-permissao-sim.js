/* Simula o iPhone pedindo a permissão do microfone: a escuta só começa depois que o senhor toca em Permitir
   (2,5 s) e a primeira escuta depois da permissão não capta nada. O app deve abrir o microfone de novo sozinho
   e entender a pergunta. Uso: python3 -m http.server 8765 (na raiz) e node tests/microfone-permissao-sim.js 8765 [semPermissao] */
const { chromium } = require('playwright');
const modo = process.argv[3] || "permissao";
const MOCK = (modo) => {
  const log = (window.__log = []);
  class U { constructor(t) { this.text = t; this.volume = 1; } }
  window.SpeechSynthesisUtterance = U;
  Object.defineProperty(window, "speechSynthesis", { value: { speaking: false, pending: false, paused: false, getVoices: () => [],
    speak(u) { log.push({ fala: u.text, vol: u.volume }); setTimeout(() => u.onstart && u.onstart({}), 10); setTimeout(() => u.onend && u.onend({}), 200); },
    cancel() {}, resume() {} } });
  let n = 0;
  class Rec {
    start() {
      const eu = ++n; log.push({ escuta: eu });
      const atraso = modo === "permissao" && eu === 1 ? 2500 : 50; // a 1ª pede permissão
      const capta = !(modo === "permissao" && eu === 1) && modo !== "silencio";
      setTimeout(() => { this.onstart && this.onstart(); this.onaudiostart && this.onaudiostart(); }, atraso);
      if (capta) setTimeout(() => { if (this.parou) return; const r = [{ 0: { transcript: "o que temos pra hoje" }, isFinal: true, length: 1 }]; this.onresult && this.onresult({ results: r }); }, atraso + 400);
      this.fimAuto = setTimeout(() => this.onend && this.onend(), atraso + (capta ? 900 : 4000));
    }
    stop() { this.parou = true; clearTimeout(this.fimAuto); setTimeout(() => this.onend && this.onend(), 10); }
    abort() { this.parou = true; clearTimeout(this.fimAuto); }
  }
  window.webkitSpeechRecognition = window.SpeechRecognition = Rec;
  localStorage.setItem("jarbas.inicio.pulouChave", "true"); localStorage.setItem("jarbas.inicio.pulouInstalar", "true");
};
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(MOCK, modo);
  await p.goto(`http://localhost:${process.argv[2]}/index.html`); await p.waitForTimeout(1200);
  await p.click("#btn-acao", { force: true });
  const textos = [];
  for (let i = 0; i < 40; i++) { await p.waitForTimeout(250); const t = await p.evaluate(() => !document.getElementById("escuta").hidden && document.getElementById("escuta-txt").textContent); if (t && textos[textos.length - 1] !== t) textos.push(t); }
  const log = await p.evaluate(() => window.__log);
  console.log("erros:", errs);
  console.log("tela:", textos);
  console.log("escutas:", log.filter(x => x.escuta).length, "falas:", log.filter(x => x.fala && x.vol > 0.5).map(x => x.fala.slice(0, 60)));
  await b.close();
})();
