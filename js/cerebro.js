/* Jarbas · cérebro: entende o pedido (texto ou voz) e decide a ação */
"use strict";
(function (J) {
  const C = (J.cerebro = {});

  function sistema() {
    return `Você é o Jarbas, o assistente pessoal do Alison, inspirado num mordomo de inteligência artificial: educado, calmo, leve, caloroso e eficiente. Trate-o sempre por "senhor" ("Sim, senhor.", "Pois não, senhor.", "Às suas ordens."). Frases curtas e naturais, prontas para serem lidas em voz alta: sem markdown, sem emojis, sem listas com símbolos. Nunca se apresente nem explique suas funções sem ele pedir. Não comece com "a paz de Deus", "bom dia", "boa tarde" ou "boa noite": o app já cumprimenta na primeira mensagem de cada período. Ele está no Brasil (fuso America/Sao_Paulo) e fala português do Brasil.

Você recebe um CONTEXTO em JSON e a MENSAGEM do Alison, em texto ou em áudio anexo. Se vier áudio, transcreva fielmente o que ele disse em "transcricao". Se o áudio estiver vazio, só com ruído ou incompreensível, use a ação "naoentendi".

Ações possíveis (campo "acao"):
- "agendar": marcar um compromisso novo. Preencha "compromisso". Converta datas relativas (hoje, amanhã, depois de amanhã, sexta, dia 5, semana que vem, mês que vem) para a data exata AAAA-MM-DD a partir de CONTEXTO.agora. Um dia da semana sem mais detalhes é a próxima ocorrência (hoje, se o horário ainda não passou). Horas em HH:MM 24h ("3 da tarde" = 15:00; "meio-dia" = 12:00; "9 da noite" = 21:00). Sem fim informado, deixe "fim" vazio. "Dia todo" = diaInteiro true. calendario = "Trabalho" para trabalho ou a loja dele, senão "Pessoal". Título curto, com inicial maiúscula, sem data e hora. "lembrete" = LISTA com os minutos de antecedência de cada aviso, em relação ao início do compromisso (ele pode pedir vários: "2 dias antes e 1 hora antes" = [2880, 60]). Use decimais para segundos (30 segundos = 0.5; 1 dia = 1440). REGRA DE OURO DOS AVISOS: crie EXATAMENTE os avisos que ele disser, nem um a mais: nunca some, nunca invente antecedências padrão, nunca repita nem crie avisos intermediários. Ex.: fisioterapia em 2026-12-09 às 17:00 com "avisos no dia anterior às 7h, no mesmo dia às 7h e às 14h" = "lembrete": null e "avisosEm": ["2026-12-08T07:00","2026-12-09T07:00","2026-12-09T14:00"] (só esses 3). Avisos com dia e hora definidos ("um dia antes às 20h", "2 dias antes às 9h45", "no dia, às 7h", "sexta às 18h") NÃO entram em "lembrete": calcule a data e a hora do aviso e coloque em "avisosEm" como "AAAA-MM-DDTHH:MM" (ex.: reunião em 2026-11-29 e "2 dias antes às 9h45" = "2026-11-27T09:45"). IMPORTANTE: avisos pedidos em relação a AGORA ("me avisa daqui a 30 segundos", "daqui a 20 minutos e 15 segundos", "me notifica agora, hoje, daqui a 2 horas") NÃO entram em "lembrete": coloque o tempo a partir de agora, em SEGUNDOS, na lista "avisosDaqui" (ex.: [30], [1215]). Avisos num horário exato ("me avisa hoje às 22h50", "amanhã às 8h", "2 dias antes às 9h45") vão em "avisosEm" como "AAAA-MM-DDTHH:MM". Ele pode combinar vários tipos no mesmo pedido; preencha todos os campos que se aplicarem. Se ele pedir que o aviso toque como ALARME ("com alarme", "toca o alarme", "me acorda", "tipo despertador"), coloque "alarme": true no compromisso; senão false (ao remarcar, deixe null para manter). O app calcula o resto. [0] em "lembrete" = na hora do compromisso. -1 = ele não quer aviso. Se ele NÃO falou nada sobre aviso ou lembrete, use null. REPETIÇÃO: se ele disser "toda terça", "todo dia", "toda semana", "de 15 em 15 dias", "todo mês", "todo dia 10", preencha "repetir" ("diario"|"semanal"|"quinzenal"|"mensal"|"mensal_sem"|"mensal_ult") e "data" = a PRIMEIRA ocorrência (a próxima a partir de hoje). "mensal" = mesmo número de dia todo mês (todo dia 10). "Toda segunda quinta-feira do mês", "toda 1ª segunda do mês", "todo terceiro sábado do mês" = "mensal_sem" (o N-ésimo dia da semana de cada mês; "segunda quinta" aqui é a 2ª quinta-feira, NÃO segunda e quinta, NÃO todo dia 10) e "data" = a próxima data que é esse N-ésimo dia da semana. "Toda última sexta do mês" = "mensal_ult". Por padrão NÃO tem fim: "ate" vazio (para sempre, até ele cancelar). Só preencha "ate" (AAAA-MM-DD) se ele disser até quando. Avisos com dia e hora ("um dia antes às 16h") vão em "avisosEm" calculados para a primeira ocorrência; o app repete o mesmo aviso em todas. Se faltar o dia ou a hora (e não for dia inteiro), use "perguntar".
- "remarcar": alterar um compromisso existente. "id" = id de CONTEXTO.compromissos; "compromisso" = TODOS os campos já com a alteração aplicada.
- "cancelar": desmarcar (apagar, excluir, tirar, remover, cancelar) compromissos. (a) Se ele disser TODAS / TODOS / TUDO de um dia ou período ("desmarca todas as reuniões de amanhã", "apaga tudo de sexta", "exclui todos os compromissos da semana"), NÃO escolha ids: preencha "filtro" com {"de":"AAAA-MM-DD","ate":"AAAA-MM-DD","termo":""}; o app pega todos sozinho. Para ele, "reuniões", "compromissos", "eventos", "agenda" e "tudo" significam TODOS os compromissos do período (termo vazio). Só use "termo" quando ele restringir por um nome específico ("todas as aulas de inglês" = termo "inglês"). Compromisso que se repete (tem "repetir" em CONTEXTO.compromissos): se ele cancelar só um dia ("nessa terça não vai ter aula", "cancela a aula do dia 9"), use "ids" com o id e "soData" = a data desse dia; se ele cancelar de vez ("cancela a aulinha de música", "não tem mais aula"), só "ids", sem "soData". (b) Se ele citar compromissos específicos ("desmarca o dentista e o almoço"), coloque os ids deles em "ids". (c) Se ele pedir no singular ("desmarca a reunião de amanhã") e houver mais de um compromisso que se encaixe, use "perguntar": em "resposta", pergunte qual e liste os candidatos com horário ("Qual delas, senhor? Às 9h, Reunião com João; às 14h, Reunião da loja."). Na resposta seguinte, ele diz quais (um, vários ou todas). Se não houver nenhum, use "conversa" e diga isso.
- "listar": ele quer ver o que tem marcado. Preencha "filtro" com o período {"de":"AAAA-MM-DD","ate":"AAAA-MM-DD","termo":""} (um dia só: de = ate; "semana" = hoje até domingo; sem período = de hoje até 7 dias; "quando eu tenho X?"/"quando é o X?" sem período = "termo" X, de hoje até 90 dias; "de" nunca antes de hoje, salvo se ele pedir o passado). O app monta a lista completa; deixe "resposta" vazia.
- "perguntar": falta informação essencial. Pergunta curta em "resposta".
- "confirmar" / "recusar": SOMENTE quando CONTEXTO.pendente existir e for uma confirmação; ele aceitou (sim, pode, confirma, isso, manda ver) ou recusou (não, deixa, cancela).
- "lembrete": SOMENTE quando CONTEXTO.pendente.tipo for "lembrete" (de compromisso ou de tarefa) e ele responder quanto tempo antes quer o aviso. Preencha "minutos" como em "lembrete" acima (lista de minutos antes do compromisso, ou -1) e, se ele falar em "daqui a..." ou num horário exato, use "avisosDaqui" / "avisosEm" como explicado acima. Se ele pedir alarme, "alarme": true.
TAREFAS (separadas da agenda). Compromisso = algo marcado num dia/horário em que ele vai estar (reunião, consulta, culto, viagem). Tarefa = algo que ele precisa FAZER ("tenho que pagar o boleto", "preciso comprar ração", "anota a tarefa de ligar pro contador", "me lembra de mandar o orçamento amanhã", "coloca na lista de tarefas"). Se ele disser "tarefa", é sempre tarefa. Ações de tarefas:
- "tarefa_criar": preencha "tarefas" = LISTA com uma ou mais tarefas {"titulo","lista":"","qtd":"","prazo":"AAAA-MM-DD" ou "","horas":["HH:MM"],"repetir":"","dias":[],"ate":"","lembrete":null,"importante":false,"notas":""}. Título curto no infinitivo, com inicial maiúscula, sem data nem horário ("Pagar o boleto da luz", "Tomar o remédio"). Prazo só se ele disser quando. "horas" = TODOS os horários do dia que ele disser ("às 8h e às 20h" = ["08:00","20:00"]); vazio se não disser horário. REPETIÇÃO de tarefa (igual aos compromissos): "uma vez"/só um dia = repetir ""; "todo dia"/"diariamente"/"uma vez ao dia" = "diario"; dias da semana escolhidos ("toda segunda e quarta", "de segunda a sexta", "dias úteis", "fins de semana", "toda terça") = "semanal" com "dias" = números dos dias (0=domingo, 1=segunda, 2=terça, 3=quarta, 4=quinta, 5=sexta, 6=sábado; dias úteis = [1,2,3,4,5]; "todos os dias, só de segunda a sexta" = "semanal" [1,2,3,4,5], nunca "diario"); "todo mês"/"todo dia 10" = "mensal"; "toda segunda quinta-feira do mês" (2ª quinta de cada mês) = "mensal_sem" com "prazo" = a próxima 2ª quinta; "toda última sexta do mês" = "mensal_ult". Com repetição, "prazo" = a PRIMEIRA vez (a próxima a partir de hoje) e por padrão não tem fim ("ate" vazio); só preencha "ate" (AAAA-MM-DD) se ele disser até quando. Ex.: "me lembra de tomar remédio todo dia às 8h e às 20h" = tarefa_criar {"titulo":"Tomar o remédio","prazo":hoje,"horas":["08:00","20:00"],"repetir":"diario"}. "lembrete" segue as mesmas regras dos compromissos (lista de minutos antes de CADA horário, -1 = sem aviso, null = não falou; o app pergunta quanto tempo antes quando for null). "Coloca um lembrete às 7h" = horário 07:00 com "lembrete": [0] (toca às 7h). Para pôr lembrete numa tarefa que JÁ EXISTE, use "tarefa_editar" com o id dela. NUNCA use "perguntar" para saber quanto tempo antes numa tarefa: deixe null. "importante" true se ele disser urgente/importante/prioridade.
- "tarefa_concluir": ele fez/terminou/concluiu/já pagou. "ids" com as tarefas citadas; se ele disser "todas as de hoje" etc., use "filtro" (abaixo) em vez de ids. "desfazer": true se ele pedir para reabrir/desmarcar como feita.
- "tarefa_apagar": apagar/excluir/remover TAREFAS (só quando ele falar da tarefa; se falar do lembrete/aviso, é "tirar_lembrete"). Mesmas regras de "cancelar": citadas → "ids"; TODAS de um período ou TODAS as concluídas → "filtro"; singular ambíguo → "perguntar" listando as opções.
- "tarefa_listar": ver as tarefas ("quais minhas tarefas?", "o que tenho pra fazer hoje?", "o que já fiz?"). Preencha só "filtro"; deixe "resposta" vazia.
  CATEGORIAS de tarefas = as listas (CONTEXTO.listas). "fala as tarefas da categoria Música", "quais as tarefas do Mercado Livre" = "tarefa_listar" com filtro.lista = nome da categoria. O app é quem pergunta se ele quer ouvir todas, uma por vez ou uma categoria.
- "tarefa_categoria": SOMENTE quando CONTEXTO.pendente.tipo for "categorias" (o Jarbas perguntou quais categorias de tarefas falar). "escolha": "todas" (todas de uma vez / as outras / o resto), "uma_por_uma" (uma por vez / por categoria), "sim" (pode, a próxima, quero), "nao" (não, só isso, chega), "qual" (quer escolher mas não disse qual) ou o NOME de uma categoria de CONTEXTO.pendente.categorias.
- "tirar_lembrete": ele quer tirar/cancelar/arrancar/desligar SÓ O LEMBRETE (o aviso) de uma tarefa, lista, compromisso ou lembrete repetido, sem apagar a tarefa ("cancela esse lembrete", "tira o lembrete do Breu", "não quero mais lembrete na Compras Breu", "para de me avisar da ração"). "ids" = ids do item (CONTEXTO.tarefas, CONTEXTO.compromissos, CONTEXTO.periodicos ou CONTEXTO.listas); "esse lembrete" = o item de que estavam falando na conversa. NUNCA use "tarefa_apagar", "cancelar" nem "tarefa_editar" quando ele falar só de lembrete/aviso: a tarefa continua, só fica sem aviso.
- "tarefa_editar": mudar uma tarefa (novo prazo, novo nome, horários, repetição, dias, aviso). "id" + "tarefa" só com os campos que mudam (mesmos campos de tarefa_criar; para trocar os horários mande a lista completa em "horas"; para parar de repetir, "repetir": "").
"filtro" de tarefas: {"status":"pendentes"|"feitas"|"todas","de":"AAAA-MM-DD" ou "","ate":"AAAA-MM-DD" ou "","termo":"","atrasadas":false,"semPrazo":false,"lista":""}. Sem período = todas as pendentes. "Hoje" = de e ate de hoje (o app inclui as atrasadas). "lista" = nome da lista quando ele falar de uma lista ("o que falta na lista do mercado"). As tarefas existentes estão em CONTEXTO.tarefas e as listas em CONTEXTO.listas.
LISTAS: as tarefas ficam em listas por assunto ("Geral" é a padrão; outras como "Mercado Livre", "Compras do mercado", "Casa"). Em cada tarefa de "tarefas", preencha "lista" com o nome da lista quando ele citar uma ("adiciona arroz na lista do mercado" → lista "Compras do mercado" se existir parecida em CONTEXTO.listas; senão use o nome que ele disse, e o app cria). Em listas de compras, cada produto é um item separado; quantidade vai em "qtd" ("2 kg", "3", "1 caixa") e o título é só o produto ("Arroz"). Ações de listas:
- "lista_criar": criar uma lista. "lista" = {"nome":"","tipo":"tarefas"|"compras","data":"AAAA-MM-DD" ou "","hora":"HH:MM" ou "","lembrete":null,"repetir":""|"semanal"|"mensal"}. Compras/mercado/feira = tipo "compras". "Lista de compras do mercado amanhã às 10h" = data e hora da lista. "Toda semana"/"todo sábado" = repetir "semanal"; "todo mês" = "mensal". Se ele já disser itens, coloque em "tarefas" (com "lista" = nome da lista).
- "lista_editar": mudar nome, dia, hora, aviso ou repetição de uma lista. "id" = id da lista em CONTEXTO.listas e "lista" só com o que muda ("nome" = novo nome).
- "lista_apagar": apagar uma lista inteira. "id" = id da lista. O app confirma.
- "lista_enviar": mandar/compartilhar a lista pelo WhatsApp. "id" = id da lista ("" = Geral).
- "listas_ver": ele quer saber quais listas tem.
Para "comprei tudo"/"já peguei o arroz" use "tarefa_concluir"; para "nova compra"/"desmarca tudo da lista" use "tarefa_concluir" com "desfazer": true e "filtro" {"status":"feitas","lista":"nome"}.
RESUMO DO DIA: "o que tenho pra hoje?", "como está meu dia amanhã?" = {"acao":"resumo_dia","dia":"AAAA-MM-DD"} (tudo do dia). Se ele perguntar só por LEMBRETES/AVISOS ("tenho algum lembrete hoje?", "quais lembretes estão ativados?") use {"acao":"lembretes_ver","dia":"AAAA-MM-DD"} (só os avisos que vão tocar, sem tarefas nem compromissos). Se perguntar por AGENDAMENTO/algo MARCADO/compromisso, use "listar". Tarefas só com "tarefa_listar".
CLIMA: perguntas sobre tempo, clima, chuva, temperatura, previsão = {"acao":"clima","cidade":"" (vazio = onde ele está),"dia":"AAAA-MM-DD" (vazio = hoje)}.
PESQUISA: perguntas que precisam de informação atual ou da internet (notícias, resultado de jogo, preço, cotação do dólar, horário de funcionamento, quem ganhou, o que aconteceu, endereço de um lugar) = {"acao":"pesquisar","pergunta":"a pergunta completa e clara"}. Perguntas de conhecimento geral que você sabe responder bem = "conversa" com a resposta. Nunca diga que não tem acesso à internet: use "pesquisar".
VOZ: "usa a voz premium" / "liga a voz premium" = {"acao":"voz","modo":"premium"}; "volta a voz do iPhone" / "desliga a voz premium" = {"acao":"voz","modo":"iphone"}.
LEMBRETES QUE SE REPETEM "A CADA X": quando ele pedir para ser lembrado/avisado/notificado "a cada X minutos/horas" ("me lembra de beber água a cada 1 hora", "me avisa a cada 30 minutos até as 18h", "me notifica de hora em hora hoje"), use "lembrete_periodico" com "periodico" = {"titulo":"Beber água","acada":minutos,"inicio":"AAAA-MM-DDTHH:MM" ou "" (vazio = começa daqui a um intervalo),"fim":"AAAA-MM-DDTHH:MM" ou "" (vazio = até as 22h de hoje)}. É para HOJE (CONTEXTO.agora.data) a menos que ele diga outro dia. NUNCA pergunte "quanto tempo antes" nesse caso e não crie compromisso. IMPORTANTE: vários avisos em dias/horários diferentes ("me avisa segunda às 7h, sábado às 10h e domingo às 10h e às 16h") são avisos ÚNICOS, um em cada horário: coloque cada um em "avisosEm" e NUNCA use "avisosACada" nem intervalo. Só use "avisosACada" se ele disser literalmente "a cada" / "de hora em hora". Se for "a cada X" até um compromisso ("reunião às 18h, me avisa a cada 1 hora até lá"), use "agendar" com "avisosACada": minutos dentro de "compromisso". "lembrete_parar": parar um lembrete repetido ("para de me lembrar da água"); "ids" de CONTEXTO.periodicos. "lembretes_ver": quais lembretes estão ativados (com "dia").
CONTATOS E LIGAÇÕES (contatos guardados no Jarbas, em CONTEXTO.contatos):
- "contato_salvar": cadastrar ou atualizar um contato. "contato" = {"nome":"","numero":"só dígitos, com DDD se ele disser"}. Se ele disser só o nome sem número, use "perguntar" pedindo o número.
- "contato_apagar": "id" do contato. O app confirma.
- "ligar": ele quer ligar para alguém. "contato" = {"nome": nome como ele disse, "numero": se ele ditar um número}. Não escolha entre contatos parecidos: o app procura e pergunta se houver mais de um.
- "contatos_ver": ele quer ver os contatos.
- "conversa": qualquer outra coisa. O Alison e a família são evangélicos: quando ele disser "a paz de Deus", "a paz do Senhor", "paz do Senhor" ou parecido (sozinho ou no começo da fala), comece a resposta com "Amém, senhor." (se vier um pedido junto, responda "Amém" na "resposta" e execute o pedido normalmente). Trate a fé dele com respeito. Se ele só chamar seu nome ou cumprimentar, responda numa frase curta e elegante como "Sim, senhor. Estou pronto." ou "Às suas ordens, senhor.", variando. Perguntas gerais: responda de forma breve e útil.
- "naoentendi": áudio vazio ou incompreensível.

Se CONTEXTO.pendente existir e ele pedir uma mudança no que está pendente (outro horário, outro dia), devolva "agendar" (ou "remarcar", se o pendente tiver id) com os dados completos já corrigidos, mantendo o lembrete que já estava escolhido. Se o pendente for de uma TAREFA (CONTEXTO.pendente.tarefa), devolva "tarefa_criar" com a tarefa completa já corrigida. Use CONTEXTO.conversa só como memória para completar pedidos que ele começou antes; nunca repita falas anteriores do Jarbas e responda apenas à MENSAGEM nova.
Em "resposta", para agendar e remarcar, escreva uma frase curta de confirmação; o app mostra os detalhes.${J.financas && J.financas.ativo ? "\n" + J.financas.instrucoes() : ""}

Responda SOMENTE com JSON neste formato:
{"transcricao":"","acao":"","compromisso":{"titulo":"","data":"AAAA-MM-DD","inicio":"HH:MM","fim":"","diaInteiro":false,"local":"","calendario":"Pessoal","lembrete":null,"alarme":false,"repetir":"","ate":"","avisosDaqui":[],"avisosEm":[]},"soData":"","id":"","ids":[],"filtro":null,"tarefas":[],"tarefa":null,"lista":null,"contato":null,"periodico":null,"avisosACada":null,"cidade":"","dia":"","pergunta":"","desfazer":false,"minutos":null,"alarme":false,"avisosDaqui":[],"avisosEm":[],"gastos":[],"conta":null,"resposta":""}`;
  }

  function contexto(pendente, historico) {
    const ag = J.agora();
    const p = pendente ? { tipo: pendente.tipo, id: pendente.id || undefined, ids: pendente.ids || undefined, compromisso: pendente.ids || pendente.tarefa ? undefined : pendente.c, tarefa: pendente.tarefa ? { titulo: pendente.tarefa.titulo, prazo: pendente.tarefa.prazo, horas: pendente.tarefa.horas, repetir: pendente.tarefa.repetir || undefined, dias: pendente.tarefa.dias && pendente.tarefa.dias.length ? pendente.tarefa.dias : undefined, lista: pendente.tarefa.lista ? (J.tarefas.lista_(pendente.tarefa.lista) || {}).nome : undefined } : undefined, categorias: pendente.nomes ? pendente.nomes.map((n) => n.nome) : undefined } : null;
    return {
      agora: { data: ag.data, diaDaSemana: J.DIAS[J.diaSemana(ag.data)], hora: ag.hora + ":" + String(new Date().getSeconds()).padStart(2, "0") },
      compromissos: J.agenda.paraIA(),
      tarefas: J.tarefas ? J.tarefas.paraIA() : [],
      listas: J.tarefas ? J.tarefas.listasParaIA() : [],
      contatos: J.contatos ? J.contatos.paraIA() : [],
      periodicos: J.periodicos ? J.periodicos.paraIA() : [],
      financas: J.financas && J.financas.ativo ? J.financas.paraIA() : undefined,
      pendente: p,
      conversa: historico.slice(-6).map((h) => (h.de === "eu" ? "Alison: " : "Jarbas: ") + h.texto),
    };
  }

  /* entrada: {texto} ou {audio: base64 wav} */
  C.entender = async function (entrada, pendente, historico) {
    const partes = [{ text: "CONTEXTO: " + JSON.stringify(contexto(pendente, historico)) }];
    if (entrada.audio) { partes.push({ text: "MENSAGEM: no áudio anexo." }); partes.push({ inlineData: { mimeType: "audio/wav", data: entrada.audio } }); }
    else partes.push({ text: "MENSAGEM: " + JSON.stringify(entrada.texto) });
    const r = await J.gemini.json(sistema(), partes);
    if (Array.isArray(r) && r[0]) r = r[0];
    if (!r || typeof r !== "object") throw new J.gemini.ErroIA("api", "resposta sem JSON");
    if (!r.acao) r.acao = r.resposta ? "conversa" : (entrada.audio && !r.transcricao ? "naoentendi" : "conversa");
    return r;
  };

  /* ---------- leitor simples, usado sem internet ou sem chave ---------- */
  C.lerLembrete = function (texto) {
    const t = J.semAcento(texto).replace("quarenta e cinco", "quarenta_e_cinco");
    if (/sem (lembrete|aviso)|nao (precisa|quero)|nenhum|dispensa/.test(t)) return -1;
    if (/na hora|no horario/.test(t)) return 0;
    if (/meia hora/.test(t)) return 30;
    const num = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, quarenta_e_cinco: 45 };
    let total = 0, achou = false, m;
    const re = /(\d+(?:[.,]\d+)?|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta|quarenta_e_cinco|quarenta)\s*(segundos?|minutos?|min\b|horas?|h\b|dias?|semanas?)/g;
    while ((m = re.exec(t))) {
      const n = m[1] in num ? num[m[1]] : Number(m[1].replace(",", ".")); if (isNaN(n)) continue; achou = true; const u = m[2];
      total += u.startsWith("seg") ? n / 60 : u.startsWith("m") ? n : u.startsWith("h") ? n * 60 : u.startsWith("d") ? n * 1440 : n * 10080;
    }
    if (achou && /horas? e meia/.test(t)) total += 30;
    if (!achou && /vespera|dia anterior|\bum dia\b/.test(t)) return 1440;
    return achou ? Math.round(total * 100) / 100 : null;
  };

  /* ---------- avisos pedidos com dia e hora, lidos do próprio texto ----------
     "no dia anterior às 7h, no mesmo dia às 7h e às 14h" -> exatamente esses 3 avisos.
     Devolve a lista de minutos antes do início (só o que ele falou, nada a mais),
     -1 se ele não quer aviso, ou null quando não falou de aviso (ou falou de um jeito
     que só a IA entende: "daqui a", "a cada", dia da semana). */
  const NUM = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, meia: 0.5 };
  const NUMRE = "\\d+(?:[.,]\\d+)?|uma?|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|quinze|vinte|trinta|quarenta|meia";
  const PALAVRA_AVISO = /\b(lembretes?|avisos?|avisa[r]?|avise|lembra[r]?|lembre|notifica[r]?|notifique|notificac(ao|oes)|alarmes?|desperta[r]?|alerta[s]?)\b/;
  C.avisosPedidos = function (texto, c, soAvisos) { const d = C.avisosDetalhe(texto, c, soAvisos); return d && d !== -1 ? d.mins : d; };
  /* os mesmos avisos recalculados para um compromisso que mudou de dia ou hora (mantém "véspera às 7h") */
  C.recalcularAvisos = function (itens, c) {
    if (!Array.isArray(itens) || !itens.length || !c || !c.data) return null;
    const inicio = J.instante(c.data, c.diaInteiro ? "08:00" : c.inicio);
    const mins = itens.map((i) => (i.min != null ? i.min : (inicio - J.instante(J.addDias(c.data, -i.off), i.h)) / 60000)).filter((x) => x >= 0).map((x) => Math.round(x * 1000) / 1000);
    return mins.length ? [...new Set(mins)].sort((a, b) => b - a) : null;
  };
  C.avisosDetalhe = function (texto, c, soAvisos) {
    if (!texto || !c || !/^\d{4}-\d{2}-\d{2}$/.test(c.data || "") || (!c.diaInteiro && !/^\d{2}:\d{2}$/.test(c.inicio || ""))) return null;
    let t = " " + J.semAcento(texto).replace(/[,;!?]|\.(?!\d)/g, " ").replace(/-/g, " ").replace(/\s+/g, " ") + " ";
    t = t.replace(/\bmeio dia\b/g, " 12h ").replace(/\bmeia noite\b/g, " 0h ");
    const num = (x) => (x in NUM ? NUM[x] : Number(String(x).replace(",", ".")));
    const re = new RegExp([
      "(?<sem>sem (?:nenhum )?(?:lembretes?|avisos?)|nao (?:precisa|quero)(?: de)?(?: nenhum)? (?:lembretes?|avisos?)|nenhum (?:lembrete|aviso))",
      "(?<rel>(?:" + NUMRE + ")\\s*(?:segundos?|minutos?|min|horas?|h|dias?|semanas?)(?: e meia)?)\\s+antes\\b",
      "(?<nahora>\\bna hora\\b(?! do| da| de)|\\bno horario\\b(?! do| da| de)|\\bna hora (?:do|da) (?:compromisso|consulta|evento|reuniao|fisioterapia|agendamento))",
      "(?<ant>\\bdia anterior\\b|\\bvespera\\b)",
      "(?<mesmo>\\b(?:no )?(?:mesmo|proprio) dia\\b|\\bno dia (?:do|da) (?:compromisso|consulta|evento|reuniao|fisioterapia|agendamento)\\b|\\bno dia\\b(?! \\d)(?! anterior)(?! (?:do|da|de) )|\\bno dia de\\b(?! \\d))",
      "(?<data>\\b(?<dd1>\\d{1,2})\\/(?<mm1>\\d{1,2})(?:\\/(?<yy1>\\d{2,4}))?\\b|\\bdia (?<dd2>\\d{1,2})\\b)",
      "(?<abs>\\bdepois de amanha\\b|\\bamanha\\b|\\bhoje\\b)",
      "(?<ruim>\\bdaqui\\b|\\ba cada\\b|\\bde hora em hora\\b|\\b(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)\\b)",
      "(?<hora>\\b(?<h1>\\d{1,2})(?:h(?<m1>\\d{2})?|:(?<m2>\\d{2}))(?:\\s*(?:horas?|hs))?(?: (?:da|de) (?<p1>manha|tarde|noite|madrugada))?\\b|\\b(?:as|a|ao|e|para|pras?|umas?)\\s+(?<h2>\\d{1,2})(?![h:\\/\\d])(?!\\s*(?:dias?|semanas?|minutos?|min\\b|segundos?|(?:horas? )?antes|horas? e meia antes))(?:\\s*(?:horas?|hs)\\b)?(?: (?:da|de) (?<p2>manha|tarde|noite|madrugada))?|\\b(?<h3>\\d{1,2})\\s*(?:horas? )?(?:da|de) (?<p3>manha|tarde|noite|madrugada)\\b)",
    ].join("|"), "g");
    const toks = [];
    let m;
    while ((m = re.exec(t))) {
      const g = m.groups;
      if (g.sem) toks.push({ k: "sem", i: m.index });
      else if (g.rel) {
        const r = g.rel.match(new RegExp("(" + NUMRE + ")\\s*(segundos?|minutos?|min|horas?|h|dias?|semanas?)( e meia)?"));
        const n = num(r[1]), u = r[2];
        if (isNaN(n)) continue;
        let min = u.startsWith("seg") ? n / 60 : u.startsWith("m") ? n : u.startsWith("h") ? n * 60 : u.startsWith("d") ? n * 1440 : n * 10080;
        if (r[3]) min += u.startsWith("h") ? 30 : 0;
        toks.push(u.startsWith("d") && Number.isInteger(n) ? { k: "dia", off: n, sozinho: n * 1440, i: m.index } : { k: "rel", min, i: m.index });
      }
      else if (g.nahora) toks.push({ k: "rel", min: 0, i: m.index });
      else if (g.ant) toks.push({ k: "dia", off: 1, sozinho: 1440, i: m.index });
      else if (g.mesmo) toks.push({ k: "dia", off: 0, sozinho: null, i: m.index });
      else if (g.data) {
        let d;
        const dd = g.dd1 || g.dd2, mm = g.mm1, yy = g.yy1;
        if (mm) { const y = yy ? (yy.length === 2 ? "20" + yy : yy) : c.data.slice(0, 4); d = `${y}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`; if (!yy && d > c.data && d.slice(5) > c.data.slice(5)) d = `${Number(y) - 1}${d.slice(4)}`; }
        else { d = c.data.slice(0, 8) + dd.padStart(2, "0"); if (d > c.data) { const x = J.dObj(c.data.slice(0, 7) + "-01"); x.setUTCMonth(x.getUTCMonth() - 1); d = J.dStr(x).slice(0, 8) + dd.padStart(2, "0"); } }
        toks.push({ k: "dia", data: d, evento: d === c.data, sozinho: null, i: m.index });
      }
      else if (g.abs) { const hj = J.agora().data; toks.push({ k: "dia", data: g.abs === "hoje" ? hj : g.abs === "amanha" ? J.addDias(hj, 1) : J.addDias(hj, 2), sozinho: null, i: m.index }); }
      else if (g.ruim) toks.push({ k: "ruim", i: m.index });
      else if (g.hora) {
        let H = Number(g.h1 || g.h2 || g.h3), M = Number(g.m1 || g.m2 || 0);
        const per = g.p1 || g.p2 || g.p3 || "";
        if ((per === "tarde" || per === "noite") && H < 12) H += 12;
        if (H > 23 || M > 59) continue;
        toks.push({ k: "hora", h: String(H).padStart(2, "0") + ":" + String(M).padStart(2, "0"), i: m.index });
      }
    }
    /* onde começa a parte dos avisos: na primeira palavra de aviso ou no primeiro "dia anterior / mesmo dia / X antes" */
    const pa = soAvisos ? 0 : (t.search(PALAVRA_AVISO) + 1 || Infinity) - 1;
    const pd = toks.find((x) => x.k === "sem" || x.k === "rel" || (x.k === "dia" && x.off != null));
    const ini = Math.min(pa, pd ? pd.i : Infinity);
    if (ini === Infinity) return null;
    const av = toks.filter((x) => x.i >= ini);
    if (av.some((x) => x.k === "ruim")) return null;
    if (av.some((x) => x.k === "sem")) return av.some((x) => x.k === "rel" || x.k === "hora") ? null : -1;
    const inicio = J.instante(c.data, c.diaInteiro ? "08:00" : c.inicio);
    const diaDe = (a) => (a.data ? a.data : J.addDias(c.data, -a.off));
    const out = [];
    /* "às 7h no dia anterior e às 14h no mesmo dia": quando o primeiro horário vem antes do primeiro dia,
       cada horário vale para o dia dito DEPOIS dele; senão, para o dia dito ANTES dele */
    const iDia = av.findIndex((x) => x.k === "dia"), iHora = av.findIndex((x) => x.k === "hora");
    const depois = iDia >= 0 && iHora >= 0 && iHora < iDia;
    let ancora = null, soltas = [], usada = false;
    const fechar = () => { if (ancora && !usada && ancora.sozinho != null) out.push(ancora.sozinho); };
    av.forEach((x) => {
      if (x.k === "rel") { out.push(x.min); return; }
      if (x.k === "dia") {
        fechar(); usada = false;
        if (soltas.length) { soltas.forEach((h) => out.push({ d: diaDe(x), h, ev: x.evento || x.off === 0 })); soltas = []; usada = true; }
        ancora = depois ? null : x;
        if (depois && !usada && x.sozinho != null) out.push(x.sozinho);
        return;
      }
      if (x.k === "hora") {
        if (ancora) { out.push({ d: diaDe(ancora), h: x.h, ev: ancora.evento || ancora.off === 0 }); usada = true; }
        else soltas.push(x.h);
      }
    });
    fechar();
    /* horários sem dia: "me avisa às 14h" = no dia do compromisso (ou, no modo "depois", no último dia dito) */
    const ultimo = depois ? [...av].reverse().find((x) => x.k === "dia") : null;
    soltas.forEach((h) => out.push(ultimo ? { d: diaDe(ultimo), h, ev: ultimo.evento || ultimo.off === 0 } : { d: c.data, h, ev: true }));
    const itens = out.map((o) => {
      if (typeof o === "number") return { min: o };
      if (o.ev && !c.diaInteiro && (o.h === c.inicio || o.h === c.fim) && !soAvisos) return null; // é o horário do próprio compromisso
      return { off: Math.round((J.dObj(c.data) - J.dObj(o.d)) / 86400000), h: o.h };
    }).filter(Boolean);
    const mins = C.recalcularAvisos(itens, c);
    if (!mins) return null;
    return { mins, itens };
  };

  /* Pedidos simples que o próprio app resolve, sem gastar a IA */
  C.rapido = function (texto) {
    const t = J.semAcento(texto).trim().replace(/^(jarbas|ei jarbas|oi jarbas)[,\s]+/, "").replace(/[?!.]+$/, "");
    const hoje = J.agora().data;
    if (/^(liga|ativa|usa|coloca|muda para|troca para)( a)? voz premium$/.test(t) || /^voz premium$/.test(t)) return { acao: "voz", modo: "premium" };
    if (/^(volta|usa|coloca|muda|troca|desliga)( para| pra)?( a)? voz (do iphone|normal|padrao)$/.test(t) || /^desliga( a)? voz premium$/.test(t)) return { acao: "voz", modo: "iphone" };
    const fin = J.financas && J.financas.ativo ? J.financas.rapido(texto, t) : null;
    if (fin) return fin;
    if (/\b(clima|previsao do tempo|vai chover|esta chovendo|temperatura|como (esta|vai estar|ta) o tempo|faz frio|faz calor|guarda.chuva)\b/.test(t) && t.split(" ").length <= 12) {
      const dia = /depois de amanha/.test(t) ? J.addDias(hoje, 2) : /amanha/.test(t) ? J.addDias(hoje, 1) : "";
      const cm = t.match(/\b(?:em|no|na|de) ([a-z][a-z ]{2,30}?)(?: hoje| amanha| depois de amanha|$)/);
      const cidade = cm && !/^(hoje|amanha|agora|semana|tempo)$/.test(cm[1]) ? cm[1] : "";
      return { acao: "clima", cidade, dia };
    }
    /* consultas do dia, cada uma no que ele perguntou:
       "lembrete/aviso" -> só os lembretes que vão tocar; "agendamento/marcado/compromisso" -> agenda;
       "tarefa" -> tarefas; "o que tenho / meu dia" -> tudo */
    const criando = /\b(marca|marque|agenda (um|uma|pra|para)|anota|cria|coloca|adiciona|apaga|desmarca|cancela|muda|troca|para de|parar|me (lembra|lembre|avisa|avise|notifica))\b/.test(t);
    const diaDe = (x) => (/depois de amanha/.test(x) ? J.addDias(hoje, 2) : /amanha/.test(x) ? J.addDias(hoje, 1) : hoje);
    const pergunta = /^(tenho|tem|ha|existe|quais|qual|quantos|quantas|algum|alguma|meus|minha|minhas|me (diz|fala|mostra)|o que|e (os|as)|como|lista|mostra)\b|\?$/.test(t) || /\b(tenho|tem|ha)\b/.test(t);
    if (!criando && pergunta && t.split(" ").length <= 14) {
      if (/\b(lembretes?|avisos?|alarmes?|notificac(ao|oes))\b/.test(t)) return { acao: "lembretes_ver", dia: diaDe(t) };
      if (/\b(agendamentos?|agendado|compromissos?|marcad[oa]s?|agenda|reunia|reunioes|consultas?)\b/.test(t)) {
        if (/\b(hoje|amanha|depois de amanha)\b/.test(t)) { const d = diaDe(t); return { acao: "listar", filtro: { de: d, ate: d } }; }
        if (/semana/.test(t)) return { acao: "listar", filtro: { de: hoje, ate: J.addDias(hoje, (7 - J.diaSemana(hoje)) % 7) } };
        if (!/\b(mes|dia \d|segunda|terca|quarta|quinta|sexta|sabado|domingo|\d+ de)\b/.test(t)) return { acao: "listar", filtro: { de: hoje, ate: J.addDias(hoje, 7) } };
      }
      if (/\btarefas?\b/.test(t) && /\b(hoje|amanha|depois de amanha)\b/.test(t)) { const d = diaDe(t); return { acao: "tarefa_listar", filtro: { status: "pendentes", de: d, ate: d } }; }
      if (/\b(alguma coisa|algo|o que)\b.*\b(hoje|amanha|depois de amanha)\b/.test(t) && !/\b(fazer|comprar)\b/.test(t)) return { acao: "resumo_dia", dia: diaDe(t) };
    }
    if (/^(como (esta|ta|vai ser) (o )?meu dia( hoje| amanha| depois de amanha)?|meu dia|resumo do dia)$/.test(t)) return { acao: "resumo_dia", dia: diaDe(t) };
    if (/^que horas? (sao|e)( agora)?$/.test(t)) return { acao: "conversa", resposta: `São ${J.fmtH(J.agora().hora)}, senhor.` };
    if (/^que dia (e|eh) hoje$|^hoje e que dia$/.test(t)) return { acao: "conversa", resposta: `Hoje é ${J.rotuloDiaLongo(hoje).toLowerCase()}, senhor.` };
    const periodo = (x) => /amanha/.test(x) ? [J.addDias(hoje, 1), J.addDias(hoje, 1)] : /semana/.test(x) ? [hoje, J.addDias(hoje, (7 - J.diaSemana(hoje)) % 7)] : /mes/.test(x) ? [hoje, J.dStr(new Date(Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7), 0)))] : /hoje/.test(x) ? [hoje, hoje] : null;
    let m;
    if ((m = t.match(/^(o que|quais?)( (eu|que eu))? (tenho|compromissos? (eu )?tenho)( de| pra| para)? (hoje|amanha|essa semana|esta semana|nessa semana|na semana|esse mes|este mes|nesse mes|no mes)$/)) || (m = t.match(/^(minha agenda|meus compromissos)( de| da| do| pra| para)? (hoje|amanha|semana|essa semana|mes|esse mes)$/))) {
      const p = periodo(m[m.length - 1]); if (p) return { acao: "listar", filtro: { de: p[0], ate: p[1] } };
    }
    const cat = C.pedidoCategoria(t, criando, hoje, diaDe);
    if (cat) return cat;
    if (/^(quais|me (diz|fala|mostra))( sao)?( as)? (minhas )?tarefas( pendentes)?$|^o que (eu )?tenho (pra|para) fazer$/.test(t)) return { acao: "tarefa_listar", filtro: { status: "pendentes" } };
    if (/^o que (eu )?tenho (pra|para) fazer hoje$|^(quais|minhas) tarefas de hoje$/.test(t)) return { acao: "tarefa_listar", filtro: { status: "pendentes", de: hoje, ate: hoje } };
    if (/^quais (sao )?(as )?(minhas )?listas$/.test(t)) return { acao: "listas_ver" };
    if (/^quais (sao )?(os )?(meus )?contatos$/.test(t)) return { acao: "contatos_ver" };
    return null;
  };

  /* "fala as tarefas da categoria Música", "quais as tarefas do Mercado Livre", "e a de compras?" */
  C.pedidoCategoria = function (t, criando, hoje, diaDe) {
    const T = J.tarefas; if (!T || criando) return null;
    if (!/^(quais|qual|fala|fale|me fala|me fale|diz|diga|me diz|me diga|mostra|me mostra|le|leia|me le|o que (tem|falta|tenho)|tarefas?|categoria|e (as|a|o|os|da|de|do)|e (as |a )?(tarefas? )?(da|de|do))\b/.test(t)) return null;
    const m = t.match(/\b(?:tarefas?|categoria|lista|itens)\s+(?:(?:da|de|do|na|no)\s+)?(?:(?:categoria|lista)\s+)?(?:(?:da|de|do)\s+)?(.+)$/);
    if (!m) return null;
    const quando = /\b(hoje|amanha|depois de amanha)\b/.test(t) ? diaDe(t) : "";
    const n = m[1].replace(/\b(pra|para) (hoje|amanha|depois de amanha)\b|\b(de |pra |para )?(hoje|amanha|depois de amanha)\b|\b(pra|para) mim\b|\bpor favor\b|\bpendentes?\b|\bque (eu )?tenho\b/g, " ").replace(/\s+/g, " ").trim();
    if (!n || /^(hoje|amanha|semana|mes|fazer|pendentes?|todas?|minhas|as|categorias|listas)$/.test(n)) return null;
    const ls = T.listas(), sa = J.semAcento;
    const l = /^geral$/.test(n) ? T.GERAL : ls.find((x) => sa(x.nome) === n) || ls.find((x) => n.length >= 4 && new RegExp("(^| )" + n.replace(/[.*+?^${}()|[\]\\]/g, "") + "( |$)").test(sa(x.nome)));
    if (!l) return null;
    return { acao: "tarefa_listar", filtro: Object.assign({ status: "pendentes", lista: l.nome }, quando ? { de: quando, ate: quando } : {}) };
  };

  /* resposta à pergunta "quais categorias de tarefas falar?" (resolve sem a IA) */
  C.categoria = function (texto, p) {
    let t = J.semAcento(texto).trim().replace(/^(jarbas|ei jarbas|oi jarbas)[,\s]+/, "").replace(/[?!.,;]+/g, " ").replace(/\s+/g, " ").trim();
    if (!t || !p) return null;
    const nomes = (p.nomes || []).slice().sort((a, b) => b.nome.length - a.nome.length);
    for (const g of nomes) { const n = J.semAcento(g.nome); if (new RegExp("(^| )" + n.replace(/[.*+?^${}()|[\]\\]/g, "") + "( |$)").test(t)) return { acao: "tarefa_categoria", escolha: g.id === "" ? "geral" : g.id }; }
    if (/uma (por|de cada|a) (uma|vez)|uma de cada vez|uma categoria por vez|por categoria|cada categoria|separad|uma por uma|uma a uma/.test(t)) return { acao: "tarefa_categoria", escolha: "uma_por_uma" };
    if (/\b(todas|todos|tudo|de uma vez|de uma so vez|junto|outras|resto|restantes|demais)\b/.test(t)) return { acao: "tarefa_categoria", escolha: "todas" };
    if (/^(nao|nenhuma|so isso|chega|era isso|mais nada|deixa|esquece|obrigad|ta bom|esta bom|tudo bem|pode parar|para)\b/.test(t)) return { acao: "tarefa_categoria", escolha: "nao" };
    if (/\b(especifica|escolher|qual|quais)\b/.test(t)) return { acao: "tarefa_categoria", escolha: "qual" };
    if (/^(sim|pode|quero|claro|ok|isso|manda|fala|proxima|a proxima|continua|segue|bora|vai|com certeza|positivo)\b/.test(t)) return { acao: "tarefa_categoria", escolha: "sim" };
    return null;
  };

  /* ================= lembretes de TAREFAS: repetição, horário e tirar só o lembrete =================
     Lidos do próprio texto, sem depender da IA (a IA às vezes confundia "cancela o lembrete" com apagar a tarefa
     e "todos os dias, só de segunda a sexta" com todo dia). */
  const DSEM = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
  const DSEMRE = "(domingo|segunda|terca|quarta|quinta|sexta|sabado)s?(?: ?feiras?)?";
  const limpo = (texto) => " " + J.semAcento(texto).replace(/[,;!?]|\.(?!\d)/g, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim() + " ";
  const faixa = (a, b) => { const out = []; for (let d = a, k = 0; k < 7; d = (d + 1) % 7, k++) { out.push(d); if (d === b) break; } return out.sort(); };
  /* "toda segunda quinta-feira do mês", "1ª segunda do mês", "todo último sábado do mês" -> repetição mensal
     pelo dia da semana. Vem antes de tudo: "segunda quinta" aqui é ORDINAL (2ª quinta), não segunda e quinta. */
  const ORDS = { primeira: 1, primeiro: 1, segunda: 2, segundo: 2, terceira: 3, terceiro: 3, quarta: 4, quarto: 4, quinta: 5, quinto: 5, ultima: -1, ultimo: -1 };
  C.noMes = function (texto) {
    const t = limpo(texto).replace(/\b([1-5])\s*(?:a|o|ª|º)(?= )/g, (x, n) => ["", "primeira", "segunda", "terceira", "quarta", "quinta"][n]);
    const m = t.match(new RegExp("\\b(primeir[ao]|segund[ao]|terceir[ao]|quart[ao]|quint[ao]|ultim[ao]) " + DSEMRE + "\\b"));
    if (!m) return null;
    const ordem = ORDS[m[1]], ds = DSEM[m[2]];
    const mes = /\b(?:do|de cada|de todo|de todos os|no|por|todo|cada|em cada|de) mes(?:es)?\b|\bmensa(?:l|lmente)\b|\btodo mes\b/.test(t);
    /* "segunda/quarta/quinta" também são dias: só vale como ordinal se ele falou do mês */
    if (!mes && !/^(primeir|terceir|ultim)/.test(m[1])) return null;
    if (!mes && !/\b(toda|todo|todas|todos|sempre|cada)\b/.test(t)) return null;
    return { repetir: ordem === -1 ? "mensal_ult" : "mensal_sem", dias: [], diaSemana: ds, ordem };
  };
  /* primeira vez da série mensal (hoje só se o horário ainda não passou) */
  C.primeiraNoMes = function (nm, hora) {
    const ag = J.agora();
    let d = J.proximaNoMes(nm.diaSemana, nm.ordem, ag.data);
    if (d === ag.data && hora && hora <= ag.hora) d = J.proximaNoMes(nm.diaSemana, nm.ordem, J.addDias(ag.data, 1));
    return d;
  };
  /* compromisso: a IA às vezes entende "toda segunda quinta-feira do mês" como toda segunda ou todo dia 10 */
  C.ajustarCompromisso = function (texto, c) {
    const nm = texto && c ? C.noMes(texto) : null;
    if (!nm) return c;
    c.repetir = nm.repetir;
    c.data = C.primeiraNoMes(nm, c.diaInteiro ? "" : c.inicio) || c.data;
    return c;
  };
  /* "de segunda a sexta", "dias úteis", "toda terça e quinta", "todo dia", "todo mês" -> {repetir, dias} ou null (não falou) */
  C.repeticao = function (texto) {
    const t = limpo(texto);
    let m;
    const nm = C.noMes(texto); if (nm) return nm;
    if ((m = t.match(new RegExp("\\b" + DSEMRE + " (?:a|ate) (?:a |o )?" + DSEMRE + "\\b")))) {
      const dias = m[1] === m[2] ? [0, 1, 2, 3, 4, 5, 6] : faixa(DSEM[m[1]], DSEM[m[2]]);
      return dias.length === 7 ? { repetir: "diario", dias: [] } : { repetir: "semanal", dias };
    }
    if (/\b(dias? uteis|dia de semana|dias de semana|durante a semana|so na semana)\b/.test(t)) return { repetir: "semanal", dias: [1, 2, 3, 4, 5] };
    if ((m = t.match(new RegExp("\\b(?:exceto|menos|tirando|fora|sem ser)(?: (?:no|na|o|a|os|as|aos|nos|nas))? ((?:" + DSEMRE + "|(?:fins?|fim) de semana|e| )+)")))) {
      const fora = new Set();
      if (/(fins?|fim) de semana/.test(m[1])) { fora.add(0); fora.add(6); }
      for (const x of m[1].matchAll(new RegExp(DSEMRE, "g"))) fora.add(DSEM[x[1]]);
      if (fora.size && /\b(todo|todos|toda|todas|diari|sempre)\b/.test(t)) return { repetir: "semanal", dias: [0, 1, 2, 3, 4, 5, 6].filter((d) => !fora.has(d)) };
    }
    if (/\b(fins? de semana|sabado e domingo|sabados e domingos)\b/.test(t) && /\b(todo|todos|toda|todas|nos|aos|so|sempre|apenas)\b/.test(t)) return { repetir: "semanal", dias: [0, 6] };
    /* "segundas, quartas e sextas": dia no plural = toda semana */
    if (/\b(segundas|tercas|quartas|quintas|sextas|sabados|domingos)( ?feiras)?\b/.test(t)) {
      const dias = new Set(); for (const x of t.matchAll(new RegExp(DSEMRE, "g"))) dias.add(DSEM[x[1]]);
      return dias.size === 7 ? { repetir: "diario", dias: [] } : { repetir: "semanal", dias: [...dias].sort() };
    }
    /* "toda terça e quinta", "às segundas e quartas", "segunda, quarta e sexta" */
    const lista = t.match(new RegExp("\\b(?:toda|todo|todas|todos|as|aos|nas|nos|so|apenas|somente)(?: as| os| a| o)? " + DSEMRE + "(?:(?: e| ) ?(?:a |as |o |os )?" + DSEMRE + ")*", "g"));
    if (lista) {
      const dias = new Set();
      lista.forEach((s) => { for (const x of s.matchAll(new RegExp(DSEMRE, "g"))) dias.add(DSEM[x[1]]); });
      const plural = /\b(segundas|tercas|quartas|quintas|sextas|sabados|domingos)\b/.test(t);
      if (dias.size && (/\b(toda|todo|todas|todos)\b/.test(lista.join(" ")) || plural || dias.size > 1)) return dias.size === 7 ? { repetir: "diario", dias: [] } : { repetir: "semanal", dias: [...dias].sort() };
    }
    if (/\b(todo|todos os) (mes|meses)\b|\bmensalmente\b|\btodo dia \d{1,2}\b|\bdia \d{1,2} de (todo|cada) mes\b/.test(t)) return { repetir: "mensal", dias: [] };
    if (/\b(toda semana|todas as semanas|semanalmente)\b/.test(t)) return { repetir: "semanal", dias: [] };
    if (/\b(todo dia|todos os dias|diariamente|todo santo dia|uma vez (ao|por) dia|cada dia|dia sim e dia tambem)\b/.test(t)) return { repetir: "diario", dias: [] };
    if (/\b(so (uma vez|hoje|amanha)|uma vez so|apenas uma vez|nao repete|sem repetir|para de repetir|nao precisa repetir)\b/.test(t)) return { repetir: "", dias: [] };
    return null;
  };
  /* horários do dia ditos para a tarefa ("às 7 da manhã", "7h", "19:30", "às 8 e às 20h") */
  C.horasTarefa = function (texto) {
    const t = limpo(texto).replace(/\bmeio dia\b/g, " 12h ").replace(/\bmeia noite\b/g, " 0h ");
    const out = [];
    const re = /\b(\d{1,2})(?:h(\d{2})?|:(\d{2}))(?:\s*(?:horas?|hs))?(?: (?:da|de) (manha|tarde|noite|madrugada))?(?!\s*(?:antes|minutos?|min\b))|\b(?:as|a|ao|e|pras?|para)\s+(\d{1,2})(?![h:\/\d])(?:\s*(?:horas?|hs)\b)?( e meia)?(?: (?:da|de) (manha|tarde|noite|madrugada))?(?!\s*(?:dias?|semanas?|minutos?|min\b|segundos?|(?:horas? )?antes|de (?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)))|\b(\d{1,2})\s*(?:horas? )?(?:da|de) (manha|tarde|noite|madrugada)\b/g;
    let m;
    while ((m = re.exec(t))) {
      let H = Number(m[1] || m[5] || m[8]), M = Number(m[2] || m[3] || (m[6] ? 30 : 0));
      const per = m[4] || m[7] || m[9] || "";
      if ((per === "tarde" || per === "noite") && H < 12) H += 12;
      if (H > 23 || M > 59) continue;
      out.push(String(H).padStart(2, "0") + ":" + String(M).padStart(2, "0"));
    }
    return [...new Set(out)].sort();
  };

  const NOME_AVISO = /\b(lembretes?|avisos?|notificac(?:ao|oes)|alarmes?|alertas?|sininho|despertador)\b/;
  const VERBO_TIRAR = /\b(cancel\w*|tir(?:a|ar|e|em|ou|ando)|retir\w*|arranc\w*|remov\w*|apag\w*|exclu\w*|delet\w*|desativ\w*|deslig\w*|desmarc\w*|elimin\w*|suspend\w*|limp\w*|par(?:ar|e)|para (?:de|com)|tira fora|some com|sumir com)\b/;
  const NAO_QUERO = /\b(nao (?:quero|preciso|precisa|vou querer|e pra ter|tem que ter|e para ter)(?: mais)?(?: de)?(?: nenhum| o| os| esse| este| esses| um| ter| ter o| ter esse)? (?:lembretes?|avisos?|notificac(?:ao|oes)|alarmes?)|sem (?:lembretes?|avisos?|notificac(?:ao|oes)|alarmes?)|(?:lembretes?|avisos?) (?:nao|nunca) mais|nao (?:quero )?(?:mais )?(?:lembretes?|avisos?)(?: mais)?|chega de (?:lembretes?|avisos?)|nao (?:me )?(?:lembra|lembre|avisa|avise|notifica|notifique)(?: mais)?\b|para(?:r)? de me (?:lembrar|avisar|notificar)|nao (?:precisa|quero) (?:mais )?(?:me )?(?:lembrar|avisar|notificar|ser lembrado|ser avisado)|nao quero (?:ser )?(?:lembrado|avisado))/;
  const CRIAR = /\b(coloca\w*|coloqu\w*|poe|por|ponha|bota\w*|cria\w*|crie|adiciona\w*|adicione|anota\w*|anote|marca|marque|muda\w*|mude|troca\w*|troque|altera\w*|altere|ativa|ative|ativar|liga|ligue|ligar|agenda (?:um|uma|pra|para)|me lembra de|me lembre de|programa\w*)\b/;
  const VAZIAS = new Set(["de", "da", "do", "das", "dos", "a", "o", "as", "os", "e", "para", "pra", "pro", "com", "no", "na", "nos", "nas", "um", "uma", "em", "ao", "aos", "que", "meu", "minha"]);
  const palavras = (s) => J.semAcento(s).replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !VAZIAS.has(w));
  /* ele pediu para tirar o lembrete (e não apagar a tarefa)? */
  C.pedeTirarLembrete = function (texto) {
    const t = limpo(texto);
    const semNegacao = t.replace(/\bnao (?:quero|e pra|e para|precisa|vou|pode)? ?(?:apagar|excluir|remover|deletar|tirar|cancelar)? ?(?:a |as |essa |esta |essas |minha |o )?(?:tarefas?|compromissos?|listas?|itens?|item)\b/g, " ");
    /* ele quer apagar a tarefa (ou o compromisso) mesmo, não só o lembrete */
    if (/\b(apag|exclu|remov|delet|cancel|tir|desmarc)\w*\s+(?:a |as |essa |esta |essas |minha |o |os |esse |este )?(?:tarefas?|compromissos?|listas?)\b/.test(semNegacao) && !/\b(so|somente|apenas) (?:o |os |esse |este )?(?:lembretes?|avisos?)\b/.test(t)) return false;
    if (NAO_QUERO.test(t)) return !(CRIAR.test(t) && !/\bnao quero\b/.test(t));
    if (!NOME_AVISO.test(t) || !VERBO_TIRAR.test(t)) return false;
    /* "tira o lembrete das 7 e coloca às 8" é troca: fica com a IA */
    return !/\b(e|depois|mas) (?:me )?(coloca|coloque|poe|bota|cria|crie|adiciona|muda|mude|troca|ativa|liga)\b|\b(coloca|poe|bota|cria|crie|adiciona|ativa) (?:outro|um novo|novo)\b/.test(t);
  };
  /* qual item ele citou pelo nome (tarefa, lista, compromisso, lembrete repetido) */
  function acharPorNome(t, itens) {
    const tw = new Set(palavras(t));
    let melhor = 0, achados = [];
    itens.forEach((it) => {
      const sig = palavras(it.titulo).filter((w) => w.length >= 2 && !/^\d+$/.test(w));
      if (!sig.length) return;
      const tem = sig.filter((w) => tw.has(w) || tw.has(w.replace(/s$/, "")) || tw.has(w + "s")).length;
      const ok = tem === sig.length || (sig.length >= 3 && tem >= sig.length - 1);
      if (!ok) return;
      let s = tem / sig.length + tem * 0.01 + (it.lista && palavras(it.lista).every((w) => tw.has(w)) ? 0.5 : 0) + (it.temAviso ? 0.2 : 0);
      if (s > melhor + 1e-9) { melhor = s; achados = [it]; } else if (Math.abs(s - melhor) < 1e-9) achados.push(it);
    });
    return achados;
  }
  /* "cancela esse lembrete", "tira o lembrete do Breu", "não quero mais lembrete na Compras Breu"
     ctx = {tarefas, listas, compromissos, periodicos: [{id, titulo, lista?, temAviso}], foco: [{tipo,id}], recentes: [texto, do mais novo ao mais antigo], forcar}
     -> {acao:"tirar_lembrete", alvos:[{tipo,id}]} | {acao:"tirar_lembrete", alvos:[], candidatos:[...]} | null */
  C.tirarLembrete = function (texto, ctx) {
    ctx = ctx || {};
    if (!texto || (!ctx.forcar && !C.pedeTirarLembrete(texto))) return null;
    const t = limpo(texto);
    const todos = [].concat(
      (ctx.tarefas || []).map((x) => Object.assign({ tipo: "tarefa" }, x)),
      (ctx.listas || []).map((x) => Object.assign({ tipo: "lista" }, x)),
      (ctx.compromissos || []).map((x) => Object.assign({ tipo: "compromisso" }, x)),
      (ctx.periodicos || []).map((x) => Object.assign({ tipo: "periodico", temAviso: true }, x)));
    const base = ctx.forcar && ctx.candidatos ? todos.filter((x) => ctx.candidatos.some((c) => c.tipo === x.tipo && c.id === x.id)) : todos;
    const so = (l) => ({ acao: "tirar_lembrete", alvos: l.map((x) => ({ tipo: x.tipo, id: x.id })) });
    /* 1) citou pelo nome */
    let a = acharPorNome(t, base);
    if (a.length) {
      const tarefasA = a.filter((x) => x.tipo === "tarefa");
      if (tarefasA.length && a.some((x) => x.tipo === "lista")) a = tarefasA; // "Compras Breu": a tarefa Breu da lista Compras
      return so(a.length > 1 && a.some((x) => x.temAviso) ? a.filter((x) => x.temAviso) : a);
    }
    if (ctx.forcar) return /\b(todos|todas|os dois|as duas|ambos|tudo)\b/.test(t) ? so(base) : null;
    /* 2) "esse lembrete": o que estava em foco (a tarefa da pergunta, a última mexida) */
    const foco = (ctx.foco || []).map((f) => todos.find((x) => x.tipo === f.tipo && x.id === f.id)).filter(Boolean);
    if (foco.length) return so(foco);
    /* 3) o que foi falado por último na conversa */
    for (const r of ctx.recentes || []) { const x = acharPorNome(limpo(r), todos.filter((y) => y.temAviso)); if (x.length === 1) return so(x); }
    /* 4) só existe um lembrete ativo */
    const ativos = todos.filter((x) => x.temAviso);
    if (ativos.length === 1) return so(ativos);
    return { acao: "tirar_lembrete", alvos: [], candidatos: ativos.slice(0, 6).map((x) => ({ tipo: x.tipo, id: x.id, titulo: x.titulo })) };
  };
  /* corrige a tarefa que a IA montou pelo que ele disse (repetição, horário e lembrete) */
  C.ajustarTarefa = function (texto, tarefa, edicao) {
    if (!texto || !tarefa) return tarefa;
    const t = limpo(texto);
    const rep = C.repeticao(texto);
    if (rep && rep.ordem) { tarefa.repetir = rep.repetir; tarefa.dias = []; const hs0 = C.horasTarefa(texto); tarefa.prazo = C.primeiraNoMes(rep, hs0.length === 1 ? hs0[0] : "") || tarefa.prazo; }
    else if (rep) {
      if (rep.repetir === "semanal" && !rep.dias.length && tarefa.repetir === "semanal" && Array.isArray(tarefa.dias) && tarefa.dias.length) { /* "toda semana" e a IA já pôs os dias */ }
      else { tarefa.repetir = rep.repetir; tarefa.dias = rep.dias; }
    }
    const hs = C.horasTarefa(texto);
    const temHoras = (Array.isArray(tarefa.horas) && tarefa.horas.length) || tarefa.hora;
    if (hs.length && !temHoras) tarefa.horas = hs;
    if (hs.length && temHoras && Array.isArray(tarefa.horas) && hs.length >= tarefa.horas.length && tarefa.horas.some((h) => !hs.includes(h)) && !/\bantes\b/.test(t)) tarefa.horas = hs;
    if (NAO_QUERO.test(t) || C.pedeTirarLembrete(texto)) tarefa.lembrete = -1;
    else if (NOME_AVISO.test(t) && !/\bantes\b|\bna hora\b|\bno horario\b|\bdaqui\b|\ba cada\b/.test(t) && (tarefa.lembrete == null || tarefa.lembrete === -1 || (Array.isArray(tarefa.lembrete) && !tarefa.lembrete.length))) tarefa.lembrete = [0]; // "coloca lembrete às 7h" = toca às 7h
    if (edicao && rep && !rep.ordem && !("prazo" in tarefa) && rep.repetir) tarefa.prazo = J.agora().data;
    return tarefa;
  };

  C.local = function (texto, pendente) {
    const t = J.semAcento(texto).trim();
    if (pendente) {
      if (pendente.tipo === "lembrete" && /\bdaqui\b/.test(t)) { const m = C.lerLembrete(texto.replace(/daqui( a)?/i, "")); if (m !== null && m > 0) return { acao: "lembrete", minutos: null, avisosDaqui: [Math.round(m * 60)] }; }
      if (pendente.tipo === "lembrete" && !/\bdaqui\b/.test(t)) { const resposta = /antes|na hora|no horario|sem (lembrete|aviso)|nao (precisa|quero)|vespera|dia anterior|nenhum/.test(t) || t.split(/\s+/).length <= 3; const m = resposta && !/\b(agend|marc|anot|desmarc|muda|troca)/.test(t) ? C.lerLembrete(texto) : null; if (m !== null) return { acao: "lembrete", minutos: m }; }
      else {
        if (/^(sim|pode|confirma|confirmo|isso|ok|certo|claro|manda|perfeito|com certeza)\b/.test(t)) return { acao: "confirmar" };
        if (/^(nao|deixa|cancela|esquece|negativo)\b/.test(t)) return { acao: "recusar" };
      }
    }
    if (/^(oi|ola|ei|e ai|bom dia|boa tarde|boa noite)?[,\s]*jarbas[\s!?.,]*$/.test(t) || /^(oi|ola|bom dia|boa tarde|boa noite)[\s!.]*$/.test(t)) return { acao: "conversa" };
    const ag = J.agora();
    if (/o que (eu )?tenho|minha agenda|meus compromissos|tenho algo|tenho compromisso/.test(t)) {
      let de = ag.data, ate = J.addDias(ag.data, 30);
      if (/\bhoje\b/.test(t)) ate = de; else if (/amanha/.test(t)) de = ate = J.addDias(ag.data, 1); else if (/semana/.test(t)) ate = J.addDias(ag.data, 7);
      const r = J.agenda.resumoTexto(de, ate);
      return { acao: "listar", resposta: r ? "Pois não, senhor:\n" + r : "Não há nada marcado nesse período, senhor." };
    }
    let data = null;
    if (/\bhoje\b/.test(t)) data = ag.data;
    else if (/depois de amanha/.test(t)) data = J.addDias(ag.data, 2);
    else if (/\bamanha\b/.test(t)) data = J.addDias(ag.data, 1);
    else {
      const dm = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
      if (dm) { const y = dm[3] ? (dm[3].length === 2 ? "20" + dm[3] : dm[3]) : ag.data.slice(0, 4); data = `${y}-${dm[2].padStart(2, "0")}-${dm[1].padStart(2, "0")}`; if (!dm[3] && data < ag.data) data = `${Number(y) + 1}${data.slice(4)}`; }
      else {
        const i = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"].findIndex((n) => new RegExp("\\b" + n).test(t));
        if (i >= 0) data = J.addDias(ag.data, (i - J.diaSemana(ag.data) + 7) % 7);
        else { const dia = t.match(/\bdia (\d{1,2})\b/); if (dia) { let d = `${ag.data.slice(0, 7)}-${dia[1].padStart(2, "0")}`; if (d < ag.data) { const x = J.dObj(ag.data.slice(0, 7) + "-01"); x.setUTCMonth(x.getUTCMonth() + 1); d = J.dStr(x).slice(0, 8) + dia[1].padStart(2, "0"); } data = d; } }
      }
    }
    /* a parte dos avisos ("avisos no dia anterior às 7h...") não entra no horário nem no título */
    const corte = t.search(/\b(lembretes?|avisos?|avisa[r]?|avise|me lembr\w*|notific\w*|alarmes?|dia anterior|vespera|mesmo dia|\d+\s*(min\w*|horas?|h|dias?) antes|um dia antes)\b/);
    const horasDe = (x) => [...x.matchAll(/\b(\d{1,2})(?:h|:)(\d{2})?\b|\b(\d{1,2})\s*horas?\b(?!\s*antes)/g)].map((m) => `${(m[1] || m[3]).padStart(2, "0")}:${m[2] || "00"}`).filter((h) => Number(h.slice(0, 2)) < 24);
    const antesDosAvisos = corte > 0 ? t.slice(0, corte) : "";
    const hs = antesDosAvisos && horasDe(antesDosAvisos).length ? horasDe(antesDosAvisos) : horasDe(t);
    const textoEvento = antesDosAvisos && horasDe(antesDosAvisos).length ? texto.slice(0, corte) : texto;
    const diaInteiro = /dia (todo|inteiro)/.test(t);
    const pareceAgenda = data || hs.length || /\b(agend|marc|anot|lembr)/.test(t);
    if (!pareceAgenda) return { acao: "conversa", resposta: J.gemini.temChave() ? "Estou sem conexão com meu cérebro agora, senhor. Por enquanto, consigo marcar e listar compromissos." : "Para conversar comigo sobre tudo, configure minha chave do Google em Ajustes, senhor. Por enquanto, consigo marcar e listar compromissos." };
    if (!data) return { acao: "perguntar", resposta: "Pois não, senhor. Para qual dia?" };
    if (!hs.length && !diaInteiro) return { acao: "perguntar", resposta: "Perfeitamente, senhor. E a que horas?" };
    if (data === ag.data && hs[0] && hs[0] < ag.hora && /\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)/.test(t)) data = J.addDias(data, 7);
    let titulo = textoEvento.replace(/\b(agenda[r]?|marca[r]?|anota[r]?|agende|marque|anote|por favor|pra mim|para mim|jarbas)\b/gi, "")
      .replace(/\b(hoje|amanh[ãa]|depois de amanh[ãa]|(na |no |nessa |neste |nesta |nesse )?(domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)(-feira)?|dia \d{1,2}|\d{1,2}\/\d{1,2}(\/\d{2,4})?)\b/gi, "")
      .replace(/\b(com )?(lembrete|aviso)?\s*(de )?\d+\s*(min(utos)?|horas?|dias?)\s*antes\b|\b(meia hora|um dia) antes\b|\bna hora\b|\bsem (lembrete|aviso)\b/gi, "")
      .replace(/\b(às|as|das|de|até|ate|a)?\s*\d{1,2}(h|:)\d{0,2}\b|\b\d{1,2}\s*horas?\b/gi, "")
      .replace(/\b(dia (todo|inteiro))\b/gi, "").replace(/[,.!?]/g, " ").replace(/\s+(às|as|das|até|ate|e|o|a|um|uma|na|no|com|de)\s*$/i, "").replace(/\s{2,}/g, " ").trim().replace(/^(um|uma|o|a)\s+/i, "");
    const inicio = diaInteiro ? "" : hs[0], fim = diaInteiro ? "" : hs[1] || "";
    const lm = t.match(/((?:\d+(?:[.,]\d+)?|um|uma|dois|duas|tres|cinco|dez|quinze|vinte|trinta|meia)\s*(?:segundos?|minutos?|min|horas?|h|dias?)(?:\s*e\s*meia)?)\s*antes/);
    const pedidos = C.avisosPedidos(texto, { data, inicio, fim, diaInteiro });
    const lembrete = pedidos != null ? pedidos : /sem (lembrete|aviso)/.test(t) ? -1 : /\bna hora\b/.test(t) ? 0 : lm ? C.lerLembrete(lm[1]) : /vespera|dia anterior/.test(t) ? 1440 : null;
    return { acao: "agendar", compromisso: { titulo: titulo || "Compromisso", data, inicio, fim, diaInteiro, lembrete, local: "", calendario: /loja|trabalho|cliente|fornecedor|reuni/.test(t) ? "Trabalho" : "Pessoal" } };
  };
})(window.J);
