/* Jarbas · módulo Finanças
   Do jeito da planilha do senhor, só que organizado:
   renda do mês − contas fixas − fatura do cartão − poupança = livre para gastar;
   cada gasto do dia a dia desconta desse valor. Tudo fica só no iPhone. */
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

  /* ================= dinheiro ================= */
  const FMT = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  F.brl = (v) => FMT.format(r2(v)).replace(/\s/g, " ");
  /* "25,50" "1.234,56" "R$ 30" "25.5" -> número */
  F.num = function (s) {
    if (typeof s === "number") return r2(s);
    let t = String(s || "").replace(/[^\d.,-]/g, "");
    if (!t) return NaN;
    if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
    return r2(parseFloat(t));
  };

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

  /* ================= mês financeiro ================= */
  /* O mês pode começar no dia do pagamento (ex.: dia 30): gastos a partir desse dia contam para o mês seguinte. */
  F.cfg = () => Object.assign({ inicio: 1, rendas: [], fixas: [], cartao: 0, poupanca: 0, eventuais: [] }, J.store.get("fin.config", {}));
  F.salvarCfg = (c) => { J.store.set("fin.config", c); F.mudou(); };
  F.inicio = () => Math.min(31, Math.max(1, Number(F.cfg().inicio) || 1));
  const ultimoDia = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  F.addMes = (mes, n) => { const [y, m] = mes.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`; };
  F.mesDe = function (data) {
    const { y, m, d } = J.dParts(data); const mes = `${y}-${pad(m)}`; const ini = F.inicio();
    if (ini <= 1) return mes;
    return d >= Math.min(ini, ultimoDia(y, m)) ? F.addMes(mes, 1) : mes;
  };
  F.periodo = function (mes) {
    const [y, m] = mes.split("-").map(Number); const ini = F.inicio();
    if (ini <= 1) return { de: `${mes}-01`, ate: `${mes}-${pad(ultimoDia(y, m))}` };
    const ant = F.addMes(mes, -1); const [py, pm] = ant.split("-").map(Number);
    return { de: `${ant}-${pad(Math.min(ini, ultimoDia(py, pm)))}`, ate: J.addDias(`${mes}-${pad(Math.min(ini, ultimoDia(y, m)))}`, -1) };
  };
  F.mesAtual = () => F.mesDe(J.agora().data);
  F.nomeMes = function (mes, curto) {
    const [y, m] = mes.split("-").map(Number); const n = J.MESES[m - 1];
    const nome = n[0].toUpperCase() + n.slice(1);
    return y === J.dParts(J.agora().data).y || curto ? nome : `${nome} de ${y}`;
  };

  /* plano de cada mês: { rendas:[{id,nome,valor}], fixas:[{id,nome,valor,pago}], cartao:{valor,pago}, poupanca:{valor,pago} } */
  const meses = () => J.store.get("fin.meses", {}) || {};
  const salvarMeses = (m) => J.store.set("fin.meses", m);
  F.mesesComDados = function () {
    const s = new Set(Object.keys(meses()));
    J.store.lista(COL).forEach((l) => s.add(l.mes || F.mesDe(l.data)));
    return [...s].filter((x) => /^\d{4}-\d{2}$/.test(x)).sort();
  };
  const doModelo = (c) => ({
    rendas: (c.rendas || []).map((x) => ({ id: J.uid(), nome: x.nome, valor: r2(x.valor) })),
    fixas: (c.fixas || []).map((x) => ({ id: J.uid(), nome: x.nome, valor: r2(x.valor), pago: false })),
    cartao: { valor: r2(c.cartao), pago: false }, poupanca: { valor: r2(c.poupanca), pago: false },
  });
  F.plano = function (mes, criar) {
    const ms = meses();
    if (ms[mes]) return ms[mes];
    if (!criar) return null;
    ms[mes] = doModelo(F.cfg()); salvarMeses(ms); return ms[mes];
  };
  F.alterarPlano = function (mes, fn) { const ms = meses(); const p = ms[mes] || doModelo(F.cfg()); fn(p); ms[mes] = p; salvarMeses(ms); F.mudou(); return p; };
  /* guarda o plano deste mês como padrão para os meses que ainda não existem */
  F.usarComoPadrao = function (mes) {
    const p = F.plano(mes, false); if (!p) return;
    const c = F.cfg();
    c.rendas = p.rendas.map((x) => ({ nome: x.nome, valor: x.valor })); c.fixas = p.fixas.map((x) => ({ nome: x.nome, valor: x.valor }));
    c.cartao = p.cartao.valor; c.poupanca = p.poupanca.valor; F.salvarCfg(c);
  };

  /* ================= lançamentos ================= */
  /* { id, tipo:"despesa"|"receita", valor, descricao, categoria, data, mes, origem, criadoEm } */
  F.lista = () => J.store.lista(COL).slice().sort((a, b) => (b.data || "").localeCompare(a.data || "") || String(b.criadoEm || "").localeCompare(String(a.criadoEm || "")));
  F.doMes = (mes) => F.lista().filter((l) => (l.mes || F.mesDe(l.data)) === mes);
  F.obter = (id) => J.store.lista(COL).find((l) => l.id === id) || null;
  F.normalizar = function (l) {
    l = Object.assign({ tipo: "despesa", valor: 0, descricao: "", categoria: "", data: "", mes: "" }, l || {});
    l.tipo = l.tipo === "receita" ? "receita" : "despesa";
    l.valor = Math.abs(F.num(l.valor)) || 0;
    l.descricao = String(l.descricao || "").trim().replace(/[.!]+$/, "").slice(0, 80);
    if (l.descricao) l.descricao = l.descricao[0].toUpperCase() + l.descricao.slice(1);
    else l.descricao = l.tipo === "receita" ? "Entrada" : "Sem descrição";
    l.data = /^\d{4}-\d{2}-\d{2}$/.test(l.data || "") ? l.data : J.agora().data;
    l.categoria = l.tipo === "receita" ? "Entrada" : acharCat(l.categoria) || F.categorizar(l.descricao);
    l.mes = /^\d{4}-\d{2}$/.test(l.mes || "") ? l.mes : F.mesDe(l.data);
    return l;
  };
  const campos = (l) => ({ tipo: l.tipo, valor: l.valor, descricao: l.descricao, categoria: l.categoria, data: l.data, mes: l.mes, origem: l.origem || undefined });
  F.lancar = (l) => { const d = J.store.inserir(COL, campos(F.normalizar(l))); F.mudou(); return d; };
  F.alterar = (id, l) => { const base = F.obter(id); if (!base) return null; const n = Object.assign({}, base, l); if (l.data && l.data !== base.data && !l.mes) n.mes = ""; const d = J.store.atualizar(COL, id, campos(F.normalizar(n))); F.mudou(); return d; };
  F.remover = (id) => { J.store.remover(COL, id); F.mudou(); };
  F.mudou = () => { if (F.onMudou) F.onMudou(); };

  /* ================= contas do mês ================= */
  F.resumo = function (mes) {
    const p = F.plano(mes, false);
    const ls = F.doMes(mes);
    const desp = ls.filter((l) => l.tipo === "despesa"), rec = ls.filter((l) => l.tipo === "receita");
    const rendaPlano = p ? soma(p.rendas) : 0, receitas = soma(rec), renda = r2(rendaPlano + receitas);
    const fixas = p ? soma(p.fixas) : 0, cartao = p ? r2(p.cartao.valor) : 0, poupanca = p ? r2(p.poupanca.valor) : 0;
    const livre = r2(renda - fixas - cartao - poupanca), gasto = soma(desp), saldo = r2(livre - gasto);
    const per = F.periodo(mes), hoje = J.agora().data;
    const atual = hoje >= per.de && hoje <= per.ate;
    const diasRest = atual ? Math.round((J.dObj(per.ate) - J.dObj(hoje)) / 86400000) + 1 : 0;
    const aPagar = p ? p.fixas.filter((x) => !x.pago && x.valor > 0).concat(!p.cartao.pago && p.cartao.valor > 0 ? [{ id: "cartao", nome: "Fatura do cartão", valor: p.cartao.valor }] : [], !p.poupanca.pago && p.poupanca.valor > 0 ? [{ id: "poupanca", nome: "Guardar na poupança", valor: p.poupanca.valor }] : []) : [];
    const porCat = {}; desp.forEach((l) => { porCat[l.categoria] = r2((porCat[l.categoria] || 0) + l.valor); });
    return { mes, plano: p, lancs: ls, desp, rec, rendaPlano, receitas, renda, fixas, cartao, poupanca, livre, gasto, saldo, per, atual, futuro: per.de > hoje, diasRest, porDia: atual && saldo > 0 ? r2(saldo / diasRest) : 0, aPagar, porCat };
  };
  /* acha uma conta fixa (ou cartão/poupança) pelo nome dito */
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
    return F.alterarPlano(mes, (p) => {
      const alvo = id === "cartao" ? p.cartao : id === "poupanca" ? p.poupanca : p.fixas.find((x) => x.id === id);
      if (!alvo) return;
      alvo.pago = !!pago; if (valor != null && !isNaN(F.num(valor)) && F.num(valor) > 0) alvo.valor = F.num(valor);
    });
  };

  /* ================= para o cérebro (IA) ================= */
  F.paraIA = function () {
    const mes = F.mesAtual(), p = F.plano(mes, true), rs = F.resumo(mes);
    return {
      mes, categorias: F.CATEGORIAS,
      fixas: p.fixas.map((x) => ({ nome: x.nome, valor: x.valor, pago: x.pago })).concat([{ nome: "Fatura do cartão", valor: p.cartao.valor, pago: p.cartao.pago }, { nome: "Poupança", valor: p.poupanca.valor, pago: p.poupanca.pago }]),
      eventuais: F.cfg().eventuais.map((x) => x.nome),
      ultimos: F.lista().slice(0, 15).map((l) => ({ id: l.id, data: l.data, descricao: l.descricao, valor: l.valor, tipo: l.tipo })),
      livreParaGastar: rs.livre, gastoNoMes: rs.gasto, saldo: rs.saldo,
    };
  };
  F.instrucoes = () => `FINANÇAS (controle financeiro do Alison; dados em CONTEXTO.financas; o mês tem renda, contas fixas, fatura do cartão, poupança e os gastos do dia a dia):
- "gasto_lancar": ele gastou, pagou ou comprou algo ("gastei 25 no lanche", "paguei 30 de uber ontem", "lança 12 reais de pão de queijo", "comprei uma calça de 69,90"). "gastos" = LISTA [{"valor":número em reais com ponto decimal ("25 e 50" = 25.5),"descricao":"curta, com inicial maiúscula, sem o valor","categoria":uma de CONTEXTO.financas.categorias ou "","data":"AAAA-MM-DD"}]. Vários gastos numa fala = vários itens. Sem valor → "perguntar".
- "receita_lancar": entrou dinheiro a mais ("recebi 150 de extra", "entrou 200 de venda"): "gastos" no mesmo formato (valor, descricao, data).
- "conta_paga": ele pagou uma conta FIXA que está em CONTEXTO.financas.fixas ("paguei o convênio", "paguei o seguro da moto", "paguei a fatura do cartão", "já guardei a poupança"). "conta" = {"nome": o nome como está em CONTEXTO.financas.fixas, "valor": número se ele disser um valor, senão null}. "desfazer": true se ele disser que ainda NÃO pagou.
- "financas_ver": perguntas sobre dinheiro ("quanto ainda posso gastar?", "quanto gastei esse mês?", "quanto gastei com uber?", "quanto gastei hoje?", "quais contas faltam pagar?", "como estão minhas finanças?"). "filtro" = {"mes":"AAAA-MM" ou "","termo":"palavra do gasto, ex. uber" ou "","categoria":"" ,"de":"AAAA-MM-DD" ou "","ate":"AAAA-MM-DD" ou "","foco":"saldo"|"gastos"|"contas"|"resumo"}. O app calcula; deixe "resposta" vazia.
- "gasto_apagar": apagar lançamentos ("apaga o último gasto", "tira o uber de ontem", "lancei errado"): "ids" de CONTEXTO.financas.ultimos.
- "financas_abrir": ele quer ver/abrir as finanças ou a planilha.
Para essas ações, inclua no JSON os campos "gastos" e "conta".`;

  /* pedidos de dinheiro que o app resolve sozinho, sem a IA (t já vem sem acento e minúsculo) */
  const HOJE_RE = /\s+(hoje|ontem|anteontem)$/;
  F.rapido = function (texto, t) {
    const hoje = J.agora().data;
    const tl = String(texto || "").toLowerCase().trim().replace(/^(jarbas|ei jarbas|oi jarbas)[,\s]+/, "").replace(/[?!.]+$/, "").replace(/\s+/g, " ");
    const m = tl.match(/^(gastei|paguei|comprei|lan[cç]a(?:r)?|anota(?:r)?(?: um| o)? gasto(?: de)?|coloca(?: um)? gasto(?: de)?)\s+(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:reais|real|conto|pila)?(?:\s+e\s+(\d{1,2})(?:\s*centavos)?)?(?:\s+(?:com|no|na|nos|nas|em|de|do|da|num|numa|pra|para|pro|pela|pelo)\s+(.+?))?(\s+(?:hoje|ontem|anteontem))?$/);
    if (m && m[4] && !/\b(e|mais)\s+\d/.test(m[4])) {
      const valor = F.num(m[2]) + (m[3] ? Number(m[3]) / 100 : 0);
      const quando = (m[5] || "").trim();
      const data = quando === "ontem" ? J.addDias(hoje, -1) : quando === "anteontem" ? J.addDias(hoje, -2) : hoje;
      return { acao: "gasto_lancar", gastos: [{ valor, descricao: m[4].replace(HOJE_RE, ""), data }] };
    }
    if (/^(quanto|qto)( que)?( eu)?( ainda)? (posso|consigo|da pra|da para|tenho (pra|para)) gastar|^quanto (me )?(sobrou|sobra|resta|ainda tenho)|^(qual (e )?)?(o )?meu saldo|^saldo do mes$|^como (estao|esta|tao|ta) (as |o |meu |minhas )?(financas|dinheiro|orcamento|gastos)/.test(t))
      return { acao: "financas_ver", filtro: { foco: /como/.test(t) ? "resumo" : "saldo" } };
    let g;
    if ((g = t.match(/^quanto (eu )?(ja )?gastei( (com|de|no|na|em) (.+?))?( (esse|este|no|neste|nesse) mes| hoje| ontem| (essa|esta|nessa|nesta) semana)?$/))) {
      const per = (g[6] || "").trim();
      const f = { foco: "gastos", termo: g[5] || "" };
      if (per === "hoje") { f.de = f.ate = hoje; } else if (per === "ontem") { f.de = f.ate = J.addDias(hoje, -1); }
      else if (/semana/.test(per)) { f.de = J.addDias(hoje, -((J.diaSemana(hoje) + 6) % 7)); f.ate = hoje; }
      return { acao: "financas_ver", filtro: f };
    }
    if (/^(quais|que) contas (ainda )?(eu )?(falta|faltam|tenho) (pra |para |a )?pagar|^contas (a|pra|para) pagar$|^o que (ainda )?falta pagar$/.test(t)) return { acao: "financas_ver", filtro: { foco: "contas" } };
    if (/^(abre|abrir|mostra|ver)( as| a| minhas| minha)? (financas|planilha|controle financeiro)$/.test(t)) return { acao: "financas_abrir" };
    return null;
  };

  /* ================= executar o que o cérebro decidiu ================= */
  F.ACOES = ["gasto_lancar", "receita_lancar", "conta_paga", "financas_ver", "gasto_apagar", "financas_abrir"];
  F.trata = (a) => F.ACOES.includes(a);
  const diaTxt = (d) => { const hoje = J.agora().data; return d === hoje ? "" : d === J.addDias(hoje, -1) ? ", ontem" : `, em ${d.slice(8)}/${d.slice(5, 7)}`; };
  function fraseSaldo(rs) {
    if (!rs.plano && !rs.renda) return "";
    if (rs.saldo < 0) return ` Atenção, senhor: este mês já passou ${F.brl(-rs.saldo)} do que havia para gastar.`;
    return ` Ainda restam ${F.brl(rs.saldo)} para gastar este mês${rs.porDia ? `, cerca de ${F.brl(rs.porDia)} por dia` : ""}.`;
  }
  F.executar = async function (r, io) {
    const dizer = io.dizer, mes = F.mesAtual();
    switch (r.acao) {
      case "financas_abrir": { if (J.ui && J.ui.mostrar) J.ui.mostrar("financas"); return dizer("Aqui estão suas finanças, senhor."); }
      case "gasto_lancar":
      case "receita_lancar": {
        const brutos = (Array.isArray(r.gastos) ? r.gastos : r.gasto ? [r.gasto] : []).filter((g) => g && F.num(g.valor) > 0);
        if (!brutos.length) { await dizer((r.resposta || "").trim() || "De quanto foi, senhor?"); return io.porVoz && io.ouvirDeNovo(); }
        const feitos = [], pagas = [];
        brutos.forEach((g) => {
          if (r.acao === "gasto_lancar") {
            /* "paguei 359 do convênio": é uma conta fixa ainda em aberto, com valor parecido -> marca como paga */
            const m2 = F.mesDe(g.data || J.agora().data), c = sa(g.descricao).length >= 4 ? F.acharConta(m2, g.descricao) : null;
            if (c && c.id !== "cartao" && c.id !== "poupanca" && !c.pago && F.num(g.valor) >= c.valor * 0.5) { F.marcarPaga(m2, c.id, true, g.valor); pagas.push(Object.assign({}, c, { valor: F.num(g.valor) })); return; }
          }
          feitos.push(F.lancar({ tipo: r.acao === "receita_lancar" ? "receita" : "despesa", valor: g.valor, descricao: g.descricao, categoria: g.categoria, data: g.data }));
        });
        J.vibrar(15);
        const partes = [];
        if (feitos.length === 1) { const l = feitos[0]; partes.push(l.tipo === "receita" ? `Anotado, senhor: entrada de ${F.brl(l.valor)}, ${l.descricao}${diaTxt(l.data)}.` : `Anotado, senhor: ${l.descricao}, ${F.brl(l.valor)}${diaTxt(l.data)}.`); }
        else if (feitos.length) partes.push(`Anotei ${feitos.length} lançamentos, senhor: ${feitos.map((l) => `${l.descricao}, ${F.brl(l.valor)}`).join("; ")}. Total de ${F.brl(soma(feitos))}.`);
        if (pagas.length) partes.push(`${feitos.length ? "E marquei" : "Pronto, senhor. Marquei"} como paga${pagas.length > 1 ? "s" : ""} a conta fixa ${pagas.map((c) => `${c.nome} (${F.brl(c.valor)})`).join(" e ")}.`);
        return dizer(partes.join(" ") + fraseSaldo(F.resumo(mes)));
      }
      case "conta_paga": {
        const nome = (r.conta && r.conta.nome) || r.nome || "";
        const c = F.acharConta(mes, nome);
        if (!c) { await dizer(`Não encontrei a conta ${nome || "que o senhor disse"} entre as contas fixas deste mês, senhor. Quer que eu lance como gasto?`); return; }
        const p = F.marcarPaga(mes, c.id, !r.desfazer, r.conta && r.conta.valor);
        const alvo = c.id === "cartao" ? p.cartao : c.id === "poupanca" ? p.poupanca : p.fixas.find((x) => x.id === c.id);
        const falta = F.resumo(mes).aPagar;
        const nomeC = c.id === "poupanca" ? "Poupança" : c.nome;
        return dizer(r.desfazer ? `Certo, senhor. ${nomeC} voltou para as contas a pagar.` : `Pronto, senhor: ${nomeC} marcada como ${c.id === "poupanca" ? "guardada" : "paga"} (${F.brl(alvo.valor)}).${falta.length ? ` Falta${falta.length > 1 ? "m" : ""} ${falta.length}: ${falta.map((x) => x.nome).join(", ")}.` : " Todas as contas do mês estão em dia."}`);
      }
      case "gasto_apagar": {
        let ids = Array.isArray(r.ids) ? r.ids.filter((id) => F.obter(id)) : [];
        if (!ids.length && /ultim/.test(sa(r._texto || r.transcricao || ""))) { const u = J.store.lista(COL).slice().sort((a, b) => String(b.criadoEm || "").localeCompare(String(a.criadoEm || "")))[0]; if (u) ids = [u.id]; }
        if (!ids.length) return dizer((r.resposta || "").trim() || "Qual lançamento devo apagar, senhor?");
        const ls = ids.map(F.obter); ids.forEach((id) => J.store.remover(COL, id)); F.mudou();
        return dizer(`Apaguei, senhor: ${ls.map((l) => `${l.descricao}, ${F.brl(l.valor)}`).join("; ")}.` + fraseSaldo(F.resumo(mes)));
      }
      case "financas_ver": return dizer(F.responder(r.filtro || {}));
    }
  };
  F.responder = function (f) {
    const mes = /^\d{4}-\d{2}$/.test(f.mes || "") ? f.mes : F.mesAtual();
    const rs = F.resumo(mes), nm = F.nomeMes(mes).toLowerCase().replace(/^./, (x) => x);
    const foco = f.foco || (f.termo || f.categoria || f.de ? "gastos" : "saldo");
    if (foco === "contas") {
      if (!rs.plano) return "Ainda não há contas cadastradas para este mês, senhor. Veja a aba Finanças, em Plano.";
      if (!rs.aPagar.length) return `Todas as contas de ${nm} estão pagas, senhor.`;
      return `Faltam ${rs.aPagar.length === 1 ? "1 conta" : rs.aPagar.length + " contas"} em ${nm}, senhor: ${rs.aPagar.map((x) => `${x.nome}, ${F.brl(x.valor)}`).join("; ")}. Total de ${F.brl(soma(rs.aPagar))}.`;
    }
    if (foco === "gastos") {
      let ls = f.de ? F.lista().filter((l) => l.data >= f.de && l.data <= (f.ate || f.de)) : rs.lancs;
      ls = ls.filter((l) => l.tipo === "despesa");
      const termo = sa(f.termo || ""), cat = acharCat(f.categoria || "") || acharCat(termo);
      if (termo || cat) ls = ls.filter((l) => (cat && l.categoria === cat) || (termo && sa(l.descricao).includes(termo.replace(/s$/, ""))));
      const quando = f.de ? (f.de === J.agora().data && (!f.ate || f.ate === f.de) ? "Hoje" : f.de === J.addDias(J.agora().data, -1) && (!f.ate || f.ate === f.de) ? "Ontem" : `De ${f.de.slice(8)}/${f.de.slice(5, 7)} até ${(f.ate || f.de).slice(8)}/${(f.ate || f.de).slice(5, 7)}`) : `Em ${nm}`;
      const com = termo || cat ? ` com ${f.termo || cat}` : "";
      if (!ls.length) return `${quando} o senhor não gastou nada${com}.`;
      const total = soma(ls);
      if (ls.length <= 6) return `${quando} o senhor gastou ${F.brl(total)}${com}: ${ls.map((l) => `${l.descricao}, ${F.brl(l.valor)}`).join("; ")}.`;
      const cats = {}; ls.forEach((l) => { cats[l.categoria] = (cats[l.categoria] || 0) + l.valor; });
      const top = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 3);
      return `${quando} o senhor gastou ${F.brl(total)}${com}, em ${ls.length} lançamentos.${com ? "" : ` O que mais pesou: ${top.map(([c, v]) => `${c}, ${F.brl(v)}`).join("; ")}.`}`;
    }
    if (!rs.plano && !rs.lancs.length) return `Ainda não há nada em ${nm}, senhor.`;
    if (foco === "resumo") return `Em ${nm}, senhor: renda de ${F.brl(rs.renda)}, contas fixas de ${F.brl(rs.fixas)}, cartão de ${F.brl(rs.cartao)} e poupança de ${F.brl(rs.poupanca)}. Sobram ${F.brl(rs.livre)} para gastar; já foram ${F.brl(rs.gasto)}.` + fraseSaldo(rs) + (rs.aPagar.length ? ` Faltam pagar ${rs.aPagar.length === 1 ? "1 conta" : rs.aPagar.length + " contas"}.` : "");
    if (rs.saldo < 0) return `O senhor já gastou ${F.brl(rs.gasto)} em ${nm}, ${F.brl(-rs.saldo)} acima dos ${F.brl(rs.livre)} que havia para gastar.`;
    return `O senhor ainda pode gastar ${F.brl(rs.saldo)} em ${nm}${rs.porDia ? `, cerca de ${F.brl(rs.porDia)} por dia até o dia ${Number(rs.per.ate.slice(8))}` : ""}. Já gastou ${F.brl(rs.gasto)} de ${F.brl(rs.livre)}.`;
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
      abas.push({ nome, cel });
    }
    return abas.map(lerAba).filter(Boolean);
  };
  const serial = (n) => J.dStr(new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000));
  function lerAba(aba) {
    const c = aba.cel, g = (col, lin) => c[col + ":" + lin];
    const nomeAba = sa(aba.nome);
    const mi = J.MESES.findIndex((m) => nomeAba.includes(sa(m)));
    if (mi < 0) return null;
    const rot = Object.keys(c).filter((k) => typeof c[k] === "string").map((k) => { const [col, lin] = k.split(":").map(Number); return { col, lin, t: sa(c[k]) }; }).sort((a, b) => a.lin - b.lin || a.col - b.col);
    const achar = (re) => rot.find((x) => re.test(x.t));
    const aDireita = (x) => { for (let i = 1; i <= 2; i++) { const v = g(x.col + i, x.lin); if (typeof v === "number") return v; } return 0; };
    const out = { aba: aba.nome, mesNum: mi + 1, rendas: [], fixas: [], cartao: 0, poupanca: 0, eventuais: [], gastos: [] };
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
    const fx = achar(/^contas fixas/);
    bloco(fx, /total/, (l, lin) => { const v = g(fx.col + 1, lin), sit = g(fx.col + 2, lin); if (typeof l === "string" && typeof v === "number" && v > 0) out.fixas.push({ nome: l.trim(), valor: r2(v), pago: typeof sit === "string" && sa(sit) === "ok" }); });
    const vari = achar(/^contas var/);
    bloco(vari, /total/, (l, lin) => { const v = g(vari.col + 1, lin); if (typeof l !== "string" || typeof v !== "number" || v <= 0) return; if (/cart/.test(sa(l))) out.cartao = r2(out.cartao + v); else out.fixas.push({ nome: l.trim(), valor: r2(v), pago: false }); }, 6);
    const pou = achar(/^guardar|^poupanca/); if (pou) out.poupanca = r2(aDireita(pou));
    const freq = achar(/^frequente/);
    bloco(freq, /gastos|total/, (l, lin) => { const v = g(freq.col + 1, lin); if (typeof l === "string" && typeof v === "number" && v > 0) out.eventuais.push({ nome: l.trim(), valor: r2(v) }); }, 12);
    const gas = achar(/^gastos\b/);
    let ultData = "";
    bloco(gas, /total/, (l, lin) => {
      const d = g(gas.col + 1, lin), v = g(gas.col + 2, lin);
      if (typeof d === "number" && d > 30000 && d < 80000) ultData = serial(d);
      if (typeof v !== "number" || v <= 0) return;
      let desc = typeof l === "string" && !/^[\s\-–—]*$/.test(l) ? l.trim().replace(/\s+/g, " ") : "";
      if (desc.length > 3 && desc === desc.toUpperCase()) desc = desc[0] + desc.slice(1).toLowerCase(); // "LANCHE BK" -> "Lanche bk"
      out.gastos.push({ descricao: desc, valor: r2(v), data: typeof d === "number" && d > 30000 ? serial(d) : ultData });
    }, 300);
    /* ano: o mais comum nas datas dos gastos; sem datas, o ano atual */
    const anos = {}; out.gastos.forEach((x) => { if (x.data) anos[x.data.slice(0, 4)] = (anos[x.data.slice(0, 4)] || 0) + 1; });
    const ano = Object.keys(anos).sort((a, b) => anos[b] - anos[a])[0] || String(J.dParts(J.agora().data).y);
    out.mes = `${ano}-${pad(out.mesNum)}`;
    out.gastos.forEach((x) => { if (!x.data) x.data = out.mes + "-01"; });
    if (!out.rendas.length && !out.fixas.length && !out.gastos.length) return null;
    return out;
  }
  /* aplica: cada mês importado tem o plano trocado pelo da planilha; gastos vindos da planilha são substituídos;
     o que o senhor lançou à mão fica. O último mês vira o padrão dos próximos. */
  F.aplicarImportacao = function (lidos) {
    const ms = meses(), atual = F.mesAtual();
    const nomesMes = new Set(lidos.map((x) => x.mes));
    const resto = J.store.lista(COL).filter((l) => !(l.origem === "planilha" && nomesMes.has(l.mes)));
    lidos.forEach((x) => {
      const passado = x.mes < atual;
      ms[x.mes] = {
        rendas: x.rendas.map((r) => ({ id: J.uid(), nome: r.nome, valor: r.valor })),
        fixas: x.fixas.map((f) => ({ id: J.uid(), nome: f.nome, valor: f.valor, pago: f.pago || passado })),
        cartao: { valor: x.cartao, pago: passado }, poupanca: { valor: x.poupanca, pago: passado },
      };
      x.gastos.forEach((gst) => {
        const l = F.normalizar({ tipo: "despesa", valor: gst.valor, descricao: gst.descricao, data: gst.data, mes: x.mes });
        resto.push(Object.assign({ id: J.uid(), criadoEm: new Date().toISOString() }, campos(l), { origem: "planilha" }));
      });
    });
    salvarMeses(ms); J.store.salvarLista(COL, resto);
    const ult = lidos.slice().sort((a, b) => a.mes.localeCompare(b.mes)).pop();
    const c = F.cfg();
    if (ult) { c.rendas = ult.rendas.map((r) => ({ nome: r.nome, valor: r.valor })).filter((r) => r.nome !== "Extra"); c.fixas = ult.fixas.map((f) => ({ nome: f.nome, valor: f.valor })); c.poupanca = ult.poupanca; c.cartao = ult.cartao; }
    const ev = {}; lidos.slice().sort((a, b) => a.mes.localeCompare(b.mes)).forEach((x) => x.eventuais.forEach((e) => { ev[sa(e.nome)] = { nome: e.nome.length > 3 && e.nome === e.nome.toUpperCase() ? e.nome[0] + e.nome.slice(1).toLowerCase() : e.nome, valor: e.valor }; }));
    if (Object.keys(ev).length) c.eventuais = Object.values(ev);
    J.store.set("fin.config", c); F.mudou();
  };

  /* ================= tela ================= */
  const ICO = {
    esq: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>', dir: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
    ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', mais: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  };
  let mesSel = null, aba = J.store.get("fin.aba", "resumo"), filtroCat = "";
  F.verMes = (m) => { mesSel = m; };
  const valorTxt = (v, cls) => el("span", { class: "fn-v" + (cls ? " " + cls : ""), text: F.brl(v) });

  F.render = function () {
    const raiz = J.$("financas"); if (!raiz) return;
    const atual = F.mesAtual(); if (!mesSel) mesSel = atual;
    const p = F.plano(mesSel, mesSel >= atual);
    const rs = F.resumo(mesSel);
    const nav = el("div", { class: "fn-nav" },
      el("button", { class: "icone", type: "button", "aria-label": "Mês anterior", html: ICO.esq, onclick: () => { mesSel = F.addMes(mesSel, -1); F.render(); } }),
      el("button", { class: "fn-mes", type: "button", onclick: () => { mesSel = atual; F.render(); } }, el("b", { text: F.nomeMes(mesSel) }), el("small", { text: mesSel === atual ? `${fmtD(rs.per.de)} a ${fmtD(rs.per.ate)}` : "Toque para voltar ao mês atual" })),
      el("button", { class: "icone", type: "button", "aria-label": "Próximo mês", html: ICO.dir, onclick: () => { mesSel = F.addMes(mesSel, 1); F.render(); } }));
    const abas = el("div", { class: "fn-abas", role: "tablist" }, ...[["resumo", "Resumo"], ["gastos", "Gastos"], ["plano", "Plano do mês"]].map(([id, nome]) =>
      el("button", { class: aba === id ? "ativo" : "", type: "button", role: "tab", "aria-selected": String(aba === id), text: nome, onclick: () => { aba = id; J.store.set("fin.aba", id); F.render(); J.$("tela-financas").scrollTop = 0; } })));
    const filhos = [nav, abas];
    if (aba === "resumo") filhos.push(...telaResumo(rs));
    else if (aba === "gastos") filhos.push(...telaGastos(rs));
    else filhos.push(...telaPlano(rs, p));
    raiz.replaceChildren(...filhos);
  };
  const fmtD = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;

  function heroi(rs) {
    const pct = rs.livre > 0 ? Math.min(100, (rs.gasto / rs.livre) * 100) : rs.gasto > 0 ? 100 : 0;
    const rot = rs.atual ? "Ainda pode gastar" : rs.futuro ? "Previsto para gastar" : rs.saldo >= 0 ? "Sobrou no mês" : "Passou do limite";
    const num = rs.futuro ? rs.livre : rs.saldo;
    const linhas = [];
    if (!rs.futuro) linhas.push(`Gastou ${F.brl(rs.gasto)} de ${F.brl(rs.livre)}`);
    if (rs.atual && rs.porDia) linhas.push(`${rs.diasRest === 1 ? "Último dia" : `Faltam ${rs.diasRest} dias`} · até ${F.brl(rs.porDia)} por dia`);
    if (rs.atual && rs.saldo < 0) linhas.push("O senhor passou do que havia para gastar este mês.");
    return el("div", { class: "fn-heroi card" + (num < 0 ? " neg" : pct >= 85 ? " alerta" : "") },
      el("div", { class: "fn-rot", text: rot }),
      el("div", { class: "fn-grande", text: F.brl(num < 0 ? -num : num) }),
      rs.futuro ? null : el("div", { class: "fn-barra" }, el("i", { style: `width:${pct.toFixed(1)}%` })),
      ...linhas.map((t) => el("div", { class: "fn-sub", text: t })));
  }
  function lancamentoRapido() {
    const valor = el("input", { type: "text", inputmode: "decimal", placeholder: "R$ 0,00", "aria-label": "Valor", class: "fn-in-valor", enterkeyhint: "next" });
    const desc = el("input", { type: "text", placeholder: "Com o quê? (ex.: lanche)", "aria-label": "Descrição", maxlength: 80, enterkeyhint: "done" });
    valor.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); desc.focus(); } });
    const f = el("form", { class: "fn-rapido card", autocomplete: "off", onsubmit: (e) => {
      e.preventDefault(); const v = F.num(valor.value);
      if (!(v > 0)) { valor.focus(); J.ui.toast("Digite o valor, senhor"); return; }
      const outroMes = mesSel === F.mesAtual() ? {} : { data: F.periodo(mesSel).de, mes: mesSel };
      const l = F.lancar(Object.assign({ valor: v, descricao: desc.value }, outroMes));
      J.vibrar(12); J.ui.toast(`Lançado: ${l.descricao} · ${F.brl(l.valor)}`);
    } }, valor, desc, el("button", { class: "mais", type: "submit", "aria-label": "Lançar gasto", html: ICO.mais }));
    return f;
  }
  function telaResumo(rs) {
    const out = [heroi(rs)];
    if (!rs.futuro) out.push(lancamentoRapido(), el("p", { class: "fn-dica", text: "Ou fale com o Jarbas: \"gastei 25 no lanche\", \"paguei o convênio\", \"quanto ainda posso gastar?\"" }));
    const ev = F.cfg().eventuais;
    if (ev.length && !rs.futuro) out.push(el("div", { class: "fn-secao" }, el("h3", { text: "Gastos de vez em quando · toque para lançar" }),
      el("div", { class: "fn-chips" }, ...ev.map((e) => el("button", { class: "chip", type: "button", onclick: () => abrirLanc({ descricao: e.nome, valor: e.valor }) }, e.nome, el("b", { text: F.brl(e.valor) }))))));
    if (rs.aPagar.length) out.push(el("div", { class: "fn-secao" }, el("h3", { text: `Contas a pagar · ${F.brl(soma(rs.aPagar))}` }),
      el("div", { class: "grupo" }, ...rs.aPagar.slice(0, 4).map((x) => linhaConta(x, false))),
      rs.aPagar.length > 4 ? el("button", { class: "ligacao", type: "button", text: `Ver todas (${rs.aPagar.length})`, onclick: () => { aba = "plano"; J.store.set("fin.aba", aba); F.render(); J.$("tela-financas").scrollTop = 0; } }) : null));
    const ult = rs.lancs.slice(0, 5);
    out.push(el("div", { class: "fn-secao" }, el("h3", { text: "Últimos lançamentos" }),
      ult.length ? el("div", { class: "grupo" }, ...ult.map(linhaLanc)) : el("p", { class: "vazio", text: "Nenhum gasto lançado neste mês ainda." }),
      rs.lancs.length > 5 ? el("button", { class: "ligacao", type: "button", text: `Ver todos (${rs.lancs.length})`, onclick: () => { aba = "gastos"; J.store.set("fin.aba", aba); F.render(); } }) : null));
    const cats = Object.entries(rs.porCat).sort((a, b) => b[1] - a[1]);
    if (cats.length) {
      const max = cats[0][1];
      out.push(el("div", { class: "fn-secao" }, el("h3", { text: "Para onde foi o dinheiro" }),
        el("div", { class: "grupo fn-cats" }, ...cats.map(([c, v]) => el("button", { class: "fn-cat", type: "button", onclick: () => { filtroCat = c; aba = "gastos"; J.store.set("fin.aba", aba); F.render(); } },
          el("span", { class: "fn-ico", text: F.icone(c) }),
          el("span", { class: "fn-cat-txt" }, el("span", { class: "fn-cat-top" }, el("span", { text: c }), valorTxt(v)), el("span", { class: "fn-barra fina" }, el("i", { style: `width:${((v / max) * 100).toFixed(1)}%` }))))))));
    }
    out.push(historico());
    return out;
  }
  function historico() {
    const ms = F.mesesComDados().filter((m) => m <= F.mesAtual()).reverse().slice(0, 12);
    if (ms.length < 2) return null;
    return el("div", { class: "fn-secao" }, el("h3", { text: "Mês a mês" }),
      el("div", { class: "grupo" }, ...ms.map((m) => { const r = F.resumo(m); return el("button", { class: "linha fn-linha", type: "button", onclick: () => { mesSel = m; F.render(); J.$("tela-financas").scrollTop = 0; } },
        el("div", { class: "rot" }, F.nomeMes(m), el("small", { text: `Gastou ${F.brl(r.gasto)} de ${F.brl(r.livre)}` })),
        el("span", { class: "fn-v " + (r.saldo < 0 ? "neg" : "pos"), text: (r.saldo < 0 ? "−" : "+") + F.brl(Math.abs(r.saldo)) })); })));
  }
  function linhaLanc(l) {
    const rec = l.tipo === "receita";
    return el("button", { class: "linha fn-linha", type: "button", onclick: () => abrirLanc(l) },
      el("span", { class: "fn-ico", text: rec ? "💰" : F.icone(l.categoria) }),
      el("div", { class: "rot" }, l.descricao, el("small", { text: `${fmtD(l.data)} · ${l.categoria}` })),
      el("span", { class: "fn-v" + (rec ? " pos" : ""), text: (rec ? "+" : "") + F.brl(l.valor) }));
  }
  function linhaConta(x, mostrarValorEditar) {
    const pago = !!x.pago;
    return el("div", { class: "linha fn-conta" + (pago ? " pago" : "") },
      el("button", { class: "tf-check", type: "button", "aria-label": pago ? "Marcar como não paga" : "Marcar como paga", html: ICO.ok, onclick: () => { F.marcarPaga(mesSel, x.id, !pago); J.vibrar(12); } }),
      el("button", { class: "rot fn-rot-btn", type: "button", onclick: () => (x.id === "cartao" || x.id === "poupanca" ? abrirValorEspecial(x.id) : abrirItem("fixas", x)) }, x.nome, el("small", { text: pago ? (x.id === "poupanca" ? "Guardado" : "Pago") : x.id === "poupanca" ? "Falta guardar" : "A pagar" })),
      valorTxt(x.valor));
  }
  function telaGastos(rs) {
    let ls = rs.lancs;
    const cats = [...new Set(ls.filter((l) => l.tipo === "despesa").map((l) => l.categoria))];
    if (filtroCat && !cats.includes(filtroCat)) filtroCat = "";
    if (filtroCat) ls = ls.filter((l) => l.categoria === filtroCat);
    const out = [];
    if (!rs.futuro) out.push(lancamentoRapido());
    if (cats.length > 1) out.push(el("div", { class: "tf-listas" }, el("button", { class: "chip" + (!filtroCat ? " ativo" : ""), type: "button", text: "Todos", onclick: () => { filtroCat = ""; F.render(); } }),
      ...cats.map((c) => el("button", { class: "chip" + (filtroCat === c ? " ativo" : ""), type: "button", text: `${F.icone(c)} ${c}`, onclick: () => { filtroCat = c; F.render(); } }))));
    const desp = ls.filter((l) => l.tipo === "despesa");
    out.push(el("div", { class: "fn-total card" }, el("span", { text: filtroCat ? `Total em ${filtroCat}` : "Total gasto no mês" }), el("b", { text: F.brl(soma(desp)) }), el("small", { text: `${desp.length} lançamento${desp.length === 1 ? "" : "s"}` })));
    if (!ls.length) { out.push(el("p", { class: "vazio", text: "Nenhum lançamento aqui, senhor." })); return out; }
    const dias = {}; ls.forEach((l) => { (dias[l.data] = dias[l.data] || []).push(l); });
    Object.keys(dias).sort().reverse().forEach((d) => {
      const tot = soma(dias[d].filter((l) => l.tipo === "despesa"));
      out.push(el("div", { class: "fn-secao" }, el("h3", { class: "fn-dia" }, el("span", { text: J.rotuloDia(d) }), el("span", { text: tot ? F.brl(tot) : "" })), el("div", { class: "grupo" }, ...dias[d].map(linhaLanc))));
    });
    return out;
  }
  function telaPlano(rs, p) {
    const out = [];
    if (!p) {
      out.push(el("p", { class: "vazio", text: `${F.nomeMes(mesSel)} não tem planejamento, senhor.` }),
        el("button", { class: "btn primario fn-larga", type: "button", text: "Criar com os valores padrão", onclick: () => { F.plano(mesSel, true); F.render(); } }));
      out.push(ajustes());
      return out;
    }
    const conta = (rot, v, sinal, cls) => el("div", { class: "fn-conta-linha " + (cls || "") }, el("span", { text: rot }), el("b", { text: (sinal || "") + F.brl(v) }));
    out.push(el("div", { class: "card fn-calc" },
      conta("Renda do mês", rs.renda, "", "pos"), conta("Contas fixas", rs.fixas, "− "), conta("Fatura do cartão", rs.cartao, "− "), conta("Guardar na poupança", rs.poupanca, "− "),
      el("div", { class: "fn-sep" }), conta("Livre para gastar", rs.livre, rs.livre < 0 ? "− " : "", "total" + (rs.livre < 0 ? " neg" : ""))));
    const sec = (titulo, total, linhas, botao) => el("div", { class: "fn-secao" }, el("h3", { class: "fn-dia" }, el("span", { text: titulo }), el("span", { text: F.brl(total) })), el("div", { class: "grupo" }, ...linhas, botao));
    const add = (txt, fn) => el("button", { class: "linha fn-add", type: "button", onclick: fn }, el("span", { class: "fn-ico", html: ICO.mais }), el("div", { class: "rot", text: txt }));
    out.push(sec("Renda", rs.renda, p.rendas.map((r) => el("button", { class: "linha fn-linha", type: "button", onclick: () => abrirItem("rendas", r) }, el("span", { class: "fn-ico", text: "💰" }), el("div", { class: "rot", text: r.nome }), valorTxt(r.valor, "pos")))
      .concat(rs.rec.map(linhaLanc)), add("Adicionar renda", () => abrirItem("rendas", {}))));
    const pagas = p.fixas.filter((x) => x.pago).length;
    out.push(sec(`Contas fixas · ${pagas} de ${p.fixas.length} pagas`, rs.fixas, p.fixas.map((x) => linhaConta(x)), add("Adicionar conta fixa", () => abrirItem("fixas", {}))));
    out.push(sec("Cartão e poupança", r2(rs.cartao + rs.poupanca), [linhaConta({ id: "cartao", nome: "Fatura do cartão", valor: p.cartao.valor, pago: p.cartao.pago }), linhaConta({ id: "poupanca", nome: "Guardar na poupança", valor: p.poupanca.valor, pago: p.poupanca.pago })]));
    out.push(ajustes());
    return out;
  }
  function ajustes() {
    const arq = el("input", { type: "file", accept: ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", hidden: true, onchange: (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) importarArquivo(f); } });
    const sel = el("select", { "aria-label": "Dia em que começa o mês" }); for (let d = 1; d <= 31; d++) sel.append(el("option", { value: d, text: d === 1 ? "Dia 1 (mês normal)" : `Dia ${d}` }));
    sel.value = String(F.inicio()); sel.onchange = () => { const c = F.cfg(); c.inicio = Number(sel.value); F.salvarCfg(c); J.ui.toast("Pronto"); };
    const linha = (rot, sub, dir) => el("div", { class: "linha" }, el("div", { class: "rot" }, rot, sub ? el("small", { text: sub }) : null), dir);
    return el("div", { class: "fn-secao" }, el("h3", { text: "Ajustes das finanças" }), el("div", { class: "grupo" },
      linha("Começo do mês", "Se o salário cai no fim do mês, os gastos a partir desse dia contam para o mês seguinte", sel),
      linha("Usar como padrão", "Os próximos meses começam com a renda e as contas deste mês", el("button", { class: "btn", type: "button", text: "Usar", onclick: () => { F.usarComoPadrao(mesSel); J.ui.toast("Padrão salvo"); } })),
      linha("Importar planilha", "Arquivo .xlsx (Excel ou Numbers exportado)", el("button", { class: "btn", type: "button", text: "Escolher", onclick: () => arq.click() })), arq));
  }

  /* ================= formulários ================= */
  const campo = (rot, inp) => el("label", { class: "campo" }, el("span", { text: rot }), inp);
  const botaoApagar = (fn, txt = "Apagar") => el("button", { class: "btn perigo", type: "button", text: txt, onclick: (e) => { const b = e.currentTarget; if (b.dataset.ok !== "1") { b.dataset.ok = "1"; b.textContent = "Toque de novo para apagar"; return; } fn(); } });
  function abrirLanc(l) {
    l = l || {}; const editando = !!l.id;
    const f = el("form", { class: "form", autocomplete: "off" });
    const tipo = el("select", {}, el("option", { value: "despesa", text: "Gasto" }), el("option", { value: "receita", text: "Entrada de dinheiro" })); tipo.value = l.tipo || "despesa";
    const valor = el("input", { type: "text", inputmode: "decimal", value: l.valor ? String(l.valor).replace(".", ",") : "", placeholder: "0,00", required: true });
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
    f.append(botoes);
    f.onsubmit = (e) => {
      e.preventDefault(); const v = F.num(valor.value);
      if (!(v > 0)) { aviso.hidden = false; aviso.textContent = "Digite o valor."; return; }
      const novo = { tipo: tipo.value, valor: v, descricao: desc.value, categoria: tipo.value === "receita" ? "" : cat.value, data: data.value };
      if (!editando && mesSel && mesSel !== F.mesDe(data.value) && data.value >= per.de && data.value <= per.ate) novo.mes = mesSel;
      if (editando) F.alterar(l.id, novo); else F.lancar(novo);
      J.ui.fecharFolha(); J.ui.toast(editando ? "Alterado" : "Lançado");
    };
    J.ui.abrirFolha(editando ? "Lançamento" : "Novo lançamento", f);
    if (!editando && !l.valor) setTimeout(() => valor.focus(), 250);
  }
  function abrirItem(qual, x) {
    x = x || {}; const editando = !!x.id; const ehRenda = qual === "rendas";
    const f = el("form", { class: "form", autocomplete: "off" });
    const nome = el("input", { type: "text", value: x.nome || "", placeholder: ehRenda ? "Ex.: Salário" : "Ex.: Convênio", required: true, maxlength: 60 });
    const valor = el("input", { type: "text", inputmode: "decimal", value: x.valor != null ? String(x.valor).replace(".", ",") : "", placeholder: "0,00" });
    const sempre = el("input", { type: "checkbox" }); sempre.checked = true;
    const aviso = el("p", { class: "alerta", hidden: true });
    f.append(campo(ehRenda ? "Nome" : "Conta", nome), campo("Valor (R$)", valor), el("label", { class: "linha-check" }, sempre, el("span", { text: "Valer também para os próximos meses" })), aviso);
    const botoes = el("div", { class: "botoes" });
    const nomeAnt = x.nome;
    const noModelo = (fn) => { if (!sempre.checked) return; const c = F.cfg(); fn(c[qual]); F.salvarCfg(c); };
    if (editando) botoes.append(botaoApagar(() => {
      F.alterarPlano(mesSel, (p) => { p[qual] = p[qual].filter((y) => y.id !== x.id); });
      noModelo((l) => { const i = l.findIndex((y) => sa(y.nome) === sa(nomeAnt)); if (i >= 0) l.splice(i, 1); });
      J.ui.fecharFolha(); J.ui.toast("Removida");
    }));
    botoes.append(el("button", { class: "btn primario", type: "submit", text: editando ? "Salvar" : "Adicionar" }));
    f.append(botoes);
    f.onsubmit = (e) => {
      e.preventDefault(); const n = nome.value.trim(), v = F.num(valor.value);
      if (!n) { aviso.hidden = false; aviso.textContent = "Dê um nome."; return; }
      if (!(v >= 0)) { aviso.hidden = false; aviso.textContent = "Digite o valor."; return; }
      F.alterarPlano(mesSel, (p) => { if (editando) { const y = p[qual].find((z) => z.id === x.id); if (y) { y.nome = n; y.valor = v; } } else p[qual].push(Object.assign({ id: J.uid(), nome: n, valor: v }, ehRenda ? {} : { pago: false })); });
      noModelo((l) => { const i = l.findIndex((y) => sa(y.nome) === sa(nomeAnt || n)); if (i >= 0) l[i] = { nome: n, valor: v }; else l.push({ nome: n, valor: v }); });
      J.ui.fecharFolha(); J.ui.toast(editando ? "Salvo" : "Adicionada");
    };
    J.ui.abrirFolha(editando ? (ehRenda ? "Renda" : "Conta fixa") : ehRenda ? "Nova renda" : "Nova conta fixa", f);
  }
  function abrirValorEspecial(id) {
    const p = F.plano(mesSel, true), alvo = id === "cartao" ? p.cartao : p.poupanca;
    const f = el("form", { class: "form", autocomplete: "off" });
    const valor = el("input", { type: "text", inputmode: "decimal", value: String(alvo.valor || 0).replace(".", ","), placeholder: "0,00" });
    const sempre = el("input", { type: "checkbox" }); sempre.checked = id === "poupanca";
    f.append(campo(id === "cartao" ? "Valor da fatura (R$)" : "Quanto guardar neste mês (R$)", valor), el("label", { class: "linha-check" }, sempre, el("span", { text: "Valer também para os próximos meses" })),
      el("p", { class: "fraco fn-dica", text: id === "cartao" ? "A fatura muda todo mês: atualize quando ela fechar." : "Esse valor sai do que sobra para gastar, como na planilha." }),
      el("div", { class: "botoes" }, el("button", { class: "btn primario", type: "submit", text: "Salvar" })));
    f.onsubmit = (e) => {
      e.preventDefault(); const v = F.num(valor.value) || 0;
      F.alterarPlano(mesSel, (q) => { (id === "cartao" ? q.cartao : q.poupanca).valor = v; });
      if (sempre.checked) { const c = F.cfg(); c[id] = v; F.salvarCfg(c); }
      J.ui.fecharFolha(); J.ui.toast("Salvo");
    };
    J.ui.abrirFolha(id === "cartao" ? "Fatura do cartão" : "Poupança", f);
  }
  async function importarArquivo(arq) {
    let lidos;
    try { lidos = await F.lerXlsx(await arq.arrayBuffer()); }
    catch (e) { console.warn(e); J.ui.toast(e && e.message && /planilha|abas/.test(e.message) ? e.message : "Não consegui ler esse arquivo, senhor."); return; }
    if (!lidos.length) { J.ui.toast("Não achei meses nessa planilha, senhor."); return; }
    lidos.sort((a, b) => a.mes.localeCompare(b.mes));
    const corpo = el("div", { class: "form" },
      el("p", { class: "fn-dica", text: `Encontrei ${lidos.length} ${lidos.length === 1 ? "mês" : "meses"} na planilha:` }),
      el("div", { class: "grupo" }, ...lidos.map((x) => el("div", { class: "linha" }, el("div", { class: "rot" }, F.nomeMes(x.mes),
        el("small", { text: `Renda ${F.brl(soma(x.rendas))} · ${x.fixas.length} contas fixas · ${x.gastos.length} gastos (${F.brl(soma(x.gastos))})` }))))),
      el("p", { class: "fraco fn-dica", text: "O plano desses meses e os gastos que vieram da planilha são substituídos. O que o senhor lançou à mão aqui no Jarbas continua. O último mês vira o padrão para os próximos." }),
      el("div", { class: "botoes" }, el("button", { class: "btn primario", type: "button", text: "Importar", onclick: () => {
        F.aplicarImportacao(lidos); mesSel = F.mesAtual(); aba = "resumo"; J.store.set("fin.aba", aba); J.ui.fecharFolha(); F.render(); J.ui.toast("Planilha importada");
      } })));
    J.ui.abrirFolha("Importar planilha", corpo);
  }
  F.abrirLanc = abrirLanc;
})(window.J);
