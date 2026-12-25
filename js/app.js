/* Jarbas · aplicativo (conversa, voz, telas, ajustes e primeira vez) */
"use strict";
(function (J) {
  const $ = J.$, el = J.el, V = J.voz, G = J.gemini, A = J.agenda, T = J.tarefas;
  const VERSAO = "1.20.1";
  const chat = $("chat"), entrada = $("entrada"), btnAcao = $("btn-acao");
  const ehIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const instalado = () => window.navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;

  /* ================= utilidades de tela ================= */
  J.ui = {};
  let toastT;
  J.ui.toast = (t) => { const e = $("toast"); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (e.hidden = true), 2600); };
  J.ui.abrirFolha = (titulo, corpo) => { $("folha-t").textContent = titulo; $("folha-corpo").replaceChildren(corpo); $("folha").hidden = false; };
  J.ui.fecharFolha = () => { $("folha").hidden = true; $("folha-corpo").replaceChildren(); };
  $("folha-x").onclick = J.ui.fecharFolha; $("folha-fundo").onclick = J.ui.fecharFolha;
  /* iPhone: ao tocar num campo do formulário, rola a folha para o campo ficar visível acima do teclado */
  const mostrarCampo = (alvo) => { const cx = document.querySelector(".folha-caixa"); if (!cx || !alvo || !cx.contains(alvo)) return; const a = alvo.getBoundingClientRect(), c = cx.getBoundingClientRect(); if (a.top < c.top + 8 || a.bottom > c.bottom - 8) cx.scrollTop += a.top - c.top - Math.max(12, (c.height - a.height) / 3); };
  $("folha").addEventListener("focusin", (e) => { if (!e.target.matches("input,textarea,select")) return; [80, 350, 700].forEach((ms) => setTimeout(() => document.activeElement === e.target && mostrarCampo(e.target), ms)); });

  let estadoAtual = "pronto";
  function estado(e) {
    estadoAtual = e || "pronto";
    const txt = { pronto: "Pronto", ouvindo: "Ouvindo…", pensando: "Pensando…", falando: "Falando…" }[estadoAtual];
    $("estado").textContent = txt; $("estado").classList.toggle("ativo", estadoAtual !== "pronto");
    $("orbe").className = "orbe" + (estadoAtual !== "pronto" ? " " + estadoAtual : "");
  }
  V.onTroca = (motivo) => bolha("jarbas", `Usando a voz do iPhone: ${motivo}. Volto para a Premium sozinho assim que der.`, "tecnico");
  V.onMuda = () => J.ui.toast("Toque na tela para ouvir a resposta, senhor.");
  V.onEstado = (falando) => { if (falando) estado("falando"); else if (estadoAtual === "falando") estado("pronto"); };

  /* ================= conversa ================= */
  let historico = J.store.get("conversa", []).filter((h) => !/^Conectado, senhor/.test(h.texto || ""));
  const salvarHist = () => J.store.set("conversa", historico.slice(-60));
  function rolar() { const t = $("tela-conversa"); requestAnimationFrame(() => { t.scrollTop = t.scrollHeight; }); }
  function bolha(de, texto, extra) { const e = el("div", { class: "msg " + de + (extra ? " " + extra : ""), text: texto }); chat.append(e); rolar(); return e; }
  function digitando() { const e = el("div", { class: "digitando", "aria-label": "Jarbas está pensando" }, el("i"), el("i"), el("i")); chat.append(e); rolar(); return e; }

  /* Jarbas diz algo: escreve, guarda e fala. Retorna quando terminar de falar. */
  /* cumprimento por período: na primeira mensagem do senhor de cada manhã, tarde e noite */
  let saudarAgora = false;
  function periodoAtual() {
    const { data, hora } = J.agora(); const h = Number(hora.slice(0, 2));
    if (h < 5) { const d = J.dObj(data); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10) + "-noite"; } // madrugada = noite anterior
    return data + (h < 12 ? "-manha" : h < 18 ? "-tarde" : "-noite");
  }
  function marcarSaudacao() {
    const p = periodoAtual();
    if (J.store.get("saudacao.periodo", "") !== p) { J.store.set("saudacao.periodo", p); saudarAgora = true; }
  }
  function dizer(texto, { falar = true, guardar = true } = {}) {
    if (saudarAgora) {
      saudarAgora = false;
      const s = `A paz de Deus, senhor, ${J.saudacao().toLowerCase()}.`;
      texto = String(texto || "").replace(/^(a\s+)?paz\s+de\s+deus[,!.]?\s*(senhor[,!.]?)?\s*/i, "").replace(/^(bom dia|boa tarde|boa noite)[,!.]?\s*(senhor[,!.]?)?\s*/i, "");
      texto = /^amém/i.test(texto) ? texto.replace(/^(amém[,!.]?\s*(senhor[,!.]?)?)\s*/i, () => `Amém! ${s} `).trim() : /^(sim|às suas ordens|pronto|estou aqui|sistemas)/i.test(texto) ? `${s} ${texto.replace(/^sim, senhor\.\s*/i, "")}`.trim() : `${s} ${texto}`.trim();
    }
    bolha("jarbas", texto);
    if (guardar) { historico.push({ de: "jarbas", texto, t: Date.now() }); salvarHist(); }
    return falar ? V.falar(texto) : Promise.resolve();
  }

  const PRONTO = ["Sim, senhor. Estou pronto.", "Às suas ordens, senhor.", "Pronto e à disposição, senhor.", "Sim, senhor. Pode falar.", "Estou aqui, senhor.", "Sistemas prontos, senhor."];
  const ANOTADO = ["Anotado, senhor.", "Feito, senhor. Está na agenda.", "Perfeito, senhor. Marcado.", "Pronto, senhor. Já está anotado."];
  let ultimaFrase = {};
  const variar = (lista, chave) => { let i; do { i = Math.floor(Math.random() * lista.length); } while (lista.length > 1 && i === ultimaFrase[chave]); ultimaFrase[chave] = i; return lista[i]; };

  /* ---------- pendências (confirmações e perguntas de lembrete) ---------- */
  let pendente = null; // {tipo:"confirmar"|"lembrete"|"cancelar", c, id, cartao}
  function encerrarCartao(p, texto, ok) {
    if (!p || !p.cartao) return;
    const b = p.cartao.querySelector(".botoes, .chips"); if (b) b.remove();
    if (p.chips) p.chips.remove();
    p.cartao.append(el("div", { class: ok ? "feito" : "cancelado", text: texto }));
    if (ok && p.tipo !== "cancelar" && p.final) p.cartao.append(el("div", { class: "botoes" }, el("button", { class: "btn", type: "button", text: "Ver na agenda", onclick: () => { A.irPara(p.final.data); mostrar("agenda"); } })));
  }
  function descartarPendente(texto) { if (pendente) { encerrarCartao(pendente, texto || "Substituído", false); if (pendente.chips) pendente.chips.remove(); pendente = null; } }

  const ICO = {
    dia: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
    hora: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    sino: '<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
    local: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    pasta: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  };
  function detalhes(c) {
    const d = el("div", { class: "det" });
    const add = (ico, txt) => { if (txt) d.append(el("span", { html: ICO[ico] }), el("span", { text: txt })); };
    add("dia", J.rotuloDiaLongo(c.data)); add("hora", c.diaInteiro ? "Dia inteiro" : `${J.fmtH(c.inicio)} até ${J.fmtH(c.fim)}`);
    add("local", c.local); add("pasta", c.calendario); add("sino", c.lembrete == null ? "" : J.rotuloAvisos(c).replace(/^aviso/, "Aviso").replace(/^sem/, "Sem"));
    return d;
  }
  function cartao(c, { titulo, perigo, botoes, alerta }) {
    const k = el("div", { class: "cartao" + (perigo ? " perigo" : "") }, el("div", { class: "tt", text: titulo || c.titulo }), detalhes(c));
    if (alerta) k.append(el("p", { class: "alerta", text: alerta }));
    if (botoes) k.append(el("div", { class: "botoes" }, botoes));
    chat.append(k); rolar(); return k;
  }

  function pedirConfirmacao(c, id, porVoz) {
    descartarPendente();
    const cf = A.conflitos(c, id);
    const alerta = cf.length ? `Atenção: nesse horário o senhor já tem ${cf.map((o) => `${o.titulo} (${J.rotuloHora(o)})`).join(", ")}.` : "";
    const p = { tipo: "confirmar", c, id };
    p.cartao = cartao(c, { alerta, botoes: [el("button", { class: "btn", type: "button", text: "Cancelar", onclick: () => recusar() }), el("button", { class: "btn primario", type: "button", text: id ? "Salvar alteração" : "Confirmar", onclick: () => confirmar() })] });
    pendente = p;
    const lem = (c.lembrete == null ? "" : c.lembrete === -1 ? ", sem aviso" : `, com ${J.rotuloAvisos(c)}`) + (c.alarme && c.lembrete !== -1 ? ", tocando como alarme" : "");
    const quando = c.repetir ? `${A.rotuloRepetir(c)}${c.diaInteiro ? "" : ", às " + J.fmtH(c.inicio)}, ${c.ate ? "a partir de " + J.diaFrase(c.data) : "começando " + J.diaFrase(c.data) + ", sem data para terminar"}` : `${J.diaFrase(c.data)}, ${c.diaInteiro ? "o dia inteiro" : "às " + J.fmtH(c.inicio)}`;
    const frase = id ? `Vou alterar para ${c.titulo}, ${quando}${lem}. Confirma, senhor?`
      : `Vou marcar ${c.titulo}, ${quando}${lem}. ${alerta ? alerta + " " : ""}Confirma, senhor?`;
    return dizer(frase).then(() => porVoz && ouvirDeNovo());
  }
  function perguntarLembrete(c, id, porVoz) {
    descartarPendente();
    const p = { tipo: "lembrete", c, id };
    p.cartao = cartao(c, {});
    const chips = el("div", { class: "chips" });
    [["Na hora", "na hora"], ["15 min antes", "15 minutos antes"], ["30 min antes", "30 minutos antes"], ["1 hora antes", "1 hora antes"], ["1 dia antes", "1 dia antes"], ["Sem aviso", "sem lembrete"]]
      .forEach(([r, v]) => chips.append(el("button", { class: "chip", type: "button", text: r, onclick: () => enviarTexto(v) })));
    chat.append(chips); p.chips = chips; rolar();
    pendente = p;
    return dizer("Quanto tempo antes o senhor deseja que eu o lembre?").then(() => porVoz && ouvirDeNovo());
  }
  /* tarefa com horário e sem aviso definido: pergunta igual ao agendamento */
  function perguntarLembreteTarefa(t, porVoz) {
    descartarPendente();
    const prim = T.proxima(t) || { data: t.prazo, hora: t.hora };
    const c = { titulo: t.titulo, data: prim.data, inicio: prim.hora || t.hora, fim: "", diaInteiro: false, local: "" };
    const p = { tipo: "lembrete", c, tarefa: t };
    p.cartao = el("div", { class: "cartao" }, el("div", { class: "tt", text: "Tarefa: " + t.titulo }), el("p", { class: "fraco", text: (t.repetir ? "🔁 " : "") + T.rotuloPrazo(t, true) }));
    chat.append(p.cartao);
    const chips = el("div", { class: "chips" });
    [["Na hora", "na hora"], ["5 min antes", "5 minutos antes"], ["15 min antes", "15 minutos antes"], ["30 min antes", "30 minutos antes"], ["1 hora antes", "1 hora antes"], ["Sem aviso", "sem lembrete"]]
      .forEach(([r, v]) => chips.append(el("button", { class: "chip", type: "button", text: r, onclick: () => enviarTexto(v) })));
    chat.append(chips); p.chips = chips; rolar();
    pendente = p;
    const varias = (t.horas || []).length > 1 || t.repetir;
    return dizer(`Quanto tempo antes${varias ? " de cada horário" : ""} o senhor deseja que eu o lembre?`).then(() => porVoz && ouvirDeNovo());
  }
  /* frase do aviso de uma tarefa já salva */
  function fraseAvisoTarefa(t) {
    if (!t.prazo || t.lembrete === -1 || (!t.repetir && t.prazo < J.agora().data)) return "";
    const cada = (t.horas || []).length > 1 || t.repetir;
    if (!(t.horas || []).length) return t.repetir ? " Aviso o senhor às 9h de cada dia." : " Aviso o senhor às 9h do dia.";
    const l = t.lembrete == null ? [0] : J.listaLembretes(t.lembrete);
    if (l.join() === "0") return (t.horas || []).length > 1 ? " Aviso o senhor na hora, em cada horário." : t.repetir ? ` Aviso o senhor às ${J.fmtH(t.horas[0])}, em cada dia.` : " Aviso o senhor na hora.";
    return ` Aviso o senhor ${J.rotuloLembrete(t.lembrete).replace(/^avisos? /, "")}${cada ? " de cada horário" : ""}.`;
  }
  function falaTarefaSalva(t, extra) {
    const onde = t.lista ? ` na lista ${(T.lista_(t.lista) || T.GERAL).nome}` : "";
    focar("tarefa", t.id);
    const quando = t.prazo ? ", " + (t.repetir ? T.rotuloFala(t) : "para " + T.rotuloPrazo(t, true)) : "";
    return `${extra || ""}Anotado, senhor: ${T.textoItem(t)}${onde}${quando}.${fraseAvisoTarefa(t)}`;
  }
  function pedirCancelamento(alvo, porVoz) {
    descartarPendente();
    const p = { tipo: "cancelar", c: alvo, id: alvo.id };
    p.cartao = cartao(alvo, { perigo: true, botoes: [el("button", { class: "btn", type: "button", text: "Manter", onclick: () => recusar() }), el("button", { class: "btn perigo", type: "button", text: "Desmarcar", onclick: () => confirmar() })] });
    pendente = p;
    return dizer(alvo.repetir ? `Deseja que eu desmarque ${alvo.titulo} de ${A.rotuloRepetir(alvo)}, todas as próximas vezes?` : `Deseja que eu desmarque ${alvo.titulo}, ${J.diaFrase(alvo.data)}${alvo.diaInteiro ? "" : ", às " + J.fmtH(alvo.inicio)}?`).then(() => porVoz && ouvirDeNovo());
  }
  function pedirCancelamentoVarios(alvos, porVoz) {
    descartarPendente();
    alvos.sort((a, b) => (a.data + (a.inicio || "")).localeCompare(b.data + (b.inicio || "")));
    /* dia de uma série: tira só aquele dia; compromisso comum ou série inteira: apaga */
    const p = { tipo: "cancelar", alvos: alvos.map((a) => ({ id: a.id, data: a.data, so: !!a.serie })), ids: alvos.map((a) => a.id), c: alvos[0] };
    const um = alvos.length === 1;
    const k = el("div", { class: "cartao perigo" }, el("div", { class: "tt", text: um ? `Desmarcar ${alvos[0].titulo}` : `Desmarcar ${alvos.length} compromissos` }));
    const ul = el("div", { class: "det" });
    alvos.forEach((a) => ul.append(el("span", { html: ICO.dia }), el("span", { text: `${J.rotuloDia(a.data)}${a.diaInteiro ? ", dia inteiro" : ", " + J.fmtH(a.inicio)} · ${a.titulo}${a.serie ? " (só este dia)" : ""}` })));
    k.append(ul, el("div", { class: "botoes" }, el("button", { class: "btn", type: "button", text: "Manter", onclick: () => recusar() }), el("button", { class: "btn perigo", type: "button", text: um ? "Desmarcar" : `Desmarcar os ${alvos.length}`, onclick: () => confirmar() })));
    chat.append(k); rolar(); p.cartao = k;
    pendente = p;
    const mesmoDia = alvos.every((a) => a.data === alvos[0].data);
    if (um) return dizer(`Desmarco só ${alvos[0].titulo} de ${J.diaFrase(alvos[0].data)}? Os outros dias continuam marcados.`).then(() => porVoz && ouvirDeNovo());
    const nomes = alvos.length <= 4 ? ": " + alvos.map((a) => a.titulo + (a.diaInteiro ? "" : " às " + J.fmtH(a.inicio))).join(", ") : "";
    return dizer(`Realmente deseja desmarcar os ${alvos.length} compromissos${mesmoDia ? " de " + J.diaFrase(alvos[0].data) : ""}${nomes}?`).then(() => porVoz && ouvirDeNovo());
  }
  function confirmar() {
    const p = pendente; if (!p) return dizer(variar(PRONTO, "pronto"));
    pendente = null;
    if (p.tipo === "apagarLista") { const l = T.lista_(p.id); T.removerLista(p.id); encerrarCartao(p, "Apagada ✓", true); return dizer(`Pronto, senhor. Apaguei a lista ${l ? l.nome : ""}.`); }
    if (p.tipo === "apagarContato") { J.contatos.remover(p.id); encerrarCartao(p, "Apagado ✓", true); return dizer("Contato apagado, senhor."); }
    if (p.tipo === "apagarTarefas") { p.ids.forEach((i) => T.remover(i)); encerrarCartao(p, p.ids.length === 1 ? "Apagada ✓" : `${p.ids.length} apagadas ✓`, true); J.vibrar(15); return dizer(p.ids.length === 1 ? "Apagada, senhor." : `Pronto, senhor. Apaguei as ${p.ids.length} tarefas.`); }
    if (p.tipo === "cancelar" && p.alvos) { p.alvos.forEach((x) => (x.so ? A.pular(x.id, x.data) : A.remover(x.id))); encerrarCartao(p, p.ids.length === 1 ? "Desmarcado ✓" : `${p.ids.length} desmarcados ✓`, true); J.vibrar(15); return dizer(p.ids.length === 1 ? (p.alvos[0].so ? "Desmarcado só nesse dia, senhor. Os outros continuam." : "Desmarcado, senhor.") : `Pronto, senhor. Desmarquei os ${p.ids.length} compromissos.`).then(oferecerCalendario); }
    if (p.tipo === "cancelar") { A.remover(p.id); encerrarCartao(p, "Desmarcado ✓", true); return dizer("Desmarcado, senhor.").then(oferecerCalendario); }
    if (p.tipo === "lembrete") { pendente = p; return dizer("Antes, senhor: quanto tempo antes devo lembrá-lo?"); }
    p.final = p.id ? A.alterar(p.id, p.c) : A.salvar(p.c);
    if (!p.final) { encerrarCartao(p, "Esse compromisso não existe mais.", false); return dizer("Esse compromisso não está mais na agenda, senhor."); }
    A.irPara(p.final.data);
    encerrarCartao(p, p.id ? "Alterado ✓" : "Anotado ✓", true);
    J.vibrar(15);
    const fala = dizer(p.id ? "Alterado, senhor." : variar(ANOTADO, "anotado"));
    if (p.final.alarme) fala.then(() => oferecerAlarme(p.final, true));
    fala.then(oferecerCalendario);
    if (!J.avisos.ativo() && !J.store.get("dica.ntfy")) { J.store.set("dica.ntfy", true); bolha("jarbas", "Dica: para o lembrete tocar mesmo com o Jarbas fechado e a tela bloqueada, ative em Ajustes › Lembretes.", "tecnico"); }
    return fala;
  }
  function recusar() {
    const p = pendente; if (!p) return dizer("Perfeitamente, senhor.");
    pendente = null; encerrarCartao(p, ["cancelar", "apagarTarefas", "apagarLista", "apagarContato", "tirarLembrete"].includes(p.tipo) ? "Mantido" : p.tarefa ? "Não anotada" : "Não marcado", false);
    if (p.tarefa) return dizer("Tudo bem, senhor, não anotei.");
    return dizer(["cancelar", "apagarTarefas", "apagarLista", "apagarContato", "tirarLembrete"].includes(p.tipo) ? "Perfeitamente, senhor. Deixei como estava." : "Tudo bem, senhor, não marquei.");
  }

  /* "daqui a 30 s" e "às 22h50" -> minutos antes do início do compromisso */
  function avisosExtras(c, daqui, em) {
    const lista = [];
    if (!A.valido(c)) return lista;
    const inicio = J.instante(c.data, c.diaInteiro ? "08:00" : c.inicio), agora = Date.now();
    (Array.isArray(daqui) ? daqui : daqui != null ? [daqui] : []).map(Number).filter((s) => s > 0).forEach((s) => { let alvo = agora + s * 1000; if (s >= 120) alvo = Math.round(alvo / 60000) * 60000; lista.push((inicio - alvo) / 60000); });
    (Array.isArray(em) ? em : em ? [em] : []).forEach((t) => { const m = String(t).match(/(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/); if (m) lista.push((inicio - J.instante(m[1], m[2])) / 60000); });
    return lista.filter((m) => m >= 0).map((m) => Math.round(m * 1000) / 1000);
  }
  /* "me avisa a cada 1 hora até a reunião" -> avisos de agora até o início */
  function aCada(c, min) {
    min = Number(min); if (!(min > 0) || !A.valido(c)) return [];
    const inicio = J.instante(c.data, c.diaInteiro ? "08:00" : c.inicio), agora = Date.now(), out = [];
    const base = Math.ceil((agora + min * 60000) / 60000) * 60000; // minuto cheio
    for (let t = base; t < inicio && out.length < 48; t += min * 60000) out.push(Math.round((t - agora) / 1000));
    return out;
  }
  /* texto do pedido (digitado ou transcrito do áudio) */
  const textoPedido = (r) => String(r._texto || r.transcricao || "");
  /* trocar = ele só falou de avisos com dia e hora: eles substituem o que a IA pôs em "lembrete" (não somam) */
  function juntarAvisos(c, extras, trocar) {
    if (!extras.length) return;
    const atual = trocar || c.lembrete == null || c.lembrete === -1 ? [] : J.listaLembretes(c.lembrete);
    c.lembrete = A.normalizarLembrete(atual.concat(extras));
  }

  /* todos os compromissos de um período (o app conta, não a IA) */
  const semAcento = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const GENERICOS = /^(reuni(ao|oes)|compromissos?|eventos?|agenda|tudo|todos?|todas?|marcac(ao|oes))$/;
  function filtrarAgenda(f) {
    const de = f.de, ate = f.ate && f.ate >= f.de ? f.ate : f.de;
    let termo = semAcento(f.termo).trim(); if (GENERICOS.test(termo)) termo = "";
    return A.expandir(de, ate).filter((c) => (!termo || semAcento(c.titulo + " " + c.local).includes(termo.replace(/s$/, ""))))
      .sort((a, b) => (a.data + (a.inicio || "00:00")).localeCompare(b.data + (b.inicio || "00:00")));
  }
  function fraseperiodo(f, inicial) {
    const de = f.de, ate = f.ate && f.ate >= f.de ? f.ate : f.de;
    let t = de === ate ? J.diaFrase(de) : `de ${J.diaFrase(de)} até ${J.diaFrase(ate)}`;
    if (de === ate && !/^(hoje|amanh)/i.test(t)) t = "em " + t;
    return inicial ? t[0].toUpperCase() + t.slice(1) : t;
  }

  function tarefasAlvo(r, status) {
    const ids = [...new Set([].concat(Array.isArray(r.ids) ? r.ids : [], r.id ? [r.id] : []))];
    if (r.filtro && (r.filtro.de || r.filtro.status || r.filtro.termo || r.filtro.atrasadas || r.filtro.semPrazo || r.filtro.lista)) return T.filtrar(Object.assign({ status }, r.filtro));
    return ids.map((i) => T.obter(i)).filter(Boolean);
  }
  function pedirApagarTarefas(alvos, porVoz) {
    descartarPendente();
    const p = { tipo: "apagarTarefas", ids: alvos.map((t) => t.id), c: { titulo: alvos[0].titulo } };
    if (alvos.length === 1) focar("tarefa", alvos[0].id);
    const k = el("div", { class: "cartao perigo" }, el("div", { class: "tt", text: alvos.length === 1 ? "Apagar tarefa" : `Apagar ${alvos.length} tarefas` }));
    const ul = el("div", { class: "det" });
    alvos.forEach((t) => ul.append(el("span", { text: t.feita ? "✓" : "○" }), el("span", { text: t.titulo + (t.prazo ? " · " + T.rotuloPrazo(t, true) : "") })));
    k.append(ul, el("div", { class: "botoes" }, el("button", { class: "btn", type: "button", text: "Manter", onclick: () => recusar() }), el("button", { class: "btn perigo", type: "button", text: alvos.length === 1 ? "Apagar" : `Apagar as ${alvos.length}`, onclick: () => confirmar() })));
    chat.append(k); rolar(); p.cartao = k; pendente = p;
    const nomes = alvos.length <= 4 ? ": " + alvos.map((t) => t.titulo).join(", ") : "";
    return dizer(alvos.length === 1 ? `Realmente deseja apagar a tarefa ${alvos[0].titulo}?` : `Realmente deseja apagar as ${alvos.length} tarefas${nomes}?`).then(() => porVoz && ouvirDeNovo());
  }

  /* só os LEMBRETES (avisos que vão tocar) de um dia: avisos de compromissos, de tarefas com hora e os repetidos */
  function avisosEntre(ini, fim) {
    const out = [];
    const dIni = new Date(ini - 3 * 3600000).toISOString().slice(0, 10);
    A.expandir(J.addDias(dIni, -1), J.addDias(dIni, 60)).forEach((c) => {
      const base = J.instante(c.data, c.diaInteiro ? "08:00" : c.inicio);
      J.listaLembretes(c.lembrete).forEach((m) => {
        const t = base - m * 60000; if (t < ini || t >= fim) return;
        const diaT = new Date(t - 3 * 3600000).toISOString().slice(0, 10);
        const quando = c.diaInteiro ? (c.data === diaT ? "" : J.diaFrase(c.data)) : m === 0 ? "" : c.data === diaT ? "às " + J.fmtH(c.inicio) : J.diaFrase(c.data) + " às " + J.fmtH(c.inicio);
        out.push({ t, txt: c.titulo + (quando ? ` (compromisso ${quando})` : "") });
      });
    });
    T.comoCompromissos(J.addDias(dIni, -1), J.addDias(new Date(fim - 3 * 3600000).toISOString().slice(0, 10), 1)).filter((c) => !c.semHora).forEach((c) => {
      const base = J.instante(c.data, c.inicio);
      J.listaLembretes(c.lembrete).forEach((m) => { const t = base - m * 60000; if (t >= ini && t < fim) out.push({ t, txt: (c.ehLista ? "lista " : "") + c.titulo }); });
    });
    return out.sort((a, b) => a.t - b.t);
  }
  const hDe = (t) => J.fmtH(new Date(t - 3 * 3600000).toISOString().slice(11, 16));
  function lembretesDia(dia) {
    const hoje = J.agora().data, agora = Date.now();
    const nomeDia = dia === hoje ? "hoje" : dia === J.addDias(hoje, 1) ? "amanhã" : J.diaFrase(dia);
    const ini = Math.max(J.instante(dia, "00:00"), dia === hoje ? agora - 60000 : 0), fim = J.instante(dia, "00:00") + 86400000;
    const l = avisosEntre(ini, fim);
    const ps = J.periodicos.lista().filter((p) => p.fim >= ini && p.inicio < fim);
    const partes = [];
    if (l.length) partes.push(l.map((x) => `às ${hDe(x.t)}, ${x.txt}`).join(";\n"));
    ps.forEach((p) => { const prox = J.periodicos.vezes(p).find((t) => t >= ini); partes.push(`${p.titulo}, ${J.periodicos.descrever(p)}${prox ? " (o próximo às " + hDe(prox) + ")" : ""}`); });
    const n = l.length + ps.length;
    if (n) return `${nomeDia.charAt(0).toUpperCase() + nomeDia.slice(1)} o senhor ${dia === hoje ? "ainda " : ""}tem ${n === 1 ? "1 lembrete" : n + " lembretes"}:\n${partes.join(";\n")}.`;
    /* nada: diz qual é o próximo */
    const prox = avisosEntre(fim, fim + 30 * 86400000)[0];
    return `O senhor não tem ${dia === hoje ? "mais " : ""}lembretes para ${nomeDia}.${prox ? ` O próximo é ${J.diaFrase(new Date(prox.t - 3 * 3600000).toISOString().slice(0, 10))} às ${hDe(prox.t)}: ${prox.txt}.` : ""}`;
  }

  /* tudo de um dia: compromissos, avisos que tocam nele, tarefas, listas e lembretes repetidos */
  function resumoDia(dia, semTarefas) {
    const hoje = J.agora().data, agora = Date.now();
    const nomeDia = dia === hoje ? "hoje" : dia === J.addDias(hoje, 1) ? "amanhã" : J.diaFrase(dia);
    const partes = [];
    const comps = A.expandir(dia, dia);
    if (comps.length) partes.push(`${comps.length === 1 ? "1 compromisso" : comps.length + " compromissos"}:\n${comps.map((c) => `${c.diaInteiro ? "o dia inteiro" : "às " + J.fmtH(c.inicio)}, ${c.titulo}`).join(";\n")}`);
    /* avisos que tocam nesse dia (inclusive de compromissos de outros dias) */
    const ini = J.instante(dia, "00:00"), fim = ini + 86400000;
    const avisos = [];
    A.expandir(dia, J.addDias(dia, 60)).forEach((c) => {
      const base = J.instante(c.data, c.diaInteiro ? "08:00" : c.inicio);
      J.listaLembretes(c.lembrete).forEach((m) => { const t = base - m * 60000; if (t >= ini && t < fim && (dia !== hoje || t >= agora - 60000) && c.data !== dia) avisos.push({ t, txt: `${c.titulo} (${J.diaFrase(c.data)}${c.diaInteiro ? "" : " às " + J.fmtH(c.inicio)})` }); });
    });
    if (avisos.length) partes.push(`${avisos.length === 1 ? "1 aviso" : avisos.length + " avisos"} de compromissos futuros:\n${avisos.sort((a, b) => a.t - b.t).map((x) => `às ${J.fmtH(new Date(x.t - 3 * 3600000).toISOString().slice(11, 16))}, ${x.txt}`).join(";\n")}`);
    const tarefas = semTarefas ? [] : T.filtrar({ status: "pendentes", de: dia, ate: dia });
    if (tarefas.length) partes.push(`${tarefas.length === 1 ? "1 tarefa" : tarefas.length + " tarefas"}:\n${tarefas.map(textoTarefaDia(dia)).join(";\n")}`);
    const listas = T.listas().filter((l) => l.data === dia);
    if (listas.length) partes.push(`${listas.length === 1 ? "a lista" : "as listas"} ${listas.map((l) => l.nome + (l.hora ? " às " + J.fmtH(l.hora) : "")).join(" e ")}`);
    if (dia === hoje) { const ps = J.periodicos.lista(); if (ps.length) partes.push(`${ps.length === 1 ? "1 lembrete repetido" : ps.length + " lembretes repetidos"}: ${ps.map((p) => `${p.titulo}, ${J.periodicos.descrever(p)}`).join("; ")}`); }
    if (!partes.length) return semTarefas ? "" : `Nada para ${nomeDia}, senhor: nenhum compromisso, aviso ou tarefa.`;
    return `Para ${nomeDia}, o senhor tem ${partes.join(".\nE também ")}.`;
  }

  /* uma tarefa na fala do dia: atrasada, ou com os horários dela */
  const textoTarefaDia = (dia) => (t) => {
    const hoje = J.agora().data;
    if (!t.repetir && t.prazo < hoje) return T.textoItem(t) + " (atrasada)";
    const hs = t.repetir ? T.vezes(t, dia, dia).filter((x) => x.t > (t.feitoAte || 0) && x.hora).map((x) => x.hora) : t.horas || [];
    const h = hs.length ? " às " + (hs.length === 1 ? J.fmtH(hs[0]) : hs.slice(0, -1).map(J.fmtH).join(", ") + " e " + J.fmtH(hs[hs.length - 1])) : "";
    return (t.importante ? "★ " : "") + T.textoItem(t) + h + (t.lista ? ` (${(T.lista_(t.lista) || T.GERAL).nome})` : "");
  };
  /* "o que tenho pra hoje": primeiro as tarefas marcadas para hoje; se não houver nenhuma,
     digo as categorias com pendentes e pergunto se fala uma por uma, todas ou uma específica */
  async function tarefasDoDia(dia, antes, porVoz) {
    const hoje = J.agora().data;
    const nomeDia = dia === hoje ? "hoje" : dia === J.addDias(hoje, 1) ? "amanhã" : J.diaFrase(dia);
    const doDia = T.filtrar({ status: "pendentes", de: dia, ate: dia });
    if (doDia.length) {
      const fr = `${nomeDia.charAt(0).toUpperCase() + nomeDia.slice(1)} o senhor tem ${doDia.length === 1 ? "1 tarefa" : doDia.length + " tarefas"}:\n${doDia.map(textoTarefaDia(dia)).join(";\n")}.`;
      return dizer(antes ? antes + "\n\nE " + fr.charAt(0).toLowerCase() + fr.slice(1) : fr);
    }
    const gs = gruposTarefas({ status: "pendentes" });
    const semNada = `Para ${nomeDia} o senhor não tem nenhuma tarefa definida`;
    if (!gs.length) return dizer((antes ? antes + "\n\n" : "") + semNada + ", e não há tarefas pendentes. Tudo em dia, senhor.");
    const intro = (antes ? antes + "\n\n" : "") + semNada + ", mas tem";
    return perguntarCategorias({ status: "pendentes" }, gs, porVoz, intro);
  }

  /* ---------- executar a decisão do cérebro ---------- */
  /* ---------- tarefas por categoria (as listas são as categorias) ---------- */
  function gruposTarefas(f) {
    const l = T.filtrar(Object.assign({}, f, { lista: "" }));
    const ordem = [T.GERAL].concat(T.listas());
    return ordem.map((x) => ({ id: x.id || "", nome: x.nome, compras: x.tipo === "compras", itens: l.filter((t) => (t.lista || "") === (x.id || "")) })).filter((g) => g.itens.length);
  }
  const eOu = (a, j = "e") => (a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + ` ${j} ` + a[a.length - 1]);
  function textoGrupo(g) {
    const n = g.itens.length;
    const itens = g.itens.map((t) => `${t.importante ? "★ " : ""}${T.textoItem(t)}${!g.compras && t.prazo ? " (" + T.rotuloPrazo(t) + ")" : ""}`);
    return g.compras ? `Em ${g.nome}, ${n === 1 ? "falta 1 item" : "faltam " + n + " itens"}:\n${itens.join(";\n")}.`
      : `Em ${g.nome}, ${n === 1 ? "1 tarefa" : n + " tarefas"}:\n${itens.join(";\n")}.`;
  }
  function chipsCategorias(p, restantes) {
    if (p.chips) p.chips.remove();
    const chips = el("div", { class: "chips" });
    const add = (rot, val) => chips.append(el("button", { class: "chip", type: "button", text: rot, onclick: () => enviarTexto(val) }));
    if (restantes.length > 1) add(p.falados.length ? "Todas as outras" : "Todas de uma vez", "todas");
    if (!p.falados.length) add("Uma por uma", "uma por uma");
    restantes.forEach((g) => add(g.nome, g.nome));
    if (p.falados.length) add("Só isso", "só isso");
    chat.append(chips); p.chips = chips; rolar();
  }
  /* "O senhor tem 6 tarefas em 3 categorias: ... Prefere que eu fale todas de uma vez, uma por vez, ou alguma específica?" */
  function perguntarCategorias(f, gs, porVoz, intro) {
    descartarPendente();
    const p = { tipo: "categorias", f: Object.assign({}, f, { lista: "" }), falados: [], nomes: gs.map((g) => ({ id: g.id, nome: g.nome })) };
    pendente = p; chipsCategorias(p, gs);
    const total = gs.reduce((s, g) => s + g.itens.length, 0);
    const periodo = f.de ? " " + fraseperiodo(f) : "";
    const cats = eOu(gs.map((g) => `${g.nome}, com ${g.itens.length}`));
    if (intro) {
      if (gs.length === 1) return dizer(`${intro} ${total === 1 ? "1 tarefa pendente" : total + " tarefas pendentes"} em ${gs[0].nome}. Deseja que eu fale, senhor?`).then(() => porVoz && ouvirDeNovo());
      return dizer(`${intro} ${total} tarefas pendentes em ${gs.length} categorias: ${cats}. Quer que eu fale uma por uma, para o senhor escolher qual fazer primeiro, todas de uma vez, ou alguma categoria específica?`).then(() => porVoz && ouvirDeNovo());
    }
    return dizer(`O senhor tem ${total} tarefas pendentes${periodo}, em ${gs.length} categorias: ${cats}. Prefere que eu fale todas de uma vez, uma categoria por vez, ou alguma categoria específica?`).then(() => porVoz && ouvirDeNovo());
  }
  /* depois de falar uma categoria: pergunta se quer ouvir mais alguma */
  function maisCategorias(f, falada, porVoz, p) {
    const base = Object.assign({}, f, { lista: "" });
    p = p || { tipo: "categorias", f: base, falados: [] };
    if (falada && !p.falados.includes(falada.id || "")) p.falados.push(falada.id || "");
    const restantes = gruposTarefas(p.f).filter((g) => !p.falados.includes(g.id));
    if (!restantes.length) { if (pendente === p) { if (p.chips) p.chips.remove(); pendente = null; } return; }
    if (pendente !== p) descartarPendente();
    p.nomes = restantes.map((g) => ({ id: g.id, nome: g.nome }));
    pendente = p; chipsCategorias(p, restantes);
    const frase = p.modo === "seq" ? `Deseja ouvir a próxima, ${restantes[0].nome}?`
      : restantes.length === 1 ? `Deseja ouvir também ${restantes[0].nome}, senhor?`
      : `Deseja ouvir mais alguma categoria, senhor? Ainda tem ${eOu(restantes.map((g) => g.nome))}.`;
    return dizer(frase).then(() => porVoz && ouvirDeNovo());
  }
  async function escolherCategoria(r, porVoz) {
    const p = pendente && pendente.tipo === "categorias" ? pendente : null;
    if (!p) return dizer("Pois não, senhor. Diga, por exemplo: quais são minhas tarefas.");
    const restantes = gruposTarefas(p.f).filter((g) => !p.falados.includes(g.id));
    const fim = () => { if (p.chips) p.chips.remove(); if (pendente === p) pendente = null; };
    let e = String(r.escolha || "").trim() || "qual";
    if (!restantes.length) { fim(); return dizer("Já falei todas as categorias, senhor."); }
    /* a IA pode mandar o nome da categoria: acho o id */
    if (!["todas", "uma_por_uma", "sim", "nao", "qual", "geral"].includes(e)) {
      const g = restantes.find((x) => x.id === e) || restantes.find((x) => J.semAcento(x.nome) === J.semAcento(e)) || restantes.find((x) => J.semAcento(e).includes(J.semAcento(x.nome)) || J.semAcento(x.nome).includes(J.semAcento(e)));
      if (!g) { const ja = gruposTarefas(p.f).find((x) => J.semAcento(x.nome) === J.semAcento(e) || x.id === e); if (ja) e = ja.id; else { await dizer(`Não encontrei essa categoria, senhor. Tenho ${eOu(restantes.map((x) => x.nome), "e")}.`); return porVoz && ouvirDeNovo(); } }
      else e = g.id;
    }
    if (e === "geral") e = "";
    if (e === "nao") { fim(); return dizer("Perfeitamente, senhor."); }
    if (e === "todas") { fim(); return dizer(restantes.map(textoGrupo).join("\n\n")); }
    if (e === "qual" || (e === "sim" && p.modo !== "seq" && restantes.length > 1)) { await dizer(`Qual delas, senhor? ${eOu(restantes.map((x) => x.nome), "ou")}?`); return porVoz && ouvirDeNovo(); }
    if (e === "uma_por_uma") p.modo = "seq";
    const g = e === "sim" || e === "uma_por_uma" ? restantes[0] : gruposTarefas(p.f).find((x) => x.id === e);
    if (!g) { fim(); return dizer("Essa categoria não tem tarefas pendentes, senhor."); }
    if (g.id) T.mostrarLista(g.id);
    await dizer(textoGrupo(g));
    return maisCategorias(p.f, g, porVoz, p);
  }

  /* ---------- tirar só o lembrete (a tarefa/compromisso continua) ---------- */
  /* o último item que ele mexeu ou que o Jarbas citou: "esse lembrete" é dele */
  let foco = J.store.get("foco", null);
  function focar(tipo, id) { foco = id ? { tipo, id, t: Date.now() } : null; J.store.set("foco", foco); }
  function ctxLembretes() {
    const hoje = J.agora().data, P = J.periodicos;
    const nomeL = (id) => (id ? (T.lista_(id) || {}).nome || "" : "");
    const focoP = pendente && pendente.tipo === "apagarTarefas" ? pendente.ids.map((id) => ({ tipo: "tarefa", id }))
      : pendente && pendente.tipo === "cancelar" && pendente.id ? [{ tipo: "compromisso", id: pendente.id }]
      : pendente && pendente.tipo === "cancelar" && pendente.alvos ? [...new Set(pendente.alvos.map((x) => x.id))].map((id) => ({ tipo: "compromisso", id }))
      : pendente && pendente.tipo === "apagarLista" ? [{ tipo: "lista", id: pendente.id }]
      : foco && Date.now() - foco.t < 2 * 3600000 ? [{ tipo: foco.tipo, id: foco.id }] : [];
    return {
      tarefas: T.pendentes().map((t) => ({ id: t.id, titulo: t.titulo, lista: nomeL(t.lista), temAviso: !!t.prazo && t.lembrete !== -1 && (!!t.repetir || t.prazo >= hoje) })),
      listas: T.listas().map((l) => ({ id: l.id, titulo: l.nome, temAviso: !!l.data && l.lembrete !== -1 && (l.data >= hoje || !!l.repetir) })),
      compromissos: A.lista().filter((c) => c.repetir || c.data >= hoje).map((c) => ({ id: c.id, titulo: c.titulo, temAviso: c.lembrete !== -1 })),
      periodicos: P ? P.lista().map((p) => ({ id: p.id, titulo: p.titulo })) : [],
      foco: focoP,
      recentes: historico.slice(-6, -1).reverse().map((h) => h.texto || ""),
      forcar: !!(pendente && pendente.tipo === "tirarLembrete"),
      candidatos: pendente && pendente.tipo === "tirarLembrete" ? pendente.candidatos : undefined,
    };
  }
  function tirarLembreteLocal(texto) {
    if (!texto || (pendente && ["lembrete", "categorias", "confirmar"].includes(pendente.tipo))) return null;
    return J.cerebro.tirarLembrete(texto, ctxLembretes());
  }
  async function tirarLembretes(r, porVoz) {
    const P = J.periodicos;
    let alvos = Array.isArray(r.alvos) ? r.alvos.slice() : [];
    /* da IA: ids soltos -> descubro o que é cada um */
    [].concat(Array.isArray(r.ids) ? r.ids : [], r.id ? [r.id] : []).forEach((id) => {
      const tipo = T.obter(id) ? "tarefa" : A.obter(id) ? "compromisso" : P && P.obter(id) ? "periodico" : T.lista_(id) && id ? "lista" : null;
      if (tipo && !alvos.some((a) => a.id === id)) alvos.push({ tipo, id });
    });
    const p0 = pendente;
    if (!alvos.length) {
      const cands = r.candidatos || [];
      if (!cands.length) { await dizer(resp0(r) || "Não há nenhum lembrete ativo, senhor."); return; }
      descartarPendente();
      const chips = el("div", { class: "chips" });
      cands.forEach((c) => chips.append(el("button", { class: "chip", type: "button", text: c.titulo, onclick: () => enviarTexto(c.titulo) })));
      chat.append(chips); rolar();
      pendente = { tipo: "tirarLembrete", candidatos: cands, chips, c: { titulo: "" } };
      const nomes = cands.map((c) => c.titulo);
      return dizer(`De qual, senhor? ${nomes.length > 1 ? nomes.slice(0, -1).join(", ") + " ou " + nomes[nomes.length - 1] : nomes[0]}?`).then(() => porVoz && ouvirDeNovo());
    }
    if (p0) { pendente = null; if (p0.chips) p0.chips.remove(); encerrarCartao(p0, p0.tipo === "tirarLembrete" ? "✓" : "Mantido, só sem lembrete", true); }
    const frases = [];
    alvos.forEach((a) => {
      if (a.tipo === "tarefa") {
        const t = T.obter(a.id); if (!t) return;
        const tinha = t.prazo && t.lembrete !== -1;
        const n = T.alterar(t.id, { lembrete: -1 });
        focar("tarefa", t.id);
        const onde = n.lista ? ` na lista ${(T.lista_(n.lista) || T.GERAL).nome}` : "";
        const quando = n.prazo ? ", " + T.rotuloFala(n) : "";
        frases.push(tinha ? `Tirei o lembrete de ${n.titulo}. A tarefa continua${onde}${quando}, sem aviso.` : `${n.titulo} já estava sem lembrete, senhor. A tarefa continua${onde}${quando}.`);
      } else if (a.tipo === "lista") {
        const l = T.lista_(a.id); if (!l || !l.id) return;
        T.alterarLista(l.id, { lembrete: -1 }); focar("lista", l.id);
        frases.push(`Tirei o lembrete da lista ${l.nome}. A lista continua como estava.`);
      } else if (a.tipo === "compromisso") {
        const c = A.obter(a.id); if (!c) return;
        A.alterar(c.id, Object.assign({}, c, { lembrete: -1 })); focar("compromisso", c.id);
        frases.push(`Tirei o lembrete de ${c.titulo}. O compromisso continua marcado, sem aviso.`);
      } else if (a.tipo === "periodico" && P) {
        const p = P.obter(a.id); if (!p) return;
        P.parar(p.id);
        frases.push(`Parei o lembrete de ${p.titulo.charAt(0).toLowerCase() + p.titulo.slice(1)}.`);
      }
    });
    if (!frases.length) { await dizer("Não encontrei esse lembrete, senhor."); return; }
    J.vibrar(15);
    return dizer("Pronto, senhor. " + frases.join(" "));
  }
  const resp0 = (r) => String(r.resposta || "").trim();

  async function executar(r, porVoz) {
    /* a IA disse que não sabe / não tem acesso, ou não respondeu nada: pesquisa na internet */
    if ((r.acao === "conversa" || !r.acao) && G.temChave() && (r.transcricao || r.pergunta || r._texto)) {
      const rr = String(r.resposta || "");
      if (!rr.trim() || /n[aã]o (tenho|consigo|posso) (acesso|acessar|ver|consultar|pesquisar|saber)|tempo real|n[aã]o sei (dizer|informar)|n[aã]o tenho (essa|essas|informa)|como (uma )?ia/i.test(rr)) r = { acao: "pesquisar", pergunta: r.pergunta || r.transcricao || r._texto };
    }
    const resp = (r.resposta || "").trim();
    if (J.financas && J.financas.trata(r.acao)) return J.financas.executar(r, { dizer, porVoz, ouvirDeNovo });
    /* "cancela esse lembrete" nunca apaga a tarefa: tira só o lembrete */
    if (["tarefa_apagar", "tarefa_editar", "cancelar", "recusar", "remarcar", "lembrete_parar"].includes(r.acao) && J.cerebro.pedeTirarLembrete(textoPedido(r))) {
      const loc = J.cerebro.tirarLembrete(textoPedido(r), ctxLembretes());
      if (loc && (loc.alvos.length || r.acao !== "lembrete_parar")) {
        if (!loc.alvos.length && (r.id || (r.ids && r.ids.length)) && r.acao !== "recusar") r = Object.assign({}, r, { acao: "tirar_lembrete" });
        else r = Object.assign(loc, { transcricao: r.transcricao, _texto: r._texto });
      }
    }
    switch (r.acao) {
      case "tirar_lembrete": return tirarLembretes(r, porVoz);
      case "agendar":
      case "remarcar": {
        let id = r.acao === "remarcar" ? r.id : (pendente && pendente.id) || null;
        const base = id ? A.obter(id) : null;
        if (id && !base) id = null;
        const anterior = pendente && pendente.c;
        let c = A.normalizar(Object.assign({}, base || {}, r.compromisso || {}));
        if (c.lembrete == null && base) c.lembrete = base.lembrete;
        if ((r.compromisso || {}).alarme == null && base) c.alarme = !!base.alarme;
        if (base && base.repetir && !(r.compromisso || {}).repetir && (r.compromisso || {}).repetir !== "nao") { c.repetir = base.repetir; c.ate = (r.compromisso || {}).ate || base.ate || ""; c.excecoes = base.excecoes || []; c = A.normalizar(c); }
        /* "toda segunda quinta-feira do mês" = 2ª quinta de cada mês (lido do próprio pedido, não só da IA) */
        c = A.normalizar(J.cerebro.ajustarCompromisso(textoPedido(r), c));
        if (r.alarme === true || (anterior && anterior.alarme && pendente.tipo === "confirmar")) c.alarme = true;
        if (c.lembrete == null && anterior && anterior.lembrete != null && pendente.tipo === "confirmar") c.lembrete = anterior.lembrete;
        const rc = r.compromisso || {};
        const daqui0 = [].concat(rc.avisosDaqui != null ? rc.avisosDaqui : r.avisosDaqui || []).concat(aCada(c, rc.avisosACada || r.avisosACada));
        /* avisos ditos com dia e hora ("no dia anterior às 7h, no mesmo dia às 7h e às 14h"): o app lê do
           próprio pedido e cria EXATAMENTE esses, no lugar do que a IA calculou (nada somado nem inventado) */
        const det = A.valido(c) ? J.cerebro.avisosDetalhe(textoPedido(r), c) : null;
        const extras0 = avisosExtras(c, daqui0, rc.avisosEm != null ? rc.avisosEm : r.avisosEm);
        delete c._avisos;
        if (det === -1) c.lembrete = -1;
        else if (det) { c.lembrete = det.mins; c._avisos = det.itens; }
        else if (anterior && anterior._avisos && !extras0.length && J.cerebro.recalcularAvisos(anterior._avisos, c)) {
          /* corrigiu o dia ou a hora: os avisos combinados continuam nos mesmos horários ditos (véspera às 7h etc.) */
          c.lembrete = J.cerebro.recalcularAvisos(anterior._avisos, c); c._avisos = anterior._avisos;
        }
        else juntarAvisos(c, extras0, !/\bantes\b|\bna hora\b|\bno horario\b/.test(J.semAcento(textoPedido(r))));
        if (!A.valido(c)) { await dizer(resp && r.acao !== "agendar" ? resp : "Perdão, senhor, não peguei o dia ou o horário. Pode repetir?"); return porVoz && ouvirDeNovo(); }
        if (c.lembrete == null) return perguntarLembrete(c, id, porVoz);
        return pedirConfirmacao(c, id, porVoz);
      }
      case "cancelar": {
        const ids = [...new Set([].concat(Array.isArray(r.ids) ? r.ids : [], r.id ? [r.id] : []))];
        let alvos = ids.map((i) => A.obter(i)).filter(Boolean);
        if (r.soData && alvos.length === 1 && alvos[0].repetir) {
          const s = alvos[0]; alvos = A.expandir(r.soData, r.soData).filter((o) => o.id === s.id);
          if (!alvos.length) { await dizer(`${s.titulo} não acontece ${J.diaFrase(r.soData)}, senhor.`); return; }
        }
        if (r.filtro && r.filtro.de) {
          alvos = filtrarAgenda(r.filtro);
          if (!alvos.length) { await dizer(`O senhor não tem nada marcado ${fraseperiodo(r.filtro)}.`); return; }
        }
        if (!alvos.length) { await dizer(resp || "Qual compromisso o senhor deseja desmarcar?"); return porVoz && ouvirDeNovo(); }
        if (alvos.length > 1 || alvos[0].serie) return pedirCancelamentoVarios(alvos, porVoz);
        return pedirCancelamento(alvos[0], porVoz);
      }
      case "confirmar": return confirmar();
      case "recusar": return recusar();
      case "lembrete": {
        if (!pendente || pendente.tipo !== "lembrete") return dizer(resp || variar(PRONTO, "pronto"));
        const extras = avisosExtras(pendente.c, [].concat(r.avisosDaqui || []).concat(aCada(pendente.c, r.avisosACada)), r.avisosEm);
        let m = A.normalizarLembrete(r.minutos);
        if (extras.length) m = A.normalizarLembrete((m == null || m === -1 ? [] : m).concat(extras));
        const det = J.cerebro.avisosDetalhe(textoPedido(r), pendente.c, true);
        if (det === -1) m = -1;
        else if (det) { m = A.normalizarLembrete(det.mins); pendente.c._avisos = det.itens; }
        if (m == null) { await dizer("Perdão, senhor. Quanto tempo antes devo lembrá-lo? Por exemplo, 30 minutos antes ou um dia antes."); return porVoz && ouvirDeNovo(); }
        const p = pendente; if (p.chips) p.chips.remove(); p.cartao.remove(); pendente = null;
        if (p.tarefa) {
          const salva = T.salvar(Object.assign({}, p.tarefa, { lembrete: m }));
          J.vibrar(15); if (salva.lista) T.mostrarLista(salva.lista);
          return dizer(falaTarefaSalva(salva, p.extra));
        }
        p.c.lembrete = m;
        if (r.alarme === true || /alarme|despert/i.test(r.transcricao || "")) p.c.alarme = true;
        return pedirConfirmacao(p.c, p.id, porVoz);
      }
      case "tarefa_criar":
      case "lista_criar": {
        let brutas = Array.isArray(r.tarefas) ? r.tarefas : r.tarefa ? [r.tarefa] : [];
        if (brutas.length === 1) brutas = [J.cerebro.ajustarTarefa(textoPedido(r), Object.assign({}, brutas[0]), false)];
        let listaNova = null, listaCriada = false;
        if (r.lista && r.lista.nome) { const x = T.listaOuCria(r.lista.nome, { tipo: r.lista.tipo, data: r.lista.data, hora: r.lista.hora, lembrete: r.lista.lembrete, repetir: r.lista.repetir }); listaNova = x.l; listaCriada = x.criada; }
        const criadas = {}; // nome -> lista criada agora
        const itens = brutas.map((t) => {
          let l = listaNova;
          if (t.lista) { const x = T.listaOuCria(t.lista); l = x.l; if (x.criada) { criadas[l.id] = l; listaCriada = true; } }
          let dados = Object.assign({}, t, { lista: l ? l.id : "" });
          if (l && l.tipo === "compras" && !t.qtd) { const q = T.separarQtd(t.titulo); dados.titulo = q.titulo; dados.qtd = q.qtd; }
          return T.normalizar(dados);
        }).filter(T.valida);
        if (listaNova) criadas[listaNova.id] = listaNova;
        if (!itens.length) {
          if (listaNova) { T.mostrarLista(listaNova.id); const info = T.rotuloLista(listaNova); return dizer(`${listaCriada ? "Criei a lista" : "A lista"} ${listaNova.nome}${info ? " (" + info.replace(" · 🔔", ", com aviso") + ")" : ""}${listaCriada ? "" : " está pronta"}, senhor. O que devo colocar nela?`).then(() => porVoz && ouvirDeNovo()); }
          await dizer(resp || "Qual é a tarefa, senhor?"); return porVoz && ouvirDeNovo();
        }
        /* uma tarefa com horário e sem aviso combinado: pergunto quanto tempo antes, como no agendamento */
        if (itens.length === 1 && itens[0].prazo && itens[0].horas.length && itens[0].lembrete == null) {
          const criouTxt0 = Object.keys(criadas).length ? `Criei a lista ${Object.values(criadas).map((l) => l.nome).join(" e a lista ")}. ` : "";
          await perguntarLembreteTarefa(itens[0], porVoz);
          if (pendente && pendente.tarefa) pendente.extra = criouTxt0;
          return;
        }
        const feitas = itens.map((t) => T.salvar(t));
        J.vibrar(15);
        const listasUsadas = [...new Set(feitas.map((t) => t.lista || ""))];
        if (listasUsadas.length === 1) T.mostrarLista(listasUsadas[0]);
        const nomeL = (id) => (T.lista_(id) || T.GERAL).nome;
        const ondeTxt = listasUsadas.length === 1 && listasUsadas[0] ? ` na lista ${nomeL(listasUsadas[0])}` : "";
        const criouTxt = Object.keys(criadas).length ? `Criei a lista ${Object.values(criadas).map((l) => l.nome).join(" e a lista ")}. ` : "";
        if (feitas.length === 1) {
          return dizer(falaTarefaSalva(feitas[0], criouTxt));
        }
        const compras = listasUsadas.length === 1 && (T.lista_(listasUsadas[0]) || {}).tipo === "compras";
        return dizer(`${criouTxt}Anotei ${feitas.length} ${compras ? "itens" : "tarefas"}${ondeTxt}: ${feitas.map((t) => T.textoItem(t)).join(", ")}.`);
      }
      case "lista_editar": {
        const l = T.lista_(r.id) || (r.lista && r.lista.nomeAtual ? T.acharLista(r.lista.nomeAtual) : null);
        if (!l || !l.id || !r.lista) { await dizer(resp || "Qual lista o senhor deseja mudar?"); return porVoz && ouvirDeNovo(); }
        const nova = T.alterarLista(l.id, r.lista); T.mostrarLista(nova.id);
        const info = T.rotuloLista(nova);
        return dizer(`Pronto, senhor. Lista ${nova.nome}${info ? ": " + info.replace(" · 🔔", ", com aviso") : ""}.`);
      }
      case "lista_apagar": {
        const l = T.lista_(r.id) || (r.lista && r.lista.nome ? T.acharLista(r.lista.nome) : null);
        if (!l || !l.id) { await dizer(resp || "Qual lista o senhor deseja apagar?"); return porVoz && ouvirDeNovo(); }
        descartarPendente();
        const n = T.itensDa(l.id).length;
        const p = { tipo: "apagarLista", id: l.id, c: { titulo: l.nome } };
        p.cartao = el("div", { class: "cartao perigo" }, el("div", { class: "tt", text: "Apagar a lista " + l.nome }), el("p", { class: "alerta", text: n ? `Os ${n} ite${n > 1 ? "ns" : "m"} dela também serão apagados.` : "A lista está vazia." }),
          el("div", { class: "botoes" }, el("button", { class: "btn", type: "button", text: "Manter", onclick: () => recusar() }), el("button", { class: "btn perigo", type: "button", text: "Apagar", onclick: () => confirmar() })));
        chat.append(p.cartao); rolar(); pendente = p;
        return dizer(`Realmente deseja apagar a lista ${l.nome}${n ? ` e os ${n} ite${n > 1 ? "ns" : "m"} dela` : ""}?`).then(() => porVoz && ouvirDeNovo());
      }
      case "lista_enviar": {
        const l = (r.id != null && T.lista_(r.id)) || (r.lista && r.lista.nome ? T.acharLista(r.lista.nome) : null) || T.GERAL;
        const b = el("button", { class: "btn primario", type: "button", html: "Enviar pelo WhatsApp", onclick: () => T.enviarWhatsApp(l.id) });
        const s2 = el("button", { class: "btn", type: "button", text: "Outro app", onclick: () => T.compartilhar(l.id) });
        await dizer(`Aqui está a lista ${l.nome}, senhor. Toque para enviar.`);
        chat.append(el("div", { class: "msg jarbas" }, el("div", { class: "pre", text: T.textoParaEnviar(l.id) }), el("div", { class: "botoes", style: "margin-top:10px;display:flex;gap:8px" }, s2, b))); rolar();
        return;
      }
      case "listas_ver": {
        const ls = T.listas();
        const pl = (n, s, p) => `${n} ${n === 1 ? s : p}`;
        const linhas = [`Geral: ${pl(T.itensDa("").filter((t) => !t.feita).length, "pendente", "pendentes")}`].concat(ls.map((l) => `${l.nome}: ${l.tipo === "compras" ? T.itensDa(l.id).filter((t) => !t.feita).length + " para comprar" : pl(T.itensDa(l.id).filter((t) => !t.feita).length, "pendente", "pendentes")}${l.data ? " (" + T.rotuloLista(l).replace(" · 🔔", "") + ")" : ""}`));
        return dizer(ls.length ? `O senhor tem ${ls.length + 1} listas:\n${linhas.join(";\n")}.` : "Por enquanto só a lista Geral, senhor. Quer criar outra? Por exemplo: \"cria a lista Mercado Livre\".");
      }
      case "contato_salvar": {
        const c = J.contatos.normalizar(r.contato || {});
        if (!c.nome) { await dizer(resp || "Qual é o nome do contato, senhor?"); return porVoz && ouvirDeNovo(); }
        if (!J.contatos.valido(c)) { await dizer(`Qual é o número de ${c.nome}, senhor? Com DDD, por favor.`); return porVoz && ouvirDeNovo(); }
        const { contato, atualizado } = J.contatos.salvar(c);
        return dizer(`${atualizado ? "Atualizei" : "Salvei"} o contato ${contato.nome}, ${J.contatos.formatar(contato.numero)}.`);
      }
      case "contato_apagar": {
        const c = J.contatos.obter(r.id) || (r.contato && r.contato.nome ? J.contatos.procurar(r.contato.nome)[0] : null);
        if (!c) { await dizer(resp || "Não encontrei esse contato, senhor."); return; }
        descartarPendente();
        const p = { tipo: "apagarContato", id: c.id, c: { titulo: c.nome } };
        p.cartao = el("div", { class: "cartao perigo" }, el("div", { class: "tt", text: "Apagar o contato " + c.nome }), el("p", { class: "alerta", text: J.contatos.formatar(c.numero) }),
          el("div", { class: "botoes" }, el("button", { class: "btn", type: "button", text: "Manter", onclick: () => recusar() }), el("button", { class: "btn perigo", type: "button", text: "Apagar", onclick: () => confirmar() })));
        chat.append(p.cartao); rolar(); pendente = p;
        return dizer(`Realmente deseja apagar o contato ${c.nome}?`).then(() => porVoz && ouvirDeNovo());
      }
      case "ligar": {
        const K = J.contatos, pedido = r.contato || {};
        let achados = r.id && K.obter(r.id) ? [K.obter(r.id)] : K.procurar(pedido.nome);
        if (!achados.length && K.digitos(pedido.numero).length >= 8) achados = [{ nome: pedido.nome || K.formatar(pedido.numero), numero: pedido.numero }];
        if (!achados.length) { await dizer(pedido.nome ? `Não tenho ${pedido.nome} nos contatos, senhor. Qual é o número? Eu salvo para as próximas vezes.` : "Para quem devo ligar, senhor?"); return porVoz && ouvirDeNovo(); }
        const botoes = el("div", { class: "botoes", style: "margin-top:10px;display:flex;flex-wrap:wrap;gap:8px" });
        achados.slice(0, 6).forEach((c) => botoes.append(el("button", { class: "btn primario btn-tel", type: "button", onclick: () => K.ligar(c) }, el("span", { html: K.ICO_TEL }), c.nome)));
        await dizer(achados.length === 1 ? `Ligando para ${achados[0].nome}, senhor. Toque para chamar.` : `Encontrei ${achados.length} contatos, senhor: ${achados.map((c) => c.nome).join(", ")}. Qual deles?`);
        chat.append(el("div", { class: "msg jarbas" }, achados.length === 1 ? el("div", { class: "sub", text: K.formatar(achados[0].numero) }) : null, botoes)); rolar();
        return;
      }
      case "lembrete_periodico": {
        const q = r.periodico || {};
        const acada = Number(q.acada);
        if (!(acada > 0)) { await dizer("De quanto em quanto tempo devo lembrá-lo, senhor?"); return porVoz && ouvirDeNovo(); }
        const quando = (x) => { const m = String(x || "").match(/(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/); return m ? J.instante(m[1], m[2]) : 0; };
        const p = J.periodicos.criar({ titulo: q.titulo || "Lembrete", acada, inicio: quando(q.inicio), fim: quando(q.fim) });
        const n = J.periodicos.vezes(p).length;
        const semNtfy = J.avisos.ativo() ? "" : " Para tocar com o Jarbas fechado, ative os avisos em Ajustes › Lembretes.";
        return dizer(`Combinado, senhor. Vou lembrá-lo de ${p.titulo.charAt(0).toLowerCase() + p.titulo.slice(1)} ${J.periodicos.descrever(p)} (${n} aviso${n > 1 ? "s" : ""}). O primeiro às ${J.fmtH(J.periodicos.vezes(p)[0] ? new Date(J.periodicos.vezes(p)[0] - 3 * 3600000).toISOString().slice(11, 16) : "")}.${semNtfy}`);
      }
      case "lembrete_parar": {
        const P = J.periodicos;
        let alvos = (Array.isArray(r.ids) ? r.ids : r.id ? [r.id] : []).map((i) => P.obter(i)).filter(Boolean);
        if (!alvos.length && P.lista().length === 1) alvos = P.lista();
        if (!alvos.length) { await dizer(P.lista().length ? "Qual lembrete devo parar, senhor? " + P.lista().map((p) => p.titulo).join(", ") + "." : "Não há lembretes repetidos ativos, senhor."); return porVoz && ouvirDeNovo(); }
        alvos.forEach((p) => P.parar(p.id));
        return dizer(alvos.length === 1 ? `Pronto, senhor. Parei o lembrete de ${alvos[0].titulo.charAt(0).toLowerCase() + alvos[0].titulo.slice(1)}.` : `Pronto, senhor. Parei ${alvos.length} lembretes.`);
      }
      case "lembretes_ver": return dizer(lembretesDia(r.dia || J.agora().data));
      case "contatos_ver": {
        const l = J.contatos.lista();
        return dizer(l.length ? `O senhor tem ${l.length} contato${l.length > 1 ? "s" : ""}:\n${l.map((c) => `${c.nome}: ${J.contatos.formatar(c.numero)}`).join(";\n")}.` : "Ainda não há contatos no Jarbas, senhor. Diga, por exemplo: \"salva o contato do João, 11 98765-4321\".");
      }
      case "tarefa_concluir": {
        let alvos = tarefasAlvo(r, r.desfazer ? "feitas" : "pendentes");
        if (!alvos.length) { await dizer(resp || "Não encontrei essa tarefa, senhor. Qual delas?"); return porVoz && ouvirDeNovo(); }
        alvos.forEach((t) => T.concluir(t.id, !r.desfazer)); J.vibrar(15);
        if (r.desfazer) return dizer(alvos.length === 1 ? `Pronto, senhor. ${alvos[0].titulo} voltou para as pendentes.` : `Pronto, senhor. ${alvos.length} tarefas voltaram para as pendentes.`);
        const lc = alvos.every((t) => t.lista && t.lista === alvos[0].lista) ? T.lista_(alvos[0].lista) : null;
        if (lc && lc.tipo === "compras") { const f2 = T.itensDa(lc.id).filter((t) => !t.feita).length; return dizer(`No carrinho: ${alvos.map((t) => t.titulo).join(", ")}. ${f2 ? (f2 === 1 ? "Falta 1 item" : `Faltam ${f2} itens`) + " na lista." : "Tudo comprado, senhor ✓"}`); }
        const faltam = T.pendentes().length;
        const rep1 = alvos.length === 1 && alvos[0].repetir ? T.obter(alvos[0].id) : null;
        const prox1 = rep1 && !rep1.feita ? T.proxima(rep1) : null;
        if (prox1) return dizer(`Feito ✓ ${alvos[0].titulo}. A próxima vez é ${J.diaFrase(prox1.data)}${prox1.hora ? " às " + J.fmtH(prox1.hora) : ""}.`);
        return dizer(`${alvos.length === 1 ? "Feito ✓ " + alvos[0].titulo + "." : `Marquei ${alvos.length} tarefas como feitas.`} ${faltam ? `Restam ${faltam === 1 ? "1 pendente" : faltam + " pendentes"}.` : "Nenhuma pendente, senhor. Muito bem."}`);
      }
      case "tarefa_apagar": {
        const alvos = tarefasAlvo(r, "todas");
        if (!alvos.length) { await dizer(resp || "Não encontrei essa tarefa, senhor."); return porVoz && ouvirDeNovo(); }
        return pedirApagarTarefas(alvos, porVoz);
      }
      case "tarefa_editar": {
        const t = T.obter(r.id);
        if (!t || !r.tarefa) { await dizer(resp || "Qual tarefa o senhor deseja mudar?"); return porVoz && ouvirDeNovo(); }
        const novo = T.alterar(t.id, J.cerebro.ajustarTarefa(textoPedido(r), Object.assign({}, r.tarefa), true));
        focar("tarefa", novo.id);
        return dizer(`Alterado, senhor: ${novo.titulo}${novo.prazo ? ", " + (novo.repetir ? T.rotuloFala(novo) : "para " + T.rotuloPrazo(novo, true)) : ", sem prazo"}.${fraseAvisoTarefa(novo) || (novo.lembrete === -1 && novo.prazo ? " Sem lembrete." : "")}`);
      }
      case "tarefa_listar": {
        const f = Object.assign({ status: "pendentes" }, r.filtro || {});
        /* tarefas de um dia ("o que tenho pra fazer hoje"): as do dia; se não houver, as categorias */
        if (f.status === "pendentes" && f.de && (!f.ate || f.ate === f.de) && f.de >= J.agora().data && !f.lista && !String(f.termo || "").trim() && !f.atrasadas && !f.semPrazo) return tarefasDoDia(f.de, "", porVoz);
        /* pedido geral de tarefas: cito as categorias e pergunto como ele quer ouvir */
        if (f.status === "pendentes" && !f.lista && !String(f.termo || "").trim() && !f.atrasadas && !f.semPrazo) {
          const gs = gruposTarefas(f);
          if (gs.length >= 2) return perguntarCategorias(f, gs, porVoz);
        }
        const l = T.filtrar(f);
        const qual = f.status === "feitas" ? "concluída" : "pendente";
        const lf = f.lista ? T.acharLista(f.lista) : null;
        if (f.lista && !lf) return dizer(`Não encontrei a lista ${f.lista}, senhor.`);
        if (lf) T.mostrarLista(lf.id);
        if (lf && lf.tipo === "compras" && f.status !== "feitas") {
          if (!l.length) { await dizer(`Nada para comprar na lista ${lf.nome}, senhor.`); return maisCategorias(f, lf, porVoz); }
          await dizer(`Na lista ${lf.nome} ${l.length === 1 ? "falta 1 item" : "faltam " + l.length + " itens"}:\n${l.map((t) => T.textoItem(t)).join(";\n")}.`);
          return maisCategorias(f, lf, porVoz);
        }
        const periodo = (f.de ? " " + fraseperiodo(f) : "") + (lf ? " em " + lf.nome : "");
        if (!l.length) { await dizer(f.status === "feitas" ? `Nenhuma tarefa concluída${periodo}, senhor.` : `Nenhuma tarefa pendente${periodo}, senhor.`); return lf && f.status === "pendentes" ? maisCategorias(f, lf, porVoz) : undefined; }
        const itens = l.map((t) => `${t.importante ? "★ " : ""}${T.textoItem(t)}${t.prazo ? " (" + T.rotuloPrazo(t) + ")" : ""}`);
        await dizer(`O senhor tem ${l.length === 1 ? "1 tarefa " + qual : l.length + " tarefas " + qual + "s"}${periodo}:\n${itens.join(";\n")}.`);
        return lf && f.status === "pendentes" ? maisCategorias(f, lf, porVoz) : undefined;
      }
      case "tarefa_categoria": return escolherCategoria(r, porVoz);
      case "resumo_dia": {
        const dia = r.dia || J.agora().data;
        if (dia < J.agora().data) return dizer(resumoDia(dia));
        return tarefasDoDia(dia, resumoDia(dia, true), porVoz);
      }
      case "clima": {
        try { return dizer(await J.clima.previsao(r.cidade, r.dia)); }
        catch (e) {
          if (e.message === "local") { await dizer("Para dizer o clima daqui, preciso da sua localização, senhor. Toque em Permitir quando o iPhone perguntar, ou diga a cidade, por exemplo: \"como está o tempo em Campinas\"."); return porVoz && ouvirDeNovo(); }
          if (e.message === "cidade") { await dizer(`Não encontrei a cidade ${r.cidade}, senhor. Pode repetir?`); return porVoz && ouvirDeNovo(); }
          return dizer("Não consegui buscar a previsão agora, senhor. Confira a internet.");
        }
      }
      case "pesquisar": {
        estado("pensando"); const pens = digitando();
        try { const t = await G.pesquisar(r.pergunta || ""); pens.remove(); estado(); return dizer(t); }
        catch (e) { pens.remove(); estado(); return dizer(resp || "Não consegui pesquisar agora, senhor. Tente de novo em instantes."); }
      }
      case "voz": {
        J.store.set("voz.modo", r.modo === "premium" ? "premium" : "iphone");
        if (telaAtual === "ajustes") renderAjustes();
        return dizer(r.modo === "premium" ? "Pronto, senhor. Estou usando a voz Premium. Ela gasta a cota grátis do Google; quando acabar, volto sozinho para a voz do iPhone." : "Pronto, senhor. Voltei para a voz do iPhone.");
      }
      case "naoentendi": await dizer("Perdão, senhor, não consegui ouvir bem. Pode repetir?"); return porVoz && ouvirDeNovo();
      case "perguntar": await dizer(resp || "Pode me dar mais detalhes, senhor?"); return porVoz && ouvirDeNovo();
      case "listar": {
        if (r.filtro && r.filtro.de) {
          const l = filtrarAgenda(r.filtro);
          if (!l.length) return dizer(`O senhor não tem nada marcado ${fraseperiodo(r.filtro)}.`);
          const umDia = (r.filtro.ate || r.filtro.de) === r.filtro.de;
          const itens = l.map((c) => `${umDia ? "" : J.rotuloDia(c.data).replace(" · ", ", ") + ", "}${c.diaInteiro ? "o dia inteiro" : "às " + J.fmtH(c.inicio)}: ${c.titulo}`);
          if (umDia) return dizer(`${fraseperiodo(r.filtro, true)}, o senhor tem ${l.length === 1 ? "1 compromisso" : l.length + " compromissos"}:\n${itens.join(";\n")}.`);
          /* vários dias: diz em quais dias, sem parecer um compromisso contínuo */
          const dias = [...new Set(l.map((c) => c.data))].map((d) => d.slice(8) + "/" + d.slice(5, 7));
          const listaDias = dias.length === 1 ? "no dia " + dias[0] : "nos dias " + dias.slice(0, -1).join(", ") + " e " + dias[dias.length - 1];
          const ate = r.filtro.ate && r.filtro.ate >= r.filtro.de ? r.filtro.ate : r.filtro.de;
          const fmt = (d) => d.slice(8) + "/" + d.slice(5, 7);
          return dizer(`Entre ${fmt(r.filtro.de)} e ${fmt(ate)}, o senhor tem ${l.length === 1 ? "1 compromisso" : l.length + " compromissos"}, ${listaDias}:\n${itens.join(";\n")}.`);
        }
        return dizer(resp || "Sua agenda está livre, senhor.");
      }
      default: {
        await dizer(resp || variar(PRONTO, "pronto"));
        if (porVoz && pendente) ouvirDeNovo();
      }
    }
  }

  /* ---------- processar uma mensagem (texto ou áudio) ---------- */
  let ocupado = false;
  async function processar(ent) {
    if (ocupado) return; ocupado = true;
    $("sugestoes").hidden = true;
    marcarSaudacao();
    const porVoz = !!ent.audio || !!ent.voz; // voz: já transcrita pelo iPhone
    let minha = null;
    if (ent.texto) { minha = bolha("eu", ent.texto, ent.voz ? "voz" : undefined); historico.push(Object.assign({ de: "eu", texto: ent.texto, t: Date.now() }, ent.voz ? { voz: true } : {})); salvarHist(); }
    else minha = bolha("eu", "Áudio…", "voz carregando");
    estado("pensando");
    const pens = digitando();
    let r = null;
    try {
      // atalhos instantâneos para respostas simples digitadas
      if (ent.texto && pendente && pendente.tipo === "categorias") r = J.cerebro.categoria(ent.texto, pendente);
      if (ent.texto) r = tirarLembreteLocal(ent.texto); // "cancela esse lembrete": tira só o lembrete, sem apagar a tarefa
      if (!r && ent.texto && pendente && pendente.tipo !== "categorias") { const l = J.cerebro.local(ent.texto, pendente); if (["confirmar", "recusar", "lembrete"].includes(l.acao)) r = l; }
      if (!r && ent.texto && /\b(atualiz\w*|envi\w*|mand\w*|sincroniz\w*|manda)\b.*\b(calend[aá]rio|widget)\b/i.test(ent.texto) && !/\b(marc|agend|anot)\w*\b/i.test(ent.texto)) {
        r = { acao: "conversa", resposta: calPronto() ? "Abrindo o Atalhos para atualizar o Calendário, senhor." : "Antes, senhor, um passo a passo de uma vez só." };
        setTimeout(J.ui.enviarCalendario, 1800);
      }
      if (!r && ent.texto) r = J.cerebro.rapido(ent.texto); // resolve sem a IA quando dá
      if (!r && ent.texto && /^\s*(jarbas[,\s]*)?(a\s+)?paz\s+(de\s+deus|do\s+senhor)[\s,]*(jarbas)?[\s!?.,]*$/i.test(ent.texto)) r = { acao: "conversa", resposta: variar(["Amém, senhor.", "Amém, senhor. Em que posso ajudá-lo?", "Amém, senhor. Às suas ordens."], "amem") };
      if (!r && ent.texto && /^\s*(oi|olá|ola|ei|ô)?[,\s]*jarbas[\s!?.,]*$/i.test(ent.texto)) r = { acao: "conversa", resposta: variar(PRONTO, "pronto") };
      if (!r) {
        try { r = await J.cerebro.entender(ent, pendente, historico); }
        catch (e1) {
          if (e1.tipo === "chave" || e1.tipo === "semchave" || e1.tipo === "rede" || e1.tipo === "ocupado") throw e1; // "ocupado" já foi tentado de novo em todos os modelos
          await J.sleep(1500); // o Google às vezes falha uma vez: tenta de novo antes de incomodar o senhor
          r = await J.cerebro.entender(ent, pendente, historico);
        }
      }
    } catch (e) {
      console.warn("Jarbas IA", e && e.tipo, e && e.status, e && e.message);
      if (ent.texto) {
        r = J.cerebro.local(ent.texto, pendente);
        if (r.acao === "conversa" && e.tipo !== "semchave") { r.resposta = G.explicar(e); r.tecnico = `Detalhe técnico: ${e.tipo || "erro"}${e.status ? " " + e.status : ""}${e.modeloUsado ? " · " + e.modeloUsado : ""}${e.message ? " · " + String(e.message).slice(0, 120) : ""}`; }
      } else {
        pens.remove(); minha.remove(); estado(); ocupado = false;
        await dizer(G.explicar(e), { guardar: false });
        bolha("jarbas", `Detalhe técnico: ${e.tipo || "erro"}${e.status ? " " + e.status : ""}${e.modeloUsado ? " · " + e.modeloUsado : ""}${e.message ? " · " + String(e.message).slice(0, 120) : ""}`, "tecnico");
        return;
      }
    }
    pens.remove(); estado();
    if (porVoz && ent.voz && !r.transcricao) r.transcricao = ent.texto; // transcrito pelo iPhone
    if (porVoz && ent.audio) {
      const tr = String(r.transcricao || "").trim();
      if (!tr || r.acao === "naoentendi") { minha.remove(); r.acao = "naoentendi"; }
      else { minha.textContent = tr; minha.classList.remove("carregando"); historico.push({ de: "eu", texto: tr, t: Date.now(), voz: true }); salvarHist(); }
    }
    /* voz gravada (Gemini): o texto ouvido também passa pelo "tirar só o lembrete" */
    if (porVoz && ent.audio && r.acao !== "naoentendi" && r.acao !== "tirar_lembrete" && r.transcricao) { const x = tirarLembreteLocal(String(r.transcricao)); if (x) r = Object.assign(x, { transcricao: r.transcricao }); }
    /* dinheiro por voz: o texto ouvido passa pelas mesmas regras do app (valor e conta exatos, sem depender do que a IA entendeu) */
    if (porVoz && r.acao !== "naoentendi" && r.transcricao && J.financas && J.financas.ativo && !(pendente && pendente.tipo === "categorias")) {
      const tr = String(r.transcricao), tl = J.semAcento(tr).trim().replace(/^(jarbas|ei jarbas|oi jarbas)[,\s]+/, "").replace(/[?!.]+$/, "");
      let x = null; try { x = J.financas.rapido(tr, tl); } catch (e) { console.warn(e); }
      if (x) r = Object.assign(x, { transcricao: r.transcricao });
    }
    /* resposta falada à pergunta das categorias: entendo aqui mesmo pela transcrição */
    if (porVoz && pendente && pendente.tipo === "categorias" && r.acao !== "naoentendi" && r.acao !== "tarefa_categoria") {
      const c = J.cerebro.categoria(String(r.transcricao || ""), pendente);
      if (c) r = Object.assign(c, { transcricao: r.transcricao });
      else if (r.acao === "confirmar") r = { acao: "tarefa_categoria", escolha: "sim", transcricao: r.transcricao };
      else if (r.acao === "recusar") r = { acao: "tarefa_categoria", escolha: "nao", transcricao: r.transcricao };
    }
    if (pendente && pendente.tipo === "categorias" && r.acao === "confirmar") r = { acao: "tarefa_categoria", escolha: "sim" };
    if (pendente && pendente.tipo === "categorias" && r.acao === "recusar") r = { acao: "tarefa_categoria", escolha: "nao" };
    if (pendente && pendente.tipo === "categorias" && !["tarefa_categoria", "naoentendi"].includes(r.acao)) descartarPendente();
    ocupado = false;
    if (r && ent.texto && !r._texto) r._texto = ent.texto;
    try { await executar(r, porVoz); if (r.tecnico) bolha("jarbas", r.tecnico, "tecnico"); } catch (e) { console.error(e); }
  }
  function enviarTexto(t) { t = String(t || "").trim(); if (!t) return; if (escuta) escuta.cancelar(); if (ocupado) { J.ui.toast("Um instante, senhor…"); return; }
    if (!V.provada()) { V.destravar(); V.prepararVoz().then(() => processar({ texto: t })); return; } // primeira vez: libera a voz sem som
    V.destravar(); processar({ texto: t }); }

  /* ================= microfone ================= */
  let escuta = null, interrompeu = false;
  async function ouvir({ auto = false, nova = false } = {}) {
    if (escuta) { escuta.parar(); return; }
    if (auto && interrompeu) return;
    /* o senhor tocou no microfone enquanto eu falava: paro de falar e já começo a ouvir */
    if (ocupado && !auto && V.falando()) {
      interrompeu = true; V.calar();
      for (let i = 0; i < 40 && ocupado; i++) await J.sleep(50);
      interrompeu = false;
    }
    if (ocupado) return;
    /* primeiro toque no microfone depois de abrir/voltar ao app: libera a voz do iPhone sem som antes de ouvir */
    if (!auto && !V.provada()) { V.destravar(); await V.prepararVoz(); if (escuta || ocupado) return; }
    V.destravar(); V.calar();
    if (usarOuvidoIphone()) return ouvirPeloIphone({ auto, nova });
    if (!G.temChave()) { if (!auto) { await dizer("Para eu ouvir sua voz, preciso da minha chave do Google, senhor. Vamos configurá-la?"); mostrarInicio("chave"); } return; }
    if (!V.microfoneDisponivel()) { if (!auto) dizer("Este navegador não me deixa usar o microfone, senhor. Abra o Jarbas pelo ícone na tela de início."); return; }
    const ov = $("escuta"), orbeG = $("escuta-orbe"), txt = $("escuta-txt");
    txt.textContent = auto ? "Pode responder, senhor…" : "Ouvindo, senhor…";
    ov.hidden = false; estado("ouvindo");
    if (!auto && !nova) { V.som("ouvir"); await J.sleep(160); }
    try {
      escuta = await V.ouvir({
        esperaInicial: auto ? 6000 : 20000,
        /* tocou no microfone: grava até o senhor tocar em Enviar (sem cortar por silêncio), até 5 min.
           conversa contínua (microfone abriu sozinho): envia após uma pausa maior */
        silencio: auto ? 2200 : Infinity,
        maximo: auto ? 60000 : 300000,
        onNivel: (n) => { orbeG.style.transform = `scale(${1 + n * 0.35})`; },
        onFala: () => { txt.textContent = auto ? "Estou ouvindo…" : "Estou ouvindo… toque em Enviar quando terminar"; },
      });
    } catch (e) {
      ov.hidden = true; estado(); escuta = null;
      if (e.message === "negado") dizer("Preciso da permissão do microfone, senhor. Toque no microfone de novo e escolha Permitir. Se não aparecer, vá em Ajustes do iPhone, Safari, Microfone.");
      else dizer("Não consegui acessar o microfone agora, senhor.");
      return;
    }
    const res = await escuta.pronto; escuta = null;
    if (res && res.mudo && !nova) { return ouvir({ auto, nova: true }); } // reabre o microfone sozinho, sem incomodar
    ov.hidden = true; orbeG.style.transform = ""; estado();
    if (!res || res.mudo) { if (res && !auto) dizer("Não consegui ouvir o microfone, senhor. Toque nele de novo, por favor.", { guardar: false }); return; }
    if (!res.falou || res.duracao < 0.5) { if (res.pico < 0.003) V.soltarMicrofone(); if (!auto) dizer("Não ouvi nada, senhor. Toque no microfone e fale de novo, por favor.", { guardar: false }); return; }
    V.som("fim");
    processar({ audio: res.wav, duracao: res.duracao });
  }
  /* ----- ouvir pelo próprio iPhone: transcreve sem a IA; o app resolve sozinho o que der e só manda texto ao Gemini -----
     Se o iPhone não deixar, volta a gravar o áudio para o Gemini (e não tenta de novo por 12 h). */
  function usarOuvidoIphone() {
    return J.store.get("voz.ouvirIphone", true) && V.iphoneOuveDisponivel() && Date.now() - J.store.get("voz.ouvirIphoneFalhou", 0) > 12 * 3600000;
  }
  async function ouvirPeloIphone({ auto = false, nova = false } = {}) {
    const ov = $("escuta"), orbeG = $("escuta-orbe"), txt = $("escuta-txt");
    const inicial = nova ? "Pode falar agora, senhor…" : auto ? "Pode responder, senhor…" : "Ouvindo, senhor…";
    let pronto = false;
    txt.textContent = "Um instante, senhor…"; // só pede para falar quando o microfone já estiver ouvindo
    ov.hidden = false; estado("ouvindo"); orbeG.classList.add("pulsando");
    if (!auto && !nova) { V.som("ouvir"); await J.sleep(160); }
    const fechar = () => { ov.hidden = true; orbeG.classList.remove("pulsando"); orbeG.style.transform = ""; estado(); };
    let res;
    try {
      escuta = await V.ouvirIphone({
        esperaInicial: auto ? 6000 : 20000,
        silencio: auto ? 2200 : Infinity,
        maximo: auto ? 60000 : 300000,
        onPronto: () => { pronto = true; if (!/^“/.test(txt.textContent)) txt.textContent = inicial; },
        onTexto: (t) => { txt.textContent = t ? "“" + (t.length > 140 ? "…" + t.slice(-140) : t) + "”" : pronto ? inicial : "Um instante, senhor…"; },
      });
      res = await escuta.pronto;
    } catch (e) {
      escuta = null; fechar();
      console.warn("Jarbas: ouvido do iPhone falhou, usando o Gemini", e && e.message);
      J.store.set("voz.ouvirIphoneFalhou", Date.now());
      if (e && e.message === "not-allowed" && !G.temChave()) { if (!auto) dizer("Preciso da permissão do microfone e do reconhecimento de fala, senhor. Toque no microfone de novo e escolha Permitir."); return; }
      return ouvir({ auto, nova: true });
    }
    escuta = null; fechar();
    if (!res) return; // cancelado
    /* depois de tocar em Permitir o iPhone às vezes não capta a primeira fala: abre de novo sozinho, uma vez */
    if (!res.falou && res.mudo && !nova) return ouvirPeloIphone({ auto, nova: true });
    if (!res.falou) { if (!auto) dizer("Não ouvi nada, senhor. Toque no microfone e fale de novo, por favor.", { guardar: false }); return; }
    V.som("fim");
    processar({ texto: res.texto, voz: true });
  }

  /* conversa contínua: depois de uma pergunta do Jarbas, o microfone abre sozinho */
  function ouvirDeNovo() { if (interrompeu) return; if (J.store.get("voz.continua", true) && V.ligada() && document.visibilityState === "visible") setTimeout(() => ouvir({ auto: true }), 250); }
  $("escuta-orbe").onclick = () => escuta && escuta.parar();
  $("escuta-enviar").onclick = () => escuta && escuta.parar();
  $("escuta-cancelar").onclick = () => escuta && escuta.cancelar();

  /* ================= compositor ================= */
  function ajustarCampo() {
    entrada.style.height = "auto"; entrada.style.height = Math.min(entrada.scrollHeight, 132) + "px";
    const tem = !!entrada.value.trim();
    btnAcao.classList.toggle("enviar", tem); btnAcao.setAttribute("aria-label", tem ? "Enviar" : "Falar com o Jarbas");
  }
  entrada.addEventListener("input", ajustarCampo);
  entrada.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviarCampo(); } });
  function enviarCampo() {
    const t = entrada.value.trim(); if (!t) return;
    entrada.value = ""; ajustarCampo(); enviarTexto(t);
  }
  btnAcao.addEventListener("click", () => { if (entrada.value.trim()) enviarCampo(); else { entrada.blur(); ouvir(); } });
  $("form").addEventListener("submit", (e) => { e.preventDefault(); enviarCampo(); });
  $("sugestoes").addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (b) enviarTexto(b.textContent); });

  /* ================= abas ================= */
  let telaAtual = "conversa";
  function mostrar(qual) {
    telaAtual = qual;
    ["conversa", "agenda", "tarefas", "financas", "ajustes"].forEach((t) => { $("tela-" + t).hidden = t !== qual; });
    document.querySelectorAll("#abas button").forEach((b) => b.toggleAttribute("aria-current", b.dataset.tela === qual) || b.dataset.tela === qual && b.setAttribute("aria-current", "page"));
    $("compositor").hidden = qual !== "conversa";
    if (qual === "agenda") { A.render(); $("tela-agenda").scrollTop = 0; }
    if (qual === "ajustes") renderAjustes();
    if (qual === "tarefas") { T.render(); $("tela-tarefas").scrollTop = 0; }
    if (qual === "financas") { J.financas.verMes(J.financas.mesAtual()); J.financas.render(); $("tela-financas").scrollTop = 0; }
    if (qual === "conversa") rolar();
  }
  J.ui.mostrar = mostrar;
  document.querySelectorAll("#abas button").forEach((b) => (b.onclick = () => mostrar(b.dataset.tela)));
  function contador() { const n = A.expandir(J.agora().data, J.addDias(J.agora().data, 30)).length; $("contador").hidden = !n; $("contador").textContent = n > 99 ? "99+" : String(n); }
  function contadorT() { const hoje = J.agora().data; const n = T.pendentes().filter((t) => t.prazo && t.prazo <= hoje).length; $("contador-t").hidden = !n; $("contador-t").textContent = n > 99 ? "99+" : String(n); }
  J.contatos.onMudou = () => { if (telaAtual === "ajustes") renderAjustes(); };
  T.renovar(); setInterval(() => T.renovar(), 10 * 60000);
  J.periodicos.limpar(); J.periodicos.onMudou = () => { if (telaAtual === "tarefas") T.render(); J.avisos.sincronizar(); };
  J.financas.onMudou = () => { if (telaAtual === "financas") J.financas.render(); };
  T.onMudou = () => { contadorT(); if (telaAtual === "tarefas") T.render(); J.avisos.sincronizar(); };
  A.onMudou = () => { contador(); if (telaAtual === "agenda") A.render(); J.avisos.sincronizar(); if (telaAtual === "ajustes") renderAjustes(); };

  /* botão de voz no topo */
  function pintarVoz() { const on = V.ligada(); $("btn-voz").setAttribute("aria-pressed", String(on)); $("btn-voz").setAttribute("aria-label", on ? "Voz do Jarbas ligada" : "Voz do Jarbas desligada"); }
  $("btn-voz").onclick = () => { const on = !V.ligada(); J.store.set("voz.ligada", on); pintarVoz(); if (!on) V.calar(); else { V.destravar(); V.falar("Voz ligada, senhor."); } J.ui.toast(on ? "Voz ligada" : "Voz desligada"); };

  /* ================= alarme de verdade (app Relógio, via Atalho do iPhone) ================= */
  const ATALHO = "Jarbas Alarme";
  /* próximo aviso do compromisso (ou o início), ainda no futuro */
  function horaAlarme(c) {
    if (!A.valido(c) || c.lembrete === -1) return null;
    const inicio = J.instante(c.data, c.diaInteiro ? "08:00" : c.inicio), agora = Date.now() + 60000;
    const ts = J.listaLembretes(c.lembrete).map((m) => inicio - m * 60000).concat([inicio]).filter((t) => t > agora).sort((a, b) => a - b);
    return ts.length ? ts[0] : null;
  }
  const hhmm = (t) => { const d = new Date(t - 3 * 3600000); return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };
  const chaveAlarme = (c, t) => c.id + "@" + t;
  function abrirAtalho(hora, rotulo) {
    location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(ATALHO)}&input=text&text=${encodeURIComponent(hora + "|" + rotulo)}`;
  }
  function oferecerAlarme(c, recemSalvo) {
    const t = horaAlarme(c); if (!t) return;
    const ofertas = J.store.get("alarme.oferecidos", {});
    const k = chaveAlarme(c, t);
    if (t - Date.now() > 23.5 * 3600000) {
      if (recemSalvo) bolha("jarbas", `Os avisos já vão tocar como urgentes e repetidos. O alarme do Relógio só pode ser marcado para as próximas 24 horas, então eu peço para marcá-lo na véspera, quando o senhor abrir o Jarbas.`, "tecnico");
      return;
    }
    if (ofertas[k] && !recemSalvo) return;
    ofertas[k] = Date.now(); J.store.set("alarme.oferecidos", ofertas);
    const hora = hhmm(t);
    const b = el("button", { class: "btn primario", type: "button", text: `⏰ Pôr alarme às ${J.fmtH(hora)}`, onclick: () => {
      if (!J.store.get("atalho.ok")) return mostrarAtalho(() => abrirAtalho(hora, c.titulo));
      b.textContent = "Abrindo o Atalhos…"; abrirAtalho(hora, c.titulo);
    } });
    const caixa = el("div", { class: "msg jarbas" }, el("div", { text: `Para tocar como alarme de verdade, toque abaixo e eu crio o alarme no Relógio (${c.titulo}).` }), el("div", { class: "acoes", style: "margin-top:10px" }, b));
    chat.append(caixa); rolar();
  }
  /* ao abrir o app: oferece o alarme dos compromissos com alarme que entraram nas próximas 24 h */
  function revisarAlarmes() { A.expandir(J.agora().data, J.addDias(J.agora().data, 1)).filter((c) => c.alarme).forEach((c) => oferecerAlarme(c, false)); }
  function mostrarAtalho(depois) {
    const raiz = $("inicio"); raiz.hidden = false;
    const fechar = () => { raiz.hidden = true; raiz.replaceChildren(); if (telaAtual === "ajustes") renderAjustes(); };
    const pronto = el("button", { class: "btn primario", type: "button", text: "Já criei. Testar (alarme em 2 min)", onclick: () => {
      J.store.set("atalho.ok", true); fechar();
      if (depois) depois(); else abrirAtalho(hhmm(Date.now() + 120000), "Teste do Jarbas");
    } });
    raiz.replaceChildren(el("div", { class: "inicio-in" },
      el("div", { class: "orbe" }, el("i")),
      el("h2", { text: "Alarme de verdade" }),
      el("p", { class: "lead", text: "Uma vez só. Crio o alarme no app Relógio pelo app Atalhos (já vem no iPhone). Ele toca como despertador, mesmo no silencioso." }),
      el("ol", { class: "passos" },
        el("li", { html: `<span>Abra o app <b>Atalhos</b>, toque no <b>+</b> e dê o nome <b>${ATALHO}</b> (exatamente assim).</span>` }),
        el("li", { html: `<span>Toque em <b>Adicionar Ação</b>, busque <b>Dividir Texto</b> e adicione. Toque em <b>Texto</b> e escolha <b>Entrada do Atalho</b>. Em <b>Novas Linhas</b>, escolha <b>Personalizado</b> e digite <b>|</b> (barra em pé).</span>` }),
        el("li", { html: `<span>Adicione <b>Obter Item da Lista</b> (deixe <b>Primeiro Item</b>). Depois adicione outra <b>Obter Item da Lista</b>, escolha <b>Último Item</b> e, em <b>Lista</b>, escolha <b>Texto Dividido</b>.</span>` }),
        el("li", { html: `<span>Adicione <b>Criar Alarme</b> (do Relógio). Em <b>Hora</b>, toque e escolha a variável <b>Item da Lista</b> (o primeiro). Em <b>Rótulo</b>, escolha o segundo <b>Item da Lista</b>.</span>` }),
        el("li", { html: `<span>Se o Atalhos perguntar de onde recebe a entrada, deixe <b>Texto</b>. Toque em <b>OK</b> para salvar e volte aqui.</span>` })),
      pronto,
      el("p", { class: "fraco", text: "Na primeira vez, o iPhone pergunta se o Atalhos pode mexer no Relógio: toque em Permitir. Depois, cada alarme é criado com um toque." }),
      el("button", { class: "ligacao", type: "button", text: "Agora não", onclick: fechar })));
  }

  /* ================= Calendário do iPhone (widget da tela inicial), via Atalho ================= */
  const ATALHO_CAL = "Jarbas Calendário";
  const calPronto = () => !!J.store.get("calendario.ok");
  const calAtrasado = () => calPronto() && J.store.get("calendario.carimbo") !== A.carimbo();
  function enviarCalendario() {
    J.store.set("calendario.carimbo", A.carimbo()); J.store.set("calendario.em", Date.now());
    if (telaAtual === "agenda") A.render();
    location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(ATALHO_CAL)}&input=text&text=${encodeURIComponent(A.textoCalendario(J.agora().data, 60))}`;
  }
  J.ui.enviarCalendario = () => (calPronto() ? enviarCalendario() : mostrarAtalhoCal());
  J.ui.botaoCalendario = () => el("button", { class: "btn" + (calAtrasado() ? " primario" : ""), type: "button", style: "margin-top:12px;width:100%",
    text: !calPronto() ? "📅 Ver no widget do Calendário do iPhone" : calAtrasado() ? "📅 Atualizar o Calendário do iPhone" : "📅 Calendário do iPhone em dia (enviar de novo)",
    onclick: J.ui.enviarCalendario });
  /* depois de marcar, mudar ou desmarcar: um botão para levar ao Calendário (só se já estiver configurado) */
  function oferecerCalendario() {
    if (!calAtrasado()) return;
    const b = el("button", { class: "btn", type: "button", text: "📅 Atualizar o widget do Calendário", onclick: () => { b.textContent = "Abrindo o Atalhos…"; enviarCalendario(); } });
    chat.append(el("div", { class: "msg jarbas" }, el("div", { class: "acoes" }, b))); rolar();
  }
  function mostrarAtalhoCal() {
    const raiz = $("inicio"); raiz.hidden = false;
    const fechar = () => { raiz.hidden = true; raiz.replaceChildren(); if (telaAtual === "ajustes") renderAjustes(); if (telaAtual === "agenda") A.render(); };
    const pronto = el("button", { class: "btn primario", type: "button", text: "Já fiz. Enviar meus compromissos", onclick: () => { J.store.set("calendario.ok", true); fechar(); enviarCalendario(); } });
    raiz.replaceChildren(el("div", { class: "inicio-in" },
      el("div", { class: "orbe" }, el("i")),
      el("h2", { text: "Compromissos no widget" }),
      el("p", { class: "lead", text: "Uma vez só. Eu copio os compromissos do Jarbas para um calendário chamado Jarbas no app Calendário. Aí o widget do Calendário na tela inicial mostra os próximos, igual aos outros eventos. Tudo grátis e fica só no seu iPhone." }),
      el("ol", { class: "passos" },
        el("li", { html: `<span>No app <b>Calendário</b>, toque em <b>Calendários</b> (embaixo), depois <b>Adicionar Calendário</b> e dê o nome <b>Jarbas</b>. Use só para o Jarbas: ele é apagado e refeito a cada envio.</span>` }),
        el("li", { html: `<span>No app <b>Atalhos</b>, toque no <b>+</b> e dê o nome <b>${ATALHO_CAL}</b> (exatamente assim, com acento).</span>` }),
        el("li", { html: `<span>Adicione <b>Encontrar Eventos do Calendário</b>. Toque em <b>Adicionar Filtro</b> e deixe <b>Calendário é Jarbas</b>.</span>` }),
        el("li", { html: `<span>Adicione <b>Se</b> (deixe <b>Eventos do Calendário tem qualquer valor</b>). Dentro do Se, antes do <b>Senão</b>, adicione <b>Remover Eventos</b> e, se ela não mostrar sozinha, escolha <b>Eventos do Calendário</b>.</span>` }),
        el("li", { html: `<span>Depois do <b>Fim do Se</b>, adicione <b>Dividir Texto</b>: em <b>Texto</b> escolha <b>Entrada do Atalho</b> e deixe <b>Novas Linhas</b>.</span>` }),
        el("li", { html: `<span>Adicione <b>Repetir com Cada</b> (com <b>Texto Dividido</b>). Dentro dele, adicione outro <b>Dividir Texto</b> com <b>Item de Repetição</b>, em <b>Personalizado</b> digite <b>|</b> (barra em pé).</span>` }),
        el("li", { html: `<span>Ainda dentro, adicione 3 vezes <b>Obter Item da Lista</b> (todas com <b>Texto Dividido</b> de cima): a 1ª <b>Primeiro Item</b>, a 2ª <b>Item no Índice</b> 2, a 3ª <b>Último Item</b>.</span>` }),
        el("li", { html: `<span>Adicione <b>Adicionar Novo Evento</b>: <b>Título</b> = 3º Item da Lista, <b>Calendário</b> = Jarbas, data de <b>início</b> = 1º, data de <b>fim</b> = 2º, <b>Alerta</b> = Nenhum (os avisos já vêm do Jarbas). Para escolher, toque no campo e depois na bolinha da ação certa.</span>` }),
        el("li", { html: `<span>Toque em <b>OK</b> e volte aqui. Se não tiver o widget, segure a tela inicial, toque em <b>Editar › Adicionar Widget › Calendário</b>.</span>` })),
      pronto,
      el("p", { class: "fraco", text: "Na primeira vez o iPhone pergunta se o Atalhos pode usar o Calendário e se pode apagar eventos: toque em Permitir (para não perguntar sempre: Ajustes › Apps › Atalhos › Avançado › Permitir Apagar sem Confirmar). Depois do envio, toque em ◀ Jarbas no canto de cima para voltar." }),
      el("button", { class: "ligacao", type: "button", text: "Agora não", onclick: fechar })));
  }

  /* ================= lembretes ================= */
  let avisoAtual = null;
  function avisar(c, quando) {
    if (c.tarefa) return avisarTarefa(c);
    avisoAtual = c;
    $("aviso-t").textContent = c.titulo;
    $("aviso-s").textContent = (c.diaInteiro ? "Dia inteiro" : "Às " + J.fmtH(c.inicio)) + " · " + quando + (c.local ? " · " + c.local : "");
    $("aviso").hidden = false;
    V.destravar(); V.som("aviso"); J.vibrar([200, 100, 200]);
    setTimeout(() => dizer(`Com licença, senhor. Lembrete: ${c.titulo}${c.diaInteiro ? "" : ", às " + J.fmtH(c.inicio)}, ${quando}.`), 1100);
    try { if ("Notification" in window && Notification.permission === "granted" && navigator.serviceWorker) navigator.serviceWorker.ready.then((r) => r.showNotification("Jarbas · " + c.titulo, { body: (c.diaInteiro ? "Hoje" : "Às " + J.fmtH(c.inicio)) + ", " + quando, icon: "icons/icon-192.png", tag: c.id })); } catch (e) {}
  }
  function avisarTarefa(c) {
    avisoAtual = c;
    $("aviso-t").textContent = (c.ehLista ? "Lista: " : "Tarefa: ") + c.titulo;
    $("aviso-s").textContent = c.semHora ? "Para hoje" : (c.repete ? "Às " : "Prazo às ") + J.fmtH(c.inicio);
    $("aviso").hidden = false;
    V.destravar(); V.som("aviso"); J.vibrar([200, 100, 200]);
    if (c.periodico) { $("aviso-t").textContent = "⏰ " + c.titulo; $("aviso-s").textContent = `Lembrete ${c.numero} de ${c.total} · ${J.fmtH(c.inicio)}`; setTimeout(() => dizer(`Com licença, senhor. Lembrete: ${c.titulo}.`), 1100); return; }
    if (c.ehLista) { $("aviso-s").textContent = [c.semHora ? "Hoje" : "Às " + J.fmtH(c.inicio), c.local].filter(Boolean).join(" · "); T.mostrarLista(c.listaId); setTimeout(() => dizer(`Com licença, senhor. Lembrete da lista ${c.titulo}${c.semHora ? ", hoje" : ", às " + J.fmtH(c.inicio)}${c.local ? ": " + c.local : ""}.`), 1100); return; }
    setTimeout(() => dizer(`Com licença, senhor. Lembrete da tarefa: ${c.titulo}${c.semHora ? ", para hoje" : ", às " + J.fmtH(c.inicio)}.`), 1100);
  }
  $("aviso-ok").onclick = () => { $("aviso").hidden = true; avisoAtual = null; };
  /* alerta de gastos (finanças): faixa no topo, som e, se pedido, a fala do Jarbas */
  J.ui.alertaFin = function (al, falar) {
    $("aviso-t").textContent = (al.ico ? al.ico + " " : al.tom === "neg" ? "⛔ " : al.tom === "alerta" ? "⚠️ " : "💡 ") + al.titulo;
    $("aviso-s").textContent = al.texto;
    $("aviso").hidden = false; avisoAtual = null;
    try { V.destravar(); if (al.tom !== "info") V.som("aviso"); } catch (e) {}
    J.vibrar(al.tom === "neg" ? [200, 100, 200] : 120);
    if (falar) setTimeout(() => dizer(al.fala || al.texto), 600);
  };
  const verificar = () => { A.verificarLembretes(avisar); A.verificarLembretes(avisar, T.comoCompromissos().concat(J.periodicos.comoCompromissos())); };
  setInterval(verificar, 2000);
  setTimeout(revisarAlarmes, 4000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { T.renovar(); verificar(); contador(); contadorT(); if (telaAtual === "tarefas") T.render(); revisarAlarmes(); J.avisos.sincronizar(); if (telaAtual === "agenda") A.render(); } });

  /* ================= ajustes ================= */
  function interruptor(ligado, aoMudar, rotulo) {
    const i = el("input", { type: "checkbox", role: "switch", "aria-label": rotulo }); i.checked = !!ligado; i.onchange = () => aoMudar(i.checked);
    return el("label", { class: "chave-sw" }, i, el("span"));
  }
  function linha(rot, sub, direita) { return el("div", { class: "linha" }, el("div", { class: "rot" }, rot, sub ? el("small", { text: sub }) : null), direita); }
  function selecao(opcoes, valor, aoMudar, rotulo) {
    const s = el("select", { "aria-label": rotulo }); opcoes.forEach(([v, t]) => s.append(el("option", { value: v, text: t }))); s.value = valor; s.onchange = () => aoMudar(s.value); return s;
  }
  function renderAjustes() {
    const raiz = $("ajustes"); const tem = G.temChave();
    const cerebro = el("div", { class: "grupo" },
      linha("Google Gemini", tem ? "Modelo: " + G.modelo() + (() => { const m = J.store.get("gemini.medida", null); return m ? " · última resposta: " + (m.total / 1000).toFixed(1).replace(".", ",") + " s (" + m.modelo + ")" : ""; })() : "Sem chave: só agenda básica por texto", el("span", { class: "pilula" + (tem ? "" : " nao"), text: tem ? "Conectado" : "Desligado" })),
      linha(tem ? "Trocar a chave" : "Configurar a chave grátis", "Passo a passo no Google AI Studio", el("button", { class: "btn", type: "button", text: tem ? "Trocar" : "Configurar", onclick: () => mostrarInicio("chave") })));

    const vozes = V.vozesOrdenadas();
    const premium = V.modo() === "premium";
    const voz = el("div", { class: "grupo" },
      linha("Responder em voz", null, interruptor(V.ligada(), (v) => { J.store.set("voz.ligada", v); pintarVoz(); if (!v) V.calar(); }, "Responder em voz")),
      linha("Tipo de voz", premium ? "Mais natural, porém demora alguns segundos e tem cota diária" : "Responde na hora", selecao([["premium", "Premium"], ["iphone", "Do iPhone"]], V.modo(), (v) => { J.store.set("voz.modo", v); renderAjustes(); }, "Tipo de voz")),
      premium ? linha("Voz premium", null, selecao(V.VOZES_PREMIUM, V.vozPremium(), (v) => { J.store.set("voz.premium", v); testarVoz(); }, "Voz premium"))
        : linha("Voz do iPhone", vozes.length ? null : "Nenhuma voz em português encontrada", selecao([["", "Automática"]].concat(vozes.map((v) => [v.name, v.name + (V.masculina(v) ? " ♂" : "")])), V.vozIphone(), (v) => { J.store.set("voz.iphone", v); testarVoz(); }, "Voz do iPhone")),
      premium ? null : linha("Jeito de falar", null, selecao([["ia", "Assistente de IA"], ["natural", "Natural"], ["grave", "Grave e calmo"]], J.store.get("voz.estilo", "ia"), (v) => { J.store.set("voz.estilo", v); testarVoz(); }, "Jeito de falar")),
      linha("Ouvir um exemplo", null, el("button", { class: "btn", type: "button", text: "Ouvir", onclick: testarVoz })),
      V.iphoneOuveDisponivel() ? linha("Ouvir pelo iPhone", "Entendo sua fala pelo próprio iPhone, sem gastar a IA. Desligado, o áudio vai para o Gemini", interruptor(J.store.get("voz.ouvirIphone", true), (v) => { J.store.set("voz.ouvirIphone", v); J.store.del("voz.ouvirIphoneFalhou"); }, "Ouvir pelo iPhone")) : null,
      linha("Conversa contínua", "Quando eu fizer uma pergunta, o microfone abre sozinho", interruptor(J.store.get("voz.continua", true), (v) => J.store.set("voz.continua", v), "Conversa contínua")));

    const AV = J.avisos, avOn = AV.ativo();
    const msgAv = el("small", { text: "" });
    const testar = (seg) => async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { await AV.teste(seg); J.ui.toast(seg ? `Aviso de teste chega em ${seg} s. Pode bloquear a tela.` : "Aviso de teste enviado"); }
      catch (err) { J.ui.toast(err && err.status === 429 ? "O ntfy grátis bloqueou por excesso de avisos. Tente de novo em 1 hora." : err && err.status ? `O ntfy recusou (erro ${err.status}).` : "Não consegui enviar. Confira a internet."); }
      b.disabled = false; renderAjustes();
    };
    const diag = AV.diagnostico();
    const linhaDiag = avOn && diag ? linha("Último envio ao ntfy", (diag.estado === "ok" ? "Funcionando" : "Falhou: " + diag.estado) + " · " + new Date(diag.em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + (diag.cortados ? ` · ${diag.cortados} aviso(s) extra(s) cortado(s) para caber no limite grátis` : ""), el("span", { class: "pilula" + (diag.estado === "ok" ? "" : " nao"), text: diag.estado === "ok" ? "OK" : "Erro" })) : null;
    const avisos = el("div", { class: "grupo" },
      linha("Avisos com o app fechado", avOn ? "Ligado: os lembretes chegam pelo app ntfy, mesmo com a tela bloqueada" : "Chegam mesmo com o Jarbas fechado e a tela bloqueada", interruptor(avOn, (v) => { AV.ligar(v); renderAjustes(); J.ui.toast(v ? "Avisos ligados" : "Avisos desligados"); }, "Avisos com o app fechado")),
      linhaDiag,
      linha("Repetir o aviso", "Toca de novo a cada minuto. O ntfy grátis só toca uns 10 avisos por hora; se passar disso, corto as repetições primeiro", selecao([["0", "Não repetir"], ["1", "1 vez"], ["2", "2 vezes"], ["3", "3 vezes"], ["5", "5 vezes"]], String(AV.repeticoes()), (v) => { J.store.set("ntfy.repetir", Number(v)); AV.sincronizarTudo(); }, "Repetir o aviso")),
      linha("Alarme do Relógio", J.store.get("atalho.ok") ? "Pronto: peça \"com alarme\" e eu crio no Relógio" : "Para tocar como despertador (uma vez só)", el("button", { class: "btn", type: "button", text: J.store.get("atalho.ok") ? "Testar" : "Configurar", onclick: () => J.store.get("atalho.ok") ? abrirAtalho(hhmm(Date.now() + 120000), "Teste do Jarbas") : mostrarAtalho() })),
      linha("Widget do Calendário", calPronto() ? (calAtrasado() ? "Há mudanças para enviar ao calendário Jarbas" : "Em dia: os compromissos aparecem no widget do Calendário") : "Ver os próximos compromissos na tela inicial (uma vez só)", el("button", { class: "btn", type: "button", text: calPronto() ? "Enviar" : "Configurar", onclick: J.ui.enviarCalendario })),
      calPronto() ? linha("Passo a passo do widget", null, el("button", { class: "btn", type: "button", text: "Ver", onclick: mostrarAtalhoCal })) : null,
      linha("Passo a passo", "Instalar o ntfy e ligar ao Jarbas (uma vez só)", el("button", { class: "btn", type: "button", text: "Ver", onclick: mostrarNtfy })),
      linha("Testar agora", null, el("button", { class: "btn", type: "button", text: "Enviar", onclick: testar(0) })),
      linha("Testar com a tela bloqueada", "Chega em 30 segundos", el("button", { class: "btn", type: "button", text: "Agendar", onclick: testar(30) })), msgAv);
    const inputArq = el("input", { type: "file", accept: "application/json,.json", hidden: true, onchange: importar });
    const dados = el("div", { class: "grupo" },
      linha("Fazer backup", "Salva agenda e ajustes num arquivo", el("button", { class: "btn", type: "button", text: "Exportar", onclick: exportar })),
      linha("Restaurar backup", null, el("button", { class: "btn", type: "button", text: "Importar", onclick: () => inputArq.click() })),
      linha("Limpar a conversa", "A agenda não é apagada", el("button", { class: "btn perigo", type: "button", text: "Limpar", onclick: (e) => {
        const b = e.currentTarget; if (b.dataset.ok !== "1") { b.dataset.ok = "1"; b.textContent = "Confirmar"; return; }
        historico = []; salvarHist(); chat.replaceChildren(); descartarPendente(); bolha("jarbas", variar(PRONTO, "pronto")); J.ui.toast("Conversa limpa"); renderAjustes();
      } })), inputArq);

    const app = el("div", { class: "grupo" },
      linha("Instalado na tela de início", instalado() ? "Funcionando como aplicativo" : "Abra no Safari e adicione à Tela de Início", el("span", { class: "pilula" + (instalado() ? "" : " nao"), text: instalado() ? "Sim" : "Não" })),
      (J.store.get("voz.diag", []).length ? linha("Diagnóstico da voz", J.store.get("voz.diag", []).slice(-3).join(" · "), el("button", { class: "btn", type: "button", text: "Limpar", onclick: () => { J.store.set("voz.diag", []); renderAjustes(); } })) : null),
      instalado() ? null : linha("Como instalar", null, el("button", { class: "btn", type: "button", text: "Ver", onclick: () => mostrarInicio("instalar") })));

    raiz.replaceChildren(
      el("div", { class: "secao" }, el("h3", { text: "Cérebro" }), cerebro),
      el("div", { class: "secao" }, el("h3", { text: "Voz" }), voz),
      el("div", { class: "secao" }, el("h3", { text: "Lembretes" }), avisos),
      el("div", { class: "secao" }, el("h3", { text: "Contatos (para ligar pelo Jarbas)" }), J.contatos.renderGrupo()),
      el("div", { class: "secao" }, el("h3", { text: "Seus dados (ficam só neste iPhone)" }), dados),
      el("div", { class: "secao" }, el("h3", { text: "Aplicativo" }), app),
      el("p", { class: "rodape", text: `Jarbas ${VERSAO} · seu assistente pessoal` }));
  }
  V.onVozes = () => { if (telaAtual === "ajustes") renderAjustes(); };
  function testarVoz() { V.destravar(); V.falar(`A paz de Deus, senhor, ${J.saudacao().toLowerCase()}. Sou o Jarbas. Em que posso ajudá-lo?`, { forcar: true }); }

  async function exportar() {
    const dados = JSON.stringify(J.store.exportar(), null, 1);
    const nome = `jarbas-backup-${J.agora().data}.json`;
    try {
      const arq = new File([dados], nome, { type: "application/json" });
      if (navigator.canShare && navigator.canShare({ files: [arq] })) { await navigator.share({ files: [arq], title: "Backup do Jarbas" }); return; }
    } catch (e) { if (e && e.name === "AbortError") return; }
    const a = el("a", { href: URL.createObjectURL(new Blob([dados], { type: "application/json" })), download: nome }); document.body.append(a); a.click(); a.remove();
  }
  function importar(e) {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { try { J.store.importar(JSON.parse(r.result)); J.ui.toast("Backup restaurado"); setTimeout(() => location.reload(), 700); } catch (err) { J.ui.toast(err.message || "Arquivo inválido"); } };
    r.readAsText(f); e.target.value = "";
  }

  /* ================= passo a passo do ntfy ================= */
  function mostrarNtfy() {
    const AV = J.avisos, topico = AV.topico();
    const raiz = $("inicio"); raiz.hidden = false;
    const fechar = () => { raiz.hidden = true; raiz.replaceChildren(); if (telaAtual === "ajustes") renderAjustes(); };
    const copiar = el("button", { class: "btn", type: "button", text: "Copiar meu canal", onclick: async (e) => {
      try { await navigator.clipboard.writeText(topico); e.currentTarget.textContent = "Copiado ✓"; } catch (err) { J.ui.toast(topico); }
    } });
    const testar = el("button", { class: "btn primario", type: "button", text: "Enviar aviso de teste", onclick: async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { AV.ligar(true); await AV.teste(0); b.textContent = "Enviado. Chegou no iPhone?"; J.vibrar(15); }
      catch (err) { b.disabled = false; b.textContent = "Sem internet. Tentar de novo"; }
    } });
    raiz.replaceChildren(el("div", { class: "inicio-in" },
      el("div", { class: "orbe" }, el("i")),
      el("h2", { text: "Avisos com o app fechado" }),
      el("p", { class: "lead", text: "Uma vez só. Depois disso, os lembretes chegam com som, mesmo com a tela bloqueada." }),
      el("ol", { class: "passos" },
        el("li", { html: `<span>Instale o app grátis <b>ntfy</b> na App Store: <a href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noopener">abrir na App Store</a>. Abra-o e toque em <b>Permitir</b> notificações.</span>` }),
        el("li", { html: `<span>Toque em <b>Copiar meu canal</b> aqui embaixo. Seu canal é <b>${topico}</b> (é secreto, não compartilhe).</span>` }),
        el("li", { html: `<span>No ntfy, toque no <b>+</b> (no alto, à direita), cole o canal em <b>Topic</b>, deixe o servidor padrão (ntfy.sh) e toque em <b>Subscribe</b>.</span>` }),
        el("li", { html: `<span>Volte aqui e toque em <b>Enviar aviso de teste</b>. Se a notificação chegar, está tudo pronto.</span>` })),
      copiar, testar,
      el("p", { class: "fraco", text: "Os avisos são agendados até 3 dias à frente; os mais distantes, o Jarbas agenda sozinho quando o senhor o abre." }),
      el("button", { class: "ligacao", type: "button", text: "Concluir", onclick: fechar })));
  }
  J.ui.mostrarNtfy = mostrarNtfy;

  /* ================= primeira vez: instalar e chave ================= */
  const ICO_COMP = '<svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
  const ICO_MAIS = '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  function mostrarInicio(passo) {
    const raiz = $("inicio"); raiz.hidden = false;
    const fechar = () => { raiz.hidden = true; raiz.replaceChildren(); };
    if (passo === "instalar") {
      raiz.replaceChildren(el("div", { class: "inicio-in" },
        el("div", { class: "orbe" }, el("i")),
        el("h2", { text: "Instale o Jarbas" }),
        el("p", { class: "lead", text: "Assim ele abre em tela cheia, como um aplicativo, e pode usar o microfone." }),
        el("ol", { class: "passos" },
          el("li", { html: `<span>Abra este endereço no <b>Safari</b>.</span>` }),
          el("li", { html: `<span>Toque em <b>Compartilhar</b> ${ICO_COMP} (na barra de baixo; se não aparecer, toque em <b>⋯</b> primeiro).</span>` }),
          el("li", { html: `<span>Role e toque em <b>Adicionar à Tela de Início</b> ${ICO_MAIS}.</span>` }),
          el("li", { html: `<span>Deixe <b>Abrir como App Web</b> ligado e toque em <b>Adicionar</b>.</span>` }),
          el("li", { html: `<span>Feche o Safari e abra o <b>Jarbas</b> pelo ícone novo na tela de início.</span>` })),
        el("button", { class: "ligacao", type: "button", text: "Continuar no navegador por enquanto", onclick: () => { J.store.set("inicio.pulouInstalar", true); fechar(); if (!G.temChave() && !J.store.get("inicio.pulouChave")) mostrarInicio("chave"); } })));
      return;
    }
    const campo = el("input", { type: "text", placeholder: "Cole aqui a chave (AQ.… ou AIza…)", autocapitalize: "off", autocorrect: "off", spellcheck: "false", "aria-label": "Chave da API do Gemini", value: "" });
    const msg = el("p", { class: "fraco", text: "A chave fica guardada só neste iPhone." });
    const botao = el("button", { class: "btn primario", type: "button", text: "Conectar o Jarbas" });
    botao.onclick = async () => {
      const k = campo.value.trim().replace(/\s+/g, "");
      if (k.length < 20) { msg.textContent = "Essa chave parece incompleta. Copie de novo no AI Studio."; msg.style.color = "var(--alerta)"; return; }
      botao.disabled = true; botao.textContent = "Testando a chave…"; msg.style.color = ""; msg.textContent = "Conversando com o Google…";
      try {
        await G.configurar(k);
        fechar(); renderAjustes(); V.destravar();
        dizer("Conectado, senhor. Estou pronto.", { guardar: false });
      } catch (e) {
        botao.disabled = false; botao.textContent = "Conectar o Jarbas"; msg.style.color = "var(--alerta)";
        msg.textContent = e.tipo === "chave" ? "O Google recusou essa chave. Confira se copiou inteira." : e.tipo === "rede" ? "Sem internet. Tente de novo." : "Não deu certo agora (" + (e.message || "erro") + "). Tente de novo.";
      }
    };
    raiz.replaceChildren(el("div", { class: "inicio-in" },
      el("div", { class: "orbe" }, el("i")),
      el("h2", { text: "Ligue o cérebro do Jarbas" }),
      el("p", { class: "lead", text: "Leva 2 minutos e é grátis. Só precisa de uma conta Google (a do Gmail serve)." }),
      el("ol", { class: "passos" },
        el("li", { html: `<span>Toque aqui: <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> e entre com sua conta Google. Se pedir, aceite os termos.</span>` }),
        el("li", { html: `<span>Toque em <b>Create API key</b> (Criar chave de API). Se perguntar o projeto, escolha o que aparecer ou crie um novo.</span>` }),
        el("li", { html: `<span>Toque em <b>Copiar</b> ao lado da chave (começa com <b>AQ.</b> ou <b>AIza</b>).</span>` }),
        el("li", { html: `<span>Volte aqui, cole no campo abaixo e toque em <b>Conectar</b>. Não precisa cadastrar cartão.</span>` })),
      campo, botao, msg,
      el("button", { class: "ligacao", type: "button", text: G.temChave() ? "Voltar" : "Fazer isso depois", onclick: () => { J.store.set("inicio.pulouChave", true); fechar(); } })));
  }

  /* ================= teclado e tela (iPhone) ================= */
  function ajustarAltura() {
    const vv = window.visualViewport; const h = vv ? vv.height : window.innerHeight;
    document.documentElement.style.setProperty("--altura", h + "px");
    document.body.classList.toggle("teclado", !!vv && window.innerHeight - vv.height > 120);
    if (vv && vv.offsetTop) window.scrollTo(0, 0);
    if (telaAtual === "conversa") rolar();
    const ativo = document.activeElement; if (ativo && !$("folha").hidden && ativo.closest && ativo.closest(".folha-caixa")) setTimeout(() => mostrarCampo(ativo), 50);
  }
  if (window.visualViewport) { visualViewport.addEventListener("resize", ajustarAltura); visualViewport.addEventListener("scroll", ajustarAltura); }
  window.addEventListener("resize", ajustarAltura); ajustarAltura();
  document.addEventListener("gesturestart", (e) => e.preventDefault()); // sem zoom de pinça
  let ultimoToque = 0;
  document.addEventListener("touchend", (e) => { const t = Date.now(); if (t - ultimoToque < 300 && !e.target.closest("input,textarea,select")) e.preventDefault(); ultimoToque = t; }, { passive: false });
  document.addEventListener("pointerdown", () => V.destravar(), { passive: true });

  /* ================= início ================= */
  function iniciar() {
    pintarVoz(); contador(); contadorT(); G.revisar(); J.avisos.sincronizar();
    const recentes = historico.slice(-16);
    let ultimoDia = "";
    recentes.forEach((h) => {
      const d = h.t ? new Date(h.t).toLocaleDateString("pt-BR", { timeZone: J.TZ }) : "";
      if (d && d !== ultimoDia) { ultimoDia = d; chat.append(el("div", { class: "data-sep", text: d === new Date().toLocaleDateString("pt-BR", { timeZone: J.TZ }) ? "Hoje" : d })); }
      bolha(h.de, h.texto, h.voz ? "voz" : "");
    });
    if (historico.length) $("sugestoes").hidden = true;
    /* só cumprimenta ao abrir se a conversa estiver vazia ou parada há mais de 30 min (evita resposta "duplicada") */
    const ult = historico[historico.length - 1];
    if (!ult || !ult.t || Date.now() - ult.t > 30 * 60000) bolha("jarbas", variar(PRONTO, "pronto"));
    if (ehIOS && !instalado() && !J.store.get("inicio.pulouInstalar")) mostrarInicio("instalar");
    else if (!G.temChave() && !J.store.get("inicio.pulouChave")) mostrarInicio("chave");
    verificar();
  }
  iniciar();

  /* atualização garantida: compara com a versão publicada e recarrega sozinho */
  async function checarVersao() {
    try {
      const r = await fetch("versao.json?t=" + Date.now(), { cache: "no-store" });
      if (!r.ok) return;
      const v = (await r.json()).versao;
      if (v && v !== VERSAO && sessionStorage.getItem("jarbas.recarregou") !== v) {
        sessionStorage.setItem("jarbas.recarregou", v);
        try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch (e) {}
        try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map((x) => x.update())); } catch (e) {}
        location.reload();
      }
    } catch (e) {}
  }
  checarVersao();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checarVersao(); });

  /* aplicativo offline + atualizações */
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").then((reg) => {
      reg.addEventListener("updatefound", () => {
        const n = reg.installing; if (!n) return;
        n.addEventListener("statechange", () => { if (n.state === "installed" && navigator.serviceWorker.controller) J.ui.toast("Atualizando o Jarbas…"); });
      });
      document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
  }

  /* para testes automatizados */
  J._teste = { processar, executar, get pendente() { return pendente; }, enviarTexto, mostrar, ouvir };
})(window.J);
