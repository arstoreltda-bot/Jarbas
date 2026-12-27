/* Jarbas · Finanças (v2)
   A lógica da planilha do senhor, com um assistente em cima:
   renda do mês − contas fixas − fatura do cartão − poupança = livre para gastar;
   cada gasto do dia a dia desconta desse valor. O Jarbas calcula quanto dá para gastar hoje,
   prevê como o mês vai fechar, avisa de contas e guarda os cofrinhos.
   Tudo fica só no iPhone: nenhum valor do senhor vai para o código. */
"use strict";
(function (J) {
  const F = (J.financas = {});
  const COL = "lancamentos";
  const el = J.el;
  F.ativo = true;
  const sa = (x) => J.semAcento(x).trim();
  const pad = (n) => String(n).padStart(2, "0");
  const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const soma = (l, f) => r2(l.reduce((s, x) => s + (Number(f ? f(x) : x.valor) || 0), 0));
  const fmtD = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  /* "casamento do victor" -> "Casamento do Victor" */
  const titulo = (s) => String(s || "").trim().split(/\s+/).map((w, i) => (i && /^(do|da|de|dos|das|e|o|a|no|na|pro|pra|para|com)$/i.test(w) ? w.toLowerCase() : w === w.toLowerCase() ? cap(w) : w)).join(" ");
  /* ================= dinheiro ================= */
  const FMT = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  F.brl = (v) => FMT.format(r2(v)).replace(/\s/g, " ");
  /* sem centavos quando é redondo: "R$ 45" / "R$ 45,20" (para frases) */
  F.brlF = (v) => (Math.abs(r2(v) - Math.round(v)) < 0.005 ? F.brl(v).replace(/,00$/, "") : F.brl(v));
  /* "25,50" "1.234,56" "R$ 30" "25.5" -> número */
  F.num = function (s) {
    if (typeof s === "number") return r2(s);
    let t = String(s || "").replace(/[^\d.,-]/g, "");
    if (!t) return NaN;
    if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
    return r2(parseFloat(t));
  };
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

  /* ================= categorias ================= */
  F.CATS = [
    ["Guardado", "🐷", /\b(guardei|guardar|cofrinho|poupanca|investi|reserva)/],
    ["Igreja e doações", "🙏", /\b(igreja|oferta|dizimo|coleta|obra de deus|doacao|missao)/],
    ["Família e ajudas", "🤝", /\b(ajuda|pix|emprest|devolv|primo|prima)/],
    ["Presentes", "🎁", /\b(presente|flor|flores|album|aniversario|solitaria|lembrancinha)/],
    ["Pet", "🐶", /\b(racao|guto|pet|veterin|petshop)/],
    ["Saúde", "💊", /\b(farmacia|remedio|vitamina|propolis|strep\w*|whey|pre.?treino|consulta|exame|academia|b12|medic|dentista|creatina)/],
    ["Beleza e cuidados", "💅", /\b(cilios|creme|unha|cabelo|cabelei?reiro|barbeiro|perfume|maquiagem|pincel|shampoo|sobrancelha|skincare)/],
    ["Transporte", "🛵", /\b(uber|99|taxi|gasolina|combustivel|etanol|estacionamento|onibus|metro|oleo|moto|carro|pedagio|licenciamento|revisao|ipva|mecanico|pneu|lava.?jato)/],
    ["Alimentação", "🍔", /\b(lanche|almoco|janta|jantar|cafe|pao|pastel|marmita|mc.?donald|bk|burger|pizza|sorvete|milk ?moo|chocolate|bala|chiclete|trident|doce|pipoca|refrigerante|refri|agua|energ|pri?e?ngles|barrinha|fruta|acai|restaurante|fogao|kopenhagen|pacoca|passoca|comida|ifood|salgado|lanchonete|padaria|bolo|hamburguer|coxinha|suco)/],
    ["Casa e mercado", "🛒", /\b(mercado(?! livre)|supermercado|feira|atacad|conta de luz|energia eletrica|aluguel|gas de cozinha|limpeza)/],
    ["Compras", "🛍️", /\b(tenis|calca|camisa|camiseta|roupa|sapato|shopee|mercado livre|amazon|cubo|violino|loja|espelho|celular|fone|capinha)/],
    ["Lazer", "🎉", /\b(cinema|show|ingresso|passeio|maquina|parque|jogo|bar|festa|viagem|netflix|spotify|shopping)/],
    ["Outros", "•", null],
  ];
  F.CATEGORIAS = F.CATS.map((c) => c[0]);
  F.icone = (cat) => (F.CATS.find((c) => c[0] === cat) || F.CATS[F.CATS.length - 1])[1];
  F.categorizar = function (desc) { const t = sa(desc); const c = F.CATS.find((x) => x[2] && x[2].test(t)); return c ? c[0] : "Outros"; };
  const acharCat = (nome) => { const n = sa(nome); if (!n) return ""; return F.CATEGORIAS.find((c) => sa(c) === n) || F.CATEGORIAS.find((c) => sa(c).includes(n) || n.includes(sa(c))) || ""; };

  /* ================= mês financeiro =================
     O mês começa no dia do salário. Até o dia 15, o período leva o nome do mês em que começa
     (salário dia 5: "Dezembro" = 05/12 a 04/01). Depois do dia 15, leva o nome do mês seguinte
     (salário dia 30: "Junho" = 30/05 a 29/06). */
  F.cfg = () => Object.assign({ inicio: 1, rendas: [], fixas: [], cartao: 0, poupanca: 0, eventuais: [], poupancaAjuste: 0 }, J.store.get("fin.config", {}));
  F.salvarCfg = (c) => { J.store.set("fin.config", c); F.mudou(); };
  F.inicio = () => Math.min(31, Math.max(1, Number(F.cfg().inicio) || 1));
  const ultimoDia = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  F.addMes = (mes, n) => { const [y, m] = mes.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`; };
  const diaNoMes = (mes, dia) => { const [y, m] = mes.split("-").map(Number); return `${mes}-${pad(Math.min(dia, ultimoDia(y, m)))}`; };
  F.mesDe = function (data) {
    const { y, m } = J.dParts(data); const mes = `${y}-${pad(m)}`; const ini = F.inicio();
    if (ini <= 1) return mes;
    const comecou = data >= diaNoMes(mes, ini);
    if (ini <= 15) return comecou ? mes : F.addMes(mes, -1);
    return comecou ? F.addMes(mes, 1) : mes;
  };
  F.periodo = function (mes) {
    const [y, m] = mes.split("-").map(Number); const ini = F.inicio();
    if (ini <= 1) return { de: `${mes}-01`, ate: `${mes}-${pad(ultimoDia(y, m))}` };
    const base = ini <= 15 ? mes : F.addMes(mes, -1);
    return { de: diaNoMes(base, ini), ate: J.addDias(diaNoMes(F.addMes(base, 1), ini), -1) };
  };
  F.mesAtual = () => F.mesDe(J.agora().data);
  F.nomeMes = function (mes, curto) {
    const [y, m] = mes.split("-").map(Number); const n = J.MESES[m - 1];
    const nome = cap(n);
    return y === J.dParts(J.agora().data).y || curto ? nome : `${nome} de ${y}`;
  };
  const dias = (de, ate) => Math.round((J.dObj(ate) - J.dObj(de)) / 86400000) + 1;

  /* plano de cada mês: { rendas:[{id,nome,valor}], fixas:[{id,nome,valor,pago,dia}], cartao:{valor,pago}, poupanca:{valor,pago} } */
  const meses = () => J.store.get("fin.meses", {}) || {};
  const salvarMeses = (m) => J.store.set("fin.meses", m);
  F.mesesComDados = function () {
    const s = new Set(Object.keys(meses()));
    J.store.lista(COL).forEach((l) => s.add(l.mes || F.mesDe(l.data)));
    return [...s].filter((x) => /^\d{4}-\d{2}$/.test(x)).sort();
  };
  const doModelo = (c) => ({
    rendas: (c.rendas || []).map((x) => ({ id: J.uid(), nome: x.nome, valor: r2(x.valor) })),
    fixas: (c.fixas || []).map((x) => ({ id: J.uid(), nome: x.nome, valor: r2(x.valor), pago: false, dia: x.dia || 0 })),
    cartao: { valor: r2(c.cartao), pago: false }, poupanca: { valor: r2(c.poupanca), pago: false },
  });
  F.plano = function (mes, criar) {
    const ms = meses();
    if (ms[mes]) return ms[mes];
    /* o mês corrente abre sozinho com o padrão, mesmo que o senhor fale antes de abrir a tela de Finanças */
    if (!criar && mes !== F.mesAtual()) return null;
    const c = F.cfg(); if (!c.rendas.length && !c.fixas.length && !c.cartao && !c.poupanca) return null;
    ms[mes] = doModelo(c); salvarMeses(ms); return ms[mes];
  };
  /* mês que ainda não começou: mostra como vai abrir (com o padrão de agora), sem gravar */
  const previa = () => { const c = F.cfg(); return c.rendas.length || c.fixas.length || c.cartao || c.poupanca ? Object.assign(doModelo(c), { previa: true }) : null; };
  F.alterarPlano = function (mes, fn) { const ms = meses(); const p = ms[mes] || doModelo(F.cfg()); fn(p); ms[mes] = p; salvarMeses(ms); F.mudou(); return p; };
  F.usarComoPadrao = function (mes) {
    const p = F.plano(mes, false); if (!p) return;
    const c = F.cfg();
    c.rendas = p.rendas.map((x) => ({ nome: x.nome, valor: x.valor })); c.fixas = p.fixas.map((x) => ({ nome: x.nome, valor: x.valor, dia: x.dia || 0 }));
    c.cartao = p.cartao.valor; c.poupanca = p.poupanca.valor; F.salvarCfg(c);
  };

  /* muda um item do plano neste mês e, se "sempre", também no padrão e nos meses seguintes já abertos.
     o = { qual:"fixas"|"rendas"|"cartao"|"poupanca", nomeAnt, nome, valor, dia, remover } */
  F.definirItem = function (mes, o, sempre) {
    const ehLista = o.qual === "fixas" || o.qual === "rendas";
    const aplicar = (pl, criarSeFalta) => {
      if (!ehLista) { pl[o.qual].valor = r2(o.valor); return; }
      const ls = pl[o.qual], i = ls.findIndex((y) => (o.id && y.id === o.id) || sa(y.nome) === sa(o.nomeAnt || o.nome));
      if (o.remover) { if (i >= 0) ls.splice(i, 1); return; }
      const extra = o.qual === "fixas" && o.dia != null ? { dia: o.dia } : {};
      if (i >= 0) Object.assign(ls[i], { nome: o.nome || ls[i].nome, valor: o.valor != null ? r2(o.valor) : ls[i].valor }, extra);
      else if (criarSeFalta) ls.push(Object.assign({ id: J.uid(), nome: o.nome, valor: r2(o.valor) }, o.qual === "fixas" ? { pago: false, dia: o.dia || 0 } : {}));
    };
    const ms = meses();
    if (!ms[mes]) ms[mes] = doModelo(F.cfg());
    aplicar(ms[mes], true);
    if (sempre) {
      Object.keys(ms).filter((m) => m > mes).forEach((m) => aplicar(ms[m], true));
      const c = F.cfg();
      if (!ehLista) c[o.qual] = r2(o.valor);
      else {
        const ls = c[o.qual] = (c[o.qual] || []).slice(), i = ls.findIndex((y) => sa(y.nome) === sa(o.nomeAnt || o.nome));
        if (o.remover) { if (i >= 0) ls.splice(i, 1); }
        else { const base = i >= 0 ? ls[i] : {}; const n = { nome: o.nome || base.nome, valor: o.valor != null ? r2(o.valor) : base.valor }; if (o.qual === "fixas") n.dia = o.dia != null ? o.dia : base.dia || 0; if (i >= 0) ls[i] = n; else ls.push(n); }
      }
      J.store.set("fin.config", c);
    }
    salvarMeses(ms); F.mudou();
    return ms[mes];
  };
  /* acha conta fixa ou renda pelo nome dito (para "a conta da claro foi para 90", "meu salário agora é 2100") */
  F.acharItem = function (mes, nome) {
    const n = sa(nome);
    if (/cartao|fatura do cartao/.test(n)) return { qual: "cartao", nome: "Fatura do cartão" };
    if (/^(a |o )?(poupanca|guardar por mes)/.test(n)) return { qual: "poupanca", nome: "Poupança" };
    const c = F.acharConta(mes, nome);
    if (c && c.id !== "cartao" && c.id !== "poupanca") return { qual: "fixas", id: c.id, nome: c.nome, valor: c.valor };
    const p = F.plano(mes, false) || doModelo(F.cfg());
    const r = p.rendas.find((x) => sa(x.nome) === n.replace(/^(o |meu |minha |a )/, "") || n.includes(sa(x.nome)));
    return r ? { qual: "rendas", id: r.id, nome: r.nome, valor: r.valor } : null;
  };

  /* ================= lançamentos ================= */
  /* { id, tipo:"despesa"|"receita", valor, descricao, categoria, data, mes, origem, metaId, criadoEm } */
  F.lista = () => J.store.lista(COL).slice().sort((a, b) => (b.data || "").localeCompare(a.data || "") || String(b.criadoEm || "").localeCompare(String(a.criadoEm || "")));
  F.doMes = (mes) => F.lista().filter((l) => (l.mes || F.mesDe(l.data)) === mes);
  F.obter = (id) => J.store.lista(COL).find((l) => l.id === id) || null;
  F.normalizar = function (l) {
    l = Object.assign({ tipo: "despesa", valor: 0, descricao: "", categoria: "", data: "", mes: "" }, l || {});
    l.tipo = l.tipo === "receita" ? "receita" : "despesa";
    l.valor = Math.abs(F.num(l.valor)) || 0;
    l.descricao = cap(String(l.descricao || "").trim().replace(/[.!]+$/, "").slice(0, 80)) || (l.tipo === "receita" ? "Entrada" : "Sem descrição");
    l.data = /^\d{4}-\d{2}-\d{2}$/.test(l.data || "") ? l.data : J.agora().data;
    l.categoria = l.tipo === "receita" ? "Entrada" : l.metaId ? "Guardado" : acharCat(l.categoria) || F.categorizar(l.descricao);
    l.mes = /^\d{4}-\d{2}$/.test(l.mes || "") ? l.mes : F.mesDe(l.data);
    return l;
  };
  const campos = (l) => ({ tipo: l.tipo, valor: l.valor, descricao: l.descricao, categoria: l.categoria, data: l.data, mes: l.mes, origem: l.origem || undefined, metaId: l.metaId || undefined, cartao: l.cartao || undefined });
  F.lancar = (l) => { const d = J.store.inserir(COL, campos(F.normalizar(l))); F.mudou(); return d; };
  F.alterar = (id, l) => { const base = F.obter(id); if (!base) return null; const n = Object.assign({}, base, l); if (l.data && l.data !== base.data && !l.mes) n.mes = ""; const d = J.store.atualizar(COL, id, campos(F.normalizar(n))); F.mudou(); return d; };
  F.remover = (id) => { J.store.remover(COL, id); F.mudou(); };
  F.mudou = () => { if (F.onMudou) F.onMudou(); };

  /* ================= o mês em números ================= */
  F.resumo = function (mes) {
    const p = F.plano(mes, false) || (mes > F.mesAtual() ? previa() : null);
    const ls = F.doMes(mes);
    const desp = ls.filter((l) => l.tipo === "despesa" && !l.cartao), rec = ls.filter((l) => l.tipo === "receita");
    const noCartao = soma(ls.filter((l) => l.tipo === "despesa" && l.cartao)); // compras no crédito: entram na fatura deste mês
    const rendaPlano = p ? soma(p.rendas) : 0, receitas = soma(rec), renda = r2(rendaPlano + receitas);
    const fixas = p ? soma(p.fixas) : 0, cartao = r2((p ? p.cartao.valor : 0) + noCartao), poupanca = p ? r2(p.poupanca.valor) : 0;
    const livre = r2(renda - fixas - cartao - poupanca), gasto = soma(desp), saldo = r2(livre - gasto);
    const per = F.periodo(mes), hoje = J.agora().data;
    const atual = hoje >= per.de && hoje <= per.ate, futuro = per.de > hoje;
    const diasTotal = dias(per.de, per.ate);
    const diasRest = atual ? dias(hoje, per.ate) : 0;
    const diasPassados = atual ? diasTotal - diasRest + 1 : futuro ? 0 : diasTotal; // conta hoje
    /* quanto dá para gastar HOJE: o que sobra (sem contar hoje) dividido pelos dias que faltam, menos o que já foi hoje */
    const gastoHoje = atual ? soma(desp.filter((l) => l.data === hoje && l.categoria !== "Guardado")) : 0; // guardar não "estoura" o dia
    const baseDia = atual && diasRest ? r2((livre - (gasto - gastoHoje)) / diasRest) : 0;
    const hojePode = r2(baseDia - gastoHoje);
    const porDia = atual && saldo > 0 && diasRest ? r2(saldo / diasRest) : 0;
    /* previsão: no ritmo atual (a partir do 3º dia) */
    /* média diária ajustada (v1.21.2): até 2 gastos grandes avulsos no mês (mais de 3x o ideal do dia, ex.: mercado do mês, conserto)
       já estão no saldo e não se repetem todo dia, então não entram na média. Guardar no cofrinho também não. */
    let previsto = null, mediaDia = 0;
    if (atual && diasPassados >= 3 && livre > 0) {
      const ls2 = desp.filter((l) => l.categoria !== "Guardado" && l.data <= hoje), ideal = livre / diasTotal;
      const grandes = ls2.filter((l) => l.valor > Math.max(ideal * 3, 50));
      const base = grandes.length <= 2 ? ls2.filter((l) => !grandes.includes(l)) : ls2;
      mediaDia = r2(soma(base) / diasPassados);
      previsto = r2(saldo - mediaDia * (diasTotal - diasPassados));
    }
    const ritmo = livre > 0 && atual ? (gasto / livre) - (diasPassados / diasTotal) : 0; // >0 = gastando mais rápido que o mês
    const aPagar = p ? p.fixas.filter((x) => !x.pago && x.valor > 0).map((x) => Object.assign({}, x, { valor: F.restante(x), total: x.valor, abatido: F.abatido(x), vence: x.dia ? venceEm(mes, x.dia) : "" }))
      .concat(!p.cartao.pago && cartao > 0 ? [{ id: "cartao", nome: "Fatura do cartão", valor: cartao }] : [], !p.poupanca.pago && p.poupanca.valor > 0 ? [{ id: "poupanca", nome: "Guardar na poupança", valor: p.poupanca.valor }] : []) : [];
    const totalContas = r2(fixas + cartao + poupanca), faltaPagar = soma(aPagar), jaPago = r2(totalContas - faltaPagar);
    const nContas = p ? p.fixas.filter((x) => x.valor > 0).length + (cartao > 0 ? 1 : 0) + (poupanca > 0 ? 1 : 0) : 0;
    const porCat = {}; desp.forEach((l) => { porCat[l.categoria] = r2((porCat[l.categoria] || 0) + l.valor); });
    return { mes, plano: p, lancs: ls, desp, rec, rendaPlano, receitas, renda, fixas, cartao, poupanca, livre, gasto, saldo, per, atual, futuro,
      noCartao, totalContas, faltaPagar, jaPago, nContas, naConta: r2(renda - jaPago - gasto), diasTotal, diasRest, diasPassados, gastoHoje, hojePode, porDia, previsto, mediaDia, ritmo, aPagar, porCat };
  };
  /* dia de vencimento dentro do período do mês financeiro */
  function venceEm(mes, dia) {
    const per = F.periodo(mes); let d = diaNoMes(per.de.slice(0, 7), dia);
    if (d < per.de) d = diaNoMes(per.ate.slice(0, 7), dia);
    return d;
  }
  F.venceEm = venceEm;
  /* previsão em palavras claras: o que é real (saldo) e o que é só projeção pelo ritmo (v1.21.1)
     { tom: "pos"|"alerta"|"neg", texto } ou null */
  F.frasePrevisao = function (rs) {
    if (!rs || !rs.atual || !(rs.livre > 0)) return null;
    const ate = fmtD(rs.per.ate), m = rs.mediaDia || 0, se = `Se o senhor seguir com a média de ${F.brl(m)} por dia`;
    if (rs.saldo < -0.005) return { tom: "neg", texto: `Os gastos do dia a dia já passaram ${F.brl(-rs.saldo)} do livre do mês.` };
    if (rs.saldo < 0.005) return { tom: "alerta", texto: `O senhor não está negativo: o livre do mês acabou.${rs.previsto != null && rs.previsto < 0 ? ` Atenção: ${se.charAt(0).toLowerCase() + se.slice(1)} até ${ate}, o mês fecha ${F.brl(-rs.previsto)} no vermelho.` : ` Sem novos gastos até ${ate}, fecha em ${F.brl(0)}.`}` };
    if (rs.previsto == null) return null;
    if (rs.previsto >= 0) return { tom: "pos", texto: `Restam ${F.brl(rs.saldo)}. ${se}, sobram uns ${F.brl(rs.previsto)} no fim do mês.` };
    return { tom: "alerta", texto: `Restam ${F.brl(rs.saldo)}, o senhor não está negativo. Atenção: ${se.charAt(0).toLowerCase() + se.slice(1)}, o mês fecha ${F.brl(-rs.previsto)} no vermelho. Para não faltar, até ${F.brl(rs.porDia)} por dia até ${ate}.` };
  };
  F.status = function (rs) {
    if (rs.saldo < -0.005) return { tom: "neg", txt: "Passou do limite" };
    if (rs.atual && Math.abs(rs.saldo) < 0.005 && rs.gasto > 0) return { tom: "alerta", txt: "Livre acabou" };
    if (!rs.atual || rs.livre <= 0) return { tom: "ok", txt: "" };
    if (rs.ritmo > 0.12 || rs.hojePode < 0) return { tom: "alerta", txt: "Acima do ritmo" };
    return { tom: "ok", txt: "No ritmo" };
  };

  /* ================= contas fixas ================= */
  F.acharConta = function (mes, nome) {
    const n = sa(nome).replace(/^(a |o |as |os )/, "").replace(/^conta (do |da |de )?/, "");
    if (!n) return null;
    if (/cartao|fatura/.test(n)) return { id: "cartao", nome: "Fatura do cartão" };
    if (/poupanca|guardar|reserva|cofrinho/.test(n) && !/^guardei/.test(n)) return { id: "poupanca", nome: "Poupança" };
    const p = F.plano(mes, false); if (!p) return null;
    const ls = p.fixas;
    return ls.find((x) => sa(x.nome) === n) || ls.find((x) => sa(x.nome).length >= 4 && (n.includes(sa(x.nome)) || sa(x.nome).includes(n))) ||
      ls.find((x) => { const ps = sa(x.nome).split(/\s+/).filter((w) => w.length >= 5); return ps.length && ps.every((w) => n.includes(w)); }) || null;
  };
  F.marcarPaga = function (mes, id, pago = true, valor) {
    const p = F.alterarPlano(mes, (q) => {
      const alvo = id === "cartao" ? q.cartao : id === "poupanca" ? q.poupanca : q.fixas.find((x) => x.id === id);
      if (!alvo) return;
      alvo.pago = !!pago; if (valor != null && !isNaN(F.num(valor)) && F.num(valor) > 0) alvo.valor = F.num(valor);
      if (!pago && alvo.abates) delete alvo.abates; // "ainda não paguei": zera as baixas parciais
    });
    if (pago) cancelarAvisoConta(mes, id); else F.agendarContas();
    return p;
  };

  /* ================= baixa parcial: gasto que é de uma conta fixa =================
     ex.: "Gasolina Carro" orçada em 278; ele gasta 139 de gasolina do carro -> abate 139 (falta 139), não vira gasto a mais.
     cada baixa fica em x.abates [{id, v, data, desc}]; quando a soma chega no valor, a conta fica paga. */
  F.abatido = (x) => soma((x && x.abates) || [], (a) => a.v);
  F.restante = (x) => (!x ? 0 : x.pago ? 0 : Math.max(0, r2(x.valor - F.abatido(x))));
  const PARADA = /^(de|da|do|das|dos|e|a|o|as|os|no|na|nos|nas|em|com|pra|pro|para|conta|despesa|fixa|gasto|um|uma)$/;
  const palavras = (s) => sa(s).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w && !PARADA.test(w));
  const temPal = (ws, w) => ws.some((y) => y === w || y.replace(/s$/, "") === w.replace(/s$/, ""));
  /* a qual conta fixa um gasto pertence: { conta } quando é claro (todas as palavras do nome aparecem),
     { duvida: [contas] } quando só parece (ex.: "gasolina" e há Gasolina Moto e Gasolina Carro) */
  F.contaDoGasto = function (mes, desc) {
    const p = F.plano(mes, false), ws = palavras(desc);
    if (!p || !ws.length) return { conta: null, duvida: [] };
    const fx = p.fixas.filter((x) => x.valor > 0 || F.abatido(x) > 0);
    const cheias = fx.map((x) => ({ x, n: palavras(x.nome) })).filter((o) => o.n.length && o.n.every((w) => temPal(ws, w)));
    if (cheias.length) {
      const max = Math.max(...cheias.map((o) => o.n.length)), top = cheias.filter((o) => o.n.length === max);
      if (top.length === 1) return { conta: top[0].x, duvida: [] };
      return { conta: null, duvida: top.map((o) => o.x) };
    }
    const parecidas = fx.filter((x) => palavras(x.nome).some((w) => w.length >= 5 && temPal(ws, w)));
    return { conta: null, duvida: parecidas };
  };
  /* dá baixa de v na conta: completa a conta e devolve o que passar (sobra) para virar gasto a mais.
     forcar: ele disse que é da conta mesmo passando do valor -> a conta aumenta. */
  F.abater = function (mes, id, v, info = {}) {
    v = r2(F.num(v)); let res = null;
    const p = F.alterarPlano(mes, (q) => {
      const x = q.fixas.find((y) => y.id === id); if (!x || !(v > 0)) return;
      const ja = F.abatido(x), falta = Math.max(0, r2(x.valor - ja));
      let usa = v, sobra = 0;
      if (!ja && !x.pago && v >= x.valor * 0.9 && v <= x.valor * 1.1) { x.valor = r2(v); usa = v; } // pagou a conta inteira, com valor um pouco diferente
      else if (x.pago && !info.forcar) { usa = 0; sobra = v; }
      else if (v > falta && !info.forcar) { usa = falta; sobra = r2(v - falta); }
      if (usa > 0 && x.pago && F.abatido(x) < x.valor) x.abates = (x.abates || []).concat({ id: J.uid(), v: r2(x.valor - F.abatido(x)), data: info.data || J.agora().data, desc: "Pago" }); // já estava paga: guarda o pagamento
      if (usa > 0) {
        x.abates = (x.abates || []).concat({ id: J.uid(), v: r2(usa), data: info.data || J.agora().data, desc: String(info.desc || "").slice(0, 60) });
        if (F.abatido(x) > x.valor) x.valor = F.abatido(x);
        x.pago = F.abatido(x) >= x.valor - 0.005;
      }
      res = { id, nome: x.nome, usado: r2(usa), sobra: r2(sobra), abId: usa > 0 ? x.abates[x.abates.length - 1].id : null, pago: x.pago, total: x.valor, abatido: F.abatido(x), falta: F.restante(x) };
    });
    if (res && res.pago) cancelarAvisoConta(mes, id);
    void p; return res;
  };
  /* "já usei 16 do ônibus" / "faltam 66": acerta quanto já foi usado da conta (substitui as baixas) */
  F.definirUsado = function (mes, id, usado, total) {
    let res = null;
    F.alterarPlano(mes, (q) => {
      const x = q.fixas.find((y) => y.id === id); if (!x) return;
      if (total > 0) x.valor = r2(total);
      usado = Math.max(0, r2(F.num(usado) || 0));
      if (usado > 0) x.abates = [{ id: J.uid(), v: usado, data: J.agora().data, desc: "Ajuste" }]; else delete x.abates;
      if (F.abatido(x) > x.valor) x.valor = F.abatido(x);
      x.pago = usado > 0 && F.abatido(x) >= x.valor - 0.005;
      res = { id, nome: x.nome, usado, pago: x.pago, total: x.valor, abatido: F.abatido(x), falta: F.restante(x) };
    });
    if (res && res.pago) cancelarAvisoConta(mes, id); else F.agendarContas();
    return res;
  };
  /* o valor separado para a conta: se ela foi quitada com um valor menor que o do padrão, vale o padrão */
  F.totalSeparado = function (mes, x) {
    if (!x) return 0;
    const base = (F.cfg().fixas || []).find((y) => sa(y.nome) === sa(x.nome)), ant = (meses()[F.addMes(mes, -1)] || { fixas: [] }).fixas.find((y) => sa(y.nome) === sa(x.nome));
    const ref = (base && base.valor) || (ant && ant.valor) || 0;
    return x.pago && !F.abatido(x) && ref > x.valor ? ref : x.valor;
  };
  /* desfaz uma baixa (ex.: "não, foi gasto a mais") */
  F.desfazerAbate = function (mes, id, abId, valorAntes) {
    let tirado = 0;
    F.alterarPlano(mes, (q) => {
      const x = q.fixas.find((y) => y.id === id); if (!x || !x.abates) return;
      const a = x.abates.find((y) => y.id === abId); if (!a) return;
      tirado = a.v; x.abates = x.abates.filter((y) => y.id !== abId); if (!x.abates.length) delete x.abates;
      if (valorAntes != null) x.valor = valorAntes;
      x.pago = F.abatido(x) > 0 && F.abatido(x) >= x.valor - 0.005;
    });
    F.agendarContas();
    return tirado;
  };
  /* um gasto já lançado passa a ser baixa de uma conta fixa (sai dos gastos do dia a dia) */
  F.moverParaConta = function (lancId, contaId, forcar) {
    const l = F.obter(lancId); if (!l || l.tipo !== "despesa") return null;
    const mes = l.mes || F.mesDe(l.data);
    const r = F.abater(mes, contaId, l.valor, { data: l.data, desc: l.descricao, forcar });
    if (!r || !(r.usado > 0)) return r;
    if (r.sobra > 0) { F.alterar(l.id, { valor: r.sobra }); F.ignorarSuspeita("conta:" + l.id); } else F.remover(l.id);
    return Object.assign(r, { mes, desc: l.descricao, data: l.data });
  };
  /* frase: "Gasolina Carro: R$ 139 de R$ 278, faltam R$ 139" */
  F.fraseAbate = (r) => r.pago ? `${r.nome} completa (${F.brlF(r.total)}), marcada como paga` : `${r.nome}: já foram ${F.brlF(r.abatido)} de ${F.brlF(r.total)}, faltam ${F.brlF(r.falta)}`;

  /* ================= conferir: de onde vem o negativo e o que pode estar contado duas vezes =================
     nada é apagado sozinho: cada suspeita tem um botão que só age com o toque dele. */
  const conferidos = () => J.store.get("fin.conferidos", []) || [];
  F.ignorarSuspeita = (chave) => { J.store.set("fin.conferidos", conferidos().concat(chave).slice(-200)); F.mudou(); };
  F.conferir = function (mes) {
    mes = mes || F.mesAtual();
    const rs = F.resumo(mes), p = rs.plano, c = F.cfg(), ign = new Set(conferidos()), sus = [];
    const add = (o) => { if (!ign.has(o.chave)) sus.push(o); };
    const desp = rs.desp.filter((l) => !l.metaId);
    /* 1) gasto nos Gastos que também está (ou deveria estar) dentro de uma conta fixa já separada */
    if (p) desp.forEach((l) => {
      const cd = F.contaDoGasto(mes, l.descricao), x = cd.conta || (cd.duvida.length === 1 ? cd.duvida[0] : null);
      if (!x) return;
      const igual = (x.abates || []).some((a) => Math.abs(a.v - l.valor) < 0.01);
      if (!igual && !(F.abatido(x) > 0) && !x.pago) return; // conta sem nada usado: provavelmente o app já perguntou na hora
      add({ chave: "conta:" + l.id, tipo: "conta", lancId: l.id, contaId: x.id, valor: l.valor, jaAbatido: igual,
        texto: igual ? `${l.descricao}, ${F.brl(l.valor)}, está nos Gastos e também já foi abatido da conta fixa ${x.nome}. Está contado duas vezes.`
          : `${l.descricao}, ${F.brl(l.valor)}, está nos Gastos, mas parece ser da conta fixa ${x.nome}, que já tem ${F.brl(x.valor)} separados no mês.` });
    });
    /* 2) "guardei na poupança" nos Gastos, com a poupança do mês já separada no plano */
    if (p && p.poupanca.valor > 0) rs.desp.filter((l) => l.metaId === "poupanca").forEach((l) => add({ chave: "poup:" + l.id, tipo: "poupanca", lancId: l.id, valor: l.valor,
      texto: `"${l.descricao}", ${F.brl(l.valor)}, está nos Gastos, e a poupança do mês (${F.brl(p.poupanca.valor)}) já sai do livre pelo plano. Se é a mesma poupança, está contada duas vezes.` }));
    /* 3) o mesmo gasto lançado duas vezes (ex.: veio da planilha e foi lançado no app) */
    const vistos = {};
    desp.forEach((l) => {
      const k = `${r2(l.valor)}|${palavras(l.descricao).join(" ")}`, o = vistos[k];
      if (o && (o.data === l.data || (o.origem === "planilha") !== (l.origem === "planilha"))) add({ chave: "dup:" + l.id, tipo: "duplicado", lancId: l.id, valor: l.valor, texto: `${l.descricao}, ${F.brl(l.valor)}, aparece duas vezes nos Gastos (${fmtD(o.data)} e ${fmtD(l.data)}).` });
      else vistos[k] = l;
    });
    /* de onde vem o número: o que mudou em relação ao padrão do mês */
    const obs = [];
    const rendaPadrao = soma(c.rendas || []);
    if (p && rendaPadrao > 0 && rs.rendaPlano < rendaPadrao - 0.01) obs.push(`A renda deste mês está em ${F.brl(rs.rendaPlano)}, mas o padrão é ${F.brl(rendaPadrao)}. Faltou lançar ${F.brl(rendaPadrao - rs.rendaPlano)} (salário ou vale?).`);
    if (p) p.fixas.forEach((x) => { const b = (c.fixas || []).find((y) => sa(y.nome) === sa(x.nome)); if (b && b.valor > 0 && x.valor > b.valor + 0.01) obs.push(`A conta ${x.nome} está com ${F.brl(x.valor)} neste mês (o padrão é ${F.brl(b.valor)}): ${F.brl(x.valor - b.valor)} a mais saíram do livre.`); });
    if (rs.noCartao > 0) obs.push(`Compras no cartão deste mês somam ${F.brl(rs.noCartao)} e entram na fatura, tirando do livre.`);
    const conta = [`Renda ${F.brl(rs.renda)}`, `contas fixas ${F.brl(rs.fixas)}`, `cartão ${F.brl(rs.cartao)}`, `poupança ${F.brl(rs.poupanca)}`];
    return { rs, suspeitos: sus, obs, conta: `${conta[0]} − ${conta.slice(1).join(" − ")} = livre de ${F.brl(rs.livre)}. Gastos do dia a dia: ${F.brl(rs.gasto)}. Saldo: ${F.brl(rs.saldo)}.`,
      duplo: r2(soma(sus.filter((s) => s.tipo !== "conta" || s.jaAbatido))) };
  };
  /* resolve uma suspeita (só pelo toque dele) */
  F.resolverSuspeita = function (s) {
    const l = F.obter(s.lancId); if (!l) return null;
    if (s.tipo === "conta") { if (s.jaAbatido) { F.remover(l.id); return { ok: true, texto: "Tirado dos Gastos (já estava na conta)" }; } const a = F.moverParaConta(l.id, s.contaId); return { ok: true, texto: a && a.usado > 0 ? `Abatido da conta ${a.nome}` : "Ficou nos Gastos" }; }
    if (s.tipo === "poupanca") { const mes = l.mes || F.mesDe(l.data); F.remover(l.id); F.marcarPaga(mes, "poupanca", true); return { ok: true, texto: "Contado como a poupança do mês" }; }
    if (s.tipo === "duplicado") { F.remover(l.id); return { ok: true, texto: "Lançamento repetido apagado" }; }
    return null;
  };
  F.fraseConferir = function (mes) {
    const k = F.conferir(mes), rs = k.rs;
    const fp = F.frasePrevisao(rs);
    const ini = rs.saldo < -0.005 ? `O saldo está em ${F.brl(rs.saldo)}, senhor. ` : `O senhor não está negativo: o saldo do mês está em ${F.brl(rs.saldo)}.${fp && fp.tom !== "pos" && rs.previsto != null && rs.previsto < 0 ? ` O valor em vermelho que apareceu era só uma previsão pelo ritmo dos gastos (gastando no mesmo ritmo até ${fmtD(rs.per.ate)}), não um gasto feito.` : ""} `;
    const s = k.suspeitos.length ? ` Encontrei ${k.suspeitos.length === 1 ? "um ponto" : k.suspeitos.length + " pontos"} que podem estar contados duas vezes: ${k.suspeitos.map((x) => x.texto).join(" ")} Abri na tela para o senhor corrigir com um toque.` : " Não encontrei gasto contado duas vezes.";
    return ini + k.conta + s + (k.obs.length ? " " + k.obs.join(" ") : "");
  };

  /* ================= cofrinhos (metas) =================
     "Poupança" é o cofrinho principal: soma o que foi guardado nos meses (poupança marcada como guardada)
     + o ajuste do saldo real. Os outros cofrinhos somam os lançamentos "Guardado" ligados a eles. */
  F.metas = () => J.store.get("fin.metas", []) || [];
  const salvarMetas = (l) => { J.store.set("fin.metas", l); F.mudou(); };
  F.criarMeta = (nome, alvo, plano) => { const m = Object.assign({ id: J.uid(), nome: titulo(nome).slice(0, 40), alvo: r2(alvo) || 0, criadaEm: J.agora().data }, plano ? F.normPlanoMeta(plano) : {}); salvarMetas(F.metas().concat(m)); return m; };
  /* ---------- simulador: guardar X por mês, por N meses, com rendimento estimado ---------- */
  /* rendimento (estimativas editáveis, % ao mês): poupança = 0,5% + TR; CDB 100% do CDI ≈ Selic/12, antes do imposto */
  F.TAXAS = [["sem", "Sem rendimento", 0], ["poup", "Poupança (~0,65% ao mês)", 0.65], ["cdb", "CDB 100% do CDI (~1,05% ao mês, antes do IR)", 1.05], ["outra", "Outra taxa", null]];
  /* juros só a partir do mês "jurosDesde" (1 = desde o primeiro mês) */
  F.simular = function ({ mensal = 0, meses = 12, taxa = 0, inicial = 0, jurosDesde = 1 }) {
    const i = (Number(taxa) || 0) / 100, n = Math.max(0, Math.min(600, Math.round(meses) || 0)), P = Number(mensal) || 0;
    let tot = Number(inicial) || 0; const serie = [];
    for (let k = 1; k <= n; k++) { tot = tot * (1 + (k > jurosDesde ? i : 0)) + P; /* rende sobre o que já estava guardado no mês anterior */ serie.push({ k, dep: r2((Number(inicial) || 0) + P * k), tot: r2(tot) }); }
    const depositado = r2((Number(inicial) || 0) + P * n);
    return { mensal: r2(P), meses: n, taxa: Number(taxa) || 0, depositado, total: r2(tot), juros: r2(tot - depositado), serie };
  };
  /* quanto por mês para chegar no alvo */
  F.mensalPara = function (alvo, meses, taxa, inicial = 0) {
    const i = (Number(taxa) || 0) / 100, n = Math.max(1, Math.round(meses)), falta = alvo - inicial * Math.pow(1 + i, n);
    if (falta <= 0) return 0;
    return Math.ceil((i ? (falta * i) / (Math.pow(1 + i, n) - 1) : falta / n) * 100) / 100;
  };
  F.mesesPara = function (alvo, mensal, taxa, inicial = 0) {
    if (!(mensal > 0)) return Infinity;
    for (let n = 1; n <= 600; n++) if (F.simular({ mensal, meses: n, taxa, inicial }).total >= alvo - 0.005) return n;
    return Infinity;
  };
  F.normPlanoMeta = (p) => ({ mensal: r2(p.mensal) || 0, meses: Math.max(0, Math.round(p.meses) || 0), taxa: Number(p.taxa) || 0, taxaDesde: Number(p.taxa) > 0 ? p.taxaDesde || F.mesAtual() : "", inicio: p.inicio || F.mesAtual() });
  const difMeses = (a, b) => { const [y1, m1] = a.split("-").map(Number), [y2, m2] = b.split("-").map(Number); return (y2 - y1) * 12 + (m2 - m1); };
  /* como está a meta em relação ao plano */
  F.planoMeta = function (m) {
    if (!m || !(m.mensal > 0) || !(m.meses > 0)) return null;
    const ini = m.inicio || F.mesAtual(), [y1, m1] = ini.split("-").map(Number), [y2, m2] = F.mesAtual().split("-").map(Number);
    const decorridos = Math.max(0, Math.min(m.meses, (y2 - y1) * 12 + (m2 - m1) + 1));
    const jd = m.taxa > 0 ? Math.max(1, difMeses(ini, m.taxaDesde || ini) + 1) : 1;
    const sim = F.simular({ mensal: m.mensal, meses: m.meses, taxa: m.taxa, jurosDesde: jd }), saldo = F.saldoMeta(m.id), previsto = r2(m.mensal * decorridos);
    /* projeção: do saldo de hoje em diante, com as parcelas que faltam e o rendimento */
    const faltam = Math.max(0, m.meses - decorridos);
    const proj = F.simular({ mensal: m.mensal, meses: faltam, taxa: m.taxa, inicial: saldo, jurosDesde: 0 });
    sim.projecao = faltam ? proj.total : saldo;
    return { sim, fim: F.addMes(ini, m.meses - 1), decorridos, previsto, saldo, dif: r2(saldo - previsto), faltaMeses: m.meses - decorridos };
  };
  F.marco = function (antes, depois, alvo) { if (!(alvo > 0)) return 0; return [100, 75, 50, 25].find((p) => antes < (alvo * p) / 100 && depois >= (alvo * p) / 100) || 0; };
  const fraseMarco = (mc, m) => (mc === 100 ? ` 🎉 Parabéns, senhor: a meta ${m.nome} foi alcançada!` : mc ? ` 🎉 Marco de ${mc}% da meta ${m.nome} alcançado. Continue assim, senhor!` : "");
  F.fraseMarco = fraseMarco;
  const mesAno = (mes) => `${J.MESES[Number(mes.slice(5)) - 1].slice(0, 3)}/${mes.slice(2, 4)}`;
  F.mesAno = mesAno;
  F.alterarMeta = (id, d) => salvarMetas(F.metas().map((m) => (m.id === id ? Object.assign({}, m, d) : m)));
  F.removerMeta = (id) => { salvarMetas(F.metas().filter((m) => m.id !== id)); J.store.salvarLista(COL, J.store.lista(COL).map((l) => (l.metaId === id ? Object.assign({}, l, { metaId: undefined }) : l))); F.mudou(); };
  F.acharMeta = function (nome) {
    const n = sa(nome).replace(/^(o |a |no |na |pro |pra |para o |para a |do |da )/, "").replace(/^(cofrinho|caixinha|meta|reserva)( do| da| de| pro| pra)? /, "");
    if (!n) return null;
    if (/^(poupanca|minha poupanca|poupanca alison)$/.test(n)) return { id: "poupanca", nome: "Poupança" };
    const ls = F.metas();
    const pal = (x, y) => new RegExp("(^|\\s)" + y.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|\\s)").test(x); // palavra inteira: "casa" não é "casamento"
    return ls.find((m) => sa(m.nome) === n) || ls.find((m) => pal(sa(m.nome), n) || pal(n, sa(m.nome))) ||
      ls.find((m) => sa(m.nome).split(/\s+/).filter((w) => w.length >= 4).some((w) => n.split(/\s+/).includes(w))) || null;
  };
  const movsMeta = (id) => J.store.lista(COL).filter((l) => l.metaId === id);
  F.depositadoMeta = (id) => r2(movsMeta(id).reduce((s, l) => s + (l.tipo === "receita" ? -l.valor : l.valor), 0));
  /* com taxa: rende no fim de cada mês já fechado, a partir do mês em que a taxa foi ligada (não é retroativo) */
  F.saldoMeta = function (id) {
    const m = F.metas().find((x) => x.id === id);
    if (!m || !(m.taxa > 0) || !m.taxaDesde) return F.depositadoMeta(id);
    const movs = movsMeta(id), atual = F.mesAtual(), i = m.taxa / 100;
    const mesesMov = movs.map((l) => l.mes || F.mesDe(l.data)).sort();
    let mes = mesesMov[0] && mesesMov[0] < m.taxaDesde ? mesesMov[0] : m.taxaDesde, bal = 0;
    for (let guard = 0; mes <= atual && guard < 600; guard++, mes = F.addMes(mes, 1)) {
      bal += movs.filter((l) => (l.mes || F.mesDe(l.data)) === mes).reduce((s2, l) => s2 + (l.tipo === "receita" ? -l.valor : l.valor), 0);
      if (mes < atual && mes >= m.taxaDesde && bal > 0) bal *= 1 + i;
    }
    return r2(bal);
  };
  F.rendimentoMeta = (id) => r2(F.saldoMeta(id) - F.depositadoMeta(id));
  F.poupancaMeses = function () {
    const ms = meses(); return Object.keys(ms).sort().filter((m) => ms[m].poupanca && ms[m].poupanca.pago && ms[m].poupanca.valor > 0).map((m) => ({ mes: m, valor: r2(ms[m].poupanca.valor) }));
  };
  F.saldoPoupanca = () => r2(soma(F.poupancaMeses()) + F.saldoMeta("poupanca") + (Number(F.cfg().poupancaAjuste) || 0));
  F.guardadoAvulso = () => r2(J.store.lista(COL).filter((l) => !l.metaId && l.categoria === "Guardado").reduce((s, l) => s + (l.tipo === "receita" ? -l.valor : l.valor), 0));
  F.totalGuardado = () => r2(F.saldoPoupanca() + F.metas().reduce((s, m) => s + F.saldoMeta(m.id), 0) + F.guardadoAvulso());
  /* guardar (ou tirar) dinheiro de um cofrinho: vira um lançamento, como na planilha ("Guardei casamento do Victor") */
  F.guardar = function (metaId, valor, tirar, data) {
    const m = metaId === "poupanca" ? { id: "poupanca", nome: "Poupança" } : F.metas().find((x) => x.id === metaId);
    if (!m) return null;
    return F.lancar({ tipo: tirar ? "receita" : "despesa", valor, descricao: tirar ? `Tirei do cofrinho ${m.nome}` : `Guardei: ${m.nome}`, metaId: m.id, data });
  };

  /* ================= a receber ("amor vai me passar") ================= */
  F.receber = () => J.store.get("fin.receber", []) || [];
  const salvarReceber = (l) => { J.store.set("fin.receber", l); F.mudou(); };
  F.aReceber = () => F.receber().filter((x) => !x.recebido);
  F.addReceber = (nome, valor, obs) => { const x = { id: J.uid(), nome: titulo(nome).slice(0, 40) || "Alguém", valor: r2(valor), obs: String(obs || "").slice(0, 60), data: J.agora().data, recebido: false }; salvarReceber(F.receber().concat(x)); return x; };
  F.removerReceber = (id) => salvarReceber(F.receber().filter((x) => x.id !== id));
  F.acharReceber = function (nome) {
    const n = sa(nome).replace(/^(do |da |de |o |a )/, ""); const ls = F.aReceber(); if (!ls.length) return null;
    if (!n) return ls.length === 1 ? ls[0] : null;
    return ls.find((x) => sa(x.nome) === n) || ls.find((x) => sa(x.nome).includes(n) || n.includes(sa(x.nome))) || null;
  };
  /* recebeu: marca e lança como entrada no mês (o dinheiro volta para o "livre para gastar") */
  F.receberOk = function (id, valor) {
    const x = F.receber().find((y) => y.id === id); if (!x) return null;
    const v = valor > 0 ? r2(valor) : x.valor;
    const l = F.lancar({ tipo: "receita", valor: v, descricao: `Recebido de ${x.nome}${x.obs ? " (" + x.obs + ")" : ""}` });
    salvarReceber(F.receber().map((y) => (y.id === id ? Object.assign({}, y, { recebido: true, recebidoEm: l.data, lancId: l.id }) : y)));
    return { x, l };
  };

  /* ================= a devolver (dinheiro emprestado) ================= */
  F.devolver = () => J.store.get("fin.devolver", []) || [];
  const salvarDevolver = (l) => { J.store.set("fin.devolver", l); F.mudou(); };
  F.aDevolver = () => F.devolver().filter((x) => !x.devolvido);
  F.addDevolver = (nome, valor, obs) => { const x = { id: J.uid(), nome: titulo(nome).slice(0, 40) || "Alguém", valor: r2(valor), obs: String(obs || "").slice(0, 60), data: J.agora().data, devolvido: false }; salvarDevolver(F.devolver().concat(x)); return x; };
  F.removerDevolver = (id) => salvarDevolver(F.devolver().filter((x) => x.id !== id));
  F.acharDevolver = function (nome) {
    const n = sa(nome).replace(/^(ao |a |o |pro |pra |para o |para a |do |da |de )/, ""); const ls = F.aDevolver(); if (!ls.length) return null;
    if (!n) return ls.length === 1 ? ls[0] : null;
    return ls.find((x) => sa(x.nome) === n) || ls.find((x) => sa(x.nome).includes(n) || n.includes(sa(x.nome))) || null;
  };
  /* devolveu: sai do dinheiro do mês, como um gasto */
  F.devolverOk = function (id, valor) {
    const x = F.devolver().find((y) => y.id === id); if (!x) return null;
    const v = valor > 0 ? r2(valor) : x.valor;
    const l = F.lancar({ tipo: "despesa", valor: v, descricao: `Devolvi a ${x.nome}`, categoria: "Família e ajudas" });
    const resto = r2(x.valor - v);
    salvarDevolver(F.devolver().map((y) => (y.id === id ? Object.assign({}, y, resto > 0.009 ? { valor: resto } : { devolvido: true, devolvidoEm: l.data }) : y)));
    return { x, l, resto: resto > 0.009 ? resto : 0 };
  };
  /* compra no cartão de crédito: sai deste mês e vai para a fatura do mês seguinte */
  F.passarParaCartao = function (lancId) {
    const l = F.obter(lancId); if (!l || l.tipo !== "despesa") return null;
    const prox = F.addMes(l.mes || F.mesDe(l.data), 1);
    J.store.atualizar(COL, lancId, { cartao: true, mes: prox }); F.mudou();
    return { l, prox };
  };

  /* ================= gasto acima do que o senhor tem ================= */
  F.checarExcesso = function (l) {
    if (!l || l.tipo !== "despesa" || l.categoria === "Guardado" || l.cartao || !F.alertasLigados()) return null;
    const mes = F.mesAtual(); if ((l.mes || F.mesDe(l.data)) !== mes) return null;
    const rs = F.resumo(mes); if (!rs.plano || rs.saldo > -0.5) return null;
    const excesso = r2(Math.min(l.valor, -rs.saldo)), tinha = r2(Math.max(0, rs.saldo + l.valor));
    J.store.set("fin.excesso", { lancId: l.id, valor: excesso, total: l.valor, data: J.agora().data });
    /* os avisos de nível ficam como já dados (este é mais forte) */
    const todos = J.store.get("fin.alertas", {}) || {}, st = todos[mes] || { niveis: [] }, usado = (rs.gasto / rs.livre) * 100;
    st.niveis = NIVEIS.filter((n) => usado >= n || st.niveis.includes(n)); st.diaEm = st.ritmoEm = J.agora().data; todos[mes] = st; J.store.set("fin.alertas", todos);
    const texto = tinha > 0
      ? `Atenção, senhor: o senhor tinha só ${F.brl(tinha)} livres e este gasto foi de ${F.brl(l.valor)}. São ${F.brl(excesso)} a mais do que o senhor tem neste mês.`
      : `Atenção, senhor: o dinheiro livre do mês já tinha acabado, então este gasto de ${F.brl(l.valor)} foi todo além do que o senhor tem${-rs.saldo > excesso + 0.5 ? `; no total, o mês já está ${F.brl(-rs.saldo)} no vermelho` : ""}.`;
    const a = { nivel: 5, tom: "neg", titulo: "Gasto acima do que o senhor tem", texto, pergunta: "De onde saiu essa diferença? Pode me dizer: \"peguei emprestado com fulano\", \"foi no cartão\" ou \"tirei da poupança\".", excesso, lancId: l.id };
    if (J.avisos && J.avisos.ativo && J.avisos.ativo()) J.avisos.publicar({ titulo: "Jarbas · " + a.titulo, texto: a.texto, prioridade: 5 }).catch(() => {});
    return a;
  };
  /* o último excesso (para "peguei emprestado", "foi no cartão", "tirei da poupança" logo depois) */
  const ultimoExcesso = () => { const e = J.store.get("fin.excesso", null); return e && e.data === J.agora().data && F.obter(e.lancId) ? e : null; };
  F.ultimoExcesso = ultimoExcesso;

  /* ================= o que o Jarbas observa ================= */
  F.insights = function (mes) {
    const rs = F.resumo(mes), out = [], hoje = J.agora().data;
    const add = (tom, ico, texto) => out.push({ tom, ico, texto });
    if (rs.atual && rs.plano) {
      if (rs.saldo < 0) add("neg", "⛔", `O senhor passou ${F.brl(-rs.saldo)} do que havia para gastar. Vale segurar o lazer até ${fmtD(rs.per.ate)}.`);
      else if (rs.livre > 0 && rs.atual && Math.abs(rs.saldo) < 0.005 && rs.gasto > 0) add("alerta", "⚡", `O dinheiro livre do mês acabou (sem ficar negativo). O ideal é não ter novos gastos até ${fmtD(rs.per.ate)}.`);
      else if (rs.livre > 0 && rs.ritmo > 0.12 && rs.diasPassados >= 2) add("alerta", "⚡", `Já foi ${pct(rs.gasto, rs.livre)}% do dinheiro livre em ${pct(rs.diasPassados, rs.diasTotal)}% do mês. Para não faltar, o ideal é até ${F.brl(rs.porDia)} por dia.`);
      else if (rs.previsto != null && rs.previsto > 0 && rs.ritmo < -0.08 && rs.diasPassados >= 5) add("bom", "🌟", `Muito bem, senhor: está gastando abaixo do ritmo. Seguindo assim, sobram cerca de ${F.brl(rs.previsto)} no fim do mês.`);
      /* contas vencendo */
      rs.aPagar.filter((x) => x.vence).forEach((x) => {
        const d = dias(hoje, x.vence) - 1;
        if (d < 0) add("neg", "📅", `${x.nome} venceu dia ${Number(x.vence.slice(8))} e ainda não está paga (${F.brl(x.valor)}).`);
        else if (d <= 3) add("alerta", "📅", `${x.nome} vence ${d === 0 ? "hoje" : d === 1 ? "amanhã" : "dia " + Number(x.vence.slice(8))}: ${F.brl(x.valor)}.`);
      });
      if (!rs.cartao && !(rs.plano.cartao && rs.plano.cartao.pago)) add("info", "💳", "A fatura do cartão deste mês ainda não foi informada. Toque em Contas para colocar o valor.");
      /* renda que costuma vir e não está neste mês (ex.: vale) */
      const ant = F.plano(F.addMes(mes, -1), false);
      if (ant) ant.rendas.filter((r) => r.valor > 0 && r.nome !== "Extra" && !rs.plano.rendas.some((x) => sa(x.nome) === sa(r.nome))).forEach((r) => add("info", "💰", `Este mês não tem ${r.nome} na renda (no mês passado foi ${F.brl(r.valor)}). Se ele vier, inclua em Contas.`));
      /* dias seguidos sem gastar */
      if (!rs.gastoHoje && rs.diasPassados >= 3) {
        let n = 0; for (let d = J.addDias(hoje, -1); d >= rs.per.de && !rs.desp.some((l) => l.data === d); d = J.addDias(d, -1)) n++;
        if (n >= 2) add("bom", "🏅", `${n + 1} dias seguidos sem gastos, contando hoje. Belo controle, senhor.`);
      }
    }
    /* categoria acima da média dos meses anteriores */
    const ants = [1, 2, 3].map((i) => F.resumo(F.addMes(mes, -i))).filter((r) => r.desp.length >= 3);
    if (ants.length >= 2 && rs.desp.length) {
      const [cat, v] = Object.entries(rs.porCat).filter(([c]) => c !== "Guardado").sort((a, b) => b[1] - a[1])[0] || [];
      if (cat) {
        const media = r2(ants.reduce((s, r) => s + (r.porCat[cat] || 0), 0) / ants.length);
        if (media > 0 && v > media * 1.15) add("alerta", F.icone(cat), `${cat} já soma ${F.brl(v)}, acima da sua média de ${F.brl(media)} por mês.`);
        else if (rs.desp.length >= 5) add("info", F.icone(cat), `${cat} é onde mais vai o seu dinheiro este mês: ${F.brl(v)} (${pct(v, rs.gasto)}% dos gastos).`);
      }
    } else if (rs.desp.length >= 5) {
      const [cat, v] = Object.entries(rs.porCat).sort((a, b) => b[1] - a[1])[0];
      add("info", F.icone(cat), `${cat} é onde mais vai o seu dinheiro este mês: ${F.brl(v)} (${pct(v, rs.gasto)}% dos gastos).`);
    }
    /* Uber e afins: muitos gastos pequenos repetidos */
    const ub = rs.desp.filter((l) => /\b(uber|99|taxi)\b/.test(sa(l.descricao)));
    if (ub.length >= 3) add("info", "🚗", `Foram ${ub.length} corridas de Uber/99 este mês, ${F.brl(soma(ub))} no total.`);
    const dev = F.aDevolver();
    if (dev.length && rs.atual) add(dev.some((x) => x.data < rs.per.de) ? "alerta" : "info", "🧾", `O senhor deve ${F.brl(soma(dev))}: ${dev.slice(0, 3).map((x) => `${x.nome} (${F.brl(x.valor)}, desde ${fmtD(x.data)})`).join(", ")}.${dev.some((x) => x.data < rs.per.de) ? " O salário já caiu: bom momento para devolver." : ""}`);
    const pend = F.aReceber();
    if (pend.length && rs.atual) add("info", "🤝", `O senhor tem ${F.brl(soma(pend))} a receber: ${pend.slice(0, 3).map((x) => `${x.nome} (${F.brl(x.valor)})`).join(", ")}.`);
    const ordem = { neg: 0, alerta: 1, bom: 2, info: 3 };
    return out.sort((a, b) => ordem[a.tom] - ordem[b.tom]).slice(0, 4);
  };
  /* fechamento do mês anterior (aparece nos primeiros dias do mês) */
  F.fechamento = function (mes) {
    const ant = F.addMes(mes, -1), r = F.resumo(ant);
    if (!r.plano && !r.desp.length) return null;
    const guardou = r.plano && r.plano.poupanca.pago ? r.plano.poupanca.valor : 0;
    return { mes: ant, sobra: r.saldo, gasto: r.gasto, livre: r.livre, guardou };
  };

  /* ================= alertas de gastos =================
     Depois de cada gasto do mês atual: avisa uma vez por nível (50%, 75%, 90%, acabou, excesso 110/125/150%),
     uma vez por dia se o dia passou muito do ideal, e no máximo uma vez por semana sobre o ritmo. */
  const NIVEIS = [50, 75, 90, 100, 110, 125, 150];
  F.alertasLigados = () => F.cfg().alertas !== false;
  F.checarAlerta = function (mes) {
    mes = mes || F.mesAtual();
    if (!F.alertasLigados() || mes !== F.mesAtual()) return null;
    const rs = F.resumo(mes); if (!rs.atual || !(rs.livre > 0)) return null;
    const todos = J.store.get("fin.alertas", {}) || {}, st = todos[mes] || { niveis: [] }, hoje = J.agora().data;
    const salvar = () => { todos[mes] = st; Object.keys(todos).filter((m) => m < F.addMes(mes, -2)).forEach((m) => delete todos[m]); J.store.set("fin.alertas", todos); };
    const usado = (rs.gasto / rs.livre) * 100;
    const novo = NIVEIS.filter((n) => usado >= n && !st.niveis.includes(n)).pop();
    const ateTxt = fmtD(rs.per.ate), dTxt = `${rs.diasRest} dia${rs.diasRest > 1 ? "s" : ""}`;
    let a = null;
    if (novo != null) {
      st.niveis = NIVEIS.filter((n) => n <= novo || st.niveis.includes(n)); st.diaEm = hoje; st.ritmoEm = hoje; // um aviso por vez: o do dia e o do ritmo não vêm junto
      const adiantado = rs.diasPassados / rs.diasTotal < novo / 100 - 0.1;
      if (novo === 50) a = { nivel: 1, titulo: "Metade do dinheiro livre já foi", texto: `Senhor, metade do dinheiro livre de ${F.nomeMes(mes).toLowerCase()} já foi${adiantado ? `, e ainda estamos em ${pct(rs.diasPassados, rs.diasTotal)}% do mês` : ""}. Restam ${F.brl(rs.saldo)} para ${dTxt}, cerca de ${F.brl(rs.porDia)} por dia.` };
      else if (novo === 75) a = { nivel: 2, titulo: "75% do dinheiro livre já foi", texto: `Atenção, senhor: três quartos do dinheiro livre do mês já foram. Restam ${F.brl(rs.saldo)} até ${ateTxt}, cerca de ${F.brl(rs.porDia)} por dia.${adiantado ? " O ritmo está acima do ideal; vale segurar um pouco o lazer." : ""}` };
      else if (novo === 90) a = { nivel: 3, titulo: "O dinheiro livre está acabando", texto: `Senhor, o dinheiro livre está quase no fim: restam só ${F.brl(rs.saldo)} para ${dTxt}, até ${ateTxt}. Sugiro deixar para depois o que não for essencial.` };
      else if (novo === 100) a = { nivel: 4, titulo: "O dinheiro livre do mês acabou", texto: `Senhor, o dinheiro livre de ${F.nomeMes(mes).toLowerCase()} acabou${rs.saldo < 0 ? `, e já passou ${F.brl(-rs.saldo)}` : ""}. Daqui para frente, cada gasto sai das contas ou da poupança. Faltam ${dTxt} para o salário.` };
      else a = { nivel: 5, titulo: "Excesso de gastos", texto: `Alerta de excesso, senhor: os gastos do mês já estão ${F.brl(-rs.saldo)} acima do limite, ${Math.round(usado - 100)}% a mais do que havia para gastar. Recomendo parar os gastos de lazer até ${ateTxt}; se precisar, posso mostrar onde o dinheiro foi.` };
    } else if (rs.gastoHoje > 0 && rs.saldo > 0) {
      const ideal = r2(rs.hojePode + rs.gastoHoje);
      if (ideal > 0 && rs.gastoHoje >= Math.max(ideal * 2, ideal + 20) && st.diaEm !== hoje) {
        st.diaEm = hoje;
        a = { nivel: 1, titulo: "Gasto alto hoje", texto: `Senhor, hoje os gastos já somam ${F.brl(rs.gastoHoje)}, ${rs.gastoHoje >= ideal * 3 ? "bem mais que o" : "mais que o dobro do"} ideal do dia (${F.brl(ideal)}). Para compensar, os próximos dias ficam com cerca de ${F.brl(rs.porDia)} cada.` };
      } else if (usado < 75 && rs.previsto != null && rs.previsto < 0 && rs.ritmo > 0.15 && (!st.ritmoEm || dias(st.ritmoEm, hoje) > 7)) {
        st.ritmoEm = hoje;
        a = { nivel: 1, titulo: "Ritmo de gastos acima do ideal", texto: `Senhor, ainda restam ${F.brl(rs.saldo)}. Atenção: se seguir com a média de ${F.brl(rs.mediaDia)} por dia, o mês fecha ${F.brl(-rs.previsto)} no vermelho. Para não faltar, o ideal é até ${F.brl(rs.porDia)} por dia até ${ateTxt}.` };
      }
    }
    if (!a) return null;
    salvar();
    a.tom = a.nivel >= 4 ? "neg" : a.nivel >= 2 ? "alerta" : "info";
    /* no celular (ntfy): os importantes, para ficar na central de notificações */
    if (a.nivel >= 3 && J.avisos && J.avisos.ativo && J.avisos.ativo()) J.avisos.publicar({ titulo: "Jarbas · " + a.titulo, texto: a.texto, prioridade: a.nivel >= 4 ? 5 : 4 }).catch(() => {});
    return a;
  };
  /* gasto lançado pela tela: o Jarbas mostra o aviso e fala */
  function alertaDaTela(l) {
    const ex = l ? F.checarExcesso(l) : null;
    if (ex) { if (J.ui && J.ui.alertaFin) J.ui.alertaFin(Object.assign({}, ex, { fala: ex.texto + " " + ex.pergunta }), true); setTimeout(() => abrirExcesso(ex), 300); return; }
    const a = F.checarAlerta(); if (a && J.ui && J.ui.alertaFin) J.ui.alertaFin(a, true);
  }

  /* ================= avisos de contas (app ntfy, às 9h do vencimento) ================= */
  const seqConta = (mes, id) => `fin-${mes}-${id}`.replace(/[^\w-]/g, "");
  F.agendarContas = async function () {
    const S = J.avisos; if (!S || !S.ativo || !S.ativo()) return;
    const mes = F.mesAtual();
    const feitos = J.store.get("fin.avisos", {}), agora = Date.now();
    /* dívidas: lembrete às 9h do próximo dia de salário */
    const dev = F.aDevolver(), prox = F.periodo(F.addMes(mes, 1)).de, proxMes = F.addMes(mes, 1);
    const metasDia = F.metas().filter((m) => { const p = F.planoMeta(m); return p && proxMes >= (m.inicio || mes) && proxMes <= p.fim && F.saldoMeta(m.id) < (m.alvo || p.sim.total); });
    if (dev.length || metasDia.length) {
      const seq = `fin-salario-${prox}`.replace(/[^\w-]/g, ""), quando = J.instante(prox, "09:00");
      if (!feitos[seq] && quando - agora > 15000 && quando - agora < 3 * 86400000 - 600000) {
        const partes = [];
        if (metasDia.length) partes.push(`separar ${metasDia.map((m) => `${F.brl(m.mensal)} para ${m.nome}`).join(", ")}`);
        if (dev.length) partes.push(`devolver ${dev.map((x) => `${F.brl(x.valor)} a ${x.nome}`).join(", ")}`);
        try { await S.publicar({ titulo: "Dia do salário", texto: `Senhor, lembrete de ${partes.join(" e ")}.`, quando, seq, prioridade: 4 }); feitos[seq] = quando; J.store.set("fin.avisos", feitos); } catch (e) { console.warn(e); }
      }
    }
    const p = F.plano(mes, false); if (!p) return;
    for (const x of p.fixas) {
      if (x.pago || !x.dia || !(x.valor > 0)) continue;
      const seq = seqConta(mes, x.id); if (feitos[seq]) continue;
      const quando = J.instante(venceEm(mes, x.dia), "09:00");
      if (quando - agora < 15000 || quando - agora > 3 * 86400000 - 600000) continue;
      try { await S.publicar({ titulo: `Conta a pagar: ${x.nome}`, texto: `Vence hoje · ${F.brl(x.valor)}. Quando pagar, diga "paguei ${x.nome.toLowerCase()}".`, quando, seq, prioridade: 4 }); feitos[seq] = quando; J.store.set("fin.avisos", feitos); } catch (e) { console.warn(e); }
    }
  };
  function cancelarAvisoConta(mes, id) {
    const feitos = J.store.get("fin.avisos", {}), seq = seqConta(mes, id);
    if (feitos[seq] && feitos[seq] > Date.now() && J.avisos && J.avisos.cancelar) J.avisos.cancelar(seq).catch(() => {});
    if (feitos[seq]) { delete feitos[seq]; J.store.set("fin.avisos", feitos); }
  }

  /* ================= migração (v2) ================= */
  (function migrar() {
    const c = J.store.get("fin.config", null) || {};
    if (c.v2) return;
    c.v2 = true;
    /* o salário do senhor cai no dia 5: o mês financeiro começa no dia 5 */
    if (!c.inicio || Number(c.inicio) === 1) c.inicio = 5;
    J.store.set("fin.config", c);
    /* gastos lançados à mão voltam para o mês certo com o novo começo do mês */
    const ls = J.store.lista(COL); let mudou = false;
    ls.forEach((l) => { if (l.origem !== "planilha" && l.data) { const m = F.mesDe(l.data); if (l.mes !== m) { l.mes = m; mudou = true; } } });
    if (mudou) J.store.salvarLista(COL, ls);
    const aba = J.store.get("fin.aba", ""); if (aba === "plano") J.store.set("fin.aba", "contas");
  })();

  /* ================= reparo (v1.20.1) =================
     antes, "paguei o ônibus 16" quitava a conta inteira e trocava o valor (82 -> 16). Neste mês, conta fixa marcada como paga
     com valor bem abaixo do padrão (menos de 90%) e sem baixas volta ao valor do padrão, com o que foi pago como baixa parcial. */
  F.repararQuitadas = function (mes) {
    const c = F.cfg(), ms = meses(), p = ms[mes]; if (!p) return [];
    const feitos = [];
    p.fixas.forEach((x) => {
      const b0 = (c.fixas || []).find((y) => sa(y.nome) === sa(x.nome)), ant = (ms[F.addMes(mes, -1)] || { fixas: [] }).fixas.find((y) => sa(y.nome) === sa(x.nome));
      const base = b0 && b0.valor > 0 ? b0 : ant;
      if (!x.pago || (x.abates && x.abates.length) || !base || !(base.valor > 0) || !(x.valor > 0) || x.valor >= base.valor * 0.9) return;
      x.abates = [{ id: J.uid(), v: r2(x.valor), data: J.agora().data, desc: "Pago antes" }]; x.valor = r2(base.valor); x.pago = false;
      feitos.push({ nome: x.nome, pago: F.abatido(x), total: x.valor });
    });
    if (feitos.length) { salvarMeses(ms); F.mudou(); }
    return feitos;
  };
  (function reparo1202() {
    const c = J.store.get("fin.config", null); if (!c || c.reparo1202) return;
    try { F.repararQuitadas(F.mesAtual()); } catch (e) { console.warn(e); }
    const c2 = J.store.get("fin.config", {}) || {}; c2.reparo1202 = true; J.store.set("fin.config", c2);
  })();

  /* ================= para o cérebro (IA) ================= */
  F.paraIA = function () {
    const mes = F.mesAtual(), p = F.plano(mes, true), rs = F.resumo(mes);
    return {
      mes, categorias: F.CATEGORIAS,
      rendas: p ? p.rendas.map((x) => ({ nome: x.nome, valor: x.valor })) : [],
      fixas: p ? p.fixas.map((x) => Object.assign({ nome: x.nome, valor: x.valor, pago: x.pago }, F.abatido(x) > 0 ? { jaAbatido: F.abatido(x), falta: F.restante(x) } : {})).concat([{ nome: "Fatura do cartão", valor: p.cartao.valor, pago: p.cartao.pago }, { nome: "Poupança", valor: p.poupanca.valor, pago: p.poupanca.pago }]) : [],
      eventuais: F.cfg().eventuais.map((x) => x.nome),
      cofrinhos: ["Poupança"].concat(F.metas().map((m) => m.nome)),
      metas: F.metas().filter((m) => m.mensal > 0).map((m) => ({ nome: m.nome, mensal: m.mensal, meses: m.meses, guardado: F.saldoMeta(m.id) })),
      aReceber: F.aReceber().map((x) => ({ nome: x.nome, valor: x.valor })),
      aDevolver: F.aDevolver().map((x) => ({ nome: x.nome, valor: x.valor })),
      ultimos: F.lista().slice(0, 15).map((l) => ({ id: l.id, data: l.data, descricao: l.descricao, valor: l.valor, tipo: l.tipo })),
      livreParaGastar: rs.livre, gastoNoMes: rs.gasto, saldo: rs.saldo, podeGastarHoje: rs.hojePode,
    };
  };
  F.instrucoes = () => `FINANÇAS (controle financeiro do Alison; dados em CONTEXTO.financas; o mês tem renda, contas fixas, fatura do cartão, poupança e os gastos do dia a dia):
- "gasto_lancar": ele gastou, pagou ou comprou algo ("gastei 25 no lanche", "paguei 30 de uber ontem", "lança 12 reais de pão de queijo", "comprei uma calça de 69,90"). "gastos" = LISTA [{"valor":número em reais com ponto decimal ("25 e 50" = 25.5),"descricao":"curta, com inicial maiúscula, sem o valor","categoria":uma de CONTEXTO.financas.categorias ou "","data":"AAAA-MM-DD"}]. Vários gastos numa fala = vários itens. Sem valor → "perguntar".
  Se o gasto for de uma conta fixa de CONTEXTO.financas.fixas (ex.: "desconta 139 da gasolina do carro", "abate 50 da despesa fixa Gasolina Carro"), continua "gasto_lancar" e ponha "conta":"nome da conta" dentro do item; o app dá baixa parcial na conta (não é gasto a mais).
- "conta_restante": ele diz quanto ainda resta ou quanto já usou de uma conta fixa ("o ônibus tem 66 restantes", "faltam 66 do ônibus", "já usei 16 do ônibus"): "conta" = {"nome": conta de CONTEXTO.financas.fixas, "restante": número ou null, "usado": número ou null}. A conta NÃO fica paga.
- "gasto_destino": resposta à pergunta "é da conta fixa ou gasto a mais?" sobre o último gasto, ou pedido para passar um gasto já lançado para uma conta fixa ("é da despesa fixa", "foi da gasolina carro", "é gasto a mais", "abate a gasolina de hoje da conta fixa"): "destino" = "conta" ou "extra"; "conta" = {"nome": conta de CONTEXTO.financas.fixas ou ""}; "termo" = nome do gasto se ele disser qual (senão vazio).
- "receita_lancar": entrou dinheiro a mais ("recebi 150 de extra", "entrou 200 de venda"): "gastos" no mesmo formato (valor, descricao, data).
- "conta_paga": ele pagou uma conta FIXA INTEIRA (se ele disser um valor gasto menor que o separado, ex.: "tenho 82 para o ônibus e gastei 16", NÃO é conta_paga: é "gasto_lancar" com valor 16 e "conta":"Ônibus") que está em CONTEXTO.financas.fixas ("paguei o convênio", "paguei o seguro da moto", "paguei a fatura do cartão", "já guardei a poupança"). "conta" = {"nome": o nome como está em CONTEXTO.financas.fixas, "valor": número se ele disser um valor, senão null}. "desfazer": true se ele disser que ainda NÃO pagou. Se ele pagou/gastou só UMA PARTE do valor separado para a conta ("paguei 16 do ônibus" e o ônibus tem 82), use "gasto_lancar" com "conta" no item: o app abate do que foi separado.
- "conta_alterar": o VALOR de uma conta fixa, da renda, do cartão ou da poupança mudou daqui para frente ("a conta da Claro aumentou para 90", "o convênio agora é 380", "meu salário agora é 2100", "a fatura do cartão veio 650"), ou ele quer adicionar/tirar uma conta fixa. "conta" = {"nome": o nome como está em CONTEXTO.financas.fixas ou rendas (ex.: Claro/celular → a conta de celular da lista),"valor": número,"nova": true só se ele pedir para ADICIONAR conta que não existe,"remover": true se pedir para tirar}. Vale para este mês e os próximos.
- "meta_guardar": ele guardou dinheiro num cofrinho/objetivo ("guardei 170 pro casamento do Victor", "coloquei 50 na reserva da viagem"): "gastos" = [{"valor":número,"descricao":"nome do cofrinho (de CONTEXTO.financas.cofrinhos se existir)"}]. "desfazer": true se ele TIROU dinheiro do cofrinho.
- "divida_add": ele pegou dinheiro emprestado ("peguei 92 emprestado com o João", "o João me emprestou 50"): "gastos" = [{"valor":número ou null,"descricao":"com quem"}].
- "divida_ok": ele devolveu dinheiro que devia ("devolvi o dinheiro do João"): "conta" = {"nome":"quem","valor":número ou null}.
- "gasto_cartao": o último gasto foi no cartão de crédito ("foi no cartão", "passei no crédito").
- "meta_criar": criar ou mudar o plano de uma meta/cofrinho ("cria a meta casa de 200 por mês por 12 meses", "quero juntar 5 mil para a casa em 2 anos"): "meta" = {"nome":"Casa","mensal":número ou null,"meses":número ou null,"alvo":número ou null,"taxa":"poupanca"|"cdb"|"sem"|número (% ao mês)|null}. Ligar/desligar rendimento numa meta que já existe ("coloca rendimento da poupança na meta casa") também é "meta_criar" só com nome e taxa; o rendimento conta deste mês em diante.
- Simulação sem criar ("quanto vai dar se eu guardar 300 por mês por 12 meses?"): "financas_ver" com filtro {"foco":"simular_meta","valor":300,"meses":12}.
- "receber_add": alguém vai pagar/devolver dinheiro a ele ("o amor vai me passar 19,90 do iCloud", "o Gabriel me deve 30"): "gastos" = [{"valor":número,"descricao":"quem (ex.: Amor)","categoria":"motivo curto ou vazio"}].
- "receber_ok": ele recebeu um valor que estava a receber (CONTEXTO.financas.aReceber) ("o amor me passou os 19,90", "o Gabriel me pagou"): "conta" = {"nome":"quem","valor": número ou null}.
- "financas_ver": perguntas sobre dinheiro. "filtro" = {"mes":"AAAA-MM" ou "","termo":"palavra do gasto, ex. uber" ou "","categoria":"","de":"AAAA-MM-DD" ou "","ate":"AAAA-MM-DD" ou "","foco":"saldo"|"conferir"|"hoje"|"gastos"|"contas"|"resumo"|"previsao"|"guardado"|"receber"|"simular","valor":número (só em simular)}. "hoje" = quanto pode gastar hoje; "conferir" = por que o saldo está negativo ou "no vermelho" / onde está contando errado / o que gastou a mais (a previsão pelo ritmo NÃO é gasto feito: o app explica); "previsao" = como o mês vai fechar; "guardado" = quanto tem guardado; "receber" = quem deve a ele; "simular" = "posso gastar 120 num tênis?" / "dá pra comprar X de 200?". O app calcula; deixe "resposta" vazia.
- "gasto_corrigir": ele corrige um valor ou nome que acabou de lançar ("não, foi 50", "na verdade foi 32", "o lanche foi 50 e não 25", "corrige o último para 50"): "valor" = número certo; "termo" = nome do gasto se ele disser qual (senão vazio); "descricao" = nome novo se ele corrigir o nome. Nunca lance um gasto novo para uma correção.
- "gasto_apagar": apagar lançamentos ("apaga o último gasto", "tira o uber de ontem", "lancei errado"): "ids" de CONTEXTO.financas.ultimos.
- "financas_abrir": ele quer ver/abrir as finanças ou a planilha.
Para essas ações, inclua no JSON os campos "gastos" e "conta".`;

  /* pedidos de dinheiro que o app resolve sozinho, sem a IA (t já vem sem acento e minúsculo) */
  const HOJE_RE = /\s+(hoje|ontem|anteontem)$/;
  const NUM = "(?:r\\$\\s*)?((?:\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)(?:\\s*mil)?|mil)\\s*(?:reais|real|conto|contos|pila|pilas)?(?:\\s+e\\s+(\\d{1,2})(?:\\s*centavos)?)?";
  /* "25" "25,50" "1.200" "2 mil" "mil" (+ "e 50 centavos") -> número */
  const valorDe = (a, b) => { const x = String(a || "").trim(); const v = /mil$/.test(x) ? (F.num(x.replace(/\s*mil$/, "")) || 1) * 1000 : F.num(x); return r2(v + (b ? Number(b) / 100 : 0)); };
  F._valorDe = valorDe;
  /* o último lançamento/ação de dinheiro, para "não, foi 50" e "apaga o último" */
  const lembrarUltima = (o) => J.store.set("fin.ultima", Object.assign({ t: Date.now() }, o));
  const ultimaAcao = () => { const u = J.store.get("fin.ultima", null); return u && Date.now() - (u.t || 0) < 6 * 3600 * 1000 ? u : null; };
  /* mais recentes primeiro (no mesmo instante, vale a ordem em que foram anotados) */
  const recentes = (ls) => ls.map((l, i) => [l, i]).sort((a, b) => String(b[0].criadoEm || "").localeCompare(String(a[0].criadoEm || "")) || b[1] - a[1]).map((x) => x[0]);
  const ultimoLanc = () => recentes(J.store.lista(COL).filter((l) => !l.origem || l.origem === "voz" || l.origem === "app"))[0] || null;
  /* lançamento deste mês (ou do anterior) pelo nome dito: "o lanche", "o uber de ontem" */
  F.acharLanc = function (termo) {
    let n = sa(termo).replace(/^(o |a |os |as |um |uma |do |da |no |na )/, "").replace(/ (de |d)?(hoje|ontem|anteontem)$/, "").trim();
    if (n.length < 3) return null;
    const ms = [F.mesAtual(), F.addMes(F.mesAtual(), -1)];
    const ls = recentes(J.store.lista(COL).filter((l) => ms.includes(l.mes || F.mesDe(l.data))));
    const quando = /ontem$/.test(sa(termo)) ? J.addDias(J.agora().data, /anteontem$/.test(sa(termo)) ? -2 : -1) : /hoje$/.test(sa(termo)) ? J.agora().data : "";
    const ok = (l) => !quando || l.data === quando;
    const pal = (x) => new RegExp("(^|\\s)" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "s?($|\\s)").test(sa(x));
    return ls.find((l) => ok(l) && sa(l.descricao) === n) || ls.find((l) => ok(l) && pal(l.descricao)) || null;
  };
  F.rapido = function (texto, t) {
    const hoje = J.agora().data;
    const tl = String(texto || "").toLowerCase().trim().replace(/^(jarbas|ei jarbas|oi jarbas)[,\s]+/, "").replace(/[?!.]+$/, "").replace(/\s+/g, " ");
    const m = tl.match(new RegExp("^(gastei|paguei|comprei|lan[cç]a(?:r)?|anota(?:r)?(?: um| o)? gasto(?: de)?|coloca(?: um)? gasto(?: de)?)\\s+" + NUM + "(?:\\s+(?:com|no|na|nos|nas|em|de|do|da|num|numa|pra|para|pro|pela|pelo)\\s+(.+?))?(\\s+(?:hoje|ontem|anteontem))?$"));
    if (m && m[4] && !/\b(e|mais)\s+\d/.test(m[4]) && valorDe(m[2], m[3]) > 0) {
      const quando = (m[5] || "").trim();
      const data = quando === "ontem" ? J.addDias(hoje, -1) : quando === "anteontem" ? J.addDias(hoje, -2) : hoje;
      return { acao: "gasto_lancar", gastos: [{ valor: valorDe(m[2], m[3]), descricao: m[4].replace(HOJE_RE, ""), data }] };
    }
    if (m && !m[4] && valorDe(m[2], m[3]) > 0 && /^(gastei|paguei|comprei)$/.test(m[1])) return { acao: "gasto_lancar", gastos: [{ valor: valorDe(m[2], m[3]), descricao: "", data: hoje }], semDescricao: true };
    let g;
    /* "desconta 139 da gasolina do carro" / "dá baixa de 139 na gasolina carro": gasto que é de uma conta fixa */
    if ((g = t.match(new RegExp("^(?:desconta|desconte|descontar|abate|abata|abater|da baixa|de baixa|dar baixa|baixa)\\s+(?:de\\s+)?" + NUM + "\\s+(?:d[aoe]s?|n[ao]s?|em|pra|para a|para o|a|o)\\s+(?:(?:conta|despesa)(?:\\s+fixa)?\\s+(?:d[aoe]\\s+)?)?(.+?)(\\s+(?:hoje|ontem|anteontem))?$"))) && valorDe(g[1], g[2]) > 0) {
      const quando = (g[4] || "").trim();
      return { acao: "gasto_lancar", paraConta: true, gastos: [{ valor: valorDe(g[1], g[2]), descricao: g[3], conta: g[3], data: quando === "ontem" ? J.addDias(hoje, -1) : quando === "anteontem" ? J.addDias(hoje, -2) : hoje }] };
    }
    /* "abate a gasolina de hoje da despesa fixa" / "passa o gasto da gasolina para a conta gasolina carro" */
    if ((g = t.match(/^(?:abate|abata|desconta|desconte|da baixa|de baixa|baixa|passa|passe|joga|coloca)\s+(?:o |a )?(?:gasto |lancamento )?(?:d[aoe] )?(.+?)\s+(?:d[ao]s?|n[ao]s?|pra|para a|para o)\s+(?:conta|despesa)s?(?:\s+fixas?)?(?:\s+(?:d[aoe]\s+)?(.+))?$/)) && F.acharLanc(g[1]))
      return { acao: "gasto_destino", destino: "conta", termo: g[1], conta: { nome: g[2] || "" } };
    /* "faltam 66 do ônibus" / "o ônibus tem 66 restantes" / "ainda tenho 66 do ônibus" / "já usei 16 do ônibus" */
    if ((g = t.match(/^(?:ainda )?(?:faltam|falta|restam|resta|sobram|sobra|sobrou|sobraram|tenho|ainda tenho|fica|ficam|ficaram) (?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)(?: reais)? (?:d[oa]s?|n[oa]s?|pr[oa]|para o|para a) (?:conta (?:d[oa] )?)?(.+)$/)) && F.acharItem(F.mesAtual(), g[2]))
      return { acao: "conta_restante", conta: { nome: g[2], restante: F.num(g[1]) } };
    if ((g = t.match(/^(?:a |o )?(?:conta (?:d[oa] )?)?(.+?) (?:tem|esta com|ta com|fica com|ficou com|deve ter|tinha que ter) (?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)(?: reais)? (?:restantes?|sobrando|de saldo|de resto|faltando|ainda)$/)) && F.acharItem(F.mesAtual(), g[1]))
      return { acao: "conta_restante", conta: { nome: g[1], restante: F.num(g[2]) } };
    if ((g = t.match(/^(?:ja )?(?:usei|gastei ja|ja gastei) (?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)(?: reais)? (?:d[oa]s?) (?:conta (?:d[oa] )?)?(.+?)(?: (?:esse|este|no) mes)?$/)) && F.acharItem(F.mesAtual(), g[2]))
      return { acao: "conta_restante", conta: { nome: g[2], usado: F.num(g[1]) } };
    /* resposta à pergunta "é da conta fixa ou gasto a mais?" (logo depois de um gasto) */
    const u0 = ultimaAcao(), recente = u0 && Date.now() - u0.t < 60 * 60 * 1000 && (u0.tipo === "lanc" || u0.tipo === "abate");
    if (recente && /^(?:nao[, ]+)?(?:(?:e|eh|foi|era|isso e|isso foi|isso era|deixa como|lanca como|fica como|pode deixar como)\s+)?(?:um\s+)?(?:gasto\s+)?(?:a mais|extra|avulso|separado|por fora)$|^(?:nao e|nao foi|nao era|isso nao e|isso nao foi) d[ao] (?:conta|despesa)(?: fixa)?$|^gasto a mais$/.test(t))
      return { acao: "gasto_destino", destino: "extra" };
    if (recente && (g = t.match(/^(?:sim[, ]*)?(?:(?:e|eh|foi|era|isso e|isso foi|isso era)\s+|(?:abate|abata|desconta|desconte|da baixa|de baixa|baixa|joga|coloca|poe|bota)\s+(?:isso\s+|esse gasto\s+)?)?(?:d[ao]|n[ao]|pra|para a|para o)\s+(?:conta|despesa)(?:\s+fixa)?(?:\s+(?:d[aoe]\s+)?(.+))?$/)))
      return { acao: "gasto_destino", destino: "conta", conta: { nome: g[1] || "" } };
    if (recente && (g = t.match(/^(?:sim[, ]*)?(?:e|eh|foi|era|isso e|isso foi|abate|abata|desconta|desconte|da baixa|baixa)\s+(?:d[ao]|n[ao])\s+(.+)$/)) && !/\d/.test(g[1])) {
      const cd = F.contaDoGasto(F.mesAtual(), g[1]);
      if (cd.conta || cd.duvida.length) return { acao: "gasto_destino", destino: "conta", conta: { nome: g[1] } };
    }
    /* "gastei 25 no lanche e 10 no café": vários gastos numa frase */
    if ((g = tl.match(/^(gastei|paguei|comprei)\s+(.+)$/)) && /\s+e\s+(?:r\$\s*)?\d/.test(g[2])) {
      const partes = g[2].split(/\s+e\s+(?=(?:r\$\s*)?\d)/), itens = [];
      for (const pt of partes) {
        const x = pt.match(new RegExp("^" + NUM + "\\s+(?:com|no|na|nos|nas|em|de|do|da|num|numa|pra|para|pro|pela|pelo)\\s+(.+)$"));
        if (!x) { itens.length = 0; break; }
        itens.push({ valor: valorDe(x[1], x[2]), descricao: x[3].replace(HOJE_RE, ""), data: hoje });
      }
      if (itens.length > 1) return { acao: "gasto_lancar", gastos: itens };
    }
    /* "comprei uma calça de 69,90" / "comprei pão por 12" */
    if ((g = tl.match(new RegExp("^comprei\\s+(?:um |uma |uns |umas |o |a )?(.+?)\\s+(?:de|por|a)\\s+" + NUM + "(\\s+(?:hoje|ontem|anteontem))?$"))) && !/\d/.test(g[1])) {
      const quando = (g[4] || "").trim();
      return { acao: "gasto_lancar", gastos: [{ valor: valorDe(g[2], g[3]), descricao: g[1], data: quando === "ontem" ? J.addDias(hoje, -1) : quando === "anteontem" ? J.addDias(hoje, -2) : hoje }] };
    }
    /* "recebi 150 de extra" / "entrou 200 de venda" / "ganhei 100 de bico" (salário e vale já estão no mês: ficam com a IA) */
    if ((g = tl.match(new RegExp("^(?:recebi|ganhei|entrou|entraram|caiu|caíram|cairam)\\s+" + NUM + "(?:\\s+(?:de|do|da|com|por|pelo|pela|referente a)\\s+(.+?))?(\\s+(?:hoje|ontem|anteontem))?$"))) && g[3] && !/salario|vale|ferias|13/.test(sa(g[3]))) {
      const quando = (g[4] || "").trim();
      return { acao: "receita_lancar", gastos: [{ valor: valorDe(g[1], g[2]), descricao: g[3], data: quando === "ontem" ? J.addDias(hoje, -1) : quando === "anteontem" ? J.addDias(hoje, -2) : hoje }] };
    }
    /* correções: "não, foi 50" / "na verdade foi 50" / "errei, era 50" / "corrige o último para 50" */
    if ((g = t.match(new RegExp("^(?:nao|não)?[, ]*(?:na verdade|errei|errado|opa|ops|desculpa|corrigindo)?[, ]*(?:foi|era|e|eh|deu|custou|valor (?:foi|era|e)) " + NUM + "$"))) && /^(nao|na verdade|errei|errado|opa|ops|desculpa|corrigindo)/.test(t))
      return { acao: "gasto_corrigir", valor: valorDe(g[1], g[2]) };
    if ((g = t.match(new RegExp("^(?:corrige|corrija|corrigir|muda|altera|troca|arruma)(?: o valor)?(?: d)?(?: o| a)? (?:ultimo|ultima|isso|esse|essa)(?: gasto| lancamento)? (?:para|pra) " + NUM + "$"))) || (g = t.match(new RegExp("^(?:o|a) (?:ultimo|ultima)(?: gasto| lancamento)? (?:foi|era|e) " + NUM + "(?: e nao .*)?$"))))
      return { acao: "gasto_corrigir", valor: valorDe(g[1], g[2]) };
    /* "o lanche foi 50 e não 25" / "o uber foi 32" (só se existe esse gasto lançado) */
    if ((g = t.match(new RegExp("^(?:nao[, ]+)?(?:o |a |os |as )?(.+?) (?:foi|era|deu|custou|na verdade foi) " + NUM + "(?: e nao .*)?$"))) && !/\b(para|pra)\b/.test(g[1]) && F.acharLanc(g[1]) && !F.acharItem(F.mesAtual(), g[1]))
      return { acao: "gasto_corrigir", valor: valorDe(g[2], g[3]), termo: g[1] };
    if ((g = t.match(new RegExp("^(?:a |o |meu |minha )?(?:conta |fatura )?(?:do |da |de )?(.+?) (?:veio|foi|ficou|deu|vai ser) (?:de |em )?" + NUM + "$"))) && !/^(o |a )?(ultim|isso|esse|essa)|cartao/.test(g[1]) && F.acharItem(F.mesAtual(), g[1]) && !F.acharLanc(g[1]))
      return { acao: "conta_alterar", conta: { nome: g[1], valor: valorDe(g[2], g[3]) } };
    /* "apaga o último gasto" / "desfaz" / "apaga o lanche" / "tira o uber de ontem" */
    if (/^(?:apaga|apague|apagar|exclui|exclua|remove|remova|tira|tire|cancela|cancele|desfaz|desfaca|desfazer)(?: (?:o|a|esse|essa|isso|meu|minha))?(?: (?:ultimo|ultima))(?: (?:gasto|lancamento|lancado|que eu lancei|coisa))?$|^(?:desfaz|desfaca|desfazer)(?: isso)?$|^(?:lancei|anotei|coloquei) errado$/.test(t)) {
      const generico = !/(gasto|lancamento|lancado|lancei|anotei|coloquei)/.test(t), u = ultimaAcao();
      if (!generico || (u && Date.now() - u.t < 15 * 60 * 1000)) return { acao: "gasto_apagar", ultimo: true };
    }
    /* depois de "gastei 25" sem dizer com o quê: "foi no lanche" */
    if ((g = tl.match(/^(?:foi|era) (?:no |na |com |de |em |pro |pra |um |uma )(.+)$/)) && !/\d/.test(g[1])) { const u = ultimaAcao(); if (u && u.tipo === "lanc" && u.semDesc && Date.now() - u.t < 30 * 60 * 1000) return { acao: "gasto_corrigir", descricao: g[1] }; }
    if ((g = t.match(/^(?:apaga|apague|apagar|exclui|exclua|remove|remova|tira|tire)(?: o| a| os| as)? (?:gasto |lancamento )?(?:do |da |de )?(.+)$/)) && !/\b(lembrete|aviso|tarefa|compromisso|agenda|lista|contato|alarme|meta|cofrinho)\b/.test(g[1])) {
      const l = F.acharLanc(g[1]);
      if (l) return { acao: "gasto_apagar", ids: [l.id] };
    }
    /* "paguei o convênio 360" / "paguei a claro, 95" */
    if ((g = t.match(new RegExp("^(?:ja |acabei de )?(?:paguei|quitei)(?: a| o)? (?:conta (?:do |da |de )?)?([a-z][a-z ]{2,40}?)[, ]+(?:de |no valor de |por )?" + NUM + "$")))) {
      const c = F.acharConta(F.mesAtual(), g[1]);
      if (c && c.id !== "poupanca") return { acao: "conta_paga", conta: { nome: c.nome, valor: valorDe(g[2], g[3]) } };
    }
    /* "ainda não paguei a claro" / "desmarca a claro" */
    if ((g = t.match(/^(?:eu )?(?:ainda nao paguei|nao paguei|desmarca|desmarque|desmarcar|tira o pago d[ao]|tira o pagamento d[ao])(?: a| o)? (?:conta (?:do |da |de )?)?([a-z][a-z ]{2,40}?)(?: ainda)?$/))) {
      const c = F.acharConta(F.mesAtual(), g[1]);
      if (c) return { acao: "conta_paga", conta: { nome: c.nome, valor: null }, desfazer: true };
    }
    /* "guardei 170 pro casamento do victor" */
    if ((g = tl.match(new RegExp("^(guardei|coloquei|botei|separei|tirei|retirei|peguei)\\s+" + NUM + "\\s+(?:no|na|pro|pra|para o|para a|para|do|da|de)\\s+(?:cofrinho|caixinha|meta|reserva)?\\s*(?:do|da|de|pro|pra|para)?\\s*(.+)$")))) {
      const tirar = /^(tirei|retirei|peguei)$/.test(g[1]);
      if (!tirar || /\b(cofrinho|caixinha|poupanca|poupança|reserva|meta)\b/.test(tl) || F.acharMeta(g[4])) return { acao: "meta_guardar", gastos: [{ valor: valorDe(g[2], g[3]), descricao: g[4] }], desfazer: tirar };
    }
    /* "o amor vai me passar 19,90" / "o gabriel me deve 30" */
    if ((g = tl.match(new RegExp("^(?:o |a )?(.+?) (?:vai me passar|vai me pagar|vai me devolver|vai me dar|me deve|ficou de me (?:passar|pagar|devolver))\\s+" + NUM + "(?:\\s+(?:do|da|de|pelo|pela|referente a)\\s+(.+))?$"))))
      return { acao: "receber_add", gastos: [{ valor: valorDe(g[2], g[3]), descricao: g[1], categoria: g[4] || "" }] };
    if ((g = tl.match(/^(?:o |a )?(.+?) (?:me passou|me pagou|me devolveu|pagou)(?: os| o)?(?: r\$)?\s*(\d+(?:[.,]\d{1,2})?)?/)) && F.acharReceber(g[1]))
      return { acao: "receber_ok", conta: { nome: g[1], valor: g[2] ? F.num(g[2]) : null } };
    if ((g = t.match(/^recebi (?:o dinheiro |os? \d+(?:[.,]\d{1,2})? |o pix )?(?:do|da|de) (.+)$/)) && F.acharReceber(g[1]))
      return { acao: "receber_ok", conta: { nome: g[1], valor: null } };
    /* "a conta da claro aumentou para 90" / "o convênio agora é 380" / "meu salário agora é 2100" */
    if ((g = t.match(/^(?:a |o |meu |minha )?(?:conta |fatura |valor )?(?:do |da |de )?(.+?) (?:aumentou|subiu|baixou|diminuiu|caiu|mudou|passou|foi|vai) (?:para|pra|a) (?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/)) ||
        (g = t.match(/^(?:a |o |meu |minha )?(?:conta |fatura )?(?:do |da |de )?(.+?) agora (?:e|vai ser|custa|vem|fica|ficou) (?:de )?(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/)) ||
        (g = t.match(/^(?:muda|altera|atualiza|troca|coloca)(?: o valor)? (?:d[oa] |a |o )?(?:conta |fatura )?(?:do |da |de )?(.+?) (?:para|pra) (?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/))) {
      if (F.acharItem(F.mesAtual(), g[1])) return { acao: "conta_alterar", conta: { nome: g[1], valor: F.num(g[2]) } };
    }
    if ((g = t.match(/^(?:a )?fatura(?: do cartao)? (?:veio|vai vir|fechou|ficou|deu)(?: em| de)? (?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/))) return { acao: "conta_alterar", conta: { nome: "fatura do cartão", valor: F.num(g[1]) } };
    /* "paguei o convênio" / "já guardei a poupança" (sem valor): conta fixa do mês */
    if ((g = t.match(/^(?:ja |acabei de )?(?:paguei|pago|quitei|guardei)(?: a| o| as| os)? (?:conta (?:do |da |de )?)?([a-z][a-z ]{2,40})$/)) && !/\d/.test(t)) {
      const c = F.acharConta(F.mesAtual(), g[1]);
      if (c && (c.id !== "poupanca" || /guard|poupanca/.test(t))) return { acao: "conta_paga", conta: { nome: c.nome, valor: null } };
    }
    /* depois de um gasto acima do saldo: de onde veio a diferença */
    if ((g = tl.match(new RegExp("^(?:eu )?(?:peguei|pedi)(?: " + NUM + ")?(?: reais)? emprestado(?: " + NUM + ")?(?: (?:com|do|da|de|ao|a|o)\\s+(.+))?$")))) {
      const v = g[1] ? valorDe(g[1], g[2]) : g[3] ? valorDe(g[3], g[4]) : null;
      return { acao: "divida_add", gastos: [{ valor: v, descricao: (g[5] || "").replace(/^(o|a|os|as|seu|sua|meu|minha)\s+/, "") }] };
    }
    if ((g = tl.match(new RegExp("^(?:o |a )?(.+?) (?:me emprestou|emprestou)\\s+" + NUM)))) return { acao: "divida_add", gastos: [{ valor: valorDe(g[2], g[3]), descricao: g[1] }] };
    if (/^(foi|passei|paguei|coloquei|botei)( n[oa]| pelo)? (cartao|credito|cartao de credito)$|^(foi )?no (cartao|credito)$/.test(t)) return { acao: "gasto_cartao" };
    if (/^(tirei|peguei|usei)( (o dinheiro|a diferenca))? d[ao]s? (poupanca|reserva|cofrinho)$/.test(t) && ultimoExcesso()) return { acao: "meta_guardar", gastos: [{ valor: ultimoExcesso().valor, descricao: "poupança" }], desfazer: true };
    if ((g = t.match(/^(?:ja )?(?:devolvi|paguei)(?: o dinheiro| (?:os? )?(?:r\$\s*)?\d+(?:[.,]\d{1,2})?(?: reais)?)? (?:ao|a|o|pro|pra|para o|para a|do|da|de) (.+)$/)) && F.acharDevolver(g[1])) {
      const v = t.match(/(\d+(?:[.,]\d{1,2})?)/);
      return { acao: "divida_ok", conta: { nome: g[1], valor: v ? F.num(v[1]) : null } };
    }
    if (/^(quanto|o que|pra quem|para quem|quem) (eu )?(devo|tenho (que|pra|para|a) devolver)/.test(t)) return { acao: "financas_ver", filtro: { foco: "devo" } };
    /* "quanto vai dar se eu guardar 300 por mês durante 12 meses?" */
    if ((g = t.match(/^(?:quanto|o que) (?:vai|vou|eu vou|daria|da) (?:dar|ter|juntar|render)?\s*se (?:eu )?(?:guardar|juntar|separar|poupar) (?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)(?: reais)?(?: por mes| todo mes| ao mes)?(?: (?:por|durante|em) (\d+) (mes|meses|ano|anos))?/)))
      return { acao: "financas_ver", filtro: { foco: "simular_meta", valor: F.num(g[1]), meses: g[2] ? Number(g[2]) * (/ano/.test(g[3]) ? 12 : 1) : 12 } };
    /* "cria a meta casa de 200 por mês por 12 meses" / "quero juntar 5000 pra casa em 24 meses" */
    if ((g = t.match(/^(?:cria|crie|criar|faz|faca|monta|abre)(?: uma| a)? meta (?:da |de |do |pra |para (?:a |o )?)?(.+?) (?:de|com) (?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)(?: reais)? (?:por|ao|todo) mes (?:por|durante|em) (\d+) (mes|meses|ano|anos)$/)))
      return { acao: "meta_criar", meta: { nome: g[1], mensal: F.num(g[2]), meses: Number(g[3]) * (/ano/.test(g[4]) ? 12 : 1) } };
    if ((g = t.match(/^quero (?:juntar|guardar|ter) (?:r\$\s*)?(\d+(?:[.,]\d{1,3})*(?:[.,]\d{1,2})?)( reais| mil)? (?:pra|para|pro) (?:a |o )?(.+?) em (\d+) (mes|meses|ano|anos)$/)))
      return { acao: "meta_criar", meta: { nome: g[3], alvo: F.num(g[1]) * (g[2] === " mil" ? 1000 : 1), meses: Number(g[4]) * (/ano/.test(g[5]) ? 12 : 1) } };
    /* "posso gastar 120 num tênis?" */
    if ((g = t.match(/^(?:eu )?(?:posso|consigo|da pra|da para|daria pra|daria para|tenho como) (?:gastar|comprar|pagar|torrar)\b.*?(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/)))
      return { acao: "financas_ver", filtro: { foco: "simular", valor: F.num(g[1]) } };
    if (/\b(por ?que|porque|como)\b.*\b(saldo|livre|conta|financas|mes)\b.*\b(negativ|vermelho|estour|passou)|\b(negativ|vermelho)\b.*\b(por ?que|porque)\b|\b(por ?que|porque)\b.*\b(negativ|vermelho|no azul|a mais do (livre|limite))|^(onde|o que) (eu )?(estou|to|tô|esta|ta) (gastando|contando)( a mais| errado)|^confere (o |meu )?(saldo|financas|mes)|^(onde|o que) (esta|ta) (contando|contado) errado/.test(t)) return { acao: "financas_ver", filtro: { foco: "conferir" } };
    if (/^(quanto|qto)( que)?( eu)?( ainda)? (posso|consigo|da pra|da para) gastar hoje|^quanto (tenho|posso usar) (pra|para) (gastar )?hoje|^meu limite de hoje/.test(t)) return { acao: "financas_ver", filtro: { foco: "hoje" } };
    if (/^(quanto|qto)( que)?( eu)?( ainda)? (posso|consigo|da pra|da para|tenho (pra|para)) gastar|^quanto (me )?(sobrou|sobra|resta|ainda tenho)|^(qual (e )?)?(o )?meu saldo|^saldo do mes$|^quanto (eu )?(ainda )?tenho( ainda)?( pra gastar| para gastar| disponivel| livre| no mes| esse mes| este mes)?$/.test(t))
      return { acao: "financas_ver", filtro: { foco: "saldo" } };
    if (/^como (estao|esta|tao|ta|estou|to)( as| o| meu| minhas| eu)?( financas| dinheiro| orcamento| gastos| de dinheiro| financeiramente| esse mes| este mes)/.test(t)) return { acao: "financas_ver", filtro: { foco: "resumo" } };
    if (/^como (foi|ficou|fechou) (o )?(meu )?mes passado/.test(t)) return { acao: "financas_ver", filtro: { foco: "resumo", mes: F.addMes(F.mesAtual(), -1) } };
    if (/^(qual (e )?a )?previsao( do mes| financeira)?$|^como (vou|eu vou) (fechar|terminar) o mes|^vai sobrar (algo|dinheiro|alguma coisa)/.test(t)) return { acao: "financas_ver", filtro: { foco: "previsao" } };
    if (/^quanto (eu )?(ja )?(tenho )?(guardei|guardado)|^quanto tenho (na poupanca|nos cofrinhos|guardado)|^quanto tem (na|no) (poupanca|cofrinho)/.test(t)) return { acao: "financas_ver", filtro: { foco: "guardado" } };
    if (/^(quem|quanto) (me deve|tenho (pra|para|a) receber)|^o que (eu )?tenho (pra|para|a) receber/.test(t)) return { acao: "financas_ver", filtro: { foco: "receber" } };
    if ((g = t.match(/^quanto (eu )?(ja )?gastei( (com|de|no|na|em) (.+?))?( (esse|este|no|neste|nesse) mes| hoje| ontem| (essa|esta|nessa|nesta) semana)?$/))) {
      const per = (g[6] || "").trim();
      const f = { foco: "gastos", termo: g[5] || "" };
      if (per === "hoje") { f.de = f.ate = hoje; } else if (per === "ontem") { f.de = f.ate = J.addDias(hoje, -1); }
      else if (/semana/.test(per)) { f.de = J.addDias(hoje, -((J.diaSemana(hoje) + 6) % 7)); f.ate = hoje; }
      return { acao: "financas_ver", filtro: f };
    }
    if (/^(quais|que) contas (ainda )?(eu )?(falta|faltam|tenho) (pra |para |a )?pagar|^contas (a|pra|para) pagar$|^o que (ainda )?falta pagar$|^quanto (eu )?(ja )?paguei( de contas)?$|^quanto (ainda )?falta (pra |para |a )?pagar|^(como estao|como tao) (as |minhas )?contas/.test(t)) return { acao: "financas_ver", filtro: { foco: "contas" } };
    if (/^(abre|abrir|mostra|ver)( as| a| minhas| minha)? (financas|planilha|controle financeiro)$/.test(t)) return { acao: "financas_abrir" };
    return null;
  };

  /* quanto ele disse que gastou/pagou numa frase longa: o número logo depois de gastei/usei/paguei/desconta/abate */
  F.valorGasto = function (texto) {
    const t = sa(texto).toLowerCase();
    const m = t.match(new RegExp("\\b(?:gastei|usei|paguei|coloquei|botei|abasteci|desconta|desconte|descontar|abate|abater|abata|baixa|tirar|tira|tire|foi de|foram)\\s+(?:so\\s+|apenas\\s+|uns\\s+|mais\\s+)?(?:de\\s+)?" + NUM));
    return m ? valorDe(m[1], m[2]) : 0;
  };
  /* ================= executar o que o cérebro decidiu ================= */
  F.ACOES = ["conta_restante", "gasto_destino", "gasto_corrigir", "conta_alterar", "gasto_lancar", "receita_lancar", "conta_paga", "financas_ver", "gasto_apagar", "financas_abrir", "meta_guardar", "receber_add", "receber_ok", "divida_add", "divida_ok", "gasto_cartao", "meta_criar"];
  F.trata = (a) => F.ACOES.includes(a);
  const diaTxt = (d) => { const hoje = J.agora().data; return d === hoje ? "" : d === J.addDias(hoje, -1) ? ", ontem" : `, em ${fmtD(d)}`; };
  function fraseSaldo(rs) {
    if (!rs.plano && !rs.renda) return "";
    if (rs.saldo < 0) return ` Atenção, senhor: este mês já passou ${F.brl(-rs.saldo)} do que havia para gastar.`;
    if (!rs.atual) return ` Restam ${F.brl(rs.saldo)} para gastar no mês.`;
    if (Math.abs(rs.saldo) < 0.005 && rs.gasto > 0) return ` O livre do mês acabou: restam ${F.brl(0)}, sem ficar negativo.`;
    if (rs.hojePode < 0) return ` Hoje já passou ${F.brl(-rs.hojePode)} do ideal do dia; ainda restam ${F.brl(rs.saldo)} no mês.`;
    return ` Restam ${F.brl(rs.saldo)} no mês${rs.diasRest > 1 ? `; hoje ainda dá para ${F.brl(rs.hojePode)}` : ""}.`;
  }
  /* valor vindo da IA pode chegar como texto: "R$ 25,50", "25 reais e 50 centavos", "1.200", "2 mil" */
  F.valor = function (x) {
    if (x == null || x === "") return null;
    if (typeof x === "number") return isFinite(x) ? r2(Math.abs(x)) : null;
    const t = sa(String(x)).trim(), m = t.match(new RegExp(NUM));
    const v = m ? valorDe(m[1], m[2]) : F.num(t);
    return isFinite(v) ? Math.abs(v) : null;
  };
  /* arruma o que a IA mandou antes de executar (valores em texto, descrição com o valor junto, data inválida) */
  F.limparIA = function (r) {
    if (!r || typeof r !== "object") return r;
    const hoje = J.agora().data;
    if (r.gasto && !r.gastos) r.gastos = [r.gasto];
    if (r.gastos && !Array.isArray(r.gastos)) r.gastos = [r.gastos];
    (r.gastos || []).forEach((g) => {
      if (!g || typeof g !== "object") return;
      g.valor = F.valor(g.valor);
      if (typeof g.descricao === "string") { const d = g.descricao.replace(/\s*(?:de |por |no valor de )?(?:r\$\s*)?\d+(?:[.,]\d+)*\s*(?:reais|real)?\s*$/i, "").trim(); if (d) g.descricao = d; }
      else g.descricao = g.descricao == null ? "" : String(g.descricao);
      if (g.data && !/^\d{4}-\d{2}-\d{2}$/.test(g.data)) g.data = /anteontem/i.test(g.data) ? J.addDias(hoje, -2) : /ontem/i.test(g.data) ? J.addDias(hoje, -1) : hoje;
      if (g.data && g.data > J.addDias(hoje, 1)) g.data = hoje; // gasto "no futuro" é engano da IA
    });
    if (r.conta && typeof r.conta === "object" && r.conta.valor != null) r.conta.valor = F.valor(r.conta.valor);
    if (r.valor != null) r.valor = F.valor(r.valor);
    if (r.meta && typeof r.meta === "object") ["mensal", "alvo"].forEach((k) => { if (r.meta[k] != null) r.meta[k] = F.valor(r.meta[k]); });
    return r;
  };
  F.executar = async function (r, io) {
    r = F.limparIA(r);
    const dizer = io.dizer, mes = F.mesAtual();
    switch (r.acao) {
      case "financas_abrir": { if (J.ui && J.ui.mostrar) J.ui.mostrar("financas"); return dizer("Aqui estão suas finanças, senhor."); }
      case "gasto_lancar":
      case "receita_lancar": {
        const brutos = (Array.isArray(r.gastos) ? r.gastos : r.gasto ? [r.gasto] : []).filter((g) => g && F.num(g.valor) > 0);
        if (!brutos.length) { await dizer((r.resposta || "").trim() || "De quanto foi, senhor?"); return io.porVoz && io.ouvirDeNovo(); }
        const feitos = [], pagas = [], recebidos = [], abates = [], duvidas = [], sobras = new Set();
        /* frase longa com dois números ("tenho 82 separado e gastei 16"): vale o número do gasto */
        if (brutos.length === 1 && r.acao === "gasto_lancar") { const dito = F.valorGasto(String(r._texto || r.transcricao || "")); if (dito > 0 && dito !== F.num(brutos[0].valor)) brutos[0].valor = dito; }
        brutos.forEach((g) => {
          if (r.acao === "gasto_lancar") {
            /* gasto de uma conta fixa ("gasolina do carro" e há a conta Gasolina Carro): dá baixa na conta, não soma duas vezes */
            const m2 = F.mesDe(g.data || J.agora().data), nomeC = g.conta || (r.conta && r.conta.nome) || "", expl = !!(nomeC || r.paraConta);
            let cd = F.contaDoGasto(m2, nomeC || g.descricao);
            if (!cd.conta && !cd.duvida.length && expl) { const c0 = F.acharConta(m2, nomeC || g.descricao); if (c0 && c0.id !== "cartao" && c0.id !== "poupanca") cd = { conta: c0, duvida: [] }; }
            if (!cd.conta && expl && cd.duvida.length === 1) cd = { conta: cd.duvida[0], duvida: [] };
            const c = cd.conta;
            if (c && (!c.pago || expl)) {
              const antes = c.valor, antesAb = F.abatido(c), a = F.abater(m2, c.id, g.valor, { data: g.data, desc: g.descricao, forcar: expl && c.pago });
              if (a && a.usado > 0) {
                const inteira = !(antesAb > 0) && a.pago && !(a.sobra > 0) && Math.abs(a.usado - F.num(g.valor)) < 0.005; // pagou a conta inteira de uma vez
                let sobra = null;
                if (a.sobra > 0) { sobra = F.lancar({ tipo: "despesa", valor: a.sobra, descricao: g.descricao || c.nome, categoria: g.categoria, data: g.data }); feitos.push(sobra); sobras.add(sobra.id); F.ignorarSuspeita("conta:" + sobra.id); }
                if (inteira) pagas.push(Object.assign({}, c, { valor: a.usado }));
                abates.push(Object.assign(a, { inteira, mes: m2, valorAntes: antes, desc: g.descricao, data: g.data || J.agora().data, sobraId: sobra && sobra.id }));
                return;
              }
            }
            const cands = c ? [c] : cd.duvida;
            if (cands.length) { const l = F.lancar({ tipo: "despesa", valor: g.valor, descricao: g.descricao, categoria: g.categoria, data: g.data }); feitos.push(l); duvidas.push({ l, cands, paga: !!(c && c.pago) }); return; }
          } else {
            /* "recebi 19,90 do amor": estava a receber */
            const x = F.acharReceber(String(g.descricao || "").replace(/^(recebido |recebi )?(do|da|de) /i, ""));
            if (x && sa(g.descricao).length >= 3) { const o = F.receberOk(x.id, F.num(g.valor)); recebidos.push(o); return; }
          }
          feitos.push(F.lancar({ tipo: r.acao === "receita_lancar" ? "receita" : "despesa", valor: g.valor, descricao: g.descricao, categoria: g.categoria, data: g.data }));
        });
        J.vibrar(15);
        const partes = [];
        const ditos = feitos.filter((l) => !sobras.has(l.id)); // o que passou de uma conta fixa é contado junto da baixa
        if (ditos.length === 1) { const l = ditos[0]; partes.push(l.tipo === "receita" ? `Anotado, senhor: entrada de ${F.brl(l.valor)}, ${l.descricao}${diaTxt(l.data)}.` : (l.descricao === "Sem descrição" ? `Anotado, senhor: ${F.brl(l.valor)}${diaTxt(l.data)}.` : `Anotado, senhor: ${l.descricao}, ${F.brl(l.valor)}${diaTxt(l.data)}.`)); }
        else if (ditos.length) partes.push(`Anotei ${ditos.length} lançamentos, senhor: ${ditos.map((l) => `${l.descricao}, ${F.brl(l.valor)}`).join("; ")}. Total de ${F.brl(soma(ditos))}.`);
        if (pagas.length) partes.push(`${feitos.length ? "E marquei" : "Pronto, senhor. Marquei"} como paga${pagas.length > 1 ? "s" : ""} a conta fixa ${pagas.map((c) => `${c.nome} (${F.brl(c.valor)})`).join(" e ")}.`);
        const parciais = abates.filter((a) => !a.inteira);
        if (parciais.length) partes.push(`${ditos.length || pagas.length ? "E abati" : "Pronto, senhor: abati"} ${parciais.map((a) => `${F.brlF(a.usado)} da conta fixa ${a.nome} (${F.fraseAbate(a)})`).join("; ")}.${parciais.some((a) => a.sobra > 0) ? ` O que passou da conta, ${F.brlF(soma(parciais, (a) => a.sobra))}, ficou como gasto a mais.` : ""}`);
        if (recebidos.length) partes.push(`${feitos.length || pagas.length ? "E" : "Pronto, senhor:"} ${recebidos.map((o) => `${o.x.nome} pagou ${F.brl(o.l.valor)}`).join("; ")}. Já entrou no mês.`);
        const dv = duvidas[duvidas.length - 1], ab = parciais[parciais.length - 1];
        if (dv) lembrarUltima({ tipo: "lanc", id: dv.l.id, duvida: dv.cands.map((x) => x.id), mes: dv.l.mes });
        else if (ab) lembrarUltima({ tipo: "abate", mes: ab.mes, id: ab.id, abId: ab.abId, usado: ab.usado, valor: r2(ab.usado + ab.sobra), desc: ab.desc, data: ab.data, valorAntes: ab.valorAntes, sobraId: ab.sobraId || null });
        else if (feitos.length) lembrarUltima({ tipo: "lanc", id: feitos[feitos.length - 1].id, semDesc: !!r.semDescricao || !String((brutos[brutos.length - 1] || {}).descricao || "").trim() });
        else if (pagas.length) lembrarUltima({ tipo: "conta_paga", id: pagas[pagas.length - 1].id, mes: F.mesDe(brutos[0].data || J.agora().data) });
        if (dv) {
          const falta = (x) => (F.restante(x) > 0 ? `, que ainda tem ${F.brlF(F.restante(x))} para usar` : "");
          partes.push(dv.paga ? `A conta fixa ${dv.cands[0].nome} já está completa neste mês, então ficou como gasto a mais. Se for da conta mesmo, diga "é da despesa fixa".`
            : `Esse gasto é da conta fixa ${dv.cands.map((x) => `${x.nome}${falta(x)}`).join(", ou da ")}, ou é um gasto a mais, senhor?`);
          if (J.ui && J.ui.abrirFolha) setTimeout(() => abrirDuvida(dv.l.id, dv.cands.map((x) => x.id)), 400);
          await dizer(partes.join(" ") + fraseSaldo(F.resumo(mes)));
          return !dv.paga && io.porVoz && io.ouvirDeNovo && io.ouvirDeNovo();
        }
        if (feitos.length === 1 && (r.semDescricao || feitos[0].descricao === "Sem descrição")) partes.push("Com o quê foi, senhor? É só dizer, por exemplo: \"foi no lanche\".");
        const ultD = feitos.filter((l) => l.tipo === "despesa").pop();
        const ex = ultD ? F.checarExcesso(ultD) : null;
        if (ex) { if (J.ui && J.ui.alertaFin) J.ui.alertaFin(ex, false); setTimeout(() => abrirExcesso(ex), 400); await dizer(partes.join(" ") + " " + ex.texto + " " + ex.pergunta); return io.porVoz && io.ouvirDeNovo && io.ouvirDeNovo(); }
        const al = ultD ? F.checarAlerta() : null;
        if (al && J.ui && J.ui.alertaFin) J.ui.alertaFin(al, false);
        return dizer(partes.join(" ") + (al ? " " + al.texto : fraseSaldo(F.resumo(mes))));
      }
      case "conta_paga": {
        const nome = (r.conta && r.conta.nome) || r.nome || "";
        const c = F.acharConta(mes, nome);
        if (!c) { await dizer(`Não encontrei a conta ${nome || "que o senhor disse"} entre as contas fixas deste mês, senhor. Quer que eu lance como gasto?`); return; }
        /* "paguei 16 do ônibus" com 82 separados: é parte da conta -> baixa parcial (vale para todas as contas fixas) */
        let vp = r.conta && F.num(r.conta.valor);
        /* o que ele disse vale mais que o número da IA: "tenho 82 separado para o ônibus e gastei 16" -> 16 */
        const dito = F.valorGasto(String(r._texto || r.transcricao || ""));
        if (!r.desfazer && dito > 0) vp = dito;
        const fx = c.id !== "cartao" && c.id !== "poupanca" ? c : null;
        if (!r.desfazer && fx && vp > 0 && !fx.pago && (F.abatido(fx) > 0 || vp < fx.valor * 0.9)) {
          if (r.conta) r.conta.valor = vp;
          return F.executar({ acao: "gasto_lancar", paraConta: true, gastos: [{ valor: vp, descricao: fx.nome, conta: fx.nome }] }, io);
        }
        const p = F.marcarPaga(mes, c.id, !r.desfazer, r.conta && r.conta.valor);
        lembrarUltima({ tipo: "conta_paga", id: c.id, mes, desfazer: !!r.desfazer });
        const alvo = c.id === "cartao" ? p.cartao : c.id === "poupanca" ? p.poupanca : p.fixas.find((x) => x.id === c.id);
        const falta = F.resumo(mes).aPagar;
        const nomeC = c.id === "poupanca" ? "Poupança" : c.nome;
        return dizer(r.desfazer ? `Certo, senhor. ${nomeC} voltou para as contas a pagar.` : `Pronto, senhor: ${nomeC} marcada como ${c.id === "poupanca" ? "guardada" : "paga"} (${F.brl(alvo.valor)}).${falta.length ? ` Falta${falta.length > 1 ? "m" : ""} ${falta.length}: ${falta.map((x) => x.nome).join(", ")}.` : " Todas as contas do mês estão em dia."}`);
      }
      case "conta_alterar": {
        const nome = (r.conta && r.conta.nome) || "", v = r.conta && F.num(r.conta.valor);
        const it = F.acharItem(mes, nome);
        if (r.conta && r.conta.remover) {
          if (!it || it.qual === "cartao" || it.qual === "poupanca") return dizer(`Não encontrei ${nome || "essa conta"} nas contas do mês, senhor.`);
          F.definirItem(mes, { qual: it.qual, id: it.id, nomeAnt: it.nome, remover: true }, true);
          return dizer(`Pronto, senhor: tirei ${it.nome} deste mês e dos próximos.`);
        }
        if (!(v >= 0) || isNaN(v)) return dizer("Qual é o novo valor, senhor?");
        if (!it) {
          if (!(r.conta && r.conta.nova)) return dizer(`Não encontrei ${nome || "essa conta"} nas contas fixas, senhor. Quer que eu adicione como conta nova de ${F.brl(v)}?`);
          F.definirItem(mes, { qual: "fixas", nome: titulo(nome), valor: v }, true);
          return dizer(`Pronto, senhor: adicionei ${titulo(nome)}, ${F.brl(v)}, a partir deste mês. Os próximos meses já vêm com ela.`);
        }
        const antes = it.qual === "cartao" || it.qual === "poupanca" ? (F.plano(mes, false) || {})[it.qual] && F.plano(mes, false)[it.qual].valor : it.valor;
        F.definirItem(mes, { qual: it.qual, id: it.id, nomeAnt: it.nome, nome: it.nome, valor: v }, true);
        lembrarUltima({ tipo: "conta_alterar", qual: it.qual, id: it.id, nome: it.nome, antes: antes, mes });
        return dizer(`Anotado, senhor: ${it.nome} ${antes != null && antes !== v ? `passou de ${F.brl(antes)} para ${F.brl(v)}` : `agora é ${F.brl(v)}`}, neste mês e nos próximos.` + fraseSaldo(F.resumo(mes)));
      }
      case "divida_add": {
        const g = (Array.isArray(r.gastos) ? r.gastos : [])[0] || {}, e = ultimoExcesso();
        const v = F.num(g.valor) > 0 ? F.num(g.valor) : e ? e.valor : 0;
        if (!(v > 0)) return dizer("Quanto o senhor pegou emprestado, e com quem?");
        const x = F.addDevolver(g.descricao || "Alguém", v);
        lembrarUltima({ tipo: "divida", id: x.id });
        if (J.ui && J.ui.fecharFolha) J.ui.fecharFolha();
        return dizer(`Anotado, senhor: o senhor deve ${F.brl(x.valor)}${g.descricao ? ` a ${x.nome}` : ""}. Fica em Contas, em "A devolver", e no dia do salário eu lembro o senhor de devolver.${g.descricao ? "" : " Se quiser, diga com quem foi."}`);
      }
      case "divida_ok": {
        const x = F.acharDevolver((r.conta && r.conta.nome) || "");
        if (!x) return dizer("Não achei essa dívida, senhor.");
        const o = F.devolverOk(x.id, r.conta && F.num(r.conta.valor));
        return dizer(`Muito bem, senhor: devolvidos ${F.brl(o.l.valor)} a ${o.x.nome}.${o.resto ? ` Ainda faltam ${F.brl(o.resto)}.` : " Dívida quitada."}` + fraseSaldo(F.resumo(mes)));
      }
      case "gasto_cartao": {
        const e = ultimoExcesso(), id = (e && e.lancId) || (F.lista().find((l) => l.tipo === "despesa" && !l.cartao) || {}).id;
        const o = id ? F.passarParaCartao(id) : null;
        if (!o) return dizer("Qual gasto foi no cartão, senhor?");
        if (J.ui && J.ui.fecharFolha) J.ui.fecharFolha();
        return dizer(`Certo, senhor: ${o.l.descricao}, ${F.brl(o.l.valor)}, foi no cartão. Saiu dos gastos deste mês e entra na fatura de ${F.nomeMes(o.prox).toLowerCase()}.` + fraseSaldo(F.resumo(mes)));
      }
      case "meta_criar": {
        const o = r.meta || {}, nome = o.nome || "";
        if (!nome) return dizer("Qual é o nome da meta, senhor? Por exemplo: casa, viagem, carro.");
        const ja0 = F.acharMeta(nome), base = ja0 && ja0.id !== "poupanca" ? F.metas().find((x) => x.id === ja0.id) : null;
        let mensal = F.num(o.mensal) || (base && base.mensal) || 0, meses = Math.round(F.num(o.meses)) || (base && base.meses) || 0;
        const alvoV = F.num(o.alvo) || 0;
        const tq = sa(String(o.taxa == null ? "" : o.taxa));
        const taxa = /poup/.test(tq) ? 0.65 : /cdb|cdi/.test(tq) ? 1.05 : /^(sem|nao|0)$/.test(tq) ? 0 : F.num(o.taxa) > 0 ? F.num(o.taxa) : base ? base.taxa || 0 : 0;
        if (!meses && alvoV && mensal) meses = F.mesesPara(alvoV, mensal, taxa);
        if (!mensal && alvoV && meses) mensal = F.mensalPara(alvoV, meses, taxa);
        if (!(mensal > 0) || !(meses > 0) || !isFinite(meses)) return dizer(`Para a meta ${titulo(nome)}, me diga quanto por mês e por quantos meses, senhor. Ou o valor final e o prazo.`);
        const sim = F.simular({ mensal, meses, taxa });
        const ja = ja0;
        let m;
        if (ja && ja.id !== "poupanca") { F.alterarMeta(ja.id, Object.assign({ alvo: alvoV || (base && base.alvo && !o.mensal && !o.meses ? base.alvo : Math.round(sim.total)) }, F.normPlanoMeta({ mensal, meses, taxa, inicio: base && base.inicio, taxaDesde: base && base.taxa === taxa ? base.taxaDesde : F.mesAtual() }))); m = F.metas().find((x) => x.id === ja.id); }
        else m = F.criarMeta(nome, alvoV || Math.round(sim.total), { mensal, meses, taxa });
        const p = F.planoMeta(m);
        return dizer(`Pronto, senhor: meta ${m.nome}, ${F.brl(mensal)} por mês durante ${meses} meses${taxa > 0 ? `, rendendo cerca de ${String(taxa).replace(".", ",")}% ao mês a partir de ${F.nomeMes(m.taxaDesde).toLowerCase().replace(/ de \d+$/, "")}` : ""}. Em ${F.nomeMes(p.fim).toLowerCase().replace(/ de \d+$/, "")} de ${p.fim.slice(0, 4)} o senhor terá ${F.brl(taxa > 0 ? Math.max(p.sim.projecao, sim.total) : sim.total)}${taxa > 0 ? " (estimativa)" : ""}. No dia do salário eu lembro de separar.`);
      }
      case "meta_guardar": {
        const g = (Array.isArray(r.gastos) ? r.gastos : [])[0];
        if (!g || !(F.num(g.valor) > 0)) return dizer("Quanto o senhor guardou, e em qual cofrinho?");
        let m = F.acharMeta(g.descricao || "poupança"), nova = false;
        if (!m) { if (r.desfazer) return dizer(`Não encontrei o cofrinho ${g.descricao}, senhor.`); m = F.criarMeta(g.descricao || "Reserva"); nova = true; }
        const antes = m.id === "poupanca" ? F.saldoPoupanca() : F.saldoMeta(m.id);
        const lg = F.guardar(m.id, F.num(g.valor), !!r.desfazer, g.data);
        if (lg) lembrarUltima({ tipo: "lanc", id: lg.id });
        const total = m.id === "poupanca" ? F.saldoPoupanca() : F.saldoMeta(m.id);
        const marco = r.desfazer ? "" : fraseMarco(F.marco(antes, total, m.alvo), m);
        const alvo = m.alvo > 0 ? ` (${pct(total, m.alvo)}% da meta de ${F.brl(m.alvo)})` : "";
        J.vibrar(15);
        return dizer(r.desfazer ? `Certo, senhor: tirei ${F.brl(F.num(g.valor))} do cofrinho ${m.nome}. Ficam ${F.brl(total)}${alvo}.` : `${nova ? `Criei o cofrinho ${m.nome}, senhor, e guardei` : "Guardado, senhor:"} ${F.brl(F.num(g.valor))}${nova ? "." : ` no cofrinho ${m.nome}.`} ${nova ? "" : `Já são ${F.brl(total)}${alvo}.`}`.trim() + marco + fraseSaldo(F.resumo(mes)));
      }
      case "receber_add": {
        const g = (Array.isArray(r.gastos) ? r.gastos : [])[0];
        if (!g || !(F.num(g.valor) > 0)) return dizer("Quem vai lhe pagar, senhor, e quanto?");
        const x = F.addReceber(g.descricao, F.num(g.valor), g.categoria);
        lembrarUltima({ tipo: "receber", id: x.id });
        return dizer(`Anotado, senhor: ${x.nome} vai lhe passar ${F.brl(x.valor)}${x.obs ? `, ${x.obs}` : ""}. Quando receber, é só me dizer.`);
      }
      case "receber_ok": {
        const x = F.acharReceber((r.conta && r.conta.nome) || "");
        if (!x) return dizer("Não achei esse valor entre o que o senhor tem a receber.");
        const o = F.receberOk(x.id, r.conta && F.num(r.conta.valor));
        J.vibrar(15);
        return dizer(`Ótimo, senhor: ${o.x.nome} pagou ${F.brl(o.l.valor)}. Já entrou no mês.` + fraseSaldo(F.resumo(mes)));
      }
      case "gasto_corrigir": {
        const g0 = (Array.isArray(r.gastos) ? r.gastos : [])[0] || {};
        const v = F.num(r.valor != null ? r.valor : g0.valor), desc = String(r.descricao || (r.termo ? "" : g0.novaDescricao) || "").trim();
        const termo = r.termo || g0.descricao || "";
        if (!(v > 0) && !desc) return dizer("Qual é o valor certo, senhor?");
        const u = ultimaAcao();
        let l = termo ? F.acharLanc(termo) : null;
        if (!l && !termo && u && u.tipo === "conta_alterar" && v > 0) {
          F.definirItem(u.mes || mes, { qual: u.qual, id: u.id, nomeAnt: u.nome, nome: u.nome, valor: v }, true);
          lembrarUltima(Object.assign({}, u, { t: Date.now() }));
          return dizer(`Corrigido, senhor: ${u.nome} agora é ${F.brl(v)}, neste mês e nos próximos.` + fraseSaldo(F.resumo(mes)));
        }
        if (!l && !termo && u && u.tipo === "conta_paga" && !u.desfazer && v > 0) {
          const x0 = (F.plano(u.mes || mes, false) || { fixas: [] }).fixas.find((y) => y.id === u.id), base = x0 && F.cfg().fixas.find((y) => sa(y.nome) === sa(x0.nome));
          const total = base && base.valor > 0 ? base.valor : x0 && x0.valor;
          if (x0 && total && v < total * 0.9) { /* "não, foi 16": era só uma parte da conta */
            F.alterarPlano(u.mes || mes, (q) => { const y = q.fixas.find((z) => z.id === u.id); if (y) { y.valor = total; y.pago = false; delete y.abates; } });
            const a = F.abater(u.mes || mes, u.id, v, { desc: x0.nome });
            lembrarUltima({ tipo: "abate", mes: u.mes || mes, id: u.id, abId: a.abId, usado: a.usado, valor: v, desc: x0.nome, data: J.agora().data, valorAntes: total, sobraId: null });
            return dizer(`Corrigido, senhor: abati ${F.brlF(a.usado)} da conta fixa ${a.nome}. ${cap(F.fraseAbate(a))}.` + fraseSaldo(F.resumo(mes)));
          }
          F.marcarPaga(u.mes || mes, u.id, true, v);
          return dizer(`Corrigido, senhor: a conta foi paga com ${F.brl(v)}.` + fraseSaldo(F.resumo(mes)));
        }
        if (!l && !termo && u && u.tipo === "abate" && v > 0) {
          F.desfazerAbate(u.mes, u.id, u.abId, u.valorAntes); if (u.sobraId && F.obter(u.sobraId)) J.store.remover(COL, u.sobraId);
          const a = F.abater(u.mes, u.id, v, { data: u.data, desc: u.desc });
          const sobra = a && a.sobra > 0 ? F.lancar({ tipo: "despesa", valor: a.sobra, descricao: u.desc, data: u.data }) : null;
          if (a && a.usado > 0) lembrarUltima(Object.assign({}, u, { abId: a.abId, usado: a.usado, valor: v, sobraId: sobra && sobra.id }));
          return dizer(`Corrigido, senhor: ${a && a.usado > 0 ? `abati ${F.brlF(a.usado)}. ${cap(F.fraseAbate(a))}` : "o valor ficou como gasto a mais"}.` + fraseSaldo(F.resumo(mes)));
        }
        if (!l && !termo && u && (u.tipo === "divida" || u.tipo === "receber") && v > 0) {
          const k = u.tipo === "divida" ? "fin.devolver" : "fin.receber", ls = J.store.get(k, []) || [], x = ls.find((y) => y.id === u.id);
          if (x) { const antes = x.valor; x.valor = r2(v); J.store.set(k, ls); F.mudou(); return dizer(`Corrigido, senhor: ${x.nome}, de ${F.brl(antes)} para ${F.brl(v)}.`); }
        }
        if (!l && !termo && u && u.tipo === "lanc") l = F.obter(u.id);
        if (!l && !termo) { const x = ultimoLanc(); if (x && Date.now() - Date.parse(x.criadoEm || 0) < 6 * 3600 * 1000) l = x; }
        if (!l) return dizer(termo ? `Não encontrei o gasto ${termo} neste mês, senhor.` : "Qual lançamento devo corrigir, senhor?");
        const antes = l.valor, antesD = l.descricao;
        const n = F.alterar(l.id, Object.assign({}, v > 0 ? { valor: v } : {}, desc ? { descricao: cap(desc), categoria: "" } : {}));
        lembrarUltima({ tipo: "lanc", id: n.id });
        const al = n.tipo === "despesa" && v > antes ? F.checarAlerta() : null;
        if (al && J.ui && J.ui.alertaFin) J.ui.alertaFin(al, false);
        const oque = v > 0 && v !== antes ? `${n.descricao} passou de ${F.brl(antes)} para ${F.brl(n.valor)}` : desc ? `${antesD === "Sem descrição" ? `${F.brl(n.valor)} anotado como` : `${antesD} agora é`} ${n.descricao}` : `${n.descricao} já estava com ${F.brl(n.valor)}`;
        return dizer(`Corrigido, senhor: ${oque}.` + (al ? " " + al.texto : fraseSaldo(F.resumo(mes))));
      }
      case "conta_restante": {
        const nome = (r.conta && r.conta.nome) || "", c = F.acharConta(mes, nome);
        if (!c || c.id === "cartao" || c.id === "poupanca") return dizer(`Não encontrei a conta ${nome || "que o senhor disse"} entre as contas fixas, senhor.`);
        const total = F.totalSeparado(mes, c), resto = F.num(r.conta.restante), usado = r.conta.usado != null ? F.num(r.conta.usado) : r2(total - resto);
        if (!(usado >= 0) || isNaN(usado)) return dizer(`Quanto ainda resta da conta ${c.nome}, senhor?`);
        const a = F.definirUsado(mes, c.id, usado, total);
        lembrarUltima({ tipo: "conta_alterar", qual: "fixas", id: c.id, nome: c.nome, antes: null, mes });
        return dizer(`Certo, senhor: ${a.nome} tem ${F.brlF(a.total)} separados, já foram ${F.brlF(a.abatido)} e ${a.pago ? "está completa" : `restam ${F.brlF(a.falta)}`}.` + fraseSaldo(F.resumo(mes)));
      }
      case "gasto_destino": {
        const u = ultimaAcao();
        let l = r.termo ? F.acharLanc(r.termo) : u && u.tipo === "lanc" ? F.obter(u.id) : null;
        if (l && l.tipo !== "despesa") l = null;
        if (r.destino === "extra") {
          if (!r.termo && u && u.tipo === "abate") {
            F.desfazerAbate(u.mes, u.id, u.abId, u.valorAntes);
            const so = u.sobraId && F.obter(u.sobraId);
            const n = so ? F.alterar(so.id, { valor: r2(so.valor + u.usado) }) : F.lancar({ tipo: "despesa", valor: u.usado, descricao: u.desc, data: u.data });
            lembrarUltima({ tipo: "lanc", id: n.id }); F.ignorarSuspeita("conta:" + n.id);
            const x = (F.plano(u.mes, false) || { fixas: [] }).fixas.find((y) => y.id === u.id);
            return dizer(`Certo, senhor: ${n.descricao}, ${F.brl(n.valor)}, ficou como gasto a mais${x ? `, e a conta ${x.nome} voltou a ter ${F.brlF(F.restante(x))} para pagar` : ""}.` + fraseSaldo(F.resumo(mes)));
          }
          if (l) { F.ignorarSuspeita("conta:" + l.id); lembrarUltima({ tipo: "lanc", id: l.id }); if (J.ui && J.ui.fecharFolha) J.ui.fecharFolha(); return dizer(`Certo, senhor: ${l.descricao}, ${F.brl(l.valor)}, fica como gasto a mais.` + fraseSaldo(F.resumo(mes))); }
          return dizer("Qual gasto, senhor?");
        }
        if (!l) return dizer(u && u.tipo === "abate" ? "Esse gasto já foi abatido da conta fixa, senhor." : "Qual gasto devo abater de uma conta fixa, senhor?");
        const mesL = l.mes || F.mesDe(l.data), p = F.plano(mesL, false), nome = String((r.conta && r.conta.nome) || "").trim();
        let cands = [];
        if (nome) { const cd = F.contaDoGasto(mesL, nome); cands = cd.conta ? [cd.conta] : cd.duvida; if (!cands.length) { const c0 = F.acharConta(mesL, nome); if (c0 && c0.id !== "cartao" && c0.id !== "poupanca") cands = [c0]; } }
        else {
          cands = ((u && u.id === l.id && u.duvida) || []).map((id) => p && p.fixas.find((x) => x.id === id)).filter(Boolean);
          if (!cands.length) { const cd = F.contaDoGasto(mesL, l.descricao); cands = cd.conta ? [cd.conta] : cd.duvida; }
        }
        if (!cands.length) return dizer(nome ? `Não encontrei a conta ${nome} entre as contas fixas, senhor.` : "De qual conta fixa é esse gasto, senhor?");
        if (cands.length > 1) { lembrarUltima({ tipo: "lanc", id: l.id, duvida: cands.map((x) => x.id), mes: mesL }); await dizer(`De qual conta, senhor: ${cands.map((x) => x.nome).join(" ou ")}?`); return io.porVoz && io.ouvirDeNovo && io.ouvirDeNovo(); }
        const c = cands[0], antes = c.valor, desc = l.descricao, data = l.data, total = l.valor;
        const a = F.moverParaConta(l.id, c.id, !!c.pago);
        if (!a || !(a.usado > 0)) return dizer(`A conta ${c.nome} já está completa, senhor.`);
        lembrarUltima({ tipo: "abate", mes: mesL, id: c.id, abId: a.abId, usado: a.usado, valor: total, desc, data, valorAntes: antes, sobraId: a.sobra > 0 ? l.id : null });
        if (J.ui && J.ui.fecharFolha) J.ui.fecharFolha();
        J.vibrar(15);
        return dizer(`Pronto, senhor: abati ${F.brlF(a.usado)} da conta fixa ${a.nome}. ${cap(F.fraseAbate(a))}.${a.sobra > 0 ? ` Os ${F.brlF(a.sobra)} que passaram ficaram como gasto a mais.` : ""}` + fraseSaldo(F.resumo(mes)));
      }
      case "gasto_apagar": {
        let ids = Array.isArray(r.ids) ? r.ids.filter((id) => F.obter(id)) : [];
        if (!ids.length && (r.ultimo || /ultim|desfaz|errado/.test(sa(r._texto || r.transcricao || "")))) {
          const so = /gasto|lancamento|lancei|anotei/.test(sa(r._texto || r.transcricao || "")), u0 = ultimaAcao(), u = so && u0 && u0.tipo !== "lanc" ? null : u0;
          if (u && u.tipo === "abate") { F.desfazerAbate(u.mes, u.id, u.abId, u.valorAntes); if (u.sobraId && F.obter(u.sobraId)) J.store.remover(COL, u.sobraId); J.store.set("fin.ultima", null); F.mudou(); return dizer(`Desfeito, senhor: tirei a baixa de ${F.brl(u.usado)} da conta fixa.` + fraseSaldo(F.resumo(mes))); }
          if (u && u.tipo === "conta_paga") { F.marcarPaga(u.mes || mes, u.id, !!u.desfazer); J.store.set("fin.ultima", null); return dizer(u.desfazer ? "Desfeito, senhor: a conta voltou a ficar como paga." : "Desfeito, senhor: a conta voltou para as contas a pagar." + fraseSaldo(F.resumo(mes))); }
          if (u && u.tipo === "conta_alterar" && u.antes != null) { F.definirItem(u.mes || mes, { qual: u.qual, id: u.id, nomeAnt: u.nome, nome: u.nome, valor: u.antes }, true); J.store.set("fin.ultima", null); return dizer(`Desfeito, senhor: ${u.nome} voltou para ${F.brl(u.antes)}.` + fraseSaldo(F.resumo(mes))); }
          if (u && (u.tipo === "divida" || u.tipo === "receber")) { const k = u.tipo === "divida" ? "fin.devolver" : "fin.receber", ls = J.store.get(k, []) || [], x = ls.find((y) => y.id === u.id); if (x) { J.store.set(k, ls.filter((y) => y.id !== u.id)); J.store.set("fin.ultima", null); F.mudou(); return dizer(`Desfeito, senhor: tirei ${x.nome}, ${F.brl(x.valor)}.`); } }
          const l = u && u.tipo === "lanc" && F.obter(u.id) ? F.obter(u.id) : ultimoLanc();
          if (l) ids = [l.id];
        }
        if (!ids.length) return dizer((r.resposta || "").trim() || "Qual lançamento devo apagar, senhor?");
        const ls = ids.map(F.obter); ids.forEach((id) => J.store.remover(COL, id)); J.store.set("fin.ultima", null); F.mudou();
        return dizer(`Apaguei, senhor: ${ls.map((l) => `${l.descricao}, ${F.brl(l.valor)}`).join("; ")}.` + fraseSaldo(F.resumo(mes)));
      }
      case "financas_ver": return dizer(F.responder(r.filtro || {}));
    }
  };
  F.responder = function (f) {
    const mes = /^\d{4}-\d{2}$/.test(f.mes || "") ? f.mes : F.mesAtual();
    const rs = F.resumo(mes), nm = F.nomeMes(mes).toLowerCase();
    const foco = f.foco || (f.termo || f.categoria || f.de ? "gastos" : "saldo");
    const semPlano = !rs.plano && !rs.lancs.length;
    if (foco === "conferir") { if (J.ui && J.ui.abrirFolha) setTimeout(() => abrirConferir(mes), 400); return F.fraseConferir(mes); }
    if (foco === "guardado") {
      const ms = F.metas(), pp = F.saldoPoupanca(), tot = F.totalGuardado();
      if (!tot && !ms.length) return "Ainda não há nada guardado registrado, senhor. Quando guardar, é só me dizer: \"guardei 100 na poupança\".";
      return `O senhor tem ${F.brl(tot)} guardados: poupança, ${F.brl(pp)}${ms.map((m) => `; ${m.nome}, ${F.brl(F.saldoMeta(m.id))}${m.alvo ? ` de ${F.brl(m.alvo)}` : ""}`).join("")}${F.guardadoAvulso() ? `; outros guardados, ${F.brl(F.guardadoAvulso())}` : ""}.`;
    }
    if (foco === "simular_meta") {
      const P = F.num(f.valor), n = Math.round(F.num(f.meses)) || 12;
      if (!(P > 0)) return "Quanto o senhor quer guardar por mês?";
      const a = F.simular({ mensal: P, meses: n }), b = F.simular({ mensal: P + 100, meses: n });
      const c = F.simular({ mensal: P, meses: n, taxa: 0.65 });
      return `Guardando ${F.brl(P)} por mês durante ${n} meses, o senhor junta ${F.brl(a.total)}. Com ${F.brl(100)} a mais por mês, seriam ${F.brl(b.total)}. Se ficar rendendo na poupança, cerca de ${F.brl(c.total)} (estimativa). Quer que eu crie essa meta? É só dizer, por exemplo: "cria a meta casa de ${F.brlF(P)} por mês por ${n} meses".`;
    }
    if (foco === "devo") {
      const ls = F.aDevolver();
      if (!ls.length) return "O senhor não deve nada a ninguém, senhor. Muito bem.";
      return `O senhor deve ${F.brl(soma(ls))}: ${ls.map((x) => `${x.nome}, ${F.brl(x.valor)} (desde ${fmtD(x.data)})`).join("; ")}.`;
    }
    if (foco === "receber") {
      const ls = F.aReceber();
      if (!ls.length) return "Ninguém lhe deve nada no momento, senhor.";
      return `O senhor tem ${F.brl(soma(ls))} a receber: ${ls.map((x) => `${x.nome}, ${F.brl(x.valor)}${x.obs ? ` (${x.obs})` : ""}`).join("; ")}.`;
    }
    if (foco === "contas") {
      if (!rs.plano) return "Ainda não há contas cadastradas para este mês, senhor. Veja a aba Finanças, em Contas.";
      const sobra = r2(rs.naConta - rs.faltaPagar), fim = ` Depois de tudo pago, ${sobra >= 0 ? `sobram ${F.brl(sobra)} livres no mês` : `faltariam ${F.brl(-sobra)} no mês`}.`;
      if (!rs.aPagar.length) return `Todas as contas de ${nm} estão pagas, senhor: ${F.brl(rs.jaPago)}.` + fim;
      return `O senhor já pagou ${F.brl(rs.jaPago)} de ${F.brl(rs.totalContas)}. Faltam ${rs.aPagar.length === 1 ? "1 conta" : rs.aPagar.length + " contas"}, ${F.brl(rs.faltaPagar)}: ${rs.aPagar.map((x) => `${x.nome}, ${F.brl(x.valor)}${x.vence ? ` (vence ${fmtD(x.vence)})` : ""}`).join("; ")}.` + fim;
    }
    if (foco === "gastos") {
      let ls = f.de ? F.lista().filter((l) => l.data >= f.de && l.data <= (f.ate || f.de)) : rs.lancs;
      ls = ls.filter((l) => l.tipo === "despesa");
      const termo = sa(f.termo || ""), cat = acharCat(f.categoria || "") || acharCat(termo);
      if (termo || cat) ls = ls.filter((l) => (cat && l.categoria === cat) || (termo && sa(l.descricao).includes(termo.replace(/s$/, ""))));
      const quando = f.de ? (f.de === J.agora().data && (!f.ate || f.ate === f.de) ? "Hoje" : f.de === J.addDias(J.agora().data, -1) && (!f.ate || f.ate === f.de) ? "Ontem" : `De ${fmtD(f.de)} até ${fmtD(f.ate || f.de)}`) : `Em ${nm}`;
      const com = termo || cat ? ` com ${f.termo || cat}` : "";
      if (!ls.length) return `${quando} o senhor não gastou nada${com}.`;
      const total = soma(ls);
      if (ls.length <= 6) return `${quando} o senhor gastou ${F.brl(total)}${com}: ${ls.map((l) => `${l.descricao}, ${F.brl(l.valor)}`).join("; ")}.`;
      const cats = {}; ls.forEach((l) => { cats[l.categoria] = (cats[l.categoria] || 0) + l.valor; });
      const top = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 3);
      return `${quando} o senhor gastou ${F.brl(total)}${com}, em ${ls.length} lançamentos.${com ? "" : ` O que mais pesou: ${top.map(([c, v]) => `${c}, ${F.brl(v)}`).join("; ")}.`}`;
    }
    if (semPlano) return `Ainda não há nada em ${nm}, senhor. Em Finanças, na aba Contas, dá para importar a planilha ou colocar a renda e as contas.`;
    if (foco === "simular") {
      const v = F.num(f.valor);
      if (!(v > 0)) return "De quanto seria o gasto, senhor?";
      const depois = r2(rs.saldo - v);
      if (depois < 0) return `Não recomendo, senhor: hoje restam ${F.brl(rs.saldo)} para o mês, e esse gasto passaria ${F.brl(-depois)} do limite.${rs.previsto != null && rs.previsto > v ? "" : " Se for importante, vale esperar o próximo salário."}`;
      const dia = rs.atual && rs.diasRest > 1 ? r2(depois / rs.diasRest) : 0;
      const aperta = rs.atual && rs.porDia > 0 && dia < rs.porDia * 0.5;
      return `${aperta ? "Pode, senhor, mas vai apertar" : "Pode, senhor"}: depois disso ainda restam ${F.brl(depois)} no mês${dia ? `, cerca de ${F.brl(dia)} por dia até ${fmtD(rs.per.ate)}` : ""}${aperta ? ` (hoje são ${F.brl(rs.porDia)} por dia)` : ""}.`;
    }
    if (foco === "hoje") {
      if (!rs.atual) return F.responder({ foco: "saldo", mes });
      if (rs.saldo < 0) return `Hoje o ideal é não gastar, senhor: o mês já passou ${F.brl(-rs.saldo)} do limite.`;
      if (rs.atual && Math.abs(rs.saldo) < 0.005) return `O livre do mês acabou, senhor: restam ${F.brl(0)}, sem ficar negativo. O ideal é não gastar mais até ${fmtD(rs.per.ate)}.`;
      if (rs.hojePode < 0) return `Hoje o senhor já gastou ${F.brl(rs.gastoHoje)}, ${F.brl(-rs.hojePode)} acima do ideal do dia. Ainda restam ${F.brl(rs.saldo)} até ${fmtD(rs.per.ate)}.`;
      return `Hoje o senhor pode gastar até ${F.brl(rs.hojePode)}${rs.gastoHoje ? `; já foram ${F.brl(rs.gastoHoje)}` : ""}. No mês restam ${F.brl(rs.saldo)} para ${rs.diasRest} dia${rs.diasRest > 1 ? "s" : ""}.`;
    }
    if (foco === "previsao") {
      if (!rs.atual) return F.responder({ foco: "resumo", mes });
      if (rs.previsto == null) return `Ainda é cedo para prever, senhor: o mês começou há ${rs.diasPassados} dia${rs.diasPassados > 1 ? "s" : ""}. Por enquanto restam ${F.brl(rs.saldo)}.`;
      const media = r2(rs.gasto / rs.diasPassados);
      void media; const fp = F.frasePrevisao(rs); if (fp) return fp.texto;
      return `Restam ${F.brl(rs.saldo)} em ${nm}, senhor.`;
    }
    if (foco === "resumo") {
      const ins = F.insights(mes).filter((i) => i.tom !== "info").slice(0, 2).map((i) => " " + i.texto).join("");
      const base = `Em ${nm}, senhor: renda de ${F.brl(rs.renda)}; contas fixas, cartão e poupança somam ${F.brl(rs.fixas + rs.cartao + rs.poupanca)}. Sobraram ${F.brl(rs.livre)} para gastar e já foram ${F.brl(rs.gasto)}.`;
      if (!rs.atual) return base + (rs.saldo >= 0 ? ` O mês fechou com ${F.brl(rs.saldo)} sobrando.` : ` O mês fechou ${F.brl(-rs.saldo)} acima do limite.`);
      return base + fraseSaldo(rs) + (rs.aPagar.length ? ` Faltam pagar ${rs.aPagar.length === 1 ? "1 conta" : rs.aPagar.length + " contas"}.` : "") + ins;
    }
    if (rs.saldo < 0) return `O senhor já gastou ${F.brl(rs.gasto)} em ${nm}, ${F.brl(-rs.saldo)} acima dos ${F.brl(rs.livre)} que havia para gastar.`;
    return `O senhor ainda pode gastar ${F.brl(rs.saldo)} em ${nm}${rs.porDia ? `, cerca de ${F.brl(rs.porDia)} por dia até ${fmtD(rs.per.ate)}` : ""}. Já gastou ${F.brl(rs.gasto)} de ${F.brl(rs.livre)}.`;
  };
  /* ================= importar a planilha (.xlsx) direto no iPhone ================= */
  async function abrirZip(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder();
    let fim = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
    if (fim < 0) throw new Error("Esse arquivo não é uma planilha .xlsx.");
    const n = dv.getUint16(fim + 10, true); let p = dv.getUint32(fim + 16, true);
    const arqs = {};
    for (let k = 0; k < n && dv.getUint32(p, true) === 0x02014b50; k++) {
      const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
      arqs[dec.decode(u8.subarray(p + 46, p + 46 + nl))] = { metodo: dv.getUint16(p + 10, true), tam: dv.getUint32(p + 20, true), off: dv.getUint32(p + 42, true) };
      p += 46 + nl + xl + cl;
    }
    return async (nome) => {
      const a = arqs[nome.replace(/^\//, "")]; if (!a) return null;
      const ini = a.off + 30 + dv.getUint16(a.off + 26, true) + dv.getUint16(a.off + 28, true);
      const dados = u8.slice(ini, ini + a.tam);
      if (a.metodo === 0) return dec.decode(dados);
      const s = new Blob([dados]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return dec.decode(await new Response(s).arrayBuffer());
    };
  }
  const ent = (s) => String(s).replace(/&#x([0-9a-f]+);/gi, (x, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (x, d) => String.fromCodePoint(+d))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  const attr = (s, nome) => { const m = s.match(new RegExp("\\b" + nome + '="([^"]*)"')); return m ? ent(m[1]) : ""; };
  const textos = (s) => [...s.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => ent(m[1])).join("");
  const colNum = (c) => c.split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  F.lerXlsx = async function (buf) {
    const ler = await abrirZip(buf);
    const wb = await ler("xl/workbook.xml"); if (!wb) throw new Error("Não achei as abas da planilha.");
    const rels = (await ler("xl/_rels/workbook.xml.rels")) || "";
    const alvo = {}; [...rels.matchAll(/<Relationship\b[^>]*>/g)].forEach((m) => { alvo[attr(m[0], "Id")] = attr(m[0], "Target"); });
    const ss = ((await ler("xl/sharedStrings.xml")) || "").match(/<si>[\s\S]*?<\/si>/g) || [];
    const comp = ss.map(textos);
    const abas = [];
    for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
      const nome = attr(m[0], "name"); let t = alvo[attr(m[0], "r:id")] || ""; if (!t) continue;
      t = t.startsWith("/") ? t.slice(1) : "xl/" + t.replace(/^\.\//, "");
      const xml = await ler(t); if (!xml) continue;
      const cel = {};
      for (const c of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(c[1], "r"), tipo = attr(c[1], "t"), corpo = c[2] || "";
        const mr = ref.match(/^([A-Z]+)(\d+)$/); if (!mr) continue;
        const v = corpo.match(/<v>([\s\S]*?)<\/v>/);
        let val;
        if (tipo === "s") val = v ? comp[Number(v[1])] : undefined;
        else if (tipo === "inlineStr") val = textos(corpo);
        else if (tipo === "str" || tipo === "e") val = v ? ent(v[1]) : undefined;
        else if (tipo === "b") val = undefined;
        else val = v ? Number(v[1]) : undefined;
        if (val === undefined || val === "") continue;
        cel[colNum(mr[1]) + ":" + mr[2]] = val;
      }
      abas.push({ nome, cel, ordem: abas.length });
    }
    return abas.map(lerAba).filter(Boolean);
  };
  const serial = (n) => J.dStr(new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000));
  const semCaixaAlta = (s) => (s.length > 3 && s === s.toUpperCase() ? s[0] + s.slice(1).toLowerCase() : s);
  function lerAba(aba) {
    const c = aba.cel, g = (col, lin) => c[col + ":" + lin];
    const nomeAba = sa(aba.nome);
    const mi = J.MESES.findIndex((m) => nomeAba.includes(sa(m)));
    if (mi < 0) return null;
    const rot = Object.keys(c).filter((k) => typeof c[k] === "string").map((k) => { const [col, lin] = k.split(":").map(Number); return { col, lin, t: sa(c[k]) }; }).sort((a, b) => a.lin - b.lin || a.col - b.col);
    const achar = (re) => rot.find((x) => re.test(x.t));
    const aDireita = (x) => { for (let i = 1; i <= 2; i++) { const v = g(x.col + i, x.lin); if (typeof v === "number") return v; } return 0; };
    const out = { aba: aba.nome, ordem: aba.ordem, mesNum: mi + 1, rendas: [], fixas: [], cartao: 0, poupanca: 0, eventuais: [], gastos: [] };
    const sal = achar(/^salario/), vale = achar(/^vale\b/);
    if (sal && aDireita(sal) > 0) out.rendas.push({ nome: "Salário", valor: r2(aDireita(sal)) });
    if (vale && aDireita(vale) > 0) out.rendas.push({ nome: "Vale", valor: r2(aDireita(vale)) });
    if (sal) rot.filter((x) => x.col === sal.col && x.lin > sal.lin && x.lin < sal.lin + 6 && /^\+\s*(r\$)?\s*\d/.test(x.t)).forEach((x) => { const v = F.num(x.t.match(/[\d.,]+/)[0]); if (v > 0) out.rendas.push({ nome: "Extra", valor: v }); });
    const bloco = (cab, fimRe, fn, max = 60) => {
      if (!cab) return;
      for (let lin = cab.lin + 1, vazias = 0; lin <= cab.lin + max; lin++) {
        const l = g(cab.col, lin);
        if (typeof l === "string" && fimRe.test(sa(l))) break;
        if (l == null && g(cab.col + 1, lin) == null && g(cab.col + 2, lin) == null) { if (++vazias > 3) break; continue; }
        vazias = 0; fn(l, lin);
      }
    };
    /* contas fixas: nome | valor | situação ("OK" = pago; um número = valor que foi pago de fato) */
    const fx = achar(/^contas fixas/);
    bloco(fx, /total/, (l, lin) => {
      const v = g(fx.col + 1, lin), sit = g(fx.col + 2, lin);
      if (typeof l !== "string") return;
      const real = typeof sit === "number" && sit > 0 ? r2(sit) : 0;
      const valor = real || (typeof v === "number" ? r2(v) : 0);
      if (valor > 0) out.fixas.push({ nome: l.trim(), valor, pago: (typeof sit === "string" && sa(sit) === "ok") || real >= valor * 0.9, usado: real > 0 && real < valor * 0.9 ? real : 0 });
    });
    const vari = achar(/^contas var/);
    bloco(vari, /total/, (l, lin) => { const v = g(vari.col + 1, lin); if (typeof l !== "string" || typeof v !== "number" || v <= 0) return; if (/cart/.test(sa(l))) out.cartao = r2(out.cartao + v); else out.fixas.push({ nome: l.trim(), valor: r2(v), pago: false }); }, 6);
    const pou = achar(/^guardar|^poupanca/); if (pou) out.poupanca = r2(aDireita(pou));
    const freq = achar(/^frequente/);
    bloco(freq, /gastos|total/, (l, lin) => { const v = g(freq.col + 1, lin); if (typeof l === "string" && typeof v === "number" && v > 0) out.eventuais.push({ nome: semCaixaAlta(l.trim()), valor: r2(v) }); }, 12);
    const gas = achar(/^gastos\b/);
    let ultData = "";
    bloco(gas, /total/, (l, lin) => {
      const d = g(gas.col + 1, lin), v = g(gas.col + 2, lin);
      if (typeof d === "number" && d > 30000 && d < 80000) ultData = serial(d);
      if (typeof v !== "number" || v <= 0) return;
      const desc = typeof l === "string" && !/^[\s\-–—]*$/.test(l) ? semCaixaAlta(l.trim().replace(/\s+/g, " ")) : "";
      out.gastos.push({ descricao: desc, valor: r2(v), data: typeof d === "number" && d > 30000 ? serial(d) : ultData });
    }, 300);
    const anos = {}; out.gastos.forEach((x) => { if (x.data) anos[x.data.slice(0, 4)] = (anos[x.data.slice(0, 4)] || 0) + 1; });
    out.ano = Object.keys(anos).sort((a, b) => anos[b] - anos[a])[0] || "";
    if (!out.rendas.length && !out.fixas.length && !out.gastos.length) return null;
    return out;
  }
  /* ano de cada aba: pelas datas dos gastos; sem datas, segue a ordem das abas (dezembro -> janeiro vira o ano) */
  function anosDasAbas(lidos) {
    const hoje = J.dParts(J.agora().data);
    lidos.forEach((x, i) => {
      let ano = x.ano ? Number(x.ano) : 0;
      if (!ano) { for (let k = i - 1; k >= 0 && !ano; k--) if (lidos[k].ano) ano = Number(lidos[k].ano) + (x.mesNum < lidos[k].mesNum ? 1 : 0); }
      if (!ano) { for (let k = i + 1; k < lidos.length && !ano; k++) if (lidos[k].ano) ano = Number(lidos[k].ano) - (x.mesNum > lidos[k].mesNum ? 1 : 0); }
      x.mes = `${ano || hoje.y}-${pad(x.mesNum)}`;
    });
    lidos.forEach((x) => x.gastos.forEach((gs) => { if (!gs.data) gs.data = F.periodo(x.mes).de; }));
    return lidos;
  }
  /* aplica os meses escolhidos: o plano desses meses é trocado pelo da planilha; gastos vindos da planilha são substituídos;
     o que o senhor lançou à mão fica. O último mês vira o padrão dos próximos. */
  F.aplicarImportacao = function (lidos) {
    const ms = meses(), atual = F.mesAtual();
    const nomesMes = new Set(lidos.map((x) => x.mes));
    const resto = J.store.lista(COL).filter((l) => !(l.origem === "planilha" && nomesMes.has(l.mes)));
    lidos.forEach((x) => {
      const passado = x.mes < atual, ant = ms[x.mes];
      const diaDe = (nome) => { const y = ant && ant.fixas.find((f) => sa(f.nome) === sa(nome)); return (y && y.dia) || (F.cfg().fixas.find((f) => sa(f.nome) === sa(nome)) || {}).dia || 0; };
      ms[x.mes] = {
        rendas: x.rendas.map((r) => ({ id: J.uid(), nome: r.nome, valor: r.valor })),
        fixas: x.fixas.map((f) => Object.assign({ id: J.uid(), nome: f.nome, valor: f.valor, pago: f.pago || passado, dia: diaDe(f.nome) }, f.usado > 0 && !passado ? { abates: [{ id: J.uid(), v: f.usado, data: J.agora().data, desc: "Planilha" }] } : {})),
        cartao: { valor: x.cartao, pago: passado || !!(ant && ant.cartao.pago) }, poupanca: { valor: x.poupanca, pago: passado || !!(ant && ant.poupanca.pago) },
      };
      x.gastos.forEach((gst) => {
        const l = F.normalizar({ tipo: "despesa", valor: gst.valor, descricao: gst.descricao, data: gst.data, mes: x.mes });
        resto.push(Object.assign({ id: J.uid(), criadoEm: new Date().toISOString() }, campos(l), { origem: "planilha" }));
      });
    });
    salvarMeses(ms); J.store.salvarLista(COL, resto);
    const ult = lidos.slice().sort((a, b) => a.mes.localeCompare(b.mes)).pop();
    const c = F.cfg();
    if (ult) { c.rendas = ult.rendas.map((r) => ({ nome: r.nome, valor: r.valor })).filter((r) => r.nome !== "Extra"); c.fixas = ult.fixas.map((f) => ({ nome: f.nome, valor: f.valor, dia: (c.fixas.find((y) => sa(y.nome) === sa(f.nome)) || {}).dia || 0 })); c.poupanca = ult.poupanca; c.cartao = ult.cartao; }
    const ev = {}; (c.eventuais || []).forEach((e) => { ev[sa(e.nome)] = e; });
    lidos.slice().sort((a, b) => a.mes.localeCompare(b.mes)).forEach((x) => x.eventuais.forEach((e) => { ev[sa(e.nome)] = { nome: e.nome, valor: e.valor }; }));
    c.eventuais = Object.values(ev);
    J.store.set("fin.config", c); F.mudou();
  };
  F._anosDasAbas = anosDasAbas;

  /* ================= tela ================= */
  const ICO = {
    esq: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>', dir: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
    ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', mais: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    busca: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  };
  const ABAS = [["resumo", "Resumo"], ["gastos", "Gastos"], ["contas", "Contas"], ["cofrinhos", "Cofrinhos"], ["ano", "Ano"]];
  let mesSel = null, aba = J.store.get("fin.aba", "resumo"), filtroCat = "", busca = "";
  if (!ABAS.some((a) => a[0] === aba)) aba = "resumo";
  F.verMes = (m) => { mesSel = m; };
  const irAba = (id) => { aba = id; J.store.set("fin.aba", id); F.render(); const t = J.$("tela-financas"); if (t) t.scrollTop = 0; };
  F.irAba = irAba;
  const valorTxt = (v, cls) => el("span", { class: "fn-v" + (cls ? " " + cls : ""), text: F.brl(v) });
  const secao = (titulo, ...filhos) => el("div", { class: "fn-secao" }, titulo ? (typeof titulo === "string" ? el("h3", { text: titulo }) : titulo) : null, ...filhos);
  const h3Dupla = (a, b) => el("h3", { class: "fn-dia" }, el("span", { text: a }), el("span", { text: b }));
  const temAlgo = () => F.mesesComDados().length > 0 || F.cfg().rendas.length > 0 || F.cfg().fixas.length > 0;

  F.render = function () {
    const raiz = J.$("financas"); if (!raiz) return;
    const atual = F.mesAtual(); if (!mesSel) mesSel = atual;
    const p = F.plano(mesSel, mesSel === atual);
    const rs = F.resumo(mesSel);
    const nav = el("div", { class: "fn-nav" },
      el("button", { class: "icone", type: "button", "aria-label": "Mês anterior", html: ICO.esq, onclick: () => { mesSel = F.addMes(mesSel, -1); F.render(); } }),
      el("button", { class: "fn-mes", type: "button", onclick: () => { mesSel = atual; F.render(); } }, el("b", { text: F.nomeMes(mesSel) }), el("small", { text: `${fmtD(rs.per.de)} a ${fmtD(rs.per.ate)}${mesSel === atual ? "" : " · toque para voltar"}` })),
      el("button", { class: "icone", type: "button", "aria-label": "Próximo mês", html: ICO.dir, onclick: () => { mesSel = F.addMes(mesSel, 1); F.render(); } }));
    const abas = el("div", { class: "fx-abas", role: "tablist" }, ...ABAS.map(([id, nome]) =>
      el("button", { class: aba === id ? "ativo" : "", type: "button", role: "tab", "aria-selected": String(aba === id), text: nome, onclick: () => irAba(id) })));
    const filhos = [nav, abas];
    if (!temAlgo()) filhos.push(...boasVindas());
    else if (aba === "resumo") filhos.push(...telaResumo(rs));
    else if (aba === "gastos") filhos.push(...telaGastos(rs));
    else if (aba === "contas") filhos.push(...telaContas(rs, p));
    else if (aba === "cofrinhos") filhos.push(...telaCofrinhos());
    else filhos.push(...telaAno());
    raiz.replaceChildren(...filhos.filter(Boolean));
  };

  function boasVindas() {
    return [el("div", { class: "card fx-boas" },
      el("div", { class: "fx-boas-ico", text: "💼" }),
      el("h2", { text: "Vamos montar o seu controle, senhor" }),
      el("p", { text: "Funciona como a sua planilha: renda − contas fixas − cartão − poupança = o que sobra para gastar. Eu acompanho cada gasto, aviso quando o ritmo apertar e digo quanto dá para gastar por dia." }),
      el("button", { class: "btn primario fn-larga", type: "button", text: "Importar minha planilha (.xlsx)", onclick: escolherArquivo }),
      el("button", { class: "btn fn-larga", type: "button", text: "Preencher aqui mesmo", onclick: () => { F.alterarPlano(mesSel, () => {}); irAba("contas"); } })), seletorArquivo()];
  }

  /* ---------- Resumo ---------- */
  function anel(gastoPct, tempoPct, tom) {
    const R = 44, C = 2 * Math.PI * R, g = Math.max(0, Math.min(100, gastoPct));
    const ang = (tempoPct / 100) * 2 * Math.PI - Math.PI / 2, x1 = 55 + Math.cos(ang) * 36, y1 = 55 + Math.sin(ang) * 36, x2 = 55 + Math.cos(ang) * 53, y2 = 55 + Math.sin(ang) * 53;
    return el("div", { class: "fx-anel t-" + tom, role: "img", "aria-label": `${Math.round(gastoPct)}% do dinheiro livre já foi gasto; ${Math.round(tempoPct)}% do mês já passou`,
      html: `<svg viewBox="0 0 110 110"><circle class="trilho" cx="55" cy="55" r="${R}"/><circle class="arco" cx="55" cy="55" r="${R}" stroke-dasharray="${(C * g) / 100} ${C}" transform="rotate(-90 55 55)"/>${tempoPct > 0 && tempoPct < 100 ? `<line class="tempo" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>` : ""}</svg><div class="fx-anel-txt"><b>${Math.round(gastoPct)}%</b><small>gasto</small></div>` });
  }
  function heroi(rs) {
    const st = F.status(rs);
    let rot, grande, sub = "";
    if (rs.futuro) { rot = "Previsto para gastar"; grande = rs.livre; sub = `Começa em ${fmtD(rs.per.de)}`; }
    else if (rs.atual) {
      rot = "Hoje o senhor pode gastar"; grande = Math.max(0, rs.hojePode);
      sub = rs.saldo < 0 ? `O mês passou ${F.brl(-rs.saldo)} do limite` : Math.abs(rs.saldo) < 0.005 && rs.gasto > 0 ? "O livre do mês acabou, sem ficar negativo" : rs.hojePode < 0 ? `Hoje passou ${F.brl(-rs.hojePode)} do ideal do dia` : rs.gastoHoje ? `Já gastou ${F.brl(rs.gastoHoje)} hoje` : rs.diasRest > 1 ? `Faltam ${rs.diasRest} dias, até ${fmtD(rs.per.ate)}` : "Último dia do mês";
    } else { rot = rs.saldo >= 0 ? "Sobrou no mês" : "Passou do limite"; grande = Math.abs(rs.saldo); }
    const gastoPct = rs.livre > 0 ? (rs.gasto / rs.livre) * 100 : rs.gasto > 0 ? 100 : 0;
    const tempoPct = rs.atual ? (rs.diasPassados / rs.diasTotal) * 100 : rs.futuro ? 0 : 100;
    const met = (r, v, cls) => el("div", { class: "fx-met" }, el("small", { text: r }), el("b", { class: cls || "", text: F.brl(v) }));
    let prev = null;
    const fpH = F.frasePrevisao(rs);
    if (fpH && rs.saldo >= -0.005) prev = el("div", { class: "fx-prev " + fpH.tom }, el("span", { text: fpH.tom === "pos" ? "🔮" : "⚠️" }), el("span", { text: fpH.texto }));
    else if (rs.atual && rs.livre > 0) prev = el("div", { class: "fx-prev" }, el("span", { text: "🗓️" }), el("span", { text: `Para o dinheiro durar até ${fmtD(rs.per.ate)}: até ${F.brl(rs.porDia || 0)} por dia.` }));
    return el("div", { class: "card fx-heroi t-" + st.tom },
      el("div", { class: "fx-heroi-top" },
        rs.futuro ? null : anel(gastoPct, tempoPct, st.tom),
        el("div", { class: "fx-heroi-num" }, el("div", { class: "fn-rot", text: rot }), el("div", { class: "fn-grande", text: F.brl(grande) }),
          el("div", { class: "fx-heroi-sub" }, st.txt ? el("span", { class: "fx-pilula t-" + st.tom, text: st.txt }) : null, el("span", { text: sub })))),
      el("div", { class: "fx-mets" }, met("Livre no mês", rs.livre), met("Já gastou", rs.gasto), met(rs.saldo < 0 ? "Passou" : "Resta", Math.abs(rs.saldo), rs.saldo < 0 ? "neg" : "")),
      prev);
  }
  function lancamentoRapido() {
    const valor = el("input", { type: "text", inputmode: "decimal", placeholder: "R$ 0,00", "aria-label": "Valor", class: "fn-in-valor", enterkeyhint: "next" });
    const desc = el("input", { type: "text", placeholder: "Com o quê? (ex.: lanche)", "aria-label": "Descrição", maxlength: 80, enterkeyhint: "done" });
    valor.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); desc.focus(); } });
    return el("form", { class: "fn-rapido card", autocomplete: "off", onsubmit: (e) => {
      e.preventDefault(); const v = F.num(valor.value);
      if (!(v > 0)) { valor.focus(); J.ui.toast("Digite o valor, senhor"); return; }
      const outroMes = mesSel === F.mesAtual() ? {} : { data: F.periodo(mesSel).de, mes: mesSel };
      const l = F.lancar(Object.assign({ valor: v, descricao: desc.value }, outroMes));
      J.vibrar(12); J.ui.toast(`Lançado: ${l.descricao} · ${F.brl(l.valor)}`);
      const cd = F.contaDoGasto(l.mes, l.descricao), cands = cd.conta ? [cd.conta] : cd.duvida;
      if (cands.length) setTimeout(() => abrirDuvida(l.id, cands.map((x) => x.id)), 300); else alertaDaTela(l);
    } }, valor, desc, el("button", { class: "mais", type: "submit", "aria-label": "Lançar gasto", html: ICO.mais }));
  }
  /* para onde vai a renda: a conta da planilha em uma barra */
  const CORES = { fixas: "#338ced", cartao: "#e76624", poupanca: "#00a888", gasto: "#d28e05" };
  function destino(rs) {
    if (!(rs.renda > 0)) return null;
    const livreResto = Math.max(0, rs.saldo);
    const partes = [["fixas", "Contas fixas", rs.fixas], ["cartao", "Cartão", rs.cartao], ["poupanca", "Poupança", rs.poupanca], ["gasto", "Gastos do dia a dia", rs.gasto]].filter((x) => x[2] > 0);
    const total = Math.max(rs.renda, soma(partes, (x) => x[2]) + livreResto);
    const barra = el("div", { class: "fx-pilha", role: "img", "aria-label": "Distribuição da renda do mês" },
      ...partes.map(([k, n, v]) => el("i", { style: `flex:${v / total};background:${CORES[k]}`, title: `${n}: ${F.brl(v)}` })),
      livreResto > 0 ? el("i", { class: "livre", style: `flex:${livreResto / total}`, title: `Ainda livre: ${F.brl(livreResto)}` }) : null);
    const leg = (cor, n, v, cls) => el("div", { class: "fx-leg" + (cls ? " " + cls : "") }, el("span", { class: "fx-ponto", style: cor ? `background:${cor}` : "" }), el("span", { class: "fx-leg-n", text: n }), el("span", { class: "fx-leg-p", text: `${pct(v, rs.renda)}%` }), el("b", { text: F.brl(v) }));
    return secao(h3Dupla("Para onde vai a renda", F.brl(rs.renda)), el("div", { class: "card fx-destino" }, barra,
      ...partes.map(([k, n, v]) => leg(CORES[k], n, v)), livreResto > 0 ? leg("", "Ainda livre", livreResto, "livre") : null,
      rs.saldo < 0 ? el("p", { class: "fx-nota neg", text: `Os gastos passaram ${F.brl(-rs.saldo)} do que sobrava da renda.` }) : null));
  }
  function insightsCard(mes) {
    const ins = F.insights(mes);
    if (!ins.length) return null;
    return secao("O Jarbas observou", el("div", { class: "fx-ins" }, ...ins.map((i) => el("div", { class: "fx-in t-" + i.tom }, el("span", { class: "fx-in-ico", text: i.ico }), el("p", { text: i.texto })))));
  }
  function fechamentoCard(rs) {
    if (!rs.atual || rs.diasPassados > 7) return null;
    const f = F.fechamento(rs.mes); if (!f) return null;
    const bom = f.sobra >= 0;
    return el("button", { class: "card fx-fecha " + (bom ? "pos" : "neg"), type: "button", onclick: () => { mesSel = f.mes; F.render(); } },
      el("span", { class: "fx-in-ico", text: bom ? "🏁" : "📉" }),
      el("span", { class: "fx-fecha-txt" }, el("b", { text: `${F.nomeMes(f.mes)} fechou ${bom ? `com ${F.brl(f.sobra)} sobrando` : `${F.brl(-f.sobra)} acima do limite`}` }),
        el("small", { text: `Gastos do dia a dia: ${F.brl(f.gasto)} de ${F.brl(f.livre)}${f.guardou ? ` · guardou ${F.brl(f.guardou)}` : ""}` })));
  }
  /* card "por que está negativo": aparece quando o saldo fica negativo ou há algo contado duas vezes */
  function conferirCard(mes) {
    const k = F.conferir(mes);
    if (k.rs.saldo >= 0 && !k.suspeitos.length) return null;
    return el("button", { class: "card fx-fecha neg", type: "button", onclick: () => abrirConferir(mes) },
      el("span", { class: "fx-in-ico", text: k.suspeitos.length ? "🔎" : "📉" }),
      el("span", { class: "fx-fecha-txt" }, el("b", { text: k.suspeitos.length ? `${k.suspeitos.length === 1 ? "1 gasto pode estar" : k.suspeitos.length + " gastos podem estar"} contado${k.suspeitos.length > 1 ? "s" : ""} duas vezes` : "Por que o saldo está negativo?" }),
        el("small", { text: "Toque para ver a conta do mês e corrigir" })));
  }
  function abrirConferir(mes) {
    const k = F.conferir(mes), rs = k.rs;
    const corpo = el("div", { class: "form" });
    const linha = (rot, v, cls) => el("div", { class: "fn-conta-linha " + (cls || "") }, el("span", { text: rot }), el("b", { text: v }));
    corpo.append(el("div", { class: "card fx-conf-calc" },
      linha("Renda do mês", F.brl(rs.renda)), linha("− Contas fixas (separado)", F.brl(rs.fixas)), linha("− Cartão", F.brl(rs.cartao)), linha("− Poupança", F.brl(rs.poupanca)),
      linha("= Livre para gastar", F.brl(rs.livre), "sub"), linha("− Gastos do dia a dia", F.brl(rs.gasto)), linha("= Saldo", F.brl(rs.saldo), "total" + (rs.saldo < 0 ? " neg" : ""))));
    if (k.obs.length) corpo.append(el("div", { class: "fx-ins" }, ...k.obs.map((o) => el("div", { class: "fx-in t-info" }, el("span", { class: "fx-in-ico", text: "ℹ️" }), el("p", { text: o })))));
    if (k.suspeitos.length) {
      corpo.append(el("p", { class: "fn-dica", text: "Pode estar contado duas vezes. Confira e toque para corrigir:" }));
      k.suspeitos.forEach((s) => {
        const sim = s.tipo === "conta" ? (s.jaAbatido ? "Tirar dos Gastos" : "É da conta: abater") : s.tipo === "poupanca" ? "É a poupança do mês" : "Apagar o repetido";
        corpo.append(el("div", { class: "fx-sus card" }, el("p", { text: s.texto }), el("div", { class: "botoes" },
          el("button", { class: "btn", type: "button", text: s.tipo === "duplicado" ? "São dois gastos" : "É gasto a mais", onclick: () => { F.ignorarSuspeita(s.chave); abrirConferir(mes); } }),
          el("button", { class: "btn primario", type: "button", text: sim, onclick: () => { const r = F.resolverSuspeita(s); J.vibrar(12); if (r) J.ui.toast(r.texto); abrirConferir(mes); } }))));
      });
    } else corpo.append(el("p", { class: "fn-dica", text: rs.saldo < 0 ? "Não achei gasto contado duas vezes. O negativo vem dos gastos do dia a dia acima do livre (veja a aba Gastos)." : "Tudo certo: nada contado duas vezes." }));
    J.ui.abrirFolha("Conferir o mês", corpo);
  }
  F._abrirConferir = abrirConferir;
  function telaResumo(rs) {
    const out = [heroi(rs), conferirCard(rs.mes), fechamentoCard(rs)];
    if (!rs.futuro) out.push(lancamentoRapido(), el("p", { class: "fn-dica", text: "Ou fale: \"gastei 25 no lanche\", \"paguei o convênio\", \"posso gastar 120 num tênis?\"" }));
    out.push(insightsCard(rs.mes));
    const ev = F.cfg().eventuais;
    if (ev.length && !rs.futuro) out.push(secao("Atalhos · toque para lançar", el("div", { class: "fn-chips" }, ...ev.map((e) => el("button", { class: "chip", type: "button", onclick: () => abrirLanc({ descricao: e.nome, valor: e.valor }) }, e.nome, el("b", { text: F.brl(e.valor) }))))));
    if (rs.plano) {
      const p = rs.plano, total = p.fixas.length + (p.cartao.valor > 0 ? 1 : 0) + (p.poupanca.valor > 0 ? 1 : 0), pagas = total - rs.aPagar.length;
      out.push(secao(h3Dupla(`Contas · ${pagas} de ${total} em dia`, rs.aPagar.length ? `faltam ${F.brl(soma(rs.aPagar))}` : "tudo pago ✓"),
        el("div", { class: "fx-prog" }, el("i", { style: `width:${total ? (pagas / total) * 100 : 0}%` })),
        rs.aPagar.length ? el("div", { class: "grupo" }, ...rs.aPagar.slice().sort((a, b) => (a.vence || "9").localeCompare(b.vence || "9")).slice(0, 4).map((x) => linhaConta(x))) : null,
        rs.aPagar.length > 4 ? el("button", { class: "ligacao", type: "button", text: `Ver todas (${rs.aPagar.length})`, onclick: () => irAba("contas") }) : null));
    }
    const dev = F.aDevolver();
    if (dev.length && rs.atual) out.push(secao(h3Dupla("A devolver", F.brl(soma(dev))), el("div", { class: "grupo" }, ...dev.map(linhaDevolver))));
    const rec = F.aReceber();
    if (rec.length && rs.atual) out.push(secao(h3Dupla("A receber", F.brl(soma(rec))), el("div", { class: "grupo" }, ...rec.map(linhaReceber))));
    out.push(destino(rs));
    const ult = rs.lancs.slice(0, 5);
    out.push(secao("Últimos lançamentos",
      ult.length ? el("div", { class: "grupo" }, ...ult.map(linhaLanc)) : el("p", { class: "vazio", text: "Nenhum gasto lançado neste mês ainda." }),
      rs.lancs.length > 5 ? el("button", { class: "ligacao", type: "button", text: `Ver todos (${rs.lancs.length})`, onclick: () => irAba("gastos") }) : null));
    return out;
  }
  function linhaLanc(l) {
    const rec = l.tipo === "receita";
    return el("button", { class: "linha fn-linha", type: "button", onclick: () => abrirLanc(l) },
      el("span", { class: "fn-ico", text: rec ? "💰" : F.icone(l.categoria) }),
      el("div", { class: "rot" }, l.descricao, el("small", { text: `${fmtD(l.data)} · ${l.categoria}${l.cartao ? " · no cartão (fatura de " + F.nomeMes(l.mes, true).toLowerCase() + ")" : ""}` })),
      el("span", { class: "fn-v" + (rec ? " pos" : ""), text: (rec ? "+" : "") + F.brl(l.valor) }));
  }
  function linhaConta(x) {
    const pago = !!x.pago, hoje = J.agora().data;
    const vence = x.vence || (x.dia && mesSel ? venceEm(mesSel, x.dia) : "");
    let sub = pago ? (x.id === "poupanca" ? "Guardado" : "Pago") : x.id === "poupanca" ? "Falta guardar" : "A pagar";
    let cls = "";
    const ab = F.abatido(x.abates ? x : (rsPlanoFixa(x) || x));
    if (!pago && ab > 0) sub = `Já foram ${F.brl(ab)} de ${F.brl(x.total || x.valor)} · faltam ${F.brl(r2((x.total || x.valor) - ab))}`;
    else if (!pago && vence) { const d = dias(hoje, vence) - 1; sub = d < 0 ? `Venceu ${fmtD(vence)}` : d === 0 ? "Vence hoje" : d === 1 ? "Vence amanhã" : `Vence ${fmtD(vence)}`; if (d <= 1) cls = " urgente"; }
    else if (pago && vence) sub += ` · vence ${fmtD(vence)}`;
    if (!pago && ab > 0 && vence) sub += ` · vence ${fmtD(vence)}`;
    return el("div", { class: "linha fn-conta" + (pago ? " pago" : "") + cls },
      el("button", { class: "tf-check", type: "button", "aria-label": pago ? "Marcar como não paga" : "Marcar como paga", html: ICO.ok, onclick: () => { F.marcarPaga(mesSel, x.id, !pago); J.vibrar(12); } }),
      el("button", { class: "rot fn-rot-btn", type: "button", onclick: () => (x.id === "cartao" || x.id === "poupanca" ? abrirValorEspecial(x.id) : abrirItem("fixas", x.total != null ? Object.assign({}, x, { valor: x.total }) : x)) }, x.nome, el("small", { text: sub })),
      valorTxt(!pago && ab > 0 ? r2((x.total || x.valor) - ab) : x.valor)); // com baixa parcial, mostra o que falta
  }
  function rsPlanoFixa(x) { const p = mesSel && F.plano(mesSel, false); return p && x.id ? p.fixas.find((y) => y.id === x.id) : null; }
  /* "esse gasto é da conta fixa X ou um gasto a mais?" */
  function abrirDuvida(lancId, ids) {
    const l = F.obter(lancId); if (!l) return;
    const mes = l.mes || F.mesDe(l.data), p = F.plano(mes, false); if (!p) return;
    const contas = (ids || []).map((id) => p.fixas.find((x) => x.id === id)).filter(Boolean); if (!contas.length) return;
    const corpo = el("div", { class: "form" });
    const opc = (ico, txt, sub, fn) => el("button", { class: "linha fn-linha", type: "button", onclick: fn }, el("span", { class: "fn-ico", text: ico }), el("div", { class: "rot" }, txt, el("small", { text: sub })));
    const livre = () => F.resumo(mes).saldo;
    corpo.append(
      el("p", { class: "fx-exc-txt", text: `${l.descricao}, ${F.brl(l.valor)}` }),
      el("p", { class: "fn-dica", text: "Esse gasto é de uma conta fixa ou é um gasto a mais?" }),
      el("div", { class: "grupo" },
        ...contas.map((c) => opc("📌", `Da conta fixa ${c.nome}`, F.restante(c) > 0 && !(F.abatido(c) > 0) ? `Abate da conta de ${F.brl(c.valor)}` : F.restante(c) > 0 ? `Abate da conta: já foram ${F.brl(F.abatido(c))} de ${F.brl(c.valor)}, faltam ${F.brl(F.restante(c))}` : `Já está completa (${F.brl(c.valor)}); a conta aumenta`, () => {
          const a = F.moverParaConta(l.id, c.id, !!c.pago); J.ui.fecharFolha(); J.vibrar(12);
          if (a && a.usado > 0) J.ui.toast(`Abatido de ${c.nome}. Livre no mês: ${F.brl(livre())}`);
        })),
        opc("➕", "Gasto a mais", `Fica nos gastos do dia a dia. Livre no mês agora: ${F.brl(livre())}`, () => { F.ignorarSuspeita("conta:" + l.id); J.ui.fecharFolha(); })));
    J.ui.abrirFolha("De onde é esse gasto?", corpo);
  }
  F._abrirDuvida = abrirDuvida;
  function linhaDevolver(x) {
    return el("div", { class: "linha fn-conta" },
      el("button", { class: "tf-check", type: "button", "aria-label": "Marcar como devolvido", html: ICO.ok, onclick: () => { F.devolverOk(x.id); J.vibrar(12); J.ui.toast(`Devolvido a ${x.nome}`); } }),
      el("button", { class: "rot fn-rot-btn", type: "button", onclick: () => abrirDevolver(x) }, x.nome, el("small", { text: `Emprestado em ${fmtD(x.data)}` })),
      valorTxt(x.valor, "neg"));
  }
  function linhaReceber(x) {
    return el("div", { class: "linha fn-conta" },
      el("button", { class: "tf-check", type: "button", "aria-label": "Marcar como recebido", html: ICO.ok, onclick: () => { F.receberOk(x.id); J.vibrar(12); J.ui.toast(`Recebido de ${x.nome}`); } }),
      el("button", { class: "rot fn-rot-btn", type: "button", onclick: () => abrirReceber(x) }, x.nome, el("small", { text: x.obs || `Desde ${fmtD(x.data)}` })),
      valorTxt(x.valor, "pos"));
  }

  /* ---------- Gastos ---------- */
  function telaGastos(rs) {
    let ls = rs.lancs;
    const desp0 = ls.filter((l) => l.tipo === "despesa" && !l.cartao);
    const cats = Object.entries(rs.porCat).sort((a, b) => b[1] - a[1]);
    if (filtroCat && !rs.porCat[filtroCat]) filtroCat = "";
    if (filtroCat) ls = ls.filter((l) => l.categoria === filtroCat);
    const b = sa(busca); if (b) ls = ls.filter((l) => sa(l.descricao).includes(b));
    const out = [];
    if (!rs.futuro) out.push(lancamentoRapido());
    const desp = ls.filter((l) => l.tipo === "despesa" && !l.cartao);
    const media = rs.diasPassados ? r2(soma(desp0) / rs.diasPassados) : 0;
    out.push(el("div", { class: "card fx-gtot" },
      el("div", {}, el("small", { text: filtroCat || b ? "Total filtrado" : "Total gasto no mês" }), el("b", { text: F.brl(soma(desp)) })),
      el("div", {}, el("small", { text: "Lançamentos" }), el("b", { text: String(desp.length) })),
      el("div", {}, el("small", { text: "Média por dia" }), el("b", { text: media ? F.brl(media) : "—" }))));
    if (cats.length) {
      const max = cats[0][1];
      out.push(secao("Por categoria · toque para filtrar", el("div", { class: "grupo fn-cats" }, ...cats.map(([c, v]) => el("button", { class: "fn-cat" + (filtroCat === c ? " ativo" : ""), type: "button", "aria-pressed": String(filtroCat === c), onclick: () => { filtroCat = filtroCat === c ? "" : c; F.render(); } },
        el("span", { class: "fn-ico", text: F.icone(c) }),
        el("span", { class: "fn-cat-txt" }, el("span", { class: "fn-cat-top" }, el("span", { text: c }), el("span", { class: "fn-cat-v" }, el("small", { text: `${pct(v, rs.gasto)}%` }), valorTxt(v))), el("span", { class: "fn-barra fina" }, el("i", { style: `width:${((v / max) * 100).toFixed(1)}%` }))))))));
    }
    const caixa = el("input", { type: "search", placeholder: "Buscar gasto (ex.: uber)", value: busca, "aria-label": "Buscar gasto", enterkeyhint: "search" });
    caixa.addEventListener("change", () => { busca = caixa.value; F.render(); });
    out.push(el("form", { class: "fx-busca card", onsubmit: (e) => { e.preventDefault(); busca = caixa.value; F.render(); } }, el("span", { html: ICO.busca }), caixa,
      filtroCat || busca ? el("button", { class: "chip", type: "button", text: "Limpar", onclick: () => { filtroCat = ""; busca = ""; F.render(); } }) : null));
    if (!ls.length) { out.push(el("p", { class: "vazio", text: "Nenhum lançamento aqui, senhor." })); return out; }
    const porDia = {}; ls.forEach((l) => { (porDia[l.data] = porDia[l.data] || []).push(l); });
    Object.keys(porDia).sort().reverse().forEach((d) => {
      const tot = soma(porDia[d].filter((l) => l.tipo === "despesa"));
      out.push(secao(h3Dupla(J.rotuloDia(d), tot ? F.brl(tot) : ""), el("div", { class: "grupo" }, ...porDia[d].map(linhaLanc))));
    });
    return out;
  }

  /* ---------- Contas (a planilha do mês) ---------- */
  function telaContas(rs, p) {
    const out = [];
    if (!p) {
      out.push(el("p", { class: "vazio", text: mesSel > F.mesAtual() ? `${F.nomeMes(mesSel)} ainda não começou, senhor. No dia ${F.inicio()} ele abre sozinho, já preenchido com a renda e as contas de agora (com as mudanças que o senhor fizer até lá).` : `${F.nomeMes(mesSel)} não tem planejamento, senhor.` }),
        el("button", { class: "btn primario fn-larga", type: "button", text: mesSel > F.mesAtual() ? "Preencher agora para ajustar" : "Criar com os valores padrão", onclick: () => { F.alterarPlano(mesSel, () => {}); F.render(); } }));
      out.push(ajustes());
      return out;
    }
    const linhaC = (rot, v, sinal, cls) => el("div", { class: "fn-conta-linha " + (cls || "") }, el("span", { text: rot }), el("b", { text: (sinal || "") + F.brl(v) }));
    out.push(painelContas(rs));
    const sec = (titulo, total, linhas, botao) => secao(h3Dupla(titulo, F.brl(total)), el("div", { class: "grupo" }, ...linhas, botao));
    const add = (txt, fn) => el("button", { class: "linha fn-add", type: "button", onclick: fn }, el("span", { class: "fn-ico", html: ICO.mais }), el("div", { class: "rot", text: txt }));
    out.push(sec("Renda", rs.renda, p.rendas.map((r) => el("button", { class: "linha fn-linha", type: "button", onclick: () => abrirItem("rendas", r) }, el("span", { class: "fn-ico", text: "💰" }), el("div", { class: "rot", text: r.nome }), valorTxt(r.valor, "pos")))
      .concat(rs.rec.map(linhaLanc)), add("Adicionar renda", () => abrirItem("rendas", {}))));
    const pagas = p.fixas.filter((x) => x.pago).length;
    out.push(sec(`Contas fixas · ${pagas} de ${p.fixas.length} pagas`, rs.fixas, p.fixas.map((x) => linhaConta(x)), add("Adicionar conta fixa", () => abrirItem("fixas", {}))));
    out.push(sec("Cartão e poupança", r2(rs.cartao + rs.poupanca), [linhaConta({ id: "cartao", nome: "Fatura do cartão", valor: p.cartao.valor, pago: p.cartao.pago }), linhaConta({ id: "poupanca", nome: "Guardar na poupança", valor: p.poupanca.valor, pago: p.poupanca.pago })]));
    const rec = F.aReceber();
    out.push(sec("A receber", soma(rec), rec.map(linhaReceber), add("Alguém vai me pagar", () => abrirReceber())));
    const dev = F.aDevolver();
    out.push(sec("A devolver", soma(dev), dev.map(linhaDevolver), add("Peguei emprestado", () => abrirDevolver())));
    const ev = F.cfg().eventuais;
    out.push(secao("Atalhos de gastos de vez em quando", el("div", { class: "grupo" }, ...ev.map((e, i) => el("button", { class: "linha fn-linha", type: "button", onclick: () => abrirAtalho(e, i) }, el("span", { class: "fn-ico", text: F.icone(F.categorizar(e.nome)) }), el("div", { class: "rot", text: e.nome }), valorTxt(e.valor))),
      add("Novo atalho", () => abrirAtalho()))));
    out.push(ajustes());
    return out;
  }
  /* painel em tempo real: o que já foi pago, o que falta e quanto vai sobrar */
  function painelContas(rs) {
    const linhaC = (rot, v, sinal, cls, dica) => el("div", { class: "fn-conta-linha " + (cls || "") }, el("span", {}, rot, dica ? el("small", { text: dica }) : null), el("b", { text: (sinal || "") + F.brl(Math.abs(v)) }));
    const pagas = rs.nContas - rs.aPagar.length, pc = rs.totalContas > 0 ? (rs.jaPago / rs.totalContas) * 100 : 0;
    const tile = (rot, v, cls, sub) => el("div", { class: "fx-met" }, el("small", { text: rot }), el("b", { class: cls || "", text: F.brl(v) }), sub ? el("small", { class: "fx-met-sub", text: sub }) : null);
    const sobra = r2(rs.naConta - rs.faltaPagar);
    return el("div", { class: "card fx-painel" },
      el("div", { class: "fx-painel-top" }, el("div", {}, el("div", { class: "fx-calc-t", text: "Contas do mês" }), el("div", { class: "fx-painel-tot", text: F.brl(rs.totalContas) }), el("small", { text: "fixas + cartão + poupança" })),
        el("div", { class: "fx-painel-n" }, el("b", { text: `${pagas}/${rs.nContas}` }), el("small", { text: "pagas" }))),
      el("div", { class: "fx-prog grande" }, el("i", { style: `width:${pc.toFixed(1)}%` })),
      el("div", { class: "fx-mets" }, tile("Já paguei", rs.jaPago, "pos", `${Math.round(pc)}%`), tile("Falta pagar", rs.faltaPagar, rs.faltaPagar ? "alerta" : "pos", rs.aPagar.length ? `${rs.aPagar.length} conta${rs.aPagar.length > 1 ? "s" : ""}` : "tudo pago"), tile("Variáveis", rs.gasto, "", `${rs.desp.length} lançamento${rs.desp.length === 1 ? "" : "s"}`)),
      el("div", { class: "fx-calc-t", text: "Em tempo real" }),
      linhaC("Renda do mês", rs.renda, "", "pos"),
      linhaC("Contas já pagas", rs.jaPago, "− "),
      linhaC("Gastos variáveis", rs.gasto, "− "),
      el("div", { class: "fn-sep" }),
      linhaC("Deve ter na conta agora", rs.naConta, rs.naConta < 0 ? "− " : "", "sub" + (rs.naConta < 0 ? " neg" : "")),
      linhaC("Contas que faltam pagar", rs.faltaPagar, "− "),
      el("div", { class: "fn-sep" }),
      linhaC(sobra < 0 ? "Vai faltar no mês" : "Vai sobrar livre no mês", sobra, sobra < 0 ? "− " : "", "total" + (sobra < 0 ? " neg" : ""), rs.atual && rs.diasRest > 1 && sobra > 0 ? `cerca de ${F.brl(sobra / rs.diasRest)} por dia até ${fmtD(rs.per.ate)}` : ""),
      (() => { const fp = F.frasePrevisao(rs); return fp ? el("p", { class: "fx-nota " + fp.tom, text: `${fp.tom === "pos" ? "🔮" : fp.tom === "neg" ? "❗" : "⚠️"} ${fp.texto}` }) : null; })());
  }
  function seletorArquivo() {
    let arq = document.getElementById("fn-arquivo");
    if (!arq) arq = el("input", { id: "fn-arquivo", type: "file", accept: ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", hidden: true, onchange: (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) importarArquivo(f); } });
    return arq;
  }
  function escolherArquivo() { const a = document.getElementById("fn-arquivo"); if (a) a.click(); }
  function ajustes() {
    const sel = el("select", { "aria-label": "Dia em que começa o mês" }); for (let d = 1; d <= 31; d++) sel.append(el("option", { value: d, text: d === 1 ? "Dia 1" : `Dia ${d}` }));
    sel.value = String(F.inicio()); sel.onchange = () => { const c = F.cfg(); c.inicio = Number(sel.value); F.salvarCfg(c); mesSel = F.mesAtual(); J.ui.toast("Pronto"); };
    const linha = (rot, sub, dir) => el("div", { class: "linha" }, el("div", { class: "rot" }, rot, sub ? el("small", { text: sub }) : null), dir);
    return secao("Ajustes das finanças", el("div", { class: "grupo" },
      linha("Dia do salário", "O mês financeiro começa nesse dia", sel),
      linha("Alertas de gastos", "Aviso quando o dinheiro livre chegar a 50%, 75%, 90%, acabar ou passar do limite", (() => { const b = el("button", { class: "btn", type: "button", text: F.alertasLigados() ? "Ligados" : "Desligados", onclick: () => { const c = F.cfg(); c.alertas = !F.alertasLigados(); F.salvarCfg(c); J.ui.toast(c.alertas ? "Alertas ligados" : "Alertas desligados"); } }); return b; })()),
      linha("Usar como padrão", "Os próximos meses começam com a renda e as contas deste mês", el("button", { class: "btn", type: "button", text: "Usar", onclick: () => { F.usarComoPadrao(mesSel); J.ui.toast("Padrão salvo"); } })),
      linha("Importar planilha", "Arquivo .xlsx (Excel ou Numbers exportado)", el("button", { class: "btn", type: "button", text: "Escolher", onclick: escolherArquivo })), seletorArquivo()));
  }

  /* ---------- Cofrinhos ---------- */
  function telaCofrinhos() {
    const out = [], tot = F.totalGuardado(), pp = F.saldoPoupanca(), hist = F.poupancaMeses();
    out.push(el("div", { class: "card fx-guard" }, el("div", { class: "fn-rot", text: "Total guardado" }), el("div", { class: "fn-grande", text: F.brl(tot) }),
      el("small", { text: hist.length ? `Guardando desde ${F.nomeMes(hist[0].mes).toLowerCase()} · média de ${F.brl(soma(hist) / hist.length)} por mês` : "Cada mês em que a poupança é marcada como guardada soma aqui." })));
    const cofre = (ico, nome, saldo, alvo, sub, acoes) => el("div", { class: "card fx-cofre" },
      el("div", { class: "fx-cofre-top" }, el("span", { class: "fx-cofre-ico", text: ico }), el("div", { class: "rot" }, el("b", { text: nome }), el("small", { text: sub })), el("b", { class: "fx-cofre-v", text: F.brl(saldo) })),
      alvo > 0 ? el("div", { class: "fx-prog" }, el("i", { style: `width:${Math.min(100, Math.max(0, (saldo / alvo) * 100))}%` })) : null,
      alvo > 0 ? el("small", { class: "fx-cofre-meta", text: saldo >= alvo ? "Meta alcançada! 🎉" : `${pct(saldo, alvo)}% de ${F.brl(alvo)} · faltam ${F.brl(alvo - saldo)}` }) : null,
      el("div", { class: "fx-cofre-bts" }, ...acoes));
    out.push(cofre("🐷", "Poupança", pp, 0, hist.length ? `${hist.length} ${hist.length === 1 ? "mês" : "meses"} guardados${F.cfg().poupancaAjuste ? " · saldo ajustado" : ""}` : "A poupança mensal da planilha",
      [el("button", { class: "btn", type: "button", text: "Guardar", onclick: () => abrirGuardar("poupanca", false) }), el("button", { class: "btn", type: "button", text: "Tirar", onclick: () => abrirGuardar("poupanca", true) }), el("button", { class: "btn", type: "button", text: "Saldo real", onclick: abrirAjustePoupanca })]));
    F.metas().forEach((m) => {
      const pl = F.planoMeta(m);
      const bts = [el("button", { class: "btn", type: "button", text: "Guardar", onclick: () => abrirGuardar(m.id, false) }), el("button", { class: "btn", type: "button", text: "Tirar", onclick: () => abrirGuardar(m.id, true) }), el("button", { class: "btn", type: "button", text: pl ? "Plano" : "Editar", onclick: () => abrirMeta(m) })];
      const c = cofre("🎯", m.nome, F.saldoMeta(m.id), m.alvo, pl ? `${F.brlF(m.mensal)}/mês · ${m.meses} meses · até ${mesAno(pl.fim)}` : `Criado em ${fmtD(m.criadaEm || J.agora().data)}`, bts);
      if (pl) c.insertBefore(planoMetaVisual(m, pl), c.lastChild);
      if (m.taxa > 0) c.insertBefore(el("small", { class: "fx-cofre-meta pos", text: `Rendendo ~${String(m.taxa).replace(".", ",")}% ao mês desde ${mesAno(m.taxaDesde)} · +${F.brl(F.rendimentoMeta(m.id))} até agora${pl ? ` · previsão no fim: ${F.brl(pl.sim.projecao)}` : ""}` }), c.lastChild);
      out.push(c);
    });
    const av = F.guardadoAvulso();
    if (av) out.push(el("p", { class: "fn-dica", text: `Mais ${F.brl(av)} em gastos marcados como "Guardado" sem cofrinho (ex.: vindos da planilha).` }));
    out.push(el("button", { class: "btn primario fn-larga", type: "button", text: "Nova meta · simular", onclick: () => abrirMeta() }),
      el("p", { class: "fn-dica", text: "Por voz: \"cria a meta casa de 200 por mês por 12 meses\", \"quanto vai dar se eu guardar 300 por mês por 1 ano?\", \"guardei 200 pra casa\". Guardar desconta do que sobra para gastar, como na planilha." }));
    return out;
  }

  /* ---------- Ano ---------- */
  function telaAno() {
    const atual = F.mesAtual();
    const ms = F.mesesComDados().filter((m) => m <= atual).reverse().slice(0, 12);
    if (!ms.length) return [el("p", { class: "vazio", text: "Ainda não há meses para comparar, senhor." })];
    const rs = ms.map((m) => F.resumo(m)), fechados = rs.filter((r) => !r.atual && r.desp.length >= 3);
    const out = [];
    const tot = (f) => soma(rs, f);
    const maxG = Math.max(...rs.map((r) => Math.max(r.gasto, r.livre)), 1);
    out.push(el("div", { class: "card fx-ano" },
      el("div", { class: "fx-mets col" },
        el("div", { class: "fx-met" }, el("small", { text: "Renda" }), el("b", { text: F.brl(tot((r) => r.renda)) })),
        el("div", { class: "fx-met" }, el("small", { text: "Gastos do dia a dia" }), el("b", { text: F.brl(tot((r) => r.gasto)) })),
        el("div", { class: "fx-met" }, el("small", { text: "Guardado" }), el("b", { class: "pos", text: F.brl(tot((r) => (r.plano && r.plano.poupanca.pago ? r.plano.poupanca.valor : 0))) }))),
      el("small", { class: "fx-ano-sub", text: `Últimos ${ms.length} ${ms.length === 1 ? "mês" : "meses"}` })));
    if (fechados.length >= 2) {
      const media = r2(soma(fechados, (r) => r.gasto) / fechados.length);
      const melhor = fechados.slice().sort((a, b) => b.saldo - a.saldo)[0];
      const cats = {}; rs.forEach((r) => Object.entries(r.porCat).forEach(([c, v]) => { if (c !== "Guardado") cats[c] = (cats[c] || 0) + v; }));
      const [cTop, vTop] = Object.entries(cats).sort((a, b) => b[1] - a[1])[0] || [];
      out.push(secao("O Jarbas observou", el("div", { class: "fx-ins" },
        el("div", { class: "fx-in t-info" }, el("span", { class: "fx-in-ico", text: "📊" }), el("p", { text: `O senhor gasta em média ${F.brl(media)} por mês no dia a dia.` })),
        el("div", { class: "fx-in t-bom" }, el("span", { class: "fx-in-ico", text: "🏆" }), el("p", { text: `Melhor mês: ${F.nomeMes(melhor.mes)}, com ${F.brl(melhor.saldo)} sobrando.` })),
        cTop ? el("div", { class: "fx-in t-info" }, el("span", { class: "fx-in-ico", text: F.icone(cTop) }), el("p", { text: `${cTop} é o que mais pesa: ${F.brl(vTop)} no período (${pct(vTop, tot((r) => r.gasto))}% dos gastos).` })) : null)));
    }
    out.push(secao("Mês a mês · gasto do dia a dia × livre", el("div", { class: "grupo" }, ...rs.map((r) => el("button", { class: "linha fx-mes-l", type: "button", onclick: () => { mesSel = r.mes; irAba("resumo"); } },
      el("div", { class: "fx-mes-txt" },
        el("div", { class: "fx-mes-top" }, el("span", { text: F.nomeMes(r.mes, true) + (r.atual ? " (atual)" : "") }), el("span", { class: "fn-v " + (r.saldo < 0 ? "neg" : "pos"), text: (r.saldo < 0 ? "−" : "+") + F.brl(Math.abs(r.saldo)) })),
        el("div", { class: "fx-bala", role: "img", "aria-label": `Gastou ${F.brl(r.gasto)} de ${F.brl(r.livre)}` }, el("span", { class: "fx-bala-livre", style: `width:${(Math.max(0, r.livre) / maxG) * 100}%` }), el("span", { class: "fx-bala-gasto" + (r.saldo < 0 ? " neg" : ""), style: `width:${(r.gasto / maxG) * 100}%` })),
        el("small", { text: `Gastou ${F.brl(r.gasto)} de ${F.brl(r.livre)}` })))))));
    return out;
  }

  /* ================= formulários ================= */
  const campo = (rot, inp) => el("label", { class: "campo" }, el("span", { text: rot }), inp);
  const botaoApagar = (fn, txt = "Apagar") => el("button", { class: "btn perigo", type: "button", text: txt, onclick: (e) => { const b = e.currentTarget; if (b.dataset.ok !== "1") { b.dataset.ok = "1"; b.textContent = "Toque de novo para confirmar"; return; } fn(); } });
  const inValor = (v) => el("input", { type: "text", inputmode: "decimal", value: v ? String(v).replace(".", ",") : "", placeholder: "0,00" });
  function abrirLanc(l) {
    l = l || {}; const editando = !!l.id;
    const f = el("form", { class: "form", autocomplete: "off" });
    const tipo = el("select", {}, el("option", { value: "despesa", text: "Gasto" }), el("option", { value: "receita", text: "Entrada de dinheiro" })); tipo.value = l.tipo || "despesa";
    const valor = inValor(l.valor);
    const desc = el("input", { type: "text", value: l.descricao || "", placeholder: "Ex.: Lanche", maxlength: 80 });
    const cat = el("select", {}); F.CATEGORIAS.forEach((c) => cat.append(el("option", { value: c, text: `${F.icone(c)} ${c}` })));
    let catMexida = !!(editando && l.categoria);
    cat.value = l.categoria && F.CATEGORIAS.includes(l.categoria) ? l.categoria : F.categorizar(l.descricao || "");
    cat.onchange = () => { catMexida = true; }; desc.oninput = () => { if (!catMexida) cat.value = F.categorizar(desc.value); };
    const hoje = J.agora().data, per = F.periodo(mesSel || F.mesAtual());
    const data = el("input", { type: "date", value: l.data || (hoje >= per.de && hoje <= per.ate ? hoje : per.de) });
    const blocoCat = campo("Categoria", cat);
    const sync = () => { blocoCat.hidden = tipo.value === "receita"; }; tipo.onchange = sync; sync();
    const aviso = el("p", { class: "alerta", hidden: true });
    f.append(el("div", { class: "duas" }, campo("Valor (R$)", valor), campo("Tipo", tipo)), campo("Descrição", desc), el("div", { class: "duas" }, blocoCat, campo("Dia", data)), aviso);
    const botoes = el("div", { class: "botoes" });
    if (editando) botoes.append(botaoApagar(() => { F.remover(l.id); J.ui.fecharFolha(); J.ui.toast("Apagado"); }));
    botoes.append(el("button", { class: "btn primario", type: "submit", text: editando ? "Salvar" : "Lançar" }));
    /* gasto que é de uma conta fixa (ex.: gasolina da conta Gasolina Carro): sai dos gastos e abate da conta */
    const pl = editando && l.tipo === "despesa" ? F.plano(l.mes || F.mesDe(l.data), false) : null;
    if (pl && pl.fixas.some((x) => x.valor > 0)) {
      const sug = F.contaDoGasto(l.mes || F.mesDe(l.data), l.descricao);
      const qual = el("select", {}, ...pl.fixas.filter((x) => x.valor > 0).map((x) => el("option", { value: x.id, text: `${x.nome} · ${x.pago ? "completa" : `faltam ${F.brl(F.restante(x))}`}` })));
      const pre = sug.conta || sug.duvida[0]; if (pre) qual.value = pre.id;
      f.append(el("div", { class: "fx-abater" }, campo("É de uma conta fixa? Abater da conta", qual),
        el("button", { class: "btn", type: "button", text: "Abater desta conta fixa", onclick: () => {
          const c = pl.fixas.find((x) => x.id === qual.value); if (!c) return;
          const a = F.moverParaConta(l.id, c.id, !!c.pago); J.ui.fecharFolha(); J.vibrar(12);
          J.ui.toast(a && a.usado > 0 ? `Abatido de ${c.nome}: ${F.fraseAbate(a)}` : `${c.nome} já está completa`);
        } })));
    }
    f.append(botoes);
    f.onsubmit = (e) => {
      e.preventDefault(); const v = F.num(valor.value);
      if (!(v > 0)) { aviso.hidden = false; aviso.textContent = "Digite o valor."; return; }
      const novo = { tipo: tipo.value, valor: v, descricao: desc.value, categoria: tipo.value === "receita" ? "" : cat.value, data: data.value };
      if (!editando && mesSel && mesSel !== F.mesDe(data.value) && data.value >= per.de && data.value <= per.ate) novo.mes = mesSel;
      const feito = editando ? F.alterar(l.id, novo) : F.lancar(novo);
      const cdT = !editando && novo.tipo === "despesa" ? F.contaDoGasto(feito.mes, feito.descricao) : null, candT = cdT ? (cdT.conta ? [cdT.conta] : cdT.duvida) : [];
      if (candT.length) setTimeout(() => abrirDuvida(feito.id, candT.map((x) => x.id)), 350);
      else if (!editando && novo.tipo === "despesa") setTimeout(() => alertaDaTela(feito), 300);
      J.ui.fecharFolha(); J.ui.toast(editando ? "Alterado" : "Lançado");
    };
    J.ui.abrirFolha(editando ? "Lançamento" : "Novo lançamento", f);
    if (!editando && !l.valor) setTimeout(() => valor.focus(), 250);
  }
  function abrirItem(qual, x) {
    x = x || {}; const editando = !!x.id; const ehRenda = qual === "rendas";
    const f = el("form", { class: "form", autocomplete: "off" });
    const nome = el("input", { type: "text", value: x.nome || "", placeholder: ehRenda ? "Ex.: Salário" : "Ex.: Convênio", required: true, maxlength: 60 });
    const valor = inValor(x.valor);
    const dia = el("input", { type: "number", inputmode: "numeric", min: 1, max: 31, value: x.dia || "", placeholder: "Opcional" });
    const sempre = el("input", { type: "checkbox" }); sempre.checked = true;
    const aviso = el("p", { class: "alerta", hidden: true });
    const xp = !ehRenda && editando && mesSel ? (F.plano(mesSel, false) || { fixas: [] }).fixas.find((y) => y.id === x.id) : null;
    const usadoIn = xp ? inValor(F.abatido(xp) || (xp.pago ? xp.valor : "")) : null;
    if (xp) valor.value = String(F.totalSeparado(mesSel, xp)).replace(".", ",");
    f.append(ehRenda ? campo("Nome", nome) : campo("Conta", nome), ehRenda ? campo("Valor (R$)", valor) : el("div", { class: "duas" }, campo("Valor (R$)", valor), campo("Vence dia", dia)),
      ehRenda ? null : el("p", { class: "fraco fn-dica", text: "Com o dia de vencimento, o Jarbas avisa quando estiver perto (e no celular, se os avisos estiverem ligados)." }),
      xp ? campo("Já usado/pago neste mês (R$)", usadoIn) : null,
      xp ? el("p", { class: "fraco fn-dica", text: "Ex.: separou 82 para o ônibus e já gastou 16: coloque 16 e a conta mostra 66 restantes. Ela só fica paga quando o usado chegar no valor." }) : null,
      el("label", { class: "linha-check" }, sempre, el("span", { text: "Valer também para os próximos meses" })), aviso);
    const botoes = el("div", { class: "botoes" });
    const nomeAnt = x.nome;
    if (editando) botoes.append(botaoApagar(() => {
      F.definirItem(mesSel, { qual, id: x.id, nomeAnt, remover: true }, sempre.checked);
      J.ui.fecharFolha(); J.ui.toast("Removida");
    }));
    botoes.append(el("button", { class: "btn primario", type: "submit", text: editando ? "Salvar" : "Adicionar" }));
    f.append(botoes);
    f.onsubmit = (e) => {
      e.preventDefault(); const n = nome.value.trim(), v = F.num(valor.value), d = Math.min(31, Math.max(0, parseInt(dia.value, 10) || 0));
      if (!n) { aviso.hidden = false; aviso.textContent = "Dê um nome."; return; }
      if (!(v >= 0)) { aviso.hidden = false; aviso.textContent = "Digite o valor."; return; }
      const extra = ehRenda ? {} : { dia: d };
      F.definirItem(mesSel, Object.assign({ qual, id: x.id, nomeAnt: nomeAnt || n, nome: n, valor: v }, extra), sempre.checked);
      if (xp) F.definirUsado(mesSel, x.id, F.num(usadoIn.value) || 0, v);
      F.agendarContas();
      J.ui.fecharFolha(); J.ui.toast(editando ? "Salvo" : "Adicionada");
    };
    J.ui.abrirFolha(editando ? (ehRenda ? "Renda" : "Conta fixa") : ehRenda ? "Nova renda" : "Nova conta fixa", f);
  }
  function abrirValorEspecial(id) {
    const p = F.plano(mesSel, false) || F.alterarPlano(mesSel, () => {}), alvo = id === "cartao" ? p.cartao : p.poupanca;
    const f = el("form", { class: "form", autocomplete: "off" });
    const valor = inValor(alvo.valor || "");
    const sempre = el("input", { type: "checkbox" }); sempre.checked = true;
    f.append(campo(id === "cartao" ? "Valor da fatura (R$)" : "Quanto guardar neste mês (R$)", valor), el("label", { class: "linha-check" }, sempre, el("span", { text: "Valer também para os próximos meses" })),
      el("p", { class: "fraco fn-dica", text: id === "cartao" ? "O próximo mês já abre com este valor; se a fatura mudar, é só atualizar aqui ou me dizer." : "Esse valor sai do que sobra para gastar, como na planilha, e soma no cofrinho Poupança quando marcado como guardado." }),
      el("div", { class: "botoes" }, el("button", { class: "btn primario", type: "submit", text: "Salvar" })));
    f.onsubmit = (e) => {
      e.preventDefault(); const v = F.num(valor.value) || 0;
      F.definirItem(mesSel, { qual: id, valor: v }, sempre.checked);
      J.ui.fecharFolha(); J.ui.toast("Salvo");
    };
    J.ui.abrirFolha(id === "cartao" ? "Fatura do cartão" : "Poupança do mês", f);
  }
  /* gasto acima do que o senhor tem: de onde veio a diferença? */
  function abrirExcesso(ex) {
    const l = F.obter(ex.lancId); if (!l) return;
    const corpo = el("div", { class: "form" });
    const fim = (txt) => { J.ui.fecharFolha(); J.ui.toast(txt); };
    const nome = el("input", { type: "text", placeholder: "Com quem? Ex.: João", maxlength: 40 });
    const valor = inValor(ex.excesso);
    const emp = el("div", { class: "form fx-exc-emp", hidden: true }, el("div", { class: "duas" }, campo("Com quem", nome), campo("Quanto (R$)", valor)),
      el("button", { class: "btn primario", type: "button", text: "Anotar dívida", onclick: () => { const v = F.num(valor.value); if (!(v > 0)) return; const x = F.addDevolver(nome.value || "Alguém", v); fim(`Anotado: deve ${F.brl(x.valor)} a ${x.nome}`); } }));
    const opc = (ico, txt, sub, fn) => el("button", { class: "linha fn-linha", type: "button", onclick: fn }, el("span", { class: "fn-ico", text: ico }), el("div", { class: "rot" }, txt, el("small", { text: sub })));
    const cofres = [{ id: "poupanca", nome: "Poupança", saldo: F.saldoPoupanca() }].concat(F.metas().map((m) => ({ id: m.id, nome: m.nome, saldo: F.saldoMeta(m.id) }))).filter((c) => c.saldo >= ex.excesso);
    corpo.append(
      el("p", { class: "fx-exc-txt", text: ex.texto }),
      el("p", { class: "fn-dica", text: `De onde saíram os ${F.brl(ex.excesso)} a mais?` }),
      el("div", { class: "grupo" },
        opc("🤝", "Peguei emprestado", "Anoto como dívida e lembro no dia do salário", () => { emp.hidden = false; setTimeout(() => nome.focus(), 100); }),
        opc("💳", "Foi no cartão de crédito", `${l.descricao} sai deste mês e entra na próxima fatura`, () => { const o = F.passarParaCartao(l.id); fim(`No cartão: entra na fatura de ${F.nomeMes(o.prox).toLowerCase()}`); }),
        ...cofres.map((c) => opc("🐷", `Tirei do cofrinho ${c.nome}`, `Tem ${F.brl(c.saldo)}; volta ${F.brl(ex.excesso)} para o mês`, () => { F.guardar(c.id, ex.excesso, true); fim(`Retirado de ${c.nome}`); })),
        opc("✋", "Deixar assim", "O mês fica no vermelho; eu sigo avisando", () => J.ui.fecharFolha())),
      emp);
    J.ui.abrirFolha("Gasto acima do que o senhor tem", corpo);
  }
  function abrirDevolver(x) {
    x = x || {}; const editando = !!x.id;
    const f = el("form", { class: "form", autocomplete: "off" });
    const nome = el("input", { type: "text", value: x.nome || "", placeholder: "Quem emprestou? Ex.: João", maxlength: 40 });
    const valor = inValor(x.valor);
    f.append(el("div", { class: "duas" }, campo("Quem", nome), campo("Valor (R$)", valor)));
    const botoes = el("div", { class: "botoes" });
    if (editando) botoes.append(botaoApagar(() => { F.removerDevolver(x.id); J.ui.fecharFolha(); }), el("button", { class: "btn", type: "button", text: "Devolvi", onclick: () => { F.devolverOk(x.id); J.ui.fecharFolha(); J.ui.toast("Dívida quitada"); } }));
    botoes.append(el("button", { class: "btn primario", type: "submit", text: editando ? "Salvar" : "Anotar" }));
    f.append(botoes);
    f.onsubmit = (e) => {
      e.preventDefault(); const v = F.num(valor.value); if (!(v > 0) || !nome.value.trim()) { J.ui.toast("Diga quem e quanto, senhor"); return; }
      if (editando) { J.store.set("fin.devolver", F.devolver().map((y) => (y.id === x.id ? Object.assign({}, y, { nome: titulo(nome.value), valor: v }) : y))); F.mudou(); }
      else F.addDevolver(nome.value, v);
      J.ui.fecharFolha();
    };
    J.ui.abrirFolha(editando ? "A devolver" : "Peguei emprestado", f);
  }
  function abrirReceber(x) {
    x = x || {}; const editando = !!x.id;
    const f = el("form", { class: "form", autocomplete: "off" });
    const nome = el("input", { type: "text", value: x.nome || "", placeholder: "Quem? Ex.: Amor", maxlength: 40 });
    const valor = inValor(x.valor);
    const obs = el("input", { type: "text", value: x.obs || "", placeholder: "Do quê? Ex.: iCloud", maxlength: 60 });
    f.append(el("div", { class: "duas" }, campo("Quem", nome), campo("Valor (R$)", valor)), campo("Motivo", obs));
    const botoes = el("div", { class: "botoes" });
    if (editando) botoes.append(botaoApagar(() => { F.removerReceber(x.id); J.ui.fecharFolha(); }), el("button", { class: "btn", type: "button", text: "Recebi", onclick: () => { F.receberOk(x.id); J.ui.fecharFolha(); J.ui.toast("Entrou no mês"); } }));
    botoes.append(el("button", { class: "btn primario", type: "submit", text: editando ? "Salvar" : "Anotar" }));
    f.append(botoes);
    f.onsubmit = (e) => {
      e.preventDefault(); const v = F.num(valor.value); if (!(v > 0) || !nome.value.trim()) { J.ui.toast("Diga quem e quanto, senhor"); return; }
      if (editando) { const ls = F.receber().map((y) => (y.id === x.id ? Object.assign({}, y, { nome: cap(nome.value.trim()), valor: v, obs: obs.value.trim() }) : y)); J.store.set("fin.receber", ls); F.mudou(); }
      else F.addReceber(nome.value, v, obs.value);
      J.ui.fecharFolha();
    };
    J.ui.abrirFolha(editando ? "A receber" : "Alguém vai me pagar", f);
  }
  function abrirAtalho(e, i) {
    const editando = e != null;
    e = e || {};
    const f = el("form", { class: "form", autocomplete: "off" });
    const nome = el("input", { type: "text", value: e.nome || "", placeholder: "Ex.: Óleo da moto", maxlength: 40 });
    const valor = inValor(e.valor);
    f.append(el("div", { class: "duas" }, campo("Nome", nome), campo("Valor (R$)", valor)));
    const salvar = (fn) => { const c = F.cfg(); c.eventuais = (c.eventuais || []).slice(); fn(c.eventuais); F.salvarCfg(c); J.ui.fecharFolha(); };
    const botoes = el("div", { class: "botoes" });
    if (editando) botoes.append(botaoApagar(() => salvar((l) => l.splice(i, 1))));
    botoes.append(el("button", { class: "btn primario", type: "submit", text: "Salvar" }));
    f.append(botoes);
    f.onsubmit = (ev) => { ev.preventDefault(); const n = nome.value.trim(); if (!n) return; const o = { nome: cap(n), valor: F.num(valor.value) || 0 }; salvar((l) => { if (editando) l[i] = o; else l.push(o); }); };
    J.ui.abrirFolha(editando ? "Atalho" : "Novo atalho", f);
  }
  /* previsto x guardado, mês a mês */
  function planoMetaVisual(m, pl) {
    const movs = J.store.lista(COL).filter((l) => l.metaId === m.id);
    const ate = (mes) => r2(movs.filter((l) => (l.mes || F.mesDe(l.data)) <= mes).reduce((s2, l) => s2 + (l.tipo === "receita" ? -l.valor : l.valor), 0));
    const n = m.meses, passo = Math.ceil(n / 24), atual = F.mesAtual(), topo = Math.max(pl.sim.total, m.alvo || 0, pl.saldo, 1);
    const barras = [];
    for (let k = 1; k <= n; k += passo) {
      const mes = F.addMes(m.inicio, k - 1), prev = r2(m.mensal * k), real = mes <= atual ? ate(mes) : null;
      barras.push(el("div", { class: "fx-tl-b" + (mes === atual ? " agora" : ""), title: `${mesAno(mes)}: previsto ${F.brl(prev)}${real != null ? ` · guardado ${F.brl(real)}` : ""}` },
        el("i", { class: "prev", style: `height:${(prev / topo) * 100}%` }), real != null ? el("i", { class: "real" + (real + 0.005 >= prev ? " ok" : ""), style: `height:${(Math.max(0, real) / topo) * 100}%` }) : null));
    }
    const st = pl.dif >= -0.005 ? { cls: "t-ok", txt: pl.dif >= m.mensal * 0.5 ? `Adiantado ${F.brl(pl.dif)}` : "Em dia" } : { cls: "t-alerta", txt: `Atrasado ${F.brl(-pl.dif)}` };
    if (pl.saldo >= (m.alvo || pl.sim.total) - 0.005) { st.cls = "t-ok"; st.txt = "Meta alcançada 🎉"; }
    const falta = r2(Math.max(0, pl.previsto - pl.saldo));
    return el("div", { class: "fx-tl" },
      el("div", { class: "fx-tl-top" }, el("span", { class: "fx-pilula " + st.cls, text: st.txt }), el("small", { text: falta > 0 ? `Separar ${F.brl(falta)} para ficar em dia` : pl.faltaMeses > 0 ? `Faltam ${pl.faltaMeses} ${pl.faltaMeses === 1 ? "mês" : "meses"}` : "Prazo concluído" })),
      el("div", { class: "fx-tl-barras", role: "img", "aria-label": `Previsto ${F.brl(pl.previsto)} até agora; guardado ${F.brl(pl.saldo)}` }, ...barras),
      el("div", { class: "fx-tl-leg" }, el("span", {}, el("i", { class: "prev" }), "Previsto"), el("span", {}, el("i", { class: "real" }), "Guardado"), el("span", { text: `${mesAno(m.inicio)} → ${mesAno(pl.fim)}` })));
  }
  /* criar / ajustar meta com simulação ao vivo */
  function abrirMeta(m) {
    m = m || {}; const editando = !!m.id;
    let modo = "mensal";
    const f = el("form", { class: "form fx-sim", autocomplete: "off" });
    const nome = el("input", { type: "text", value: m.nome || "", placeholder: "Ex.: Casa, Viagem, Carro", maxlength: 40 });
    const mensal = inValor(m.mensal || (editando ? "" : 200));
    const meses = el("input", { type: "number", inputmode: "numeric", min: 1, max: 360, value: m.meses || 12 });
    const alvo = inValor(m.alvo || ""); alvo.placeholder = "Ex.: 5.000";
    const slider = el("input", { type: "range", min: 10, max: 2000, step: 10, value: m.mensal || 200, "aria-label": "Valor por mês" });
    const chipsM = el("div", { class: "fn-chips" }, ...[6, 12, 18, 24, 36, 48].map((n) => el("button", { class: "chip", type: "button", text: n % 12 ? `${n} meses` : `${n / 12} ano${n > 12 ? "s" : ""}`, onclick: () => { meses.value = n; calc(); } })));
    const abaM = el("button", { class: "chip ativo", type: "button", text: "Quanto por mês" }), abaA = el("button", { class: "chip", type: "button", text: "Quanto quero juntar" });
    const blocoM = el("div", { class: "form" }, campo("Guardar por mês (R$)", mensal), slider);
    const blocoA = el("div", { class: "form", hidden: true }, campo("Quero juntar (R$)", alvo));
    /* rendimento (opcional) */
    const selTaxa = el("select", { "aria-label": "Rendimento" }); F.TAXAS.forEach(([id, rot]) => selTaxa.append(el("option", { value: id, text: rot })));
    const taxaOutra = el("input", { type: "text", inputmode: "decimal", placeholder: "% ao mês, ex.: 0,8", value: "" });
    const preset = F.TAXAS.find((t) => t[2] != null && t[2] === (m.taxa || 0));
    selTaxa.value = preset ? preset[0] : "outra"; if (!preset) taxaOutra.value = String(m.taxa).replace(".", ",");
    const selDesde = el("select", { "aria-label": "Rendimento a partir de" });
    const hojeM = F.mesAtual(), iniM = m.inicio || hojeM;
    const opcDesde = [[hojeM, `Deste mês em diante (${mesAno(hojeM)})`]];
    if (iniM < hojeM) opcDesde.push([iniM, `Desde o começo da meta (${mesAno(iniM)})`]);
    if (m.taxaDesde && !opcDesde.some((o) => o[0] === m.taxaDesde)) opcDesde.push([m.taxaDesde, `Desde ${mesAno(m.taxaDesde)} (como estava)`]);
    opcDesde.forEach(([v, t]) => selDesde.append(el("option", { value: v, text: t }))); selDesde.value = m.taxaDesde || hojeM;
    const blocoOutra = campo("Taxa (% ao mês)", taxaOutra), blocoDesde = campo("Contar o rendimento", selDesde);
    const taxaAtual = () => (selTaxa.value === "outra" ? Math.max(0, Math.min(10, F.num(taxaOutra.value) || 0)) : (F.TAXAS.find((t) => t[0] === selTaxa.value) || [0, 0, 0])[2]);
    const syncTaxa = () => { blocoOutra.hidden = selTaxa.value !== "outra"; blocoDesde.hidden = !(taxaAtual() > 0) || opcDesde.length < 2; calc(); };
    selTaxa.onchange = syncTaxa; taxaOutra.oninput = calc; selDesde.onchange = calc;
    const res = el("div", { class: "card fx-sim-res" });
    const comp = el("div", { class: "grupo" });
    const ler = () => {
      const n = Math.max(1, Math.min(360, parseInt(meses.value, 10) || 0));
      let P = F.num(mensal.value) || 0; const A = F.num(alvo.value) || 0;
      if (modo === "alvo" && A > 0) P = F.mensalPara(A, n, 0); // sem contar rendimento: o que entra de juros vira folga
      return { n, P, A };
    };
    function calc() {
      const { n, P, A } = ler(), ini = m.inicio || F.mesAtual(), fim = F.addMes(ini, n - 1);
      const tx = taxaAtual(), jd = tx > 0 ? Math.max(1, difMeses(ini, selDesde.value || ini) + 1) : 1;
      const sm = (o) => F.simular(Object.assign({ taxa: tx, jurosDesde: jd }, o));
      const sim = sm({ mensal: P, meses: n });
      res.replaceChildren(...[
        el("div", { class: "fn-rot", text: `Em ${mesAno(fim)} o senhor terá` }),
        el("div", { class: "fn-grande", text: F.brl(modo === "alvo" && A ? Math.max(A, sim.total) : sim.total) }),
        el("small", { text: P > 0 ? `${F.brl(P)} por mês × ${n} meses · cerca de ${F.brl(P / 30)} por dia` : "Coloque um valor por mês" }),
        tx > 0 && P > 0 ? el("div", { class: "fx-sim-rend" }, el("span", { text: `O senhor guarda ${F.brl(sim.depositado)}` }), el("span", { class: "pos", text: `+ ${F.brl(sim.juros)} de rendimento (estimativa)` })) : null,
        modo === "alvo" && A > 0 ? el("div", { class: "fx-sim-dest", text: `Para juntar ${F.brl(A)} em ${n} meses: guardar ${F.brl(P)} por mês.` }) : null].filter(Boolean));
      const linha = (rot, s2, fimM, destaque) => el("div", { class: "linha" + (destaque ? " fx-sim-atual" : "") }, el("div", { class: "rot" }, rot, el("small", { text: `até ${mesAno(fimM)}` })), el("b", { class: "fn-v", text: F.brl(s2.total) }));
      const cen = [];
      if (P > 0) {
        cen.push(linha(`${F.brlF(P)}/mês por ${n} meses`, sim, fim, true));
        cen.push(linha(`${F.brlF(P + 100)}/mês por ${n} meses`, sm({ mensal: P + 100, meses: n }), fim));
        if (P > 100) cen.push(linha(`${F.brlF(P - 100)}/mês por ${n} meses`, sm({ mensal: P - 100, meses: n }), fim));
        cen.push(linha(`${F.brlF(P)}/mês por ${n + 6} meses`, sm({ mensal: P, meses: n + 6 }), F.addMes(ini, n + 5)));
        cen.push(linha(`${F.brlF(P)}/mês por ${n + 12} meses`, sm({ mensal: P, meses: n + 12 }), F.addMes(ini, n + 11)));
        if (!(tx > 0)) cen.push(linha(`Com rendimento de poupança (~0,65%)`, F.simular({ mensal: P, meses: n, taxa: 0.65 }), fim));
      }
      comp.replaceChildren(...cen);
    }
    const trocar = (x) => { modo = x; abaM.classList.toggle("ativo", x === "mensal"); abaA.classList.toggle("ativo", x === "alvo"); blocoM.hidden = x !== "mensal"; blocoA.hidden = x !== "alvo"; calc(); };
    abaM.onclick = () => trocar("mensal"); abaA.onclick = () => trocar("alvo");
    slider.oninput = () => { mensal.value = String(slider.value); calc(); };
    mensal.oninput = () => { const v = F.num(mensal.value); if (v > 0) slider.value = Math.min(2000, v); calc(); };
    meses.oninput = calc; alvo.oninput = calc;
    f.append(campo("Nome da meta", nome), el("div", { class: "fn-chips fx-sim-modo" }, abaM, abaA), blocoM, blocoA, campo("Por quantos meses", meses), chipsM,
      campo("Rendimento (opcional)", selTaxa), blocoOutra, blocoDesde, res,
      el("h3", { class: "fx-sim-h", text: "Compare" }), comp,
      el("p", { class: "fraco fn-dica", text: "Rendimento é estimativa: poupança ≈ 0,5% + TR ao mês, sem imposto; CDB de 100% do CDI acompanha a Selic e tem imposto de renda sobre o ganho. Ele só conta do mês escolhido em diante, nunca para trás. No dia do salário eu lembro de separar a parcela da meta." }));
    const botoes = el("div", { class: "botoes" });
    if (editando) botoes.append(botaoApagar(() => { F.removerMeta(m.id); J.ui.fecharFolha(); }, "Apagar meta"));
    botoes.append(el("button", { class: "btn primario", type: "submit", text: editando ? "Salvar" : "Criar meta" }));
    f.append(botoes);
    f.onsubmit = (e) => {
      e.preventDefault(); const n0 = nome.value.trim(); if (!n0) { J.ui.toast("Dê um nome à meta, senhor"); nome.focus(); return; }
      const { n, P, A } = ler();
      const tx = taxaAtual();
      const plano = P > 0 ? F.normPlanoMeta({ mensal: P, meses: n, inicio: m.inicio, taxa: tx, taxaDesde: tx > 0 ? (m.taxa === tx && m.taxaDesde ? (selDesde.value || m.taxaDesde) : selDesde.value) : "" }) : { mensal: 0, meses: 0, taxa: tx, taxaDesde: tx > 0 ? selDesde.value : "" };
      const alvoFinal = modo === "alvo" && A > 0 ? A : P > 0 ? F.simular({ mensal: P, meses: n, taxa: tx, jurosDesde: tx > 0 ? Math.max(1, difMeses(m.inicio || F.mesAtual(), selDesde.value) + 1) : 1 }).total : F.num(alvo.value) || m.alvo || 0;
      if (editando) F.alterarMeta(m.id, Object.assign({ nome: titulo(n0), alvo: alvoFinal }, plano)); else F.criarMeta(n0, alvoFinal, P > 0 ? plano : null);
      J.ui.fecharFolha(); J.ui.toast(editando ? "Meta salva" : "Meta criada");
    };
    blocoOutra.hidden = selTaxa.value !== "outra"; blocoDesde.hidden = !(taxaAtual() > 0) || opcDesde.length < 2;
    if (editando && m.alvo && !(m.mensal > 0)) { alvo.value = String(m.alvo).replace(".", ","); trocar("alvo"); } else calc();
    J.ui.abrirFolha(editando ? `Meta ${m.nome}` : "Nova meta", f);
  }
  function abrirGuardar(id, tirar) {
    const nomeM = id === "poupanca" ? "Poupança" : (F.metas().find((m) => m.id === id) || {}).nome;
    const f = el("form", { class: "form", autocomplete: "off" });
    const valor = inValor("");
    f.append(campo(tirar ? "Quanto tirar (R$)" : "Quanto guardar (R$)", valor),
      el("p", { class: "fraco fn-dica", text: tirar ? "O valor volta para o que dá para gastar neste mês." : "O valor sai do que dá para gastar neste mês, como na planilha." }),
      el("div", { class: "botoes" }, el("button", { class: "btn primario", type: "submit", text: tirar ? "Tirar" : "Guardar" })));
    f.onsubmit = (e) => {
      e.preventDefault(); const v = F.num(valor.value); if (!(v > 0)) return;
      const meta = F.metas().find((x) => x.id === id), antes = id === "poupanca" ? F.saldoPoupanca() : F.saldoMeta(id);
      F.guardar(id, v, tirar); J.vibrar(12); J.ui.fecharFolha(); J.ui.toast(tirar ? "Retirado" : "Guardado");
      const mc = !tirar && meta ? F.marco(antes, F.saldoMeta(id), meta.alvo) : 0;
      if (mc && J.ui.alertaFin) J.ui.alertaFin({ ico: "🎉", tom: "info", titulo: mc === 100 ? "Meta alcançada!" : `${mc}% da meta ${meta.nome}`, texto: F.fraseMarco(mc, meta).trim().replace(/^🎉\s*/, "") }, true);
    };
    J.ui.abrirFolha(`${tirar ? "Tirar de" : "Guardar em"} ${nomeM}`, f);
    setTimeout(() => valor.focus(), 250);
  }
  function abrirAjustePoupanca() {
    const f = el("form", { class: "form", autocomplete: "off" });
    const valor = inValor(F.saldoPoupanca());
    f.append(campo("Quanto tem hoje na poupança (R$)", valor), el("p", { class: "fraco fn-dica", text: "Se o banco mostra outro valor (por rendimento ou retirada), coloque aqui o saldo real; o Jarbas ajusta a conta." }),
      el("div", { class: "botoes" }, el("button", { class: "btn primario", type: "submit", text: "Salvar" })));
    f.onsubmit = (e) => { e.preventDefault(); const v = F.num(valor.value); if (isNaN(v)) return; const c = F.cfg(); c.poupancaAjuste = r2((Number(c.poupancaAjuste) || 0) + v - F.saldoPoupanca()); F.salvarCfg(c); J.ui.fecharFolha(); J.ui.toast("Saldo ajustado"); };
    J.ui.abrirFolha("Saldo real da poupança", f);
  }
  async function importarArquivo(arq) {
    let lidos;
    try { lidos = anosDasAbas(await F.lerXlsx(await arq.arrayBuffer())); }
    catch (e) { console.warn(e); J.ui.toast(e && e.message && /planilha|abas/.test(e.message) ? e.message : "Não consegui ler esse arquivo, senhor."); return; }
    if (!lidos.length) { J.ui.toast("Não achei meses nessa planilha, senhor."); return; }
    lidos.sort((a, b) => a.mes.localeCompare(b.mes));
    const atual = F.mesAtual();
    const marcas = lidos.map((x) => { const c = el("input", { type: "checkbox" }); c.checked = x.mes >= atual || (lidos.every((y) => y.mes < atual) && x === lidos[lidos.length - 1]); return c; });
    const corpo = el("div", { class: "form" },
      el("p", { class: "fn-dica", text: `Encontrei ${lidos.length} ${lidos.length === 1 ? "mês" : "meses"} na planilha. Marque os que quer trazer:` }),
      el("div", { class: "grupo" }, ...lidos.map((x, i) => el("label", { class: "linha fx-imp" }, marcas[i], el("div", { class: "rot" }, F.nomeMes(x.mes),
        el("small", { text: `Renda ${F.brl(soma(x.rendas))} · ${x.fixas.length} contas · ${x.gastos.length} gastos (${F.brl(soma(x.gastos))})` }))))),
      el("p", { class: "fraco fn-dica", text: "O plano dos meses marcados e os gastos que vieram da planilha são substituídos. O que o senhor lançou aqui no Jarbas continua. O último mês vira o padrão para os próximos." }),
      el("div", { class: "botoes" }, el("button", { class: "btn primario", type: "button", text: "Importar", onclick: () => {
        const esc = lidos.filter((x, i) => marcas[i].checked); if (!esc.length) { J.ui.toast("Marque pelo menos um mês"); return; }
        F.aplicarImportacao(esc); mesSel = F.mesAtual(); J.ui.fecharFolha(); irAba("resumo"); J.ui.toast("Planilha importada"); F.agendarContas();
      } })));
    J.ui.abrirFolha("Importar planilha", corpo);
  }
  F.abrirLanc = abrirLanc;
  setTimeout(() => { F.agendarContas(); }, 4000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) F.agendarContas(); });
})(window.J);
