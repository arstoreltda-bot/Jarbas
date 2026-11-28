/* Jarbas · lembretes que se repetem "a cada X minutos/horas" (ex.: beber água a cada 1 hora até as 18h) */
"use strict";
(function (J) {
  const P = (J.periodicos = {});
  const COL = "periodicos";
  const el = J.el;
  const MAX = 96; // no máximo 96 avisos por lembrete

  P.lista = () => J.store.lista(COL).filter((p) => p.ativo !== false);
  P.obter = (id) => J.store.lista(COL).find((p) => p.id === id) || null;
  const hhmm = (t) => { const d = new Date(t - 3 * 3600000); return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };
  const dia = (t) => new Date(t - 3 * 3600000).toISOString().slice(0, 10);

  /* {titulo, acada (min), inicio (ms), fim (ms)} */
  P.criar = function ({ titulo, acada, inicio, fim, compromissoId }) {
    acada = Math.max(1, Math.round(Number(acada) || 60));
    const agora = Date.now();
    inicio = inicio && inicio > agora ? inicio : agora + acada * 60000;
    if (!fim || fim <= inicio) {
      /* padrão: até as 22h de hoje (ou até meia-noite, se já passou das 22h) */
      const hoje = J.agora().data;
      fim = J.instante(hoje, "22:00"); if (fim <= inicio) fim = J.instante(hoje, "23:59");
      if (fim <= inicio) fim = inicio;
    }
    const n = Math.floor((fim - inicio) / (acada * 60000)) + 1;
    if (n > MAX) fim = inicio + (MAX - 1) * acada * 60000;
    const d = J.store.inserir(COL, { titulo: String(titulo || "Lembrete").trim().slice(0, 120), acada, inicio, fim, ativo: true, compromissoId: compromissoId || "" });
    P.mudou(); return d;
  };
  P.parar = (id) => { J.store.remover(COL, id); P.mudou(); };
  P.mudou = () => { if (P.onMudou) P.onMudou(); };
  P.vezes = (p) => { const t = []; for (let x = p.inicio; x <= p.fim && t.length < MAX; x += p.acada * 60000) t.push(x); return t; };
  /* tira os que já acabaram */
  P.limpar = () => { const agora = Date.now(); J.store.lista(COL).forEach((p) => { if (p.fim < agora - 60000) J.store.remover(COL, p.id); }); };
  P.rotuloIntervalo = (m) => (m % 60 === 0 ? (m === 60 ? "a cada 1 hora" : `a cada ${m / 60} horas`) : m > 60 ? `a cada ${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `a cada ${m} minuto${m > 1 ? "s" : ""}`);
  P.descrever = (p) => `${P.rotuloIntervalo(p.acada)}, de ${J.fmtH(hhmm(p.inicio))} até ${J.fmtH(hhmm(p.fim))}${dia(p.fim) !== J.agora().data ? " de " + J.rotuloDia(dia(p.fim)).replace(/^.* · /, "") : ""}`;
  P.paraIA = () => P.lista().map((p) => ({ id: p.id, titulo: p.titulo, acadaMin: p.acada, ate: hhmm(p.fim) }));

  /* cada vez vira um "compromisso" de aviso na hora (app aberto e ntfy) */
  P.comoCompromissos = function () {
    const out = [], agora = Date.now();
    P.lista().forEach((p) => P.vezes(p).forEach((t, i) => {
      if (t < agora - 30 * 60000) return;
      out.push({ id: "p-" + p.id + "-" + i, titulo: p.titulo, data: dia(t), inicio: hhmm(t), fim: "", diaInteiro: false, local: "", tarefa: true, periodico: true, semHora: false, lembrete: [0], numero: i + 1, total: P.vezes(p).length });
    }));
    return out;
  };

  /* bloco na aba Tarefas */
  P.render = function () {
    const l = P.lista(); if (!l.length) return null;
    return el("div", { class: "tf-grupo" }, el("h3", { text: `Lembretes repetidos · ${l.length}` }), el("div", { class: "itens" }, ...l.map((p) => el("div", { class: "tf-item card" },
      el("span", { class: "tf-ico", text: "⏰" }),
      el("div", { class: "tf-txt" }, el("div", { class: "tt", text: p.titulo }), el("div", { class: "sub", text: P.descrever(p) })),
      el("button", { class: "btn", type: "button", text: "Parar", onclick: () => { P.parar(p.id); J.ui.toast("Lembrete parado"); } })))));
  };
})(window.J);
