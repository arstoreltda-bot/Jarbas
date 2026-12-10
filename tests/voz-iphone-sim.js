/* Simula o fluxo real no iPhone (app reaberto, primeira pergunta pelo microfone) com uma voz que só sai
   depois de uma fala real iniciada dentro de um toque. Uso: python3 -m http.server 8765 (na raiz) e node tests/voz-iphone-sim.js 8765 */
const { chromium } = require('playwright');
const MOCK = () => {
  let gesto = false, liberada = false;
  const log = (window.__log = []);
  for (const ev of ["pointerdown", "click", "touchend"]) {
    window.addEventListener(ev, () => { gesto = true; }, true);
    window.addEventListener(ev, () => { gesto = false; }, false);
  }
  class U { constructor(t) { this.text = t; this.volume = 1; } }
  const fila = [];
  const sint = {
    speaking: false, pending: false, paused: false,
    getVoices: () => [{ name: "Felipe", lang: "pt-BR" }],
    speak(u) {
      if (gesto && String(u.text).trim() && u.volume > 0) liberada = true;
      log.push({ fala: u.text, gesto, liberada, vol: u.volume });
      if (!liberada) { this.speaking = true; return; } // iPhone: aceita e fica mudo
      this.speaking = true; u.__ouvida = true;
      setTimeout(() => { u.onstart && u.onstart({}); log.push({ ouviu: u.text }); }, 20);
      setTimeout(() => { this.speaking = false; u.onend && u.onend({}); }, 300);
    },
    cancel() { this.speaking = false; log.push({ cancel: 1 }); },
    resume() {},
  };
  Object.defineProperty(window, "speechSynthesis", { value: sint });
  window.SpeechSynthesisUtterance = U;
  class Rec { start() { log.push({ ouvindo: 1 }); setTimeout(() => { this.onstart && this.onstart(); }, 10);
      setTimeout(() => { const r = [{ 0: { transcript: "o que temos pra hoje" }, isFinal: true, length: 1 }]; log.push({res: !!this.onresult}); this.onresult && this.onresult({ results: r, resultIndex: 0 }); }, 200);
      setTimeout(() => { this.onend && this.onend(); }, 400); }
    stop() { setTimeout(() => this.onend && this.onend(), 10); } abort() {} }
  window.webkitSpeechRecognition = Rec; window.SpeechRecognition = Rec;
  localStorage.setItem("jarbas.inicio.pulouChave", "true"); localStorage.setItem("jarbas.inicio.pulouInstalar", "true");
};
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(MOCK);
  await p.goto(`http://localhost:${process.argv[2]}/index.html`); await p.waitForTimeout(1200);
  await p.evaluate(() => { document.querySelectorAll(".inicio, .modal, [role=dialog]").forEach(e => e.remove?.()); });
  await p.click("#btn-acao", { force: true }); // primeiro toque no microfone
  await p.waitForTimeout(1500);
  // a escuta do iPhone pode precisar de "Enviar": toca de novo no botão se ainda ouvindo
  const ouvindo = await p.evaluate(() => !document.getElementById("escuta").hidden);
  if (ouvindo) { await p.evaluate(() => { const b = [...document.querySelectorAll("#escuta button")].find(x => /enviar/i.test(x.textContent)); b ? b.click() : document.getElementById("btn-acao").click(); }); }
  await p.waitForTimeout(4000);
  const log = await p.evaluate(() => window.__log);
  const falas = log.filter(x => x.fala && String(x.fala).trim());
  const resposta = falas.filter(x => x.vol >= 0.5).pop();
  console.log("FALAS AUDÍVEIS ALÉM DA RESPOSTA:", falas.filter(x => x.vol >= 0.5 && x !== resposta).map(x => x.fala));
  const ouvidas = log.filter(x => x.ouviu).map(x => x.ouviu);
  console.log("erros:", errs);
  console.log("log:", JSON.stringify(log).slice(0,800)); console.log("falas:", falas.map(x => `${x.fala.slice(0, 50)} | gesto=${x.gesto} vol=${x.vol}`));
  console.log("ouvidas:", ouvidas.map(t => t.slice(0, 50)));
  console.log("RESPOSTA COM VOZ:", !!resposta && ouvidas.includes(resposta.fala));
  // segunda pergunta no mesmo uso: não deve repetir "Pois não"
  await p.evaluate(() => { window.__log.length = 0; });
  await p.click("#btn-acao", { force: true }); await p.waitForTimeout(1500);
  await p.evaluate(() => { const e = document.getElementById("escuta"); if (!e.hidden) document.getElementById("escuta-enviar").click(); });
  await p.waitForTimeout(3000);
  const l2 = await p.evaluate(() => window.__log);
  console.log("2a vez:", l2.filter(x => x.fala).map(x => x.fala.slice(0, 30)), "ouvidas:", l2.filter(x => x.ouviu).length);
  await p.screenshot({ path: "/tmp/sim/tela.png" });
  await b.close();
})();
