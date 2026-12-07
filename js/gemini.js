/* Jarbas · conexão com a IA (Google Gemini, plano gratuito)
   A chave fica salva só neste aparelho e vai direto do iPhone para o Google. */
"use strict";
(function (J) {
  const BASE = "https://generativelanguage.googleapis.com/v1beta";
  const G = (J.gemini = {});

  G.chave = () => J.store.get("gemini.chave", "");
  G.temChave = () => !!G.chave();
  G.salvarChave = (k) => J.store.set("gemini.chave", String(k || "").trim());
  /* modelo rápido e com cota grátis boa; reservas se o Google estiver ocupado.
     O Google aposentou o gemini-2.5-flash (dez/2026): migração 4 refaz a escolha pela lista da própria chave. */
  if (J.store.get("gemini.migr", 0) < 4) { J.store.del("gemini.reservas"); J.store.del("gemini.revisadoEm"); J.store.set("gemini.modelo", "gemini-flash-latest"); J.store.set("gemini.migr", 4); }
  const RESERVAS_PADRAO = ["gemini-flash-lite-latest", "gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-2.5-flash-lite"];
  G.modelo = () => J.store.get("gemini.modelo", "gemini-flash-latest");
  G.reservas = () => J.store.get("gemini.reservas", RESERVAS_PADRAO);
  G.PRESSA = 5000; // ms de espera antes de chamar um segundo modelo em paralelo
  let pausados = {}; // modelo -> até quando evitar (após limite/ocupado)
  G.modeloVoz = () => J.store.get("gemini.modeloVoz", "gemini-2.5-flash-preview-tts");

  class ErroIA extends Error { constructor(tipo, msg, status) { super(msg); this.tipo = tipo; this.status = status; } }
  G.ErroIA = ErroIA;

  /* Mensagem amigável para cada tipo de falha */
  G.explicar = function (e) {
    switch (e && e.tipo) {
      case "chave": return "Minha chave do Google não está funcionando, senhor. Confira em Ajustes.";
      case "limite": return "Atingimos o limite gratuito do Google por agora, senhor. Tente de novo em um minuto.";
      case "rede": return "Estou sem internet no momento, senhor.";
      case "semchave": return "Ainda não tenho minha chave do Google, senhor. Configure em Ajustes.";
      case "ocupado": return "Os servidores do Google estão sobrecarregados agora, senhor. Tente de novo em instantes.";
      case "tempo": return "O Google demorou para responder, senhor. Pode repetir?";
      default: return "Tive um problema para pensar agora, senhor. Pode repetir?";
    }
  };

  async function chamar(caminho, corpo, { timeout = 30000 } = {}) {
    const chave = G.chave();
    if (!chave) throw new ErroIA("semchave", "sem chave");
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeout);
    let r;
    try {
      const cab = { "x-goog-api-key": chave };
      if (corpo) cab["Content-Type"] = "application/json";
      r = await fetch(`${BASE}/${caminho}`, {
        method: corpo ? "POST" : "GET",
        headers: cab,
        body: corpo ? JSON.stringify(corpo) : undefined,
        signal: ctl.signal,
      });
    } catch (e) {
      throw new ErroIA(e.name === "AbortError" ? "tempo" : (navigator.onLine === false ? "rede" : "tempo"), e.message);
    } finally { clearTimeout(t); }
    if (r.ok) return r.json();
    let det = ""; try { const j = await r.json(); det = (j.error && (j.error.message || j.error.status)) || ""; } catch (e) {}
    if (r.status === 429 || (r.status === 403 && /quota|RESOURCE_EXHAUSTED/i.test(det))) throw new ErroIA("limite", det, 429);
    if (r.status === 400 && /api.?key|API_KEY/i.test(det)) throw new ErroIA("chave", det, 400);
    if (r.status === 401 || r.status === 403) throw new ErroIA("chave", det, r.status);
    if (r.status === 404) throw new ErroIA("modelo", det, 404);
    throw new ErroIA("api", det || "HTTP " + r.status, r.status);
  }

  /* uma vez por dia, revê quais modelos a chave pode usar (sem incomodar) */
  G.revisar = function () {
    if (!G.temChave() || Date.now() - J.store.get("gemini.revisadoEm", 0) < 86400000) return;
    J.store.set("gemini.revisadoEm", Date.now());
    G.configurar(G.chave()).catch(() => {});
  };

  /* Da lista de modelos da chave, monta a fila: principal + até 5 reservas, todos Flash (grátis).
     Prefere os estáveis mais novos; os apelidos "-latest" seguem o Google sozinhos; 2.0/2.5-flash
     (aposentados) só em último caso. */
  G.escolherModelos = function (nomes) {
    const versao = (n) => { const m = n.match(/gemini-(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : 0; };
    const ok = (n) => /^gemini-(\d+(\.\d+)?-)?flash(-lite)?(-latest|-preview(-[\d-]+)?|-\d{3})?$/.test(n);
    const velho = (n) => /^gemini-(1\.|2\.0|2\.5-flash$|2\.5-flash-\d|2\.5-flash-preview)/.test(n);
    const nota = (n) => (velho(n) ? 1000 : 0) + (/preview/.test(n) ? 100 : 0) + (/-\d{3}$/.test(n) ? 50 : 0);
    const cand = nomes.filter(ok).sort((a, b) => nota(a) - nota(b) || versao(b) - versao(a) || (/latest/.test(a) ? 1 : 0) - (/latest/.test(b) ? 1 : 0) || a.length - b.length);
    const flash = cand.filter((n) => !/lite/.test(n)), lite = cand.filter((n) => /lite/.test(n));
    /* intercala: melhor Flash, melhor Lite, apelidos -latest, depois o resto */
    const fila = [flash[0], lite[0], "gemini-flash-latest", "gemini-flash-lite-latest", flash[1], lite[1]].concat(cand)
      .filter((n, i, arr) => n && arr.indexOf(n) === i && nomes.includes(n));
    if (!fila.length) return ["gemini-flash-latest"].concat(RESERVAS_PADRAO);
    return fila.slice(0, 6);
  };

  /* Testa a chave e escolhe automaticamente os melhores modelos gratuitos disponíveis. */
  G.configurar = async function (chave) {
    const antiga = G.chave();
    G.salvarChave(chave);
    try {
      const j = await chamar("models?pageSize=200", null, { timeout: 20000 });
      const nomes = (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes("generateContent")).map((m) => m.name.replace(/^models\//, ""));
      const versao = (n) => { const m = n.match(/gemini-(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : 0; };
      const sel = G.escolherModelos(nomes);
      const texto = sel[0];
      const tts = nomes.filter((n) => /flash/.test(n) && /tts/.test(n)).sort((a, b) => (/preview/.test(a) ? 1 : 0) - (/preview/.test(b) ? 1 : 0) || versao(b) - versao(a) || (/lite/.test(a) ? 1 : 0) - (/lite/.test(b) ? 1 : 0));
      J.store.set("gemini.modelo", texto);
      J.store.set("gemini.reservas", sel.slice(1));
      if (tts[0]) J.store.set("gemini.modeloVoz", tts[0]);
      J.store.set("gemini.temVoz", !!tts[0]);
      J.store.set("gemini.revisadoEm", Date.now());
      return { modelo: texto, modeloVoz: tts[0] || null };
    } catch (e) {
      if (antiga) G.salvarChave(antiga); else J.store.del("gemini.chave");
      throw e;
    }
  };

  function textoDaResposta(j) {
    const c = j && j.candidates && j.candidates[0];
    if (!c || !c.content || !c.content.parts) {
      const motivo = (j && j.promptFeedback && j.promptFeedback.blockReason) || (c && c.finishReason) || "vazia";
      throw new ErroIA("api", "resposta " + motivo);
    }
    return c.content.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join("");
  }
  G.lerJSON = function (t) {
    t = String(t || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
    try { return JSON.parse(t); } catch (e) {}
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new ErroIA("api", "JSON inválido");
  };

  /* Pede uma resposta em JSON. partes = [{text}] e/ou [{inlineData:{mimeType,data}}]
     Tenta o modelo principal; se o Google estiver ocupado ou no limite, usa um reserva na hora. */
  G.json = async function (sistema, partes, { temperatura = 0.3 } = {}) {
    const inicio = Date.now();
    const fila = [G.modelo()].concat(G.reservas()).filter((m, i, a) => m && a.indexOf(m) === i);
    const ordem = fila.filter((m) => !(pausados[m] > inicio)).concat(fila.filter((m) => pausados[m] > inicio));
    let principal;
    const peso = { chave: 5, limite: 4, rede: 4, ocupado: 3, tempo: 3, api: 2, modelo: 1 };
    const ocupados = [];
    const tentar = async (modelo) => {
      try { return { ok: await gerar(modelo, sistema, partes, temperatura) }; }
      catch (e) {
        if (e.tipo === "api" && e.status >= 500) e.tipo = "ocupado";
        e.modeloUsado = modelo;
        if (!principal || (peso[e.tipo] || 0) > (peso[principal.tipo] || 0)) principal = e;
        G.ultimoErro = { quando: new Date().toISOString(), modelo, tipo: e.tipo, status: e.status, msg: String(e.message || "").slice(0, 200) };
        if (e.tipo === "chave" || e.tipo === "semchave" || e.tipo === "rede") throw e;
        if (e.tipo === "limite") pausados[modelo] = Date.now() + 60000;
        else if (e.tipo === "ocupado" || e.tipo === "tempo") { pausados[modelo] = Date.now() + 20000; if (e.tipo === "ocupado") ocupados.push(modelo); }
        else if (e.tipo === "modelo") { pausados[modelo] = Date.now() + 86400000; J.store.del("gemini.revisadoEm"); setTimeout(G.revisar, 0); } // modelo aposentado: refaz a lista
        return null;
      }
    };
    /* corrida: se o modelo não responder em G.PRESSA ms, chama o próximo junto e fica com quem responder primeiro */
    const r1 = await new Promise((ok, erro) => {
      let i = 0, ativos = 0, fim = false;
      const proximo = () => {
        if (fim) return;
        if (i >= ordem.length) { if (!ativos) { fim = true; ok(null); } return; }
        const modelo = ordem[i++]; ativos++;
        const t0 = Date.now();
        const pressa = setTimeout(() => { if (ativos < 2) proximo(); }, G.PRESSA);
        tentar(modelo).then((r) => {
          clearTimeout(pressa); ativos--;
          if (fim) return;
          if (r) { fim = true; G.medida = { modelo, ms: Date.now() - t0, total: Date.now() - inicio, quando: Date.now() }; J.store.set("gemini.medida", G.medida); ok(r); }
          else proximo();
        }, (e) => { clearTimeout(pressa); ativos--; if (!fim) { fim = true; erro(e); } });
      };
      proximo();
    });
    if (r1) return r1.ok;
    /* todos ocupados ("high demand" é passageiro): espera um pouco e tenta de novo os que estavam só ocupados */
    for (const espera of [1500, 3000]) {
      if (!ocupados.length || Date.now() - inicio > 25000) break;
      await J.sleep(espera);
      const de_novo = ocupados.splice(0);
      for (const modelo of de_novo) { const t0 = Date.now(); const r = await tentar(modelo); if (r) { G.medida = { modelo, ms: Date.now() - t0, total: Date.now() - inicio, quando: Date.now() }; J.store.set("gemini.medida", G.medida); return r.ok; } }
    }
    throw principal;
  };
  /* pesquisa na internet (Google Search pelo próprio Gemini) e responde em texto curto */
  G.pesquisar = async function (pergunta) {
    const ag = J.agora();
    const corpo = {
      systemInstruction: { parts: [{ text: `Você é o Jarbas, mordomo de IA do Alison (trate-o por "senhor"). Hoje é ${ag.data}, ${ag.hora}, fuso de Brasília. Pesquise na internet e responda em português do Brasil, em no máximo 3 frases curtas, próprias para serem lidas em voz alta (sem markdown, sem links, sem listas).` }] },
      contents: [{ role: "user", parts: [{ text: pergunta }] }],
      tools: [{ google_search: {} }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 600 },
    };
    const fila = [G.modelo()].concat(G.reservas()).filter((m, i, a) => m && a.indexOf(m) === i && !/^gemini-(1\.|2\.0)/.test(m));
    let ultimo;
    for (const modelo of fila) {
      try {
        const j = await chamar(`models/${modelo}:generateContent`, corpo, { timeout: 25000 });
        const t = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map((p) => p.text || "").join("").trim();
        if (t) return t.replace(/\*\*/g, "").replace(/\[\d+\]/g, "");
      } catch (e) { ultimo = e; if (e.tipo === "chave" || e.tipo === "rede") throw e; if (e.tipo === "api" && e.status >= 500) e.tipo = "ocupado"; }
    }
    throw ultimo || new Error("sem resposta");
  };
  async function gerar(modelo, sistema, partes, temperatura) {
    const corpo = {
      systemInstruction: { parts: [{ text: sistema }] },
      contents: [{ role: "user", parts: partes }],
      generationConfig: { responseMimeType: "application/json", temperature: temperatura, maxOutputTokens: 2048 },
    };
    const chaveSP = "gemini.semPensar." + modelo;
    /* sem "pensar" demorado: resposta mais rápida e menos cota */
    if (J.store.get(chaveSP, true)) {
      if (/2\.5/.test(modelo)) corpo.generationConfig.thinkingConfig = { thinkingBudget: 0 };
      else if (/gemini-[3-9]|latest/.test(modelo)) corpo.generationConfig.thinkingConfig = { thinkingLevel: "minimal" };
    }
    let j;
    try { j = await chamar(`models/${modelo}:generateContent`, corpo, { timeout: 12000 }); }
    catch (e) {
      if (e.tipo === "api" && e.status === 400 && corpo.generationConfig.thinkingConfig) {
        delete corpo.generationConfig.thinkingConfig; J.store.set(chaveSP, false);
        j = await chamar(`models/${modelo}:generateContent`, corpo, { timeout: 12000 });
      } else throw e;
    }
    return G.lerJSON(textoDaResposta(j));
  }

  /* Voz premium: transforma texto em fala (PCM 24 kHz). Retorna {pcm: Int16Array, taxa} */
  G.falar = async function (texto, voz) {
    const corpo = {
      contents: [{ parts: [{ text: texto }] }], // só o texto: instruções de estilo eram lidas em voz alta; o tom vem da voz escolhida
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voz || "Charon" } } } },
    };
    const j = await chamar(`models/${G.modeloVoz()}:generateContent`, corpo, { timeout: 20000 });
    const p = j && j.candidates && j.candidates[0] && j.candidates[0].content && (j.candidates[0].content.parts || []).find((x) => x.inlineData);
    if (!p) throw new ErroIA("api", "sem áudio");
    const taxa = Number((p.inlineData.mimeType.match(/rate=(\d+)/) || [])[1] || 24000);
    const bin = atob(p.inlineData.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { pcm: new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2)), taxa };
  };
})(window.J);
