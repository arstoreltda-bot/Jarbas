/* Jarbas · voz: ouvir (microfone) e falar (voz premium do Google ou voz do iPhone) */
"use strict";
(function (J) {
  const V = (J.voz = {});
  let ctx = null;

  /* O iPhone só libera o áudio depois de um toque: chamamos isto em todo toque. */
  let gravando = false;
  V.destravar = function () {
    /* no meio de uma fala não mexe em nada: qualquer ajuste de áudio pode cortar a voz */
    if (tocando) return ctx;
    try {
      if (!gravando && !micStream && !tocando) sessao("playback"); // (nunca no meio de uma fala: trocar a sessão de áudio corta o som) toca mesmo com o iPhone no modo silencioso (iOS 17+)
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return null;
      if (!ctx) {
        ctx = new A();
        /* se o iPhone suspender o som no meio de uma fala (toque, rolagem), retoma sozinho */
        ctx.onstatechange = () => { if (tocando && tocando.buffer && ctx.state !== "running" && ctx.state !== "closed") { diag("ctx " + ctx.state); ctx.resume().catch(() => {}); } };
      }
      if (ctx.state === "suspended" || ctx.state === "interrupted") ctx.resume();
      if (window.speechSynthesis && V._pendente && Date.now() - V._pendente.em < 5 * 60000) {
        /* a última resposta não saiu no alto-falante: fala agora, dentro do toque (o iPhone deixa) */
        const p = V._pendente; V._pendente = null; V._sintDestravado = true;
        diag("falando a resposta que ficou muda");
        V.falar(p.texto, { forcar: true, jaFalavel: true, soIphone: true }); // a fala começa já, ainda dentro do toque
      }
    } catch (e) {}
    return ctx;
  };
  V.ctx = () => ctx || V.destravar();

  /* Desde que o iPhone passou a transcrever a fala (v1.11.0), a primeira resposta depois de abrir o app
     saía muda: o reconhecimento de voz da Apple ocupa o áudio antes de a voz do Jarbas ter falado
     alguma vez, e ela só voltava depois de uma fala feita num toque (o que o botão de mudo fazia).
     Aqui, no toque do microfone, o app faz isso sem som: uma palavra quase sem volume, e espera
     ela terminar antes de começar a ouvir. Só na primeira vez de cada uso do app. */
  V.prepararVoz = function () {
    if (!window.speechSynthesis || V._provada || !V.ligada()) return Promise.resolve();
    return new Promise((ok) => {
      let fim = false;
      const acabar = () => { if (!fim) { fim = true; V._preparo = 0; ok(); } };
      try {
        speechSynthesis.cancel(); if (speechSynthesis.paused) speechSynthesis.resume();
        const u = new SpeechSynthesisUtterance("ok"); u.lang = "pt-BR"; u.volume = 0.01; u.rate = 1.4;
        const v = escolherVozIphone(); if (v) u.voice = v;
        u.onstart = () => { V._provada = true; diag("voz preparada"); };
        u.onend = u.onerror = () => setTimeout(acabar, 80);
        V._preparo = Date.now();
        speechSynthesis.speak(u);
        setTimeout(() => { if (!fim) diag("preparo sem resposta"); acabar(); }, 1500);
      } catch (e) { acabar(); }
    });
  };
  function diag(t) { try { const l = J.store.get("voz.diag", []); l.push(new Date().toISOString().slice(11, 19) + " " + t); J.store.set("voz.diag", l.slice(-20)); } catch (e) {} }
  function sessao(tipo) { try { if (navigator.audioSession && navigator.audioSession.type !== tipo) navigator.audioSession.type = tipo; } catch (e) {} }

  /* ================= OUVIR ================= */
  V.microfoneDisponivel = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  /* O iPhone pede permissão do microfone a cada vez que o app o abre de novo.
     Para não perguntar toda hora, o microfone aberto é reaproveitado (fica em pausa entre
     as falas) e só é solto depois de alguns minutos sem uso ou quando o app sai da tela. */
  let micStream = null, micTimer = null;
  async function pegarMicrofone() {
    clearTimeout(micTimer);
    if (micStream && micStream.getAudioTracks().some((t) => t.readyState === "live" && !t.muted)) {
      micStream.getAudioTracks().forEach((t) => (t.enabled = true));
      return micStream;
    }
    if (micStream) soltarMicrofone();
    micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    micStream.novo = true;
    /* se o iPhone interromper o microfone (modo silencioso, ligação, Siri), solta para abrir um novo na próxima vez */
    micStream.getAudioTracks().forEach((t) => { t.onended = () => { if (!gravando) soltarMicrofone(); }; });
    return micStream;
  }
  function pausarMicrofone() {
    if (!micStream) return;
    micStream.getAudioTracks().forEach((t) => (t.enabled = false));
    clearTimeout(micTimer);
    micTimer = setTimeout(soltarMicrofone, 5 * 60000);
  }
  function soltarMicrofone() {
    clearTimeout(micTimer);
    if (micStream) micStream.getTracks().forEach((t) => t.stop());
    micStream = null;
    if (!gravando) sessao("playback");
  }
  V.soltarMicrofone = soltarMicrofone;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { V._sintDestravado = false; V._provada = false; if (!gravando) soltarMicrofone(); }
  });
  /* app reaberto da memória (sem recarregar): destrava a voz de novo no próximo toque */
  window.addEventListener("pageshow", (e) => { if (e.persisted) { V._sintDestravado = false; V._provada = false; } });
  /* a voz do iPhone já falou de verdade neste uso do app (depois de voltar do segundo plano)? */
  V.provada = () => !!V._provada;

  /* ---------- Ouvir pelo próprio iPhone (reconhecimento de voz da Apple, sem gastar a IA) ----------
     Resolve com {texto, falou}. Se o aparelho não deixar (erro de permissão/serviço), rejeita com Error(código)
     e o app volta a gravar o áudio para o Gemini. */
  const Reconhecedor = window.SpeechRecognition || window.webkitSpeechRecognition;
  V.iphoneOuveDisponivel = () => !!Reconhecedor;
  V.ouvirIphone = function (opcoes = {}) {
    if (!Reconhecedor) return Promise.reject(new Error("indisponivel"));
    V.calar();
    soltarMicrofone(); // o reconhecimento da Apple precisa do microfone livre
    const { esperaInicial = 20000, silencio = Infinity, maximo = 300000, onTexto, onFala, onPronto } = opcoes;
    const rec = new Reconhecedor();
    rec.lang = "pt-BR"; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
    let acabou = false, texto = "", parcial = "", falou = false, cancelado = false, comecou = false, fim, falhou, tSil, tIni, tMax;
    const limpar = () => { clearTimeout(tSil); clearTimeout(tIni); clearTimeout(tMax); };
    const pronto = new Promise((ok, erro) => { fim = ok; falhou = erro; });
    /* O microfone só está ouvindo de verdade quando o iPhone avisa (audiostart). Se ele pediu a permissão
       antes (o senhor tocou em Permitir), isso demora: o tempo de espera só conta a partir daí, e se a
       primeira escuta depois da permissão não captar nada, o app abre o microfone de novo sozinho. */
    let tChamou = Date.now(), tComecou = 0, tOuvindo = 0, pediuPermissao = false;
    const ouvindo = () => {
      if (tOuvindo) return; tOuvindo = Date.now();
      pediuPermissao = Math.min(tOuvindo, tComecou || tOuvindo) - tChamou > 900;
      if (pediuPermissao) diag("microfone liberado após " + (tOuvindo - tChamou) + " ms");
      clearTimeout(tIni); tIni = setTimeout(() => { if (!falou) controle.parar(); }, esperaInicial);
      onPronto && onPronto();
    };
    const semNada = () => ({ texto: "", falou: false, mudo: pediuPermissao || !tOuvindo });
    rec.onaudiostart = ouvindo;
    rec.onresult = (ev) => {
      /* refaz o texto com todos os resultados (o Safari às vezes repete trechos no modo contínuo) */
      let finais = [], inter = "";
      for (let i = 0; i < ev.results.length; i++) {
        const t = String(ev.results[i][0].transcript || "").trim(); if (!t) continue;
        if (ev.results[i].isFinal) { if (finais[finais.length - 1] !== t) finais.push(t); } else inter += (inter ? " " : "") + t;
      }
      texto = finais.join(" "); parcial = inter;
      const tudo = (texto + " " + parcial).trim();
      if (tudo && !tOuvindo) ouvindo();
      if (tudo && !falou) { falou = true; clearTimeout(tIni); onFala && onFala(); }
      onTexto && onTexto(tudo);
      if (silencio !== Infinity) { clearTimeout(tSil); tSil = setTimeout(() => controle.parar(), silencio); }
    };
    rec.onerror = (ev) => {
      const c = ev.error || "erro";
      if (c === "no-speech" || c === "aborted") return; // termina normal em onend
      limpar(); cancelado = true;
      const parcialAteAqui = (texto + " " + parcial).replace(/\s+/g, " ").trim();
      if (parcialAteAqui) { fim({ texto: parcialAteAqui, falou: true }); try { rec.abort(); } catch (e) {} return; } // falhou no meio: usa o que já entendeu
      falhou(new Error(c === "not-allowed" && !comecou ? "not-allowed" : c));
    };
    rec.onend = () => {
      limpar(); if (acabou) return; acabou = true;
      if (cancelado) return fim(null);
      const final = (texto + " " + parcial).replace(/\s+/g, " ").trim();
      fim(final ? { texto: final, falou: true } : semNada());
    };
    tChamou = Date.now();
    try { rec.start(); } catch (e) { return Promise.reject(new Error("indisponivel")); }
    /* se o iPhone não avisar o início (versões antigas), conta a partir do onstart ou de 1,5 s */
    rec.onstart = () => { comecou = true; tComecou = Date.now(); setTimeout(ouvindo, 1500); };
    tIni = setTimeout(() => { if (!falou) controle.parar(); }, esperaInicial + 60000); // segurança enquanto pede a permissão
    tMax = setTimeout(() => controle.parar(), maximo);
    const controle = {
      pronto,
      /* tocou em Enviar: o iPhone às vezes demora segundos para fechar; usa o que já entendeu em até 0,6 s */
      parar() { try { rec.stop(); } catch (e) {} setTimeout(() => { if (acabou || cancelado) return; acabou = true; limpar(); try { rec.abort(); } catch (e) {} const f = (texto + " " + parcial).replace(/\s+/g, " ").trim(); fim(f ? { texto: f, falou: true } : semNada()); }, 600); },
      cancelar() { cancelado = true; limpar(); try { rec.abort(); } catch (e) {} fim(null); },
    };
    return Promise.resolve(controle);
  };

  /* Grava até o senhor parar de falar (silêncio) ou tocar de novo.
     opcoes: {onNivel(0..1), onFala()} -> retorna controlador {parar(), cancelar(), pronto: Promise<{wav, duracao, falou}>} */
  V.ouvir = async function (opcoes = {}) {
    V.calar();
    V.destravar();
    gravando = true; sessao("play-and-record");
    let stream;
    try { stream = await pegarMicrofone(); }
    catch (e) {
      gravando = false; sessao("playback");
      const err = new Error(e && e.name === "NotAllowedError" ? "negado" : "indisponivel"); err.causa = e; throw err;
    }
    const reusado = !stream.novo; stream.novo = false;
    /* No iPhone, um contexto de áudio criado antes do microfone pode gravar mudo ou distorcido.
       Por isso a gravação usa um contexto próprio, criado depois que o microfone abriu. */
    const Ctx = window.AudioContext || window.webkitAudioContext;
    let ac;
    try { ac = new Ctx(); } catch (e) { ac = null; }
    if (!ac) { soltarMicrofone(); gravando = false; throw new Error("indisponivel"); }
    try { await ac.resume(); } catch (e) {}
    const fonte = ac.createMediaStreamSource(stream);
    const proc = ac.createScriptProcessor(4096, 1, 1);
    const pedacos = [];
    const taxa = ac.sampleRate;
    const inicio = performance.now();
    let ruido = 1, falou = false, ultimaFala = 0, encerrado = false, amostras = 0, pico = 0;
    const SIL = opcoes.silencio || 1600, MAX = opcoes.maximo || 45000;
    let fim;
    const pronto = new Promise((res) => { fim = res; });

    proc.onaudioprocess = (ev) => {
      const dado = ev.inputBuffer.getChannelData(0);
      const saida = ev.outputBuffer.getChannelData(0); saida.fill(0);
      if (encerrado) return;
      pedacos.push(new Float32Array(dado)); amostras += dado.length;
      let s = 0; for (let i = 0; i < dado.length; i++) s += dado[i] * dado[i];
      const rms = Math.sqrt(s / dado.length);
      const t = performance.now() - inicio;
      if (rms > 0) ruido = Math.min(ruido, Math.max(0.002, rms));   // nível do silêncio (o menor ouvido)
      pico = Math.max(pico, rms);
      /* microfone reaproveitado mas mudo (o iPhone interrompeu): avisa para abrir um novo */
      if (reusado && t > 700 && pico === 0) { encerrado = true; liberar(); soltarMicrofone(); fim({ mudo: true }); return; }
      const limiar = Math.max(0.01, ruido * 2.5);
      if (rms > limiar) { if (!falou && opcoes.onFala) opcoes.onFala(); falou = true; ultimaFala = t; }
      if (opcoes.onNivel) opcoes.onNivel(Math.min(1, rms / 0.08));
      if ((falou && t - ultimaFala > SIL && t > 1200) || t > MAX || (!falou && t > (opcoes.esperaInicial || 9000))) encerrar(true, false);
    };
    fonte.connect(proc); proc.connect(ac.destination);

    function liberar() {
      try { proc.disconnect(); fonte.disconnect(); } catch (e) {}
      try { ac.close(); } catch (e) {}
      gravando = false;
      pausarMicrofone();
    }
    function encerrar(enviar, manual) {
      if (encerrado) return; encerrado = true; liberar();
      if (!enviar) { fim(null); return; }
      const duracao = amostras / taxa;
      /* se o senhor tocou em Enviar, manda mesmo que o detector não tenha percebido a fala */
      fim({ wav: paraWav(pedacos, taxa, 16000), duracao, falou: falou || (manual && duracao >= 0.6 && pico > 0.003), pico });
    }
    return { parar: () => encerrar(true, true), cancelar: () => encerrar(false), pronto };
  };

  /* junta, reduz para 16 kHz e codifica em WAV (base64) */
  function paraWav(pedacos, taxaOrig, taxa) {
    const total = pedacos.reduce((n, p) => n + p.length, 0);
    const todo = new Float32Array(total); let o = 0; pedacos.forEach((p) => { todo.set(p, o); o += p.length; });
    const fator = taxaOrig / taxa, n = Math.floor(total / fator);
    const pcm = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.floor(i * fator), b = Math.min(total, Math.floor((i + 1) * fator));
      let s = 0; for (let k = a; k < b; k++) s += todo[k];
      const v = Math.max(-1, Math.min(1, s / Math.max(1, b - a)));
      pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
    }
    const buf = new ArrayBuffer(44 + pcm.length * 2), dv = new DataView(buf);
    const str = (off, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
    str(0, "RIFF"); dv.setUint32(4, 36 + pcm.length * 2, true); str(8, "WAVE"); str(12, "fmt ");
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, taxa, true);
    dv.setUint32(28, taxa * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); str(36, "data"); dv.setUint32(40, pcm.length * 2, true);
    new Int16Array(buf, 44).set(pcm);
    return V.base64(new Uint8Array(buf));
  }
  V.base64 = function (bytes) {
    let s = ""; const passo = 0x8000;
    for (let i = 0; i < bytes.length; i += passo) s += String.fromCharCode.apply(null, bytes.subarray(i, i + passo));
    return btoa(s);
  };

  /* ================= FALAR ================= */
  V.ligada = () => J.store.get("voz.ligada", true);
  /* pedido do Alison (26/11): usar a voz de mordomo de IA (Premium, Charon) */
  if (J.store.get("voz.migr", 0) < 1) { J.store.set("voz.modo", "premium"); J.store.set("voz.premium", "Charon"); J.store.set("voz.migr", 1); }
  /* 30/11: para poupar a cota grátis, a voz padrão passa a ser a do iPhone (a Premium liga no botão ou por voz) */
  if (J.store.get("voz.migr", 0) < 2) { J.store.set("voz.modo", "iphone"); J.store.set("voz.migr", 2); }
  V.modo = () => J.store.get("voz.modo", "iphone");        // "iphone" (instantânea) | "premium" (Google, mais lenta)
  V.vozPremium = () => J.store.get("voz.premium", "Charon");
  V.vozIphone = () => J.store.get("voz.iphone", "");
  V.VOZES_PREMIUM = [["Charon", "Charon · grave e informativa"], ["Orus", "Orus · firme"], ["Iapetus", "Iapetus · clara"], ["Algenib", "Algenib · rouca"], ["Rasalgethi", "Rasalgethi · informativa"], ["Schedar", "Schedar · equilibrada"], ["Enceladus", "Enceladus · suave"], ["Fenrir", "Fenrir · animada"]];

  const MASC = /Felipe|Eddy|Reed|Daniel|Henrique|Ricardo|Ant[oô]nio|Thiago|F[áa]bio|Humberto|Donato|J[úu]lio|Nicolau|Val[ée]rio|Male|Masculin/i;
  const BOBAS = /Grandpa|Grandma|Shelley|Sandy|Flo\b|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Albert|Fred|Junior|Ralph|Kathy|Rocko/i;
  V.vozesIphone = () => ((window.speechSynthesis && speechSynthesis.getVoices()) || []).filter((v) => /^pt/i.test(v.lang));
  V.masculina = (v) => MASC.test(v.name);
  function nota(v) { let p = 0; if (/pt-BR/i.test(v.lang)) p += 4; if (MASC.test(v.name)) p += 6; if (/Premium|Aprimorad|Enhanced|Neural|Natural/i.test(v.name)) p += 3; if (BOBAS.test(v.name)) p -= 8; return p; }
  V.vozesOrdenadas = () => V.vozesIphone().sort((a, b) => nota(b) - nota(a));
  function escolherVozIphone() { const vs = V.vozesOrdenadas(); const n = V.vozIphone(); return (n && vs.find((v) => v.name === n)) || vs[0] || null; }

  /* Texto escrito -> texto falável (sem símbolos, horas e datas por extenso) */
  const DIA_LONGO = { dom: "domingo", seg: "segunda", ter: "terça", qua: "quarta", qui: "quinta", sex: "sexta", "sáb": "sábado" };
  V.falavel = function (t) {
    return String(t || "")
      .replace(/[✓✅•›·]/g, ",").replace(/["“”*_#]/g, "")
      .replace(/\b(dom|seg|ter|qua|qui|sex|sáb) (\d{2})\/(\d{2})\b/g, (x, d, dd, mm) => `${DIA_LONGO[d]}, dia ${Number(dd)} de ${J.MESES[Number(mm) - 1]}`)
      .replace(/\b(\d{1,2})\/(\d{1,2})\b/g, (x, dd, mm) => (Number(mm) >= 1 && Number(mm) <= 12 ? `${Number(dd)} de ${J.MESES[Number(mm) - 1]}` : x))
      .replace(/\b(\d{1,2})h(\d{2})\b/g, (x, h, m) => `${Number(h)} e ${Number(m)}`)
      .replace(/\b1h\b/g, "1 hora").replace(/\b(\d{1,2})h\b/g, "$1 horas")
      .replace(/\b(\d+) min\b/g, "$1 minutos").replace(/\b(\d+) s\b/g, "$1 segundos")
      .replace(/R\$\s?(\d+)/g, "$1 reais")
      .replace(/\s*\n+\s*/g, ", ").replace(/\s*[;:]\s+/g, ", ").replace(/\.{2,}|…/g, ",")
      .replace(/\s*\(\s*/g, ", ").replace(/\s*\)\s*/g, " ").replace(/(,\s*){2,}/g, ", ").replace(/^\s*,\s*/, "")
      .replace(/\s{2,}/g, " ").trim().slice(0, 1500);
  };

  let tocando = null, filaId = 0, premiumPausadoAte = 0;
  V.falando = () => !!tocando;
  V.calar = function () {
    filaId++;
    try { if (tocando && tocando.stop) tocando.stop(); } catch (e) {}
    tocando = null;
    /* não corta o "sim" mudo que destrava a voz (o iPhone só conta se ele chegar a sair) */
    const preparando = V._preparo && Date.now() - V._preparo < 1500;
    try { if (window.speechSynthesis && !preparando) speechSynthesis.cancel(); } catch (e) {}
    if (V.onEstado) V.onEstado(false);
  };

  /* fala e resolve quando terminar */
  V.falar = async function (texto, { forcar = false, jaFalavel = false, soIphone = false } = {}) {
    if (!forcar && !V.ligada()) return;
    const t = jaFalavel ? String(texto || "") : V.falavel(texto); if (!t) return;
    V.calar(); const meu = filaId;
    if (!gravando && !micStream) sessao("playback"); // depois de ouvir, o iPhone pode ficar no modo gravação e falar mudo
    if (V.onEstado) V.onEstado(true);
    try {
      if (!soIphone && V.modo() === "premium" && J.gemini.temChave() && J.store.get("gemini.temVoz", true) !== false && Date.now() > premiumPausadoAte) {
        try {
          const audio = await Promise.race([J.gemini.falar(t, V.vozPremium()), J.sleep(10000).then(() => { throw new Error("demorou"); })]);
          if (meu !== filaId) return;
          V._avisouTroca = false;
          await tocarPcm(audio, meu);
          return;
        } catch (e) {
          if (meu !== filaId) return;
          let motivo = "a voz Premium falhou agora";
          if (e && e.tipo === "limite") { premiumPausadoAte = Date.now() + 15 * 60000; motivo = "acabou a cota grátis da voz Premium por enquanto"; }
          else if (e && (e.tipo === "modelo" || e.tipo === "api")) premiumPausadoAte = Date.now() + 30 * 60000;
          else if (e && e.message === "demorou") motivo = "a voz Premium demorou demais";
          /* avisa (uma vez a cada troca) por que a voz mudou */
          if (V.onTroca && !V._avisouTroca) { V._avisouTroca = true; V.onTroca(motivo); }
        }
      }
      await falarIphone(t, meu);
    } finally {
      if (meu === filaId) { tocando = null; if (V.onEstado) V.onEstado(false); }
    }
  };

  async function tocarPcm(audio, meu) {
    /* som do iPhone suspenso (app voltou do segundo plano): tenta retomar; se não der, usa a voz do iPhone */
    const ac = V.ctx(); if (!ac) throw new Error("sem som");
    if (ac.state !== "running") {
      try { await Promise.race([ac.resume(), J.sleep(1000)]); } catch (e) {}
      if (ac.state !== "running") { diag("ctx " + ac.state + ", usando voz do iPhone"); throw new Error("som suspenso"); }
    }
    return tocarBuffer(ac, audio, meu);
  }
  function tocarBuffer(ac, { pcm, taxa }, meu) {
    return new Promise((res) => {
      const buf = ac.createBuffer(1, pcm.length, taxa); const ch = buf.getChannelData(0);
      for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
      /* suaviza começo e fim (evita estalo/chiado no final) */
      const fi = Math.min(ch.length, Math.round(taxa * 0.01)), fo = Math.min(ch.length, Math.round(taxa * 0.12));
      for (let i = 0; i < fi; i++) ch[i] *= i / fi;
      for (let i = 0; i < fo; i++) ch[ch.length - 1 - i] *= i / fo;
      const src = ac.createBufferSource(); src.buffer = buf;
      const ganho = ac.createGain(); ganho.gain.value = 1.0; src.connect(ganho).connect(ac.destination);
      src.onended = () => res();
      if (meu !== filaId) return res();
      tocando = src; src.start();
      setTimeout(res, buf.duration * 1000 + 1500);
    });
  }
  const ESTILOS = { ia: { rate: 1.05, pitch: 0.82 }, natural: { rate: 1.0, pitch: 0.95 }, grave: { rate: 0.98, pitch: 0.7 } };
  function falarIphone(t, meu) {
    return new Promise((res) => {
      if (!window.speechSynthesis) return res();
      try {
        const u = new SpeechSynthesisUtterance(t); u.lang = "pt-BR";
        const v = escolherVozIphone(); if (v) u.voice = v;
        const es = ESTILOS[J.store.get("voz.estilo", "ia")] || ESTILOS.ia; u.rate = es.rate; u.pitch = es.pitch;
        let feito = false, pos = 0, tentativas = 0, vigia = null, comecou = false, religou = false, ger = 0;
        const ok = () => {
          if (feito) return;
          feito = true; clearInterval(vigia);
          /* não saiu som nenhum: guarda a resposta e fala no próximo toque na tela */
          if (!comecou && meu === filaId) { diag("fala muda, aguardando toque"); V._pendente = { texto: t, em: Date.now() }; V._sintDestravado = false; V._provada = false; if (V.onMuda) V.onMuda(); }
          res();
        };
        let limite = setTimeout(ok, 2500 + t.length * 85); // o iPhone às vezes não avisa que terminou
        let inicioFala = Date.now();
        const montar = (texto) => {
          inicioFala = Date.now();
          const x = new SpeechSynthesisUtterance(texto); x.lang = u.lang; if (u.voice) x.voice = u.voice; x.rate = u.rate; x.pitch = u.pitch;
          const base = t.length - texto.length, g = ++ger; // só a fala mais nova conta (as canceladas são ignoradas)
          x.onboundary = (e) => { if (g !== ger) return; comecou = true; if (e.charIndex != null) pos = base + e.charIndex; };
          x.onstart = () => { if (g === ger) { comecou = true; V._pendente = null; V._provada = true; } };
          x.onend = () => { if (g !== ger) return; if (Date.now() - inicioFala > 400) comecou = true; ok(); };
          x.onerror = (e) => {
            if (g !== ger) return;
            /* interrompida sem o senhor pedir (toque, rolagem): continua de onde parou */
            if (meu === filaId && !feito && tentativas < 3 && e && (e.error === "interrupted" || e.error === "canceled")) {
              tentativas++; diag("fala " + e.error + " em " + pos);
              const resto = t.slice(pos).replace(/^[\s.,;:!?]+/, "");
              if (resto.trim().length > 2) { clearTimeout(limite); limite = setTimeout(ok, 2500 + resto.length * 85); speechSynthesis.speak(montar(resto)); return; }
            }
            ok();
          };
          return x;
        };
        /* nem começou a falar (voz do iPhone travada): limpa a fila e tenta de novo */
        const religar = () => {
          religou = true; ger++; diag("fala não começou, tentando de novo"); inicioVigia = Date.now();
          try { speechSynthesis.cancel(); if (speechSynthesis.paused) speechSynthesis.resume(); } catch (e) {}
          clearTimeout(limite); limite = setTimeout(ok, 3000 + t.length * 85);
          setTimeout(() => { if (meu === filaId && !feito) speechSynthesis.speak(montar(t)); }, 150);
        };
        if (meu !== filaId) return res();
        tocando = { stop: () => { feito = true; clearInterval(vigia); speechSynthesis.cancel(); res(); } };
        speechSynthesis.speak(montar(t));
        let inicioVigia = Date.now(), parada = 0;
        vigia = setInterval(() => {
          if (meu !== filaId || feito) return clearInterval(vigia);
          if (speechSynthesis.paused) { diag("fala pausada"); speechSynthesis.resume(); return; }
          /* o iPhone diz que está falando, mas nada sai (fila presa): destrava e fala de novo, uma vez */
          if (!comecou && !religou && Date.now() - inicioVigia > 3000) { religar(); return; }
          /* o iPhone às vezes corta a fala sem avisar: se calou antes do fim, continua de onde parou */
          if (!speechSynthesis.speaking && !speechSynthesis.pending && Date.now() - inicioVigia > 800) {
            if (++parada < 2) return;
            parada = 0;
            /* nem começou a falar (voz do iPhone travada): limpa a fila e tenta de novo, uma vez */
            if (!comecou && !religou) { religar(); return; }
            const resto = t.slice(pos).replace(/^[\s.,;:!?]+/, "");
            if (tentativas < 3 && resto.trim().split(/\s+/).length >= 2 && pos > 0) {
              tentativas++; diag("fala cortada em " + pos); inicioVigia = Date.now();
              clearTimeout(limite); limite = setTimeout(ok, 2500 + resto.length * 85); speechSynthesis.speak(montar(resto));
            } else ok();
          } else parada = 0;
        }, 400);
      } catch (e) { res(); }
    });
  }

  /* sons curtos (sem arquivos) */
  V.som = function (tipo) {
    const ac = V.ctx(); if (!ac) return;
    const notas = { ouvir: [[660, 0, 0.09], [880, 0.09, 0.12]], fim: [[880, 0, 0.08], [660, 0.08, 0.12]], aviso: [[880, 0, 0.18], [1175, 0.22, 0.18], [880, 0.44, 0.18], [1175, 0.66, 0.25]], erro: [[300, 0, 0.18]] }[tipo] || [];
    notas.forEach(([f, t, d]) => {
      try {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = "sine"; o.frequency.value = f;
        const t0 = ac.currentTime + t;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(tipo === "aviso" ? 0.35 : 0.14, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
        o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + d + 0.02);
      } catch (e) {}
    });
  };

  try { if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => V.onVozes && V.onVozes(); } catch (e) {}
})(window.J);
