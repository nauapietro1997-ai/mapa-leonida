// Página do mapa (mapa.html), estilo Apple Maps (29/11/2026, do protótipo entregas/site-premium aprovado
// pelo dono): o mapa é a página inteira; a interface é UMA busca flutuante (PC) / folha de baixo (celular)
// e o cartão do ponto (preso ao pino no PC, folha própria no celular).
// Funções do site de antes, todas aqui: pontos do Supabase, fotos dos guias com crédito, print de
// seguidor, cartas dos conjuntos, nomes por zoom e grupos (camadas-gta.js), #p=<ponto>, ?categoria/&busca,
// entrar com o Discord, sugerir lugar (com print), minhas sugestões, denunciar, ofertas e patrocínio.
// Texto de dado SEMPRE como texto (U.el), links só https, imagens só de origens conhecidas.
(async function () {
  "use strict";
  const LD = window.Leonida,
    GTA = window.CamadasGTA,
    F = window.Folha,
    U = window.U;
  const { CATEGORIAS, ORDEM, iconeSrc, quadrante, semAcento, dominio } = LD;
  const {
    el,
    linkSeguro,
    imagemSegura,
    dinheiro,
    data,
    aviso,
    textoErro,
    perguntar,
  } = U;
  const { criarMapa, iconeNovo, paraLatLng, deLatLng } = window.Mapa;
  const C = window.CONFIG;
  const W = C.MAPA_LARGURA,
    H = C.MAPA_ALTURA;
  const ehPC = () => matchMedia("(min-width: 761px)").matches;
  const reduz = LD.reduzMovimento;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const temLugar = (p) => Number.isFinite(p.x) && Number.isFinite(p.y);

  const $busca = $("busca"),
    $campo = $("busca-campo"),
    $limpar = $("busca-limpar");
  const $chips = $("chips"),
    $lista = $("lista"),
    $listaArea = $("lista-area");
  const $titulo = $("lista-titulo"),
    $conta = $("lista-conta"),
    $vazio = $("vazio"),
    $semLugar = $("sem-lugar");
  const $ponto = $("ponto"),
    $rolagem = $("ponto-rolagem"),
    $fechar = $("ponto-fechar"),
    $aviso = $("aviso");

  // ---------- Estado ----------
  let api = null;
  let pontos = [],
    conjuntos = {},
    conjBase = {}, // slug -> ferro-velho do Wyman (pino à parte)
    conjAviso = {}, // slug -> texto "como funciona" do conjunto (Wyman)
    fotosGuia = {},
    prints = {};
  const porChave = new Map(); // slug (ou id) e id -> ponto
  const filtros = new Set();
  let consulta = "";
  let aberto = null,
    abridor = null,
    semLugarAberto = false;
  let buscaAberta = false; // PC: lista à mostra
  let detenteAntes = "peek";
  let cartasNaTela = null; // {p, marcadores: Map(chave -> {m, pino, c, pos})}
  let passosPorSlug = {}; // slug do ponto -> {resumo, passos} (dados/passos.json)
  let passosNaTela = null; // {p, camada, pinos: Map("x,y" -> {m, pino, ns})}
  let passoSel = null; // número da etapa destacada
  let nomesGTA = null; // nomes do mapa (camadas-gta.js), para desviarem dos pinos dos passos
  let randy = null; // Lista do Randy (dados/randy.json): {slug, resumo, fontes, carros}
  let escondidos = new Set(); // slugs dos pontos que só aparecem dentro do Randy
  let pontoRandy = null; // o ponto do Randy (Balsero)
  let randyNaTela = null; // {pinos: Map(chave do lugar -> {m, pino, c, l, pos})}
  let randyDestacado = null; // chave do carro destacado no cartão
  let conjTipo = {}; // slug do conjunto -> "carta" | "flamingo" | "meteorito" | "dobrao" | "relogio" | ... (ver TIPOS_CONJ)
  let acamps = {}; // slug do acampamento -> {gangue, gangue_nome, itens} (dados/acampamentos.json)
  let soNoAcamp = new Map(); // slug do ponto antigo -> slug do acampamento onde ele virou item
  let acampDestacado = null; // chave do item destacado no cartão do acampamento
  let slugsDoBanco = new Set(); // slugs que vieram do banco (para não esconder sem o acampamento)
  const ocultas = new Set(); // tipos escondidos na lista de grupos ("Esconder")
  // 30/11/2026: TIPOS dentro da categoria (assaltos, serviços), "categoria:subtipo" escondidos.
  // 1ª visita: SUBTIPOS_ESCONDIDOS_PADRAO (caixa eletrônico rebocável); depois vale a escolha do
  // visitante (guardada no navegador). Setinha aberta/fechada por categoria também fica guardada.
  const CHAVE_TIPOS_OCULTOS = "mapa-leonida-tipos-ocultos";
  const CHAVE_TIPOS_ABERTOS = "mapa-leonida-tipos-abertos";
  const tiposOcultos = new Set(LD.SUBTIPOS_ESCONDIDOS_PADRAO || []);
  let tiposAbertos = {};
  try {
    const salvo = JSON.parse(
      localStorage.getItem(CHAVE_TIPOS_OCULTOS) || "null",
    );
    if (Array.isArray(salvo)) {
      tiposOcultos.clear();
      salvo
        .filter((k) => typeof k === "string" && k.length < 80)
        .forEach((k) => tiposOcultos.add(k));
    }
    const ab = JSON.parse(localStorage.getItem(CHAVE_TIPOS_ABERTOS) || "{}");
    if (ab && typeof ab === "object" && !Array.isArray(ab)) tiposAbertos = ab;
  } catch (e) {
    /* sem localStorage: vale o padrão nesta visita */
  }
  function lembrarTipos() {
    try {
      localStorage.setItem(
        CHAVE_TIPOS_OCULTOS,
        JSON.stringify([...tiposOcultos]),
      );
      localStorage.setItem(CHAVE_TIPOS_ABERTOS, JSON.stringify(tiposAbertos));
    } catch (e) {
      /* sem localStorage: só nesta visita */
    }
  }
  const tipoOculto = (p) =>
    !!(p.tipo && tiposOcultos.has(p.cat + ":" + p.tipo));
  let perfil = null;
  let formAberto = false; // cartão/folha mostra o formulário "Sugerir lugar"

  // ---------- Mapa ----------
  const limites = [
    [-H, 0],
    [0, W],
  ];
  const { mapa, camada } = criarMapa($("mapa"), {
    minZoom: -4.5,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
    wheelPxPerZoomLevel: 90,
    maxBounds: [
      [-H - 4000, -5000],
      [4000, W + 5000],
    ],
    maxBoundsViscosity: 0.8,
    zoomControl: false,
    attributionControl: false,
    keyboard: true,
  });
  camada.on("error", () =>
    avisar("A imagem do mapa não carregou. Os pontos aparecem mesmo assim."),
  );
  L.control
    .zoom({
      position: "bottomright",
      zoomInTitle: "Aproximar",
      zoomOutTitle: "Afastar",
    })
    .addTo(mapa);
  const creditos = L.control
    .attribution({ prefix: false, position: "bottomleft" })
    .addAttribution(
      "Site de fã, não oficial. GTA e Leonida são marcas da Rockstar Games.",
    )
    .addTo(mapa);
  // fundo = mapa de dia do jogo (gtadb.org, CC BY 4.0): crédito obrigatório e visível (também no celular)
  // No celular os créditos de baixo ficam escondidos (a folha cobre): o do jogo vai para o canto de cima.
  if (Mapa.usaJogo()) {
    creditos.addAttribution(Mapa.creditoJogo());
    const cel = L.control
      .attribution({ prefix: false, position: "topleft" })
      .addAttribution(Mapa.creditoJogo())
      .addTo(mapa);
    cel.getContainer().classList.add("credito-jogo-cel");
  }
  // celular: a folha da busca ocupa ~150 px embaixo; o mapa enquadra no que sobra
  mapa.fitBounds(
    limites,
    innerWidth < 768
      ? { paddingTopLeft: [8, 8], paddingBottomRight: [8, 150], animate: false }
      : { padding: [8, 8], animate: false },
  );
  // no celular a ilha ocupava só o meio da tela: um quarto de passo mais perto (corta só mar em volta)
  if (innerWidth < 768) mapa.setZoom(mapa.getZoom() + 0.25, { animate: false });
  window.__mapa = mapa; // para os testes automáticos
  const longe = () =>
    mapa.getContainer().classList.toggle("mapa-longe", mapa.getZoom() < -2.5);
  mapa.on("zoomend", longe);
  longe();

  const agrup = GTA.criarAgrupamento(L, mapa, {
    corMarca: "#ff2e88",
    corPorTipo: true,
  });
  if (!mapa.getPane("cartas")) mapa.createPane("cartas").style.zIndex = 620;
  // passo a passo: a linha fica embaixo dos pinos das etapas e não pega clique
  if (!mapa.getPane("passosLinha")) {
    const pl = mapa.createPane("passosLinha");
    pl.style.zIndex = 612;
    pl.style.pointerEvents = "none";
  }
  if (!mapa.getPane("passos")) mapa.createPane("passos").style.zIndex = 625;
  // Lista do Randy: pinos dos carros acima dos pinos normais
  if (!mapa.getPane("randy")) mapa.createPane("randy").style.zIndex = 622;

  // ---------- Folhas do celular (mola) ----------
  const alturaPeek = () => {
    const m = $busca.querySelector(".chips-moldura");
    return (
      Math.round(
        m.getBoundingClientRect().bottom - $busca.getBoundingClientRect().top,
      ) + 4
    );
  };
  const topoCheio = () => 56;
  const folhaBusca = F.criarFolha($busca, {
    ordem: ["cheia", "meia", "peek"],
    inicial: "peek",
    rolagem: $listaArea,
    detentes: () => {
      const h = window.innerHeight;
      return {
        cheia: topoCheio(),
        meia: Math.round(h * 0.5),
        peek: h - alturaPeek(),
        escondida: h + 12,
      };
    },
    aoParar: (nome) => {
      if (nome === "cheia" || nome === "meia") atualizarLista();
    },
  });
  const folhaPonto = F.criarFolha($ponto, {
    ordem: ["cheia", "meia", "fechado"],
    fechar: "fechado",
    inicial: "fechado",
    rolagem: $rolagem,
    detentes: () => {
      const h = window.innerHeight;
      return {
        cheia: topoCheio(),
        // com os carros do Randy no mapa a folha fica mais baixa (~44% da tela)
        meia: Math.round(h * (randyNaTela ? 0.56 : 0.42)),
        fechado: h + 12,
      };
    },
    aoParar: (nome) => {
      if (nome !== "fechado") return;
      if (aberto) fechar();
      if (formAberto) fecharFormulario();
      $ponto.hidden = true;
    },
  });
  let modoPC = null;
  function aplicarModo() {
    const pc = ehPC();
    if (pc === modoPC) {
      folhaBusca.recalcular();
      folhaPonto.recalcular();
      if (pc) medirBusca();
      return;
    }
    modoPC = pc;
    folhaBusca.ligar(!pc);
    if (!pc)
      folhaBusca.irPara(aberto || formAberto ? "escondida" : "peek", {
        instantaneo: true,
      });
    folhaPonto.ligar(!pc && !!(aberto || formAberto));
    if (pc) {
      medirBusca();
      $busca.classList.toggle("aberta", buscaAberta);
      if (aberto || formAberto) {
        $ponto.classList.add("aberto");
        posicionarCartao();
      }
    }
  }
  function medirBusca() {
    const m = $busca.querySelector(".chips-moldura");
    const h = Math.round(
      m.getBoundingClientRect().bottom - $busca.getBoundingClientRect().top,
    );
    $busca.style.setProperty("--h-fechado", h + "px");
  }
  window.addEventListener("resize", () => {
    aplicarModo();
    if (aberto || formAberto) posicionarCartao();
  });
  aplicarModo();
  chegada();

  // ---------- Endereço vindo de outra página: mapa.html?categoria=colecionaveis&busca=carta ----------
  let veioDeLink = false;
  try {
    const q = new URLSearchParams(location.search);
    const cat = q.get("categoria");
    if (cat && CATEGORIAS[cat]) {
      filtros.add(cat);
      veioDeLink = true;
    }
    const b = (q.get("busca") || "").trim().slice(0, 60);
    if (b) {
      $campo.value = b;
      consulta = b;
      $limpar.hidden = false;
      veioDeLink = true;
    }
  } catch (e) {
    /* endereço sem filtro */
  }

  // ---------- Conjuntos com pinos (29/11/2026) ----------
  // Cartas (cartas.json) e flamingos/meteoritos/dobrões (conjuntos.json): o cartão do conjunto lista os
  // itens, e com o interruptor ligado cada item com lugar vira um pino (camada própria, só com o
  // cartão aberto). "x2" no pino = o lugar vale 2. Sem "peguei": o site não guarda nada do visitante.
  const TIPOS_CONJ = {
    carta: {
      sing: "carta",
      plu: "cartas",
      de: "Carta de ",
      agrupar: true,
      nota: "Cada cor conta como carta separada. Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    flamingo: {
      sing: "flamingo",
      plu: "flamingos",
      de: "Flamingo · ",
      agrupar: true,
      nota: "Pino com “x2” ou “x3” = mais de um flamingo no mesmo lugar. Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    meteorito: {
      sing: "meteorito",
      plu: "meteoritos",
      de: "Meteorito · ",
      agrupar: true,
      nota: "Pino com “x2” ou “x5” = mais de um meteorito no mesmo lugar. Pino com “?” = posição de uma fonte só: confere no jogo. O total de meteoritos do jogo ainda não é conhecido.",
    },
    dobrao: {
      sing: "dobrão",
      plu: "dobrões",
      de: "Dobrões · ",
      agrupar: false,
      nota: "Use o detector de metais. Pino com “x3” ou “x4” = grupo de dobrões no mesmo lugar. Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    relogio: {
      sing: "relógio",
      plu: "relógios",
      de: "Relógio · ",
      agrupar: true,
      nota: "Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    meditacao: {
      sing: "meditação",
      plu: "meditações",
      de: "Meditação · ",
      agrupar: false,
      nota: "Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    garrafa: {
      sing: "mensagem em garrafa",
      plu: "mensagens em garrafa",
      de: "Garrafa · ",
      agrupar: false,
      nota: "Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    waink: {
      sing: "escaneamento",
      plu: "escaneamentos",
      de: "WAiNK · ",
      agrupar: true,
      nota: "Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    leitura: {
      sing: "leitura",
      plu: "leituras",
      de: "Leitura · ",
      agrupar: true,
      nota: "Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    mural: {
      sing: "mural",
      plu: "murais",
      de: "Mural · ",
      agrupar: false,
      nota: "Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    playlist: {
      sing: "playlist",
      plu: "playlists",
      de: "Playlist · ",
      agrupar: false,
      nota: "Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    // 10/12/2026: atividades (vieram do mapa da live)
    salto: {
      sing: "salto",
      plu: "saltos",
      de: "Salto · ",
      agrupar: true,
      nota: "Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    ponte: {
      sing: "ponte",
      plu: "pontes",
      de: "Sob a ponte · ",
      agrupar: true,
      nota: "Passar por baixo da ponte, voando ou dirigindo. Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    faca: {
      sing: "voo de faca",
      plu: "voos de faca",
      de: "Voo de faca · ",
      agrupar: true,
      nota: "Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    basejump: {
      sing: "BASE jump",
      plu: "BASE jumps",
      de: "BASE jump · ",
      agrupar: false,
      nota: "Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    corrida: {
      sing: "corrida",
      plu: "corridas e drones",
      de: "Corrida · ",
      agrupar: true,
      nota: "Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    moses: {
      sing: "entrega",
      plu: "entregas",
      de: "Entrega · ",
      agrupar: false,
      nota: "Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    standout: {
      sing: "veículo",
      plu: "veículos",
      de: "Veículo · ",
      agrupar: true,
      nota: "Veículos que se destacam no jogo. Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    carcaca: {
      sing: "carcaça",
      plu: "carcaças",
      de: "Carcaça · ",
      agrupar: true, // 1 grupo por carro (1 a 4)
      nota: "Escaneie cada carcaça com o WAiNK. Com todas de um carro, o Wyman monta e o carro fica seu. Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
    evento: {
      sing: "evento",
      plu: "eventos",
      de: "Evento · ",
      agrupar: true,
      nota: "O mesmo evento aparece em vários lugares e depende de horário e capítulo. Pino com “?” = posição de uma fonte só: confere no jogo.",
    },
  };
  const tipoConj = (p) => (p && conjTipo[p.slug]) || "carta";
  const cfgConj = (p) => TIPOS_CONJ[tipoConj(p)] || TIPOS_CONJ.carta;
  // ícone do ponto: cartinha nos conjuntos de cartas, gangue nos acampamentos, tipo de veículo
  const iconePonto = (p) =>
    iconeSrc(
      p.cat,
      p.ehConjunto && tipoConj(p) === "carta",
      p.cat === "acampamentos" ? p.gangue : p.subtipo,
      p.ehConjunto && tipoConj(p) !== "carta"
        ? tipoConj(p)
        : randy && randy.slug === p.slug
          ? "randy"
          : null,
    );
  // ícone dos itens de um conjunto (pinos e linhas): cartinha nas cartas, o do tipo nos outros
  const iconeItemConj = (p) =>
    iconeSrc(p.cat, tipoConj(p) === "carta", null, tipoConj(p));
  const qtdItem = (c) => Math.max(1, Number(c && c.quantidade) || 1);

  // ---------- Dados ----------
  const lerJson = (url) =>
    fetch(url + (C.DADOS_V ? "?v=" + C.DADOS_V : ""))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  const pedidoCartas = lerJson("dados/cartas.json").then((j) => {
    const c =
      j && j.conjuntos && typeof j.conjuntos === "object" ? j.conjuntos : {};
    for (const [slug, lista] of Object.entries(c)) {
      if (!/^[a-z0-9-]{1,80}$/.test(slug) || !Array.isArray(lista)) continue;
      conjuntos[slug] = lista.filter((x) => x && typeof x.nome === "string");
      conjTipo[slug] = "carta";
    }
  });
  // 29/11/2026: flamingos, meteoritos e dobrões (dados/conjuntos.json, gerado por
  // ferramentas/exportar-conjuntos.js): mesmo jeito das cartas, com quantidade e foto por item.
  const pedidoConjuntos = lerJson("dados/conjuntos.json").then((j) => {
    const c =
      j && j.conjuntos && typeof j.conjuntos === "object" ? j.conjuntos : {};
    const slugOk = (v) => typeof v === "string" && /^[a-z0-9-]{1,80}$/.test(v);
    const txt = (v) => (typeof v === "string" ? v : "");
    for (const [slug, v] of Object.entries(c)) {
      if (!slugOk(slug) || !v || !TIPOS_CONJ[v.tipo] || !Array.isArray(v.itens))
        continue;
      conjuntos[slug] = v.itens
        .filter((x) => x && slugOk(x.chave) && txt(x.nome))
        .map((x) => {
          const tem = Number.isFinite(x.x) && Number.isFinite(x.y);
          return {
            chave: x.chave,
            nome: x.nome,
            cor: "",
            area: txt(x.area),
            local: txt(x.local),
            quantidade: Math.max(1, Math.min(50, Number(x.quantidade) || 1)),
            x: tem ? x.x : null,
            y: tem ? x.y : null,
            conferir: tem && x.conferir === true,
            carro: Number.isFinite(x.carro) ? x.carro : null,
            fontes: Array.isArray(x.fontes) ? x.fontes : [],
            foto: slugOk(x.foto) ? x.foto : null,
          };
        });
      conjTipo[slug] = v.tipo;
      if (txt(v.aviso)) conjAviso[slug] = txt(v.aviso);
      const b = v.base;
      if (b && Number.isFinite(b.x) && Number.isFinite(b.y))
        conjBase[slug] = {
          nome: txt(b.nome),
          local: txt(b.local),
          texto: txt(b.texto),
          x: b.x,
          y: b.y,
        };
    }
  });
  // 29/11/2026: acampamentos (dados/acampamentos.json, gerado por ferramentas/exportar-acampamentos.js):
  // a gangue (ícone) e os itens de cada um; "esconder" = pontos antigos que viraram item.
  const pedidoAcamp = lerJson("dados/acampamentos.json").then((j) => {
    const slugOk = (v) => typeof v === "string" && /^[a-z0-9-]{1,80}$/.test(v);
    const txt = (v) => (typeof v === "string" ? v : "");
    const fontesOk = (l) =>
      (Array.isArray(l) ? l : [])
        .map((x) => ({
          site: txt(x && x.site).slice(0, 50),
          url: linkSeguro(x && x.url),
        }))
        .filter((x) => x.url);
    const a =
      j && j.acampamentos && typeof j.acampamentos === "object"
        ? j.acampamentos
        : {};
    for (const [slug, v] of Object.entries(a)) {
      if (!slugOk(slug) || !v) continue;
      acamps[slug] = {
        gangue: slugOk(v.gangue) ? v.gangue : null,
        gangue_nome: txt(v.gangue_nome),
        itens: (Array.isArray(v.itens) ? v.itens : [])
          .filter((x) => x && slugOk(x.chave) && txt(x.nome))
          .map((x) => ({
            chave: x.chave,
            nome: x.nome,
            tipo: txt(x.tipo),
            como_pegar: txt(x.como_pegar),
            confianca: txt(x.confianca),
            fontes: fontesOk(x.fontes),
            ponto: slugOk(x.ponto) ? x.ponto : null,
            foto: slugOk(x.foto) ? x.foto : null,
          })),
      };
    }
    for (const e of j && Array.isArray(j.esconder) ? j.esconder : [])
      if (e && slugOk(e.slug) && slugOk(e.acampamento))
        soNoAcamp.set(e.slug, e.acampamento);
  });
  // Fotos dos sites de guia (decisão do dono, 22/11): img/guias/<id>.webp + creditos.json, casadas
  // pelo "slug". Print de seguidor aprovado tem prioridade.
  const pedidoFotos = lerJson("img/guias/creditos.json").then((c) => {
    const m = {};
    for (const [id, v] of Object.entries(c || {})) {
      if (!v || typeof v !== "object") continue;
      const arq = String(v.arquivo || "");
      if (!/^[a-z0-9-]+\.webp$/.test(arq) || typeof v.site !== "string")
        continue;
      m[String(v.slug || id)] = {
        src: "img/guias/" + arq,
        site: v.site.slice(0, 60),
        url: linkSeguro(v.url || ""),
      };
    }
    fotosGuia = m;
  });
  const pedidoLugares = lerJson("dados/lugares.json");
  // Passo a passo dos easter eggs e mistérios (dados/passos.json, gerado por
  // ferramentas/exportar-passos.js), casado pelo "slug" do ponto, como as cartas.
  const pedidoPassos = lerJson("dados/passos.json").then((j) => {
    const c = j && j.pontos && typeof j.pontos === "object" ? j.pontos : {};
    const m = {};
    const num = (v) => (Number.isFinite(v) ? v : null);
    for (const [slug, v] of Object.entries(c)) {
      if (!/^[a-z0-9-]{1,80}$/.test(slug) || !v || !Array.isArray(v.passos))
        continue;
      const passos = v.passos
        .filter(
          (s) =>
            s && Number.isFinite(s.n) && typeof s.texto === "string" && s.texto,
        )
        .map((s) => {
          const x = num(s.x),
            y = num(s.y);
          const tem = x !== null && y !== null;
          return {
            n: s.n,
            texto: s.texto,
            lugar: typeof s.lugar === "string" ? s.lugar : "",
            x: tem ? x : null,
            y: tem ? y : null,
            conferir: tem && s.conferir === true,
            fontes: tem && Array.isArray(s.fontes) ? s.fontes : [],
            // foto da etapa: só arquivo do próprio site (img/guias/passo-*.webp)
            foto:
              typeof s.imagem === "string" &&
              /^img\/guias\/passo-[a-z0-9-]{1,120}\.webp$/.test(s.imagem)
                ? {
                    src: s.imagem,
                    site:
                      typeof s.imagem_site === "string"
                        ? s.imagem_site.slice(0, 80)
                        : "print do jogo",
                    url: linkSeguro(s.image_pagina || ""),
                  }
                : null,
          };
        })
        .sort((a, b) => a.n - b.n);
      if (passos.length)
        m[slug] = {
          resumo: typeof v.resumo === "string" ? v.resumo : "",
          passos,
        };
    }
    passosPorSlug = m;
  });
  // Lista do Randy (dados/randy.json, gerado por ferramentas/exportar-randy.js), casada pelo slug
  // do ponto do Randy. "esconder" = pontos que viraram carro da lista: ficam fora do mapa e da
  // lista; abrir um deles (link antigo #p=) abre o Randy com o carro destacado.
  const pedidoRandy = lerJson("dados/randy.json").then((j) => {
    const slugOk = (v) => typeof v === "string" && /^[a-z0-9-]{1,80}$/.test(v);
    const txt = (v) => (typeof v === "string" ? v : "");
    const fontesOk = (l) =>
      (Array.isArray(l) ? l : [])
        .map((x) => ({
          site: txt(x && x.site).slice(0, 50),
          url: linkSeguro(x && x.url),
        }))
        .filter((x) => x.url);
    escondidos = new Set(
      (j && Array.isArray(j.esconder) ? j.esconder : []).filter(slugOk),
    );
    const r = j && j.randy;
    if (!r || !slugOk(r.slug) || !Array.isArray(r.carros)) return;
    const num = (v) => (Number.isFinite(v) ? v : null);
    const carros = r.carros
      .filter((c) => c && slugOk(c.chave) && txt(c.nome))
      .map((c) => ({
        chave: c.chave,
        nome: c.nome,
        fabricante: txt(c.fabricante),
        modelo: txt(c.modelo),
        tipo_local: txt(c.tipo_local),
        valor: txt(c.valor),
        condicao: txt(c.condicao),
        como_pegar: txt(c.como_pegar),
        confianca: txt(c.confianca),
        ponto: slugOk(c.ponto) ? c.ponto : null,
        foto: slugOk(c.foto) ? c.foto : null,
        fontes: fontesOk(c.fontes),
        lugares: (Array.isArray(c.lugares) ? c.lugares : [])
          .filter((l) => l && slugOk(l.chave))
          .map((l) => {
            const x = num(l.x),
              y = num(l.y);
            const tem = x !== null && y !== null;
            return {
              chave: l.chave,
              onde: txt(l.onde),
              x: tem ? x : null,
              y: tem ? y : null,
              conferir: tem && l.conferir === true,
              fontes: fontesOk(l.fontes),
            };
          }),
      }));
    if (carros.length)
      randy = {
        slug: r.slug,
        resumo: txt(r.resumo),
        fontes: fontesOk(r.fontes),
        carros,
      };
  });

  function erroCarregar(e) {
    $titulo.textContent = "Não consegui carregar os pontos.";
    $conta.textContent = textoErro(e);
    console.warn(e);
  }

  function preparar(p) {
    p.cat = CATEGORIAS[p.categoria] ? p.categoria : "misterios";
    p.chave = p.slug || String(p.id);
    // carro que agora é "só no Randy": sem pino nem item; abrir leva ao Randy (ver abrir())
    if (randy && p.slug && escondidos.has(p.slug)) {
      p.soNoRandy = true;
      porChave.set(p.chave, p);
      porChave.set(String(p.id), p);
      return p;
    }
    // ponto antigo que virou item de acampamento (só se o acampamento veio do banco): sem pino nem
    // item; abrir leva ao acampamento com o item marcado (ver abrir())
    if (
      p.slug &&
      soNoAcamp.has(p.slug) &&
      slugsDoBanco.has(soNoAcamp.get(p.slug))
    ) {
      p.soNoAcamp = soNoAcamp.get(p.slug);
      porChave.set(p.chave, p);
      porChave.set(String(p.id), p);
      return p;
    }
    p.ehConjunto = !!(p.slug && conjuntos[p.slug] && conjuntos[p.slug].length);
    p.conferir = /conferir/i.test(p.precisao || "");
    const pp = p.slug ? passosPorSlug[p.slug] : null;
    p.passos = pp ? pp.passos : null;
    p.passosResumo = pp ? pp.resumo : "";
    const ac = p.cat === "acampamentos" && p.slug ? acamps[p.slug] : null;
    p.acamp = ac || null;
    p.gangue = ac ? ac.gangue : null;
    // 30/11/2026: tipo dentro da categoria (assaltos, serviços); veículo não vira tipo
    p.tipo = LD.temTipos(p.cat) && p.subtipo ? p.subtipo : null;
    p.tipoNome = p.tipo ? LD.nomeSubtipo(p.cat, p.tipo) : "";
    p.busca = semAcento(
      [
        p.nome,
        p.regiao,
        p.referencia,
        CATEGORIAS[p.cat].nome,
        p.tipoNome,
        p.o_que_tem,
        // a busca geral também acha o texto e o lugar das etapas
        ...(p.passos || []).map((s) => s.texto + " " + s.lugar),
        // e a gangue e os itens do acampamento
        ac ? ac.gangue_nome : "",
        ...(ac ? ac.itens.map((i) => i.nome) : []),
      ].join(" "),
    );
    p.buscaNome = semAcento(p.nome);
    if (temLugar(p)) criarMarcador(p);
    porChave.set(p.chave, p);
    porChave.set(String(p.id), p);
    return p;
  }

  // A interface materializa sobre o mapa quando veio da abertura (sem flash: começa invisível no <head>)
  function chegada() {
    const raiz = document.documentElement;
    if (!raiz.classList.contains("chegando")) return;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        raiz.classList.add("chegou");
        raiz.classList.remove("chegando");
      }),
    );
  }

  // ---------- Pinos ----------
  function criarMarcador(p) {
    const cat = CATEGORIAS[p.cat];
    const pino = el(
      "span",
      { class: "pino", cor: cat.cor },
      el("img", {
        src: iconePonto(p),
        alt: "",
        width: 30,
        height: 30,
        draggable: "false",
        decoding: "async",
      }),
    );
    p._ll = L.latLng(paraLatLng(p.x, p.y));
    const m = L.marker(p._ll, {
      icon: L.divIcon({
        className: "pino-wrap",
        html: pino,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      }),
      title: p.nome,
      keyboard: true,
      riseOnHover: true,
    });
    // no modo "escolher lugar", tocar num pino marca a posição dele (não abre o ponto)
    m.on("click", (ev) =>
      escolhendo
        ? mapa.fire("click", { latlng: ev.latlng })
        : abrir(p, { botao: m.getElement() }),
    );
    m.on("keypress", (e) => {
      if (!escolhendo && e.originalEvent && e.originalEvent.key === "Enter")
        abrir(p, { botao: m.getElement() });
    });
    m.on("add", () => {
      const e = m.getElement();
      if (e) {
        e.setAttribute("role", "button");
        e.setAttribute("aria-label", p.nome + ", " + cat.nome);
      }
    });
    p._pino = pino;
    p._m = m;
  }
  function combina(p, termos) {
    return termos.every((t) => p.busca.includes(t));
  }
  const termos = () => semAcento(consulta).split(/\s+/).filter(Boolean);
  // tipo à mostra: não escondido na lista de grupos e (com chip ligado) é um dos chips
  const tipoAMostra = (cat) =>
    !ocultas.has(cat) && (!filtros.size || filtros.has(cat));
  // ponto à mostra: a categoria (tipoAMostra) e o tipo dentro dela (assaltos/serviços)
  const pontoAMostra = (p) => tipoAMostra(p.cat) && !tipoOculto(p);
  function visivel(p) {
    if (!pontoAMostra(p)) return false;
    const t = termos();
    return !t.length || combina(p, t) || !!ehQuadrante(consulta);
  }
  function atualizarPinos() {
    const lista = [];
    for (const p of pontos) {
      if (!p._m) continue;
      if (!visivel(p) && p !== aberto) continue;
      lista.push({
        id: p.chave,
        marcador: p._m,
        latlng: p._ll,
        pego: false,
        fixo: p === aberto,
        cor: CATEGORIAS[p.cat].cor,
      });
    }
    agrup.definir(lista);
  }

  // ---------- Tipos (carrossel) ----------
  function montarChips() {
    const conta = {};
    pontos.forEach((p) => (conta[p.cat] = (conta[p.cat] || 0) + 1));
    $chips.replaceChildren();
    for (const cat of ORDEM) {
      if (!conta[cat]) continue;
      const b = el(
        "button",
        {
          type: "button",
          class: "chip",
          "aria-pressed": String(filtros.has(cat)),
          "data-cat": cat,
        },
        el("img", { src: iconeSrc(cat), alt: "", width: 24, height: 24 }),
        el("span", { text: CATEGORIAS[cat].nome }),
        el("span", { class: "chip-n", text: String(conta[cat]) }),
      );
      b.style.setProperty("--cor-chip", CATEGORIAS[cat].cor);
      b.classList.toggle("oculta", ocultas.has(cat));
      b.addEventListener("click", () => alternarFiltro(cat, b));
      $chips.append(b);
    }
    // "Tipos": abre a lista de grupos (mostrar/esconder grupos e tipos)
    const tipos = el(
      "button",
      {
        type: "button",
        class: "chip chip-tipos",
        id: "chip-tipos",
        "aria-controls": "bloco-grupos",
      },
      el("span", { "aria-hidden": "true", class: "chip-tipos-ic", text: "☰" }),
      el("span", { text: "Tipos" }),
    );
    tipos.addEventListener("click", () => {
      if (consulta) limparBusca();
      if (ehPC()) abrirLista(true);
      else folhaBusca.irPara("cheia");
      const bg = $("bloco-grupos");
      if (bg)
        requestAnimationFrame(() => {
          $listaArea.scrollTop = 0;
          const prim = bg.querySelector(".grupo-abrir");
          if (prim) prim.focus({ preventScroll: true });
        });
    });
    $chips.prepend(tipos);
    const limpar = el("button", {
      type: "button",
      class: "chip chip-limpar",
      hidden: !filtros.size,
      text: "Limpar",
    });
    limpar.addEventListener("click", () => {
      filtros.clear();
      $chips
        .querySelectorAll(".chip[data-cat]")
        .forEach((c) => c.setAttribute("aria-pressed", "false"));
      depoisDoFiltro();
    });
    $chips.prepend(limpar);
    montarSetaChips();
    if (ehPC()) medirBusca();
  }
  function montarSetaChips() {
    const moldura = $chips.parentElement;
    if (moldura.querySelector(".chips-mais")) return;
    const seta = el(
      "button",
      {
        type: "button",
        class: "chips-mais",
        "aria-label": "Ver mais tipos",
        tabindex: "-1",
      },
      el("span", { "aria-hidden": "true", text: "›" }),
    );
    seta.addEventListener("click", () =>
      $chips.scrollBy({ left: 220, behavior: reduz() ? "auto" : "smooth" }),
    );
    const ver = () =>
      moldura.classList.toggle(
        "no-fim",
        $chips.scrollLeft + $chips.clientWidth >= $chips.scrollWidth - 4,
      );
    $chips.addEventListener("scroll", ver, { passive: true });
    moldura.append(seta);
    ver();
  }
  function alternarFiltro(cat, b) {
    if (filtros.has(cat)) filtros.delete(cat);
    else {
      filtros.add(cat);
      // chip de um tipo escondido: mostrar só ele também o traz de volta
      if (ocultas.delete(cat)) b.classList.remove("oculta");
    }
    b.setAttribute("aria-pressed", String(filtros.has(cat)));
    depoisDoFiltro();
  }
  function depoisDoFiltro() {
    $chips.querySelector(".chip-limpar").hidden = !filtros.size;
    semLugarAberto = false;
    atualizarPinos();
    atualizarLista();
    if (ehPC()) medirBusca();
    if (filtros.size) {
      if (ehPC()) abrirLista(true);
      else if (folhaBusca.atual() === "peek") folhaBusca.irPara("meia");
    }
  }

  // ---------- Busca ----------
  function ehQuadrante(q) {
    const m = /^\s*([a-p])\s*(\d{1,2})\s*$/i.exec(q || "");
    return m && +m[2] >= 1 && +m[2] <= 22 ? m[1].toUpperCase() + +m[2] : null;
  }
  let espera = 0;
  $campo.addEventListener("input", () => {
    $limpar.hidden = !$campo.value;
    clearTimeout(espera);
    espera = setTimeout(() => {
      consulta = $campo.value.trim();
      semLugarAberto = false;
      atualizarPinos();
      atualizarLista();
      $listaArea.scrollTop = 0;
    }, 110);
  });
  $campo.addEventListener("focus", () => {
    if (ehPC()) abrirLista(true);
    else if (folhaBusca.atual() !== "cheia") folhaBusca.irPara("cheia");
  });
  $busca.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    // carro da Lista do Randy achado na busca vem antes (ex.: "Tempesta" leva ao Randy)
    const lr = $("bloco-randy").hidden ? null : $("lista-randy");
    const primeiro =
      (lr && lr.querySelector(".item-randy-carro")) ||
      $lista.querySelector(".item") ||
      (lr && lr.querySelector(".item"));
    if (primeiro) primeiro.click();
  });
  function limparBusca() {
    $campo.value = "";
    consulta = "";
    $limpar.hidden = true;
    atualizarPinos();
    atualizarLista();
    $campo.focus();
  }
  $limpar.addEventListener("click", limparBusca);
  $("vazio-limpar").addEventListener("click", limparBusca);

  function abrirLista(sim) {
    buscaAberta = sim;
    if (ehPC()) $busca.classList.toggle("aberta", sim);
    if (sim) atualizarLista();
  }

  // ---------- Lista ----------
  let esperaLista = 0;
  mapa.on("moveend", () => {
    if (consulta || filtros.size) return;
    clearTimeout(esperaLista);
    esperaLista = setTimeout(atualizarLista, 160);
  });

  function centroLivre() {
    // centro da parte do mapa que a interface não cobre
    const t = mapa.getSize();
    if (ehPC()) return L.point((t.x + 400) / 2, t.y / 2);
    const y = folhaBusca.ativo() ? Math.min(t.y, folhaBusca.y()) : t.y;
    return L.point(t.x / 2, Math.max(60, y / 2));
  }
  function nestaArea(lista) {
    const b = mapa.getBounds();
    const c = centroLivre();
    return lista
      .filter((p) => p._ll && b.contains(p._ll))
      .map((p) => ({ p, d: mapa.latLngToContainerPoint(p._ll).distanceTo(c) }))
      .sort((a, b2) => a.d - b2.d)
      .map((x) => x.p);
  }

  function atualizarLista() {
    if (!pontos.length) return;
    const q = consulta;
    const t = termos();
    const frag = document.createDocumentFragment();
    let total = 0,
      itensPontos = [];
    const quad = ehQuadrante(q);
    // Lista do Randy: item próprio no topo ("Carros para o Randy"); não repete nas listas comuns
    const nRandy = desenharRandyLateral(t);
    const foraDaLista = (p) => nRandy > 0 && p === pontoRandy;
    let semLugar = pontos.filter(
      (p) => !p._ll && !p.ehConjunto && !foraDaLista(p) && pontoAMostra(p),
    );
    // grupos de tipos: só sem busca
    const bg = $("bloco-grupos");
    if (bg) {
      bg.hidden = !!q;
      if (!q) desenharGrupos();
    }

    if (q) {
      $titulo.textContent = "Resultados";
      if (quad) frag.append(el("li", {}, itemQuadrante(quad)));
      const achados = pontos
        .filter((p) => pontoAMostra(p) && combina(p, t) && !foraDaLista(p))
        .map((p) => ({
          p,
          s: p.buscaNome.startsWith(t[0])
            ? 0
            : t.every((x) => p.buscaNome.includes(x))
              ? 1
              : 2,
        }))
        .sort(
          (a, b) =>
            a.s - b.s ||
            (a.p._ll ? 0 : 1) - (b.p._ll ? 0 : 1) ||
            a.p.nome.localeCompare(b.p.nome, "pt-BR"),
        )
        .map((x) => x.p);
      itensPontos = achados;
      semLugar = [];
      // cartas que combinam (nome da carta, cor ou lugar)
      const cartas = [];
      for (const [slug, lista] of Object.entries(conjuntos)) {
        const dono = porChave.get(slug);
        if (!dono || dono.soNoAcamp || !tipoAMostra(dono.cat)) continue;
        for (const c of lista) {
          const txt = semAcento([c.nome, c.cor, c.local, c.area].join(" "));
          if (t.every((x) => txt.includes(x))) cartas.push({ dono, c });
        }
      }
      // itens de acampamento que combinam (nome do item)
      const itensAc = [];
      for (const dono of pontos) {
        if (!dono.acamp || !tipoAMostra(dono.cat)) continue;
        for (const it of dono.acamp.itens)
          if (t.every((x) => semAcento(it.nome + " " + it.tipo).includes(x)))
            itensAc.push({ dono, it });
      }
      itensPontos
        .slice(0, 80)
        .forEach((p) => frag.append(el("li", {}, itemPonto(p))));
      itensAc
        .slice(0, 24)
        .forEach(({ dono, it }) =>
          frag.append(el("li", {}, itemAcamp(dono, it))),
        );
      cartas
        .slice(0, 24)
        .forEach(({ dono, c }) =>
          frag.append(el("li", {}, itemCarta(dono, c))),
        );
      total =
        achados.length +
        itensAc.length +
        cartas.length +
        (quad ? 1 : 0) +
        nRandy;
      $conta.textContent = total
        ? total + (total === 1 ? " achado" : " achados")
        : "";
    } else {
      const base = pontos.filter((p) => pontoAMostra(p) && !foraDaLista(p));
      if (filtros.size === 1)
        $titulo.textContent = CATEGORIAS[[...filtros][0]].nome;
      else if (filtros.size > 1)
        $titulo.textContent = "Os tipos que tu escolheu";
      else $titulo.textContent = "Nesta área";
      itensPontos = filtros.size
        ? base
            .filter((p) => p.ehConjunto)
            .concat(nestaArea(base))
            .concat(
              base.filter((p) => p._ll && !mapa.getBounds().contains(p._ll)),
            )
        : nestaArea(base);
      itensPontos
        .slice(0, 80)
        .forEach((p) => frag.append(el("li", {}, itemPonto(p))));
      total = itensPontos.length;
      $conta.textContent = !total
        ? ""
        : filtros.size
          ? total + (total === 1 ? " lugar" : " lugares")
          : total + " na tela";
      if (!total && !filtros.size) {
        frag.append(
          el(
            "li",
            { class: "vazio" },
            el("p", {
              text: ocultas.size
                ? "Nada à mostra aqui. Os tipos escondidos voltam em “Mostrar tudo”."
                : "Nada marcado nesta parte do mapa. Afasta um pouco.",
            }),
          ),
        );
      }
    }
    $lista.replaceChildren(frag);
    $vazio.hidden = !(q && !total);

    // "Ainda sem lugar no mapa": fica no fim, abre e fecha
    $semLugar.replaceChildren();
    if (semLugar.length) {
      const botao = el(
        "button",
        {
          type: "button",
          class: "sem-lugar-botao",
          "aria-expanded": String(semLugarAberto),
        },
        el("span", {
          text: semLugarAberto
            ? "Esconder os que ainda não têm lugar"
            : "Ainda sem lugar no mapa",
        }),
        el("span", { text: String(semLugar.length) }),
      );
      botao.addEventListener("click", () => {
        semLugarAberto = !semLugarAberto;
        atualizarLista();
      });
      $semLugar.append(botao);
      if (semLugarAberto) {
        const ul = el("ul", { class: "lista" });
        semLugar.forEach((p) => ul.append(el("li", {}, itemPonto(p))));
        $semLugar.append(ul);
      }
    }
    if (aberto) marcarAtivoNaLista();
  }

  function itemPonto(p) {
    const n = (conjuntos[p.slug] || []).filter(temLugar).length;
    const cc = cfgConj(p);
    const sub = p.ehConjunto
      ? CATEGORIAS[p.cat].nome +
        ", " +
        n +
        " " +
        (n === 1 ? cc.sing : cc.plu) +
        " no mapa"
      : p.acamp
        ? CATEGORIAS[p.cat].nome +
          (p.acamp.gangue_nome ? " · " + p.acamp.gangue_nome : "") +
          ", " +
          p.acamp.itens.length +
          (p.acamp.itens.length === 1 ? " item" : " itens")
        : !p._ll
          ? (p.tipoNome || CATEGORIAS[p.cat].nome) + ". Ainda sem lugar no mapa"
          : (p.tipoNome || CATEGORIAS[p.cat].nome) +
            (p.regiao ? ", " + p.regiao : "");
    const b = el(
      "button",
      { type: "button", class: "item", "data-chave": p.chave },
      el("img", {
        src: iconePonto(p),
        alt: "",
        width: 32,
        height: 32,
        loading: "lazy",
      }),
      el("span", { class: "item-nome", text: p.nome }),
      el("span", { class: "item-sub", text: sub }),
    );
    b.addEventListener("click", () => abrir(p, { botao: b }));
    return b;
  }
  function itemCarta(dono, c) {
    const b = el(
      "button",
      { type: "button", class: "item" },
      el("img", {
        src: iconeItemConj(dono),
        alt: "",
        width: 32,
        height: 32,
        loading: "lazy",
      }),
      el("span", {
        class: "item-nome",
        text:
          c.nome +
          (c.cor ? " (" + c.cor + ")" : "") +
          (qtdItem(c) > 1 ? " x" + qtdItem(c) : ""),
      }),
      el("span", {
        class: "item-sub",
        text:
          tipoConj(dono) === "carta"
            ? "Carta de " + dono.nome.replace(/^Conjunto de cartas:?\s*/i, "")
            : dono.nome,
      }),
    );
    b.addEventListener("click", () =>
      abrir(dono, { botao: b, carta: c.chave }),
    );
    return b;
  }
  function itemQuadrante(q) {
    const b = el(
      "button",
      { type: "button", class: "item item-quadrante" },
      el("img", {
        src: "assets/marca/np-monograma.png",
        alt: "",
        width: 32,
        height: 32,
      }),
      el("span", { class: "item-nome", text: "Ir pro quadrante " + q }),
      el("span", {
        class: "item-sub",
        text: "Mostra os pontos dessa parte do mapa",
      }),
    );
    b.addEventListener("click", () => irQuadrante(q));
    return b;
  }
  function irQuadrante(q) {
    const col = "ABCDEFGHIJKLMNOP".indexOf(q[0]);
    const lin = parseInt(q.slice(1), 10) - 1;
    const b = L.latLngBounds(
      paraLatLng(col * 250, lin * 250),
      paraLatLng(col * 250 + 250, lin * 250 + 250),
    );
    $campo.value = "";
    consulta = "";
    $limpar.hidden = true;
    atualizarPinos();
    if (!ehPC()) folhaBusca.irPara("meia");
    const op = ehPC()
      ? { paddingTopLeft: [440, 60], paddingBottomRight: [60, 60] }
      : {
          paddingTopLeft: [24, 70],
          paddingBottomRight: [24, window.innerHeight * 0.5 + 24],
        };
    if (reduz())
      mapa.fitBounds(b.pad(1.2), Object.assign(op, { animate: false }));
    else mapa.flyToBounds(b.pad(1.2), Object.assign(op, { duration: 0.8 }));
  }
  function marcarAtivoNaLista() {
    document
      .querySelectorAll(".item.ativo")
      .forEach((b) => b.classList.remove("ativo"));
    if (!aberto) return;
    document
      .querySelectorAll(`.item[data-chave="${CSS.escape(aberto.chave)}"]`)
      .forEach((b) => b.classList.add("ativo"));
  }

  // ---------- Levar o mapa até um ponto (descontando o cartão/folha) ----------
  function alvoNaTela() {
    const t = mapa.getSize();
    if (ehPC())
      return L.point(clamp(t.x * 0.42, 440, Math.max(440, t.x - 412)), t.y / 2);
    const meia = Math.round(window.innerHeight * (randyNaTela ? 0.56 : 0.42));
    return L.point(t.x / 2, Math.max(70, meia / 2 + 10));
  }
  function levarAte(ll, z) {
    const t = mapa.getSize();
    const alvo = alvoNaTela();
    const centro = mapa.unproject(
      mapa.project(ll, z).subtract(alvo).add(t.divideBy(2)),
      z,
    );
    if (reduz()) {
      mapa.setView(centro, z, { animate: false });
      return;
    }
    const zAgora = mapa.getZoom();
    const px = mapa
      .project(mapa.getCenter(), zAgora)
      .distanceTo(mapa.project(centro, zAgora));
    const longeD = Math.min(
      1,
      px / Math.hypot(t.x, t.y) + Math.abs(z - zAgora) / 3,
    );
    const dur = 0.45 + 0.45 * longeD;
    if (Math.abs(z - zAgora) < 0.01)
      mapa.panTo(centro, {
        animate: true,
        duration: dur * 0.8,
        easeLinearity: 0.2,
      });
    else mapa.flyTo(centro, z, { duration: dur });
  }

  // ---------- Abrir / fechar ponto ----------
  function mostrarCartao() {
    $ponto.hidden = false;
    if (ehPC()) {
      $ponto.classList.remove("aberto");
      posicionarCartao();
      void $ponto.offsetWidth;
      $ponto.classList.add("aberto");
    }
  }
  function abrir(p, op) {
    op = op || {};
    // carro que agora é "só no Randy" (link antigo #p=, histórico): abre o Randy nele
    if (p && p.soNoRandy) {
      const c = randy && randy.carros.find((x) => x.ponto === p.slug);
      if (c && pontoRandy) {
        focarCarroRandy(c, null, !op.semVoo, op);
        return;
      }
    }
    // ponto antigo que virou item de acampamento: abre o acampamento com o item marcado
    if (p && p.soNoAcamp) {
      const dono = porChave.get(p.soNoAcamp);
      if (dono && !dono.soNoAcamp && dono.acamp) {
        const it = dono.acamp.itens.find((i) => i.ponto === p.slug);
        abrir(dono, Object.assign({}, op, { acampItem: it ? it.chave : null }));
        return;
      }
    }
    cancelarEscolha();
    if (formAberto)
      fecharFormulario({ semHistorico: true, manterCartao: true });
    if (aberto && aberto !== p) limparSelecao();
    const jaEra = aberto === p;
    acampDestacado = op.acampItem || (jaEra ? acampDestacado : null);
    aberto = p;
    if (!jaEra) abridor = op.botao || document.activeElement;
    $ponto.classList.remove("ponto-form");
    montarPonto(p);
    // passo a passo: pinos numerados só com o ponto aberto (antes do cartão: no PC ele fica fixo)
    const comPassos = mostrarPassos(p);
    // Lista do Randy: pinos dos carros só com o cartão do Randy aberto (antes do cartão: no PC
    // ele fica fixo ao lado da busca; no celular a folha fica mais baixa)
    const comRandy = p === pontoRandy && mostrarRandy();
    if (!comRandy) {
      esconderRandy();
      randyDestacado = null;
    }
    if (p._pino) p._pino.classList.add("sel");
    mapa.getContainer().classList.add("tem-selecionado");
    atualizarPinos();
    marcarAtivoNaLista();
    const url = "#p=" + encodeURIComponent(p.chave);
    // histórico: 1 entrada só para o ponto aberto (o Voltar do celular fecha o ponto, não sai do site)
    if (!op.semHistorico) {
      const st = history.state || {};
      if (st.ponto || st.form)
        history.replaceState(
          { ponto: p.chave, empurrado: !!(st.empurrado || st.form) },
          "",
          url,
        );
      else history.pushState({ ponto: p.chave, empurrado: true }, "", url);
    }
    mostrarCartao();
    if (!ehPC()) {
      if (!jaEra)
        detenteAntes =
          folhaBusca.atual() === "escondida"
            ? detenteAntes
            : folhaBusca.atual();
      folhaBusca.irPara("escondida");
      if (!folhaPonto.ativo()) folhaPonto.ligar(true);
      folhaPonto.irPara("meia");
    }
    if (comPassos) {
      if (!op.semVoo) enquadrarPassos(p);
    } else if (comRandy) {
      if (!op.semVoo) enquadrarRandy(p);
    } else if (p._ll && !op.semVoo)
      levarAte(p._ll, Math.max(mapa.getZoom(), -1.25));
    if (p.ehConjunto) mostrarCartas(p, op.carta);
    else esconderCartas();
    $rolagem.scrollTop = 0;
    const nome = $("ponto-nome");
    if (nome && !op.semFoco) nome.focus({ preventScroll: true });
    // item do acampamento escolhido (busca, link antigo): rola até ele
    if (acampDestacado) {
      const li = $rolagem.querySelector(
        `.acamp-item[data-chave="${CSS.escape(acampDestacado)}"]`,
      );
      // espera a folha/cartão chegar no lugar antes de medir
      if (li) setTimeout(() => rolarAtePasso(li), reduz() ? 0 : 380);
    }
  }
  function limparSelecao() {
    if (aberto && aberto._pino) aberto._pino.classList.remove("sel");
  }
  function esconderCartao() {
    if (ehPC()) {
      $ponto.classList.remove("aberto");
      setTimeout(
        () => {
          if (!aberto && !formAberto) $ponto.hidden = true;
        },
        reduz() ? 0 : 230,
      );
    } else {
      if (folhaPonto.atual() !== "fechado") folhaPonto.irPara("fechado");
      folhaBusca.irPara(detenteAntes || "peek");
    }
  }
  function fechar(op) {
    op = op || {};
    if (!aberto) return;
    limparSelecao();
    aberto = null;
    mapa.getContainer().classList.remove("tem-selecionado");
    esconderCartas();
    esconderPassos();
    esconderRandy();
    randyDestacado = null;
    atualizarPinos();
    marcarAtivoNaLista();
    if (!op.manterCartao) esconderCartao();
    if (!op.semHistorico) {
      // só volta no histórico se a entrada foi nossa (link aberto de fora: só limpa o #p=)
      if (history.state && history.state.ponto && history.state.empurrado)
        history.back();
      else history.replaceState(null, "", location.pathname + location.search);
    }
    if (
      !op.manterCartao &&
      abridor &&
      document.contains(abridor) &&
      abridor.focus
    )
      abridor.focus({ preventScroll: true });
    abridor = null;
  }
  $fechar.addEventListener("click", () =>
    formAberto ? fecharFormulario() : fechar(),
  );
  window.addEventListener("popstate", (e) => {
    const st = e.state || {};
    if (formAberto && !st.form) {
      fecharFormulario({ semHistorico: true });
      return;
    }
    const chave = st.ponto;
    if (chave && porChave.has(chave))
      abrir(porChave.get(chave), { semHistorico: true });
    else fechar({ semHistorico: true });
  });
  window.addEventListener("hashchange", () => {
    const m = /#p=([^&]+)/.exec(location.hash);
    if (m && (!aberto || aberto.chave !== decodeURIComponent(m[1])))
      abrirPeloEndereco(false);
  });
  function abrirPeloEndereco(inicio) {
    const m = /#p=([^&]+)/.exec(location.hash);
    if (!m) return;
    let chave = "";
    try {
      chave = decodeURIComponent(m[1]);
    } catch (e) {
      return;
    }
    const p = porChave.get(chave);
    if (!p) {
      if (inicio) avisar("Esse ponto não está mais no mapa.");
      return;
    }
    history.replaceState(
      { ponto: p.chave },
      "",
      "#p=" + encodeURIComponent(p.chave),
    );
    abrir(p, { semHistorico: true, semFoco: inicio });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
    const menu = $("menu-conta");
    if (menu && !menu.hidden) return; // conta.js fecha o menu
    if (escolhendo) {
      cancelarEscolha();
      return;
    }
    if (formAberto) {
      fecharFormulario();
      return;
    }
    if (aberto) {
      fechar();
      return;
    }
    if (document.activeElement === $campo && $campo.value) {
      limparBusca();
      return;
    }
    if (ehPC() && buscaAberta && !filtros.size) {
      abrirLista(false);
      $campo.blur();
    } else if (!ehPC() && folhaBusca.atual() !== "peek") {
      $campo.blur();
      folhaBusca.irPara("peek");
    }
  });
  mapa.on("click", (ev) => {
    if (escolhendo) {
      marcarLugar(ev.latlng);
      return;
    }
    if (formAberto) return; // o formulário não fecha sozinho
    if (aberto) {
      fechar();
      return;
    }
    $campo.blur();
    if (ehPC()) {
      if (!consulta && !filtros.size) abrirLista(false);
    } else if (folhaBusca.atual() === "cheia" || folhaBusca.atual() === "meia")
      folhaBusca.irPara("peek");
  });

  // ---------- Cartão do PC preso ao pino ----------
  function posicionarCartao(pt) {
    if ((!aberto && !formAberto) || !ehPC()) return;
    const w = $ponto.offsetWidth,
      h = $ponto.offsetHeight;
    const vw = window.innerWidth,
      vh = window.innerHeight,
      m = 16,
      folga = 30;
    let x, y, origem;
    if (formAberto) {
      x = vw - m - w;
      y = 72;
      origem = "right top"; // formulário: canto direito, abaixo das ações
    } else if (!aberto._ll || passosNaTela || randyNaTela) {
      // sem pino, ou com passos/carros do Randy no mapa: fixo ao lado da busca (preso ao pino
      // cobriria as etapas e os carros)
      x = 16 + 384 + 16;
      y = m;
      origem = "left top";
    } else {
      pt = pt || mapa.latLngToContainerPoint(aberto._ll);
      const direita = pt.x + folga + w <= vw - m;
      x = direita ? pt.x + folga : pt.x - folga - w;
      if (x < m) x = m;
      y = clamp(pt.y - h * 0.32, m, Math.max(m, vh - m - h));
      origem =
        (direita ? "left " : "right ") +
        Math.round(clamp(pt.y - y, 0, h)) +
        "px";
    }
    $ponto.style.setProperty("--x", Math.round(x) + "px");
    $ponto.style.setProperty("--y", Math.round(y) + "px");
    $ponto.style.setProperty("--origem", origem);
  }
  mapa.on("move", () => {
    if (aberto && ehPC()) posicionarCartao();
  });
  mapa.on("zoomanim", (e) => {
    if (!aberto || !aberto._ll || !ehPC() || passosNaTela || randyNaTela)
      return;
    const pt = mapa
      ._latLngToNewLayerPoint(aberto._ll, e.zoom, e.center)
      .add(mapa._getMapPanePos());
    $ponto.classList.add("seguindo");
    posicionarCartao(pt);
  });
  mapa.on("zoomend", () => {
    $ponto.classList.remove("seguindo");
    if (aberto && ehPC()) posicionarCartao();
  });
  // a foto chega depois e o cartão cresce: reposiciona para não sair da tela
  if (window.ResizeObserver)
    new ResizeObserver(() => {
      if (aberto && ehPC()) posicionarCartao();
    }).observe($ponto);

  // ---------- Conteúdo do ponto ----------
  function secao(titulo, ...filhos) {
    return el(
      "section",
      { class: "ponto-secao" },
      el("h3", { text: titulo }),
      ...filhos,
    );
  }
  function credito(foto) {
    return foto.url
      ? el("a", {
          href: foto.url,
          rel: "noopener noreferrer nofollow",
          target: "_blank",
          text: "Foto: " + foto.site,
        })
      : "Foto: " + foto.site;
  }
  // Foto ampliada: <dialog> simples (fecha com Esc, botão ou toque fora)
  function ampliarFoto(src, alt, legenda) {
    const dlg = el(
      "dialog",
      { class: "dialogo dialogo-foto", "aria-label": alt },
      el("img", { src, alt, decoding: "async" }),
      el(
        "div",
        { class: "dialogo-foto-rodape" },
        el("span", {}, legenda),
        el("button", {
          type: "button",
          class: "btn btn-calmo",
          text: "Fechar",
          onclick: () => dlg.close(),
        }),
      ),
    );
    dlg.addEventListener("click", (ev) => {
      if (ev.target === dlg) dlg.close();
    });
    dlg.addEventListener("close", () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
  }
  function figura(src, alt, legenda, legendaGrande) {
    const fig = el(
      "figure",
      { class: "ponto-foto" },
      el(
        "button",
        {
          type: "button",
          class: "ponto-foto-ampliar",
          "aria-label": "Ampliar a foto: " + alt,
          onclick: () => ampliarFoto(src, alt, legendaGrande()),
        },
        el("img", {
          src,
          alt,
          decoding: "async",
          onerror: () => {
            fig.remove();
            $ponto.classList.add("ponto-sem-foto");
          },
        }),
      ),
      el("figcaption", {}, legenda),
    );
    return fig;
  }
  function montarPonto(p) {
    const cat = CATEGORIAS[p.cat];
    const corpo = el("div", { class: "ponto-corpo" });
    const partes = [];
    const autor = p.autor && p.autor.nome ? "@" + p.autor.nome : null;
    const urlPrint = p.print_path && prints[p.print_path];
    const foto = !urlPrint && p.slug ? fotosGuia[p.slug] : null;
    if (urlPrint && imagemSegura(urlPrint)) {
      const leg = "Print enviado por " + (autor || "um seguidor");
      partes.push(figura(urlPrint, "Print de " + p.nome, leg, () => leg));
    } else if (foto) {
      partes.push(
        figura(foto.src, "Foto de " + p.nome + " no jogo", credito(foto), () =>
          credito(foto),
        ),
      );
    }
    $ponto.classList.toggle("ponto-sem-foto", !partes.length);

    corpo.append(
      el(
        "p",
        { class: "ponto-tipo" },
        el("img", {
          src: iconePonto(p),
          alt: "",
          width: 24,
          height: 24,
        }),
        cat.nome,
      ),
      el("h2", { id: "ponto-nome", tabindex: "-1", text: p.nome }),
    );
    // 30/11/2026: tipo dentro da categoria (assaltos, serviços)
    if (p.tipoNome)
      corpo.append(
        el(
          "p",
          { class: "ponto-subtipo" },
          el("span", { class: "ponto-subtipo-rot", text: "Tipo: " }),
          p.tipoNome,
        ),
      );
    if (p.regiao)
      corpo.append(el("p", { class: "ponto-regiao", text: p.regiao }));
    const acoes = el("div", { class: "ponto-acoes" });
    const copiar = el("button", {
      type: "button",
      class: "btn btn-calmo",
      text: "Copiar link",
    });
    copiar.addEventListener("click", () => copiarLink(p));
    acoes.append(copiar);
    if (p._ll && !ehPC()) {
      const ver = el("button", {
        type: "button",
        class: "btn btn-calmo",
        text: "Ver no mapa",
      });
      ver.addEventListener("click", () => {
        folhaPonto.irPara("meia");
        levarAte(p._ll, Math.max(mapa.getZoom(), -0.75));
      });
      acoes.append(ver);
    }
    corpo.append(acoes);

    // 10/12/2026: ordem nova. Como fazer e Onde fica em destaque; o resto vai para "Mais detalhes".
    if (p.como_pegar)
      corpo.append(
        el(
          "section",
          { class: "ponto-secao ponto-comofazer" },
          el("h3", { text: "Como fazer" }),
          el("p", { text: p.como_pegar }),
        ),
      );
    if (p.codigo)
      corpo.append(
        secao(
          "Código",
          el("ul", { class: "codigos" }, el("li", { text: p.codigo })),
        ),
      );
    if (p.passos) corpo.append(montarPassos(p));
    if (p.referencia)
      corpo.append(secao("Onde fica", el("p", { text: p.referencia })));
    if (p.ehConjunto) corpo.append(montarCartas(p));
    if (p === pontoRandy) corpo.append(montarRandy());
    if (p.acamp) corpo.append(montarAcamp(p));

    const mais = el(
      "section",
      { class: "ponto-secao ponto-mais" },
      el("h3", { text: "Mais detalhes" }),
    );
    if (p.o_que_tem)
      mais.append(el("p", { class: "ponto-recompensa", text: p.o_que_tem }));
    if (p.valor)
      mais.append(
        el("p", {
          class: "ponto-recompensa ponto-valor",
          text: dinheiro(p.valor),
        }),
      );
    if (!p._ll && !p.ehConjunto) {
      mais.append(
        el(
          "p",
          { class: "ponto-aviso" },
          el("strong", { text: "Ainda sem lugar no mapa." }),
          " Quando alguém achar no jogo, a gente marca aqui.",
        ),
      );
    } else if (p.conferir) {
      mais.append(
        el(
          "p",
          { class: "ponto-aviso" },
          el("strong", { text: "Ainda falta conferir no jogo." }),
          " O lugar pode estar um pouco fora.",
        ),
      );
    } else if (p.precisao && p._ll) {
      mais.append(
        el("p", { class: "ponto-precisao", text: "Posição: " + p.precisao }),
      );
    }
    if (p.observacoes)
      mais.append(
        el(
          "p",
          { class: "ponto-atencao" },
          el("strong", { text: "Atenção: " }),
          p.observacoes,
        ),
      );
    if (autor)
      mais.append(
        el(
          "p",
          { class: "ponto-autor" },
          "Marcado por ",
          el("strong", { text: autor }),
          p.descoberto_em ? ", " + data(p.descoberto_em) : "",
        ),
      );
    const fontes = (p.fontes || [])
      .map((f) => linkSeguro(f))
      .filter(Boolean)
      .slice(0, 8);
    if (fontes.length) {
      const vistos = new Set();
      const links = [];
      for (const f of fontes) {
        const d = dominio(f);
        if (!d || vistos.has(d)) continue;
        vistos.add(d);
        links.push(
          el(
            "li",
            {},
            el("a", {
              href: f,
              rel: "noopener noreferrer nofollow ugc",
              target: "_blank",
              text: d,
            }),
          ),
        );
      }
      mais.append(
        el(
          "div",
          { class: "ponto-fontes" },
          el("span", { class: "ponto-fontes-rot", text: "Achado por" }),
          el("ul", { class: "fontes" }, links),
        ),
      );
    }
    mais.append(
      el(
        "p",
        { class: "ponto-rodape" },
        el("button", {
          type: "button",
          class: "link-discreto",
          text: "Denunciar este ponto",
          onclick: () => denunciar(p),
        }),
      ),
    );
    corpo.append(mais);
    partes.push(corpo);
    $rolagem.replaceChildren(...partes);
  }

  function copiarLink(p) {
    const url =
      location.origin + location.pathname + "#p=" + encodeURIComponent(p.chave);
    const q = p._ll ? quadrante(p.x, p.y) : null;
    const ok = () =>
      avisar("Link copiado." + (q ? " Fica no quadrante " + q + "." : ""));
    const falhou = () =>
      avisar("Não deu pra copiar. O link tá na barra do navegador.");
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(url).then(ok, falhou);
    else falhou();
  }
  let esperaAviso = 0;
  function avisar(texto) {
    $aviso.textContent = texto;
    $aviso.classList.add("mostrar");
    clearTimeout(esperaAviso);
    esperaAviso = setTimeout(() => $aviso.classList.remove("mostrar"), 2600);
  }

  async function denunciar(p) {
    if (!perfil) {
      avisar("Entra com o Discord pra denunciar.");
      return;
    }
    const motivo = await perguntar({
      titulo: "Denunciar ponto",
      texto:
        "Conta o que está errado (informação falsa, print impróprio, spam). A moderação vai olhar.",
      campo: true,
      rotuloCampo: "O que está errado?",
      confirmar: "Enviar denúncia",
      minimo: 5,
    });
    if (!motivo) return;
    try {
      await api.denunciar(p.id, motivo);
      avisar("Denúncia enviada. Valeu demais!");
    } catch (e) {
      aviso(textoErro(e), "erro");
    }
  }

  // ---------- Cartas do conjunto ----------
  function montarCartas(p) {
    const lista = conjuntos[p.slug] || [];
    const noMapa = lista.filter(temLugar).length;
    const cc = cfgConj(p);
    const soma = lista.reduce((n, c) => n + qtdItem(c), 0);
    const titulo =
      soma !== lista.length
        ? soma +
          " " +
          cc.plu +
          " em " +
          lista.length +
          " lugares, " +
          noMapa +
          " no mapa"
        : lista.length +
          " " +
          (lista.length === 1 ? cc.sing : cc.plu) +
          ", " +
          noMapa +
          " no mapa";
    const sec = el("section", {
      class: "ponto-secao cartas cartas-" + tipoConj(p),
    });
    const chave = el("input", {
      type: "checkbox",
      role: "switch",
      checked: noMapa > 0,
      disabled: !noMapa,
      id: "cartas-ligadas",
    });
    chave.addEventListener("change", () => {
      if (chave.checked) mostrarCartas(p);
      else esconderCartas();
    });
    sec.append(
      el(
        "div",
        { class: "cartas-cab" },
        el("h3", { text: titulo }),
        el(
          "label",
          { class: "alternar", for: "cartas-ligadas" },
          tipoConj(p) === "carta"
            ? "Mostrar no mapa"
            : "Mostrar " + cc.plu + " no mapa",
          chave,
        ),
      ),
    );
    const base = conjBase[p.slug];
    if (conjAviso[p.slug])
      sec.append(
        el("p", { class: "cartas-nota cartas-aviso", text: conjAviso[p.slug] }),
      );
    if (base)
      sec.append(
        el("p", {
          class: "cartas-nota cartas-base",
          text:
            base.nome +
            " (pino “FV” no mapa): " +
            base.local +
            (base.texto ? " " + base.texto : ""),
        }),
      );
    const porArea = new Map();
    for (const c of lista) {
      // dobrões: lista corrida (cada grupo já é uma área)
      const a = cc.agrupar ? c.area || "Outros lugares" : "";
      if (!porArea.has(a)) porArea.set(a, []);
      porArea.get(a).push(c);
    }
    const ordem = [...porArea.keys()].sort((a, b) =>
      a === "Outros lugares"
        ? 1
        : b === "Outros lugares"
          ? -1
          : a.localeCompare(b, "pt-BR"),
    );
    for (const area of ordem) {
      const ul = el("ul", {});
      for (const c of porArea.get(area)) {
        const b = el(
          "button",
          {
            type: "button",
            class: "carta",
            "data-chave": c.chave,
            "aria-label": temLugar(c)
              ? "Ver no mapa: " + c.nome + (c.cor ? " " + c.cor : "")
              : null,
          },
          el("img", {
            src: iconeItemConj(p),
            alt: "",
            width: 22,
            height: 22,
          }),
          el(
            "span",
            { class: "carta-nome" },
            c.nome,
            c.cor
              ? el("span", { class: "carta-cor", text: " " + c.cor })
              : null,
            qtdItem(c) > 1
              ? el("span", { class: "carta-qtd", text: " x" + qtdItem(c) })
              : null,
          ),
          el(
            "span",
            { class: "carta-local" },
            c.local || "Sem descrição do lugar.",
            c.conferir ? el("em", { text: " Falta conferir no jogo." }) : null,
            !temLugar(c) && tipoConj(p) !== "carta"
              ? el("em", { text: " Ainda sem pino no mapa." })
              : null,
          ),
        );
        b.addEventListener("click", () =>
          selecionarCarta(c.chave, { daLista: true }),
        );
        const li = el("li", {}, b);
        // foto do item (flamingos, meteoritos, dobrões) com crédito e link
        const ft = c.foto ? fotosGuia[c.foto] : null;
        if (ft)
          li.append(
            el(
              "div",
              { class: "carta-foto" },
              el(
                "button",
                {
                  type: "button",
                  class: "randy-foto",
                  "aria-label": "Ampliar a foto: " + c.nome,
                  onclick: () =>
                    ampliarFoto(ft.src, "Foto de " + c.nome, credito(ft)),
                },
                el("img", {
                  src: ft.src,
                  alt: "",
                  width: 88,
                  height: 56,
                  loading: "lazy",
                  decoding: "async",
                  onerror: (ev) => {
                    const x = ev.target.closest(".carta-foto");
                    if (x) x.remove();
                  },
                }),
              ),
              el("p", { class: "carta-fonte" }, credito(ft)),
            ),
          );
        const fs = temLugar(c)
          ? (c.fontes || [])
              .map((x) => ({
                site: String(x.site || ""),
                url: linkSeguro(x.url),
              }))
              .filter((x) => x.url)
          : [];
        if (fs.length) {
          li.append(
            el(
              "p",
              { class: "carta-fonte" },
              "Posição: ",
              fs.flatMap((f, i) => [
                i ? ", " : null,
                el("a", {
                  href: f.url,
                  rel: "noopener noreferrer nofollow",
                  target: "_blank",
                  text: f.site || dominio(f.url),
                }),
              ]),
            ),
          );
        }
        ul.append(li);
      }
      sec.append(
        el(
          "div",
          { class: "cartas-area" },
          area
            ? el("h4", {
                text:
                  area +
                  (cc.agrupar && tipoConj(p) !== "carta"
                    ? " (" +
                      porArea.get(area).reduce((n, c) => n + qtdItem(c), 0) +
                      ")"
                    : ""),
              })
            : null,
          ul,
        ),
      );
    }
    sec.append(
      el("p", {
        class: "cartas-nota",
        text: cc.nota,
      }),
    );
    return sec;
  }
  function mostrarCartas(p, chaveInicial) {
    esconderCartas();
    const lista = (conjuntos[p.slug] || []).filter(temLugar);
    if (!lista.length) return;
    const marcadores = new Map();
    const ll = [];
    for (const c of lista) {
      const pino = el(
        "span",
        {
          class:
            "pino pino-carta pino-conj-" +
            tipoConj(p) +
            (c.conferir ? " conferir" : "") +
            (c.carro ? " com-qtd com-carro carro-" + c.carro : "") +
            (!c.carro && qtdItem(c) > 1 ? " com-qtd" : ""),
          "data-qtd": c.carro
            ? String(c.carro)
            : qtdItem(c) > 1
              ? "x" + qtdItem(c)
              : null,
        },
        el("img", {
          src: iconeItemConj(p),
          alt: "",
          width: 20,
          height: 20,
          draggable: "false",
        }),
      );
      const pos = L.latLng(paraLatLng(c.x, c.y));
      const nome = c.nome + (c.cor ? " " + c.cor : "");
      const titulo =
        nome +
        (c.local ? ", " + c.local : "") +
        (c.conferir ? " (a conferir no jogo)" : "");
      const m = L.marker(pos, {
        pane: "cartas",
        icon: L.divIcon({
          className: "pino-wrap",
          html: pino,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        }),
        title: titulo.length > 140 ? titulo.slice(0, 139) + "…" : titulo,
        keyboard: true,
      }).addTo(mapa);
      const elm = m.getElement();
      if (elm) {
        elm.dataset.chave = c.chave;
        elm.setAttribute("role", "button");
        elm.setAttribute(
          "aria-label",
          (tipoConj(p) === "carta" ? "Carta " : "") +
            nome +
            (qtdItem(c) > 1 ? " (" + qtdItem(c) + ")" : "") +
            (c.local ? ", " + c.local : ""),
        );
      }
      m.on("click", () => selecionarCarta(c.chave, { doMapa: true }));
      m.on("keypress", (e) => {
        if (e.originalEvent && e.originalEvent.key === "Enter")
          selecionarCarta(c.chave, { doMapa: true });
      });
      marcadores.set(c.chave, { m, pino, c, pos });
      ll.push(pos);
    }
    const bs = conjBase[p.slug];
    let baseM = null;
    if (bs) {
      const pos = L.latLng(paraLatLng(bs.x, bs.y));
      baseM = L.marker(pos, {
        pane: "cartas",
        icon: L.divIcon({
          className: "pino-wrap",
          html: el("span", { class: "pino pino-base" }, "FV"),
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        }),
        title: bs.nome + ": onde você entrega as carcaças",
        keyboard: false,
      }).addTo(mapa);
      ll.push(pos);
    }
    cartasNaTela = { p, marcadores, baseM };
    mapa.getContainer().classList.add("com-cartas");
    if (chaveInicial && marcadores.has(chaveInicial)) {
      selecionarCarta(chaveInicial, { daLista: true });
      return;
    }
    const b = L.latLngBounds(ll);
    const op = ehPC()
      ? { paddingTopLeft: [416 + 368 + 24, 48], paddingBottomRight: [48, 48] }
      : {
          paddingTopLeft: [24, 64],
          paddingBottomRight: [24, window.innerHeight * 0.58 + 16],
        };
    if (reduz()) mapa.fitBounds(b, Object.assign(op, { animate: false }));
    else
      mapa.flyToBounds(b, Object.assign(op, { duration: 0.8, maxZoom: -0.5 }));
  }
  function esconderCartas() {
    if (!cartasNaTela) return;
    cartasNaTela.marcadores.forEach(({ m }) => m.remove());
    if (cartasNaTela.baseM) cartasNaTela.baseM.remove();
    cartasNaTela = null;
    mapa.getContainer().classList.remove("com-cartas");
  }
  function selecionarCarta(chave, op) {
    if (!cartasNaTela && aberto) {
      const ch = $("cartas-ligadas");
      if (ch && !ch.disabled) {
        ch.checked = true;
        mostrarCartas(aberto);
      }
    }
    if (!cartasNaTela) return;
    const alvo = cartasNaTela.marcadores.get(chave);
    cartasNaTela.marcadores.forEach(({ pino, m }) => {
      pino.classList.remove("carta-sel");
      m.setZIndexOffset(0);
    });
    $rolagem
      .querySelectorAll(".carta.ativa")
      .forEach((b) => b.classList.remove("ativa"));
    const linha = $rolagem.querySelector(
      `.carta[data-chave="${CSS.escape(chave)}"]`,
    );
    if (linha) linha.classList.add("ativa");
    if (!alvo) return;
    alvo.pino.classList.add("carta-sel");
    alvo.m.setZIndexOffset(1000);
    if (op && op.doMapa && linha) {
      if (!ehPC() && folhaPonto.atual() === "fechado")
        folhaPonto.irPara("meia");
      linha.scrollIntoView({
        block: "nearest",
        behavior: reduz() ? "auto" : "smooth",
      });
    }
    if (op && op.daLista) {
      if (!ehPC() && folhaPonto.atual() === "cheia") folhaPonto.irPara("meia");
      const z = Math.max(mapa.getZoom(), -0.75);
      const t = mapa.getSize();
      const alvoTela = ehPC()
        ? L.point(clamp((416 + 368 + t.x) / 2, 420, t.x - 60), t.y / 2)
        : alvoNaTela();
      const centro = mapa.unproject(
        mapa.project(alvo.pos, z).subtract(alvoTela).add(t.divideBy(2)),
        z,
      );
      if (reduz()) mapa.setView(centro, z, { animate: false });
      else mapa.flyTo(centro, z, { duration: 0.6 });
    }
  }

  // ---------- Passo a passo (easter eggs e mistérios) ----------
  // Igual ao mapa da live (28/11/2026), no visual do site novo. Com o ponto aberto: pinos com o
  // NÚMERO da etapa (cor do tipo, contorno escuro), ligados por uma linha fina na ordem (tracejada
  // se uma das pontas é "a conferir"); etapas no mesmo lugar = 1 pino só ("7·8·9"); "?" = posição
  // de 1 fonte. Camada própria, fora dos grupos; tudo some ao fechar o ponto. No PC o cartão fica
  // fixo ao lado da busca enquanto há passos no mapa, e o mapa enquadra as etapas no resto da tela.
  const passosComLugar = (p) =>
    p && Array.isArray(p.passos) ? p.passos.filter(temLugar) : [];
  function montarPassos(p) {
    const lista = p.passos || [];
    const noMapa = passosComLugar(p).length;
    const sec = el("section", {
      class: "ponto-secao passos",
      cor: CATEGORIAS[p.cat].cor,
    });
    sec.append(
      el(
        "div",
        { class: "passos-cab" },
        el("h3", { text: "Passo a passo" }),
        el("p", {
          class: "passos-conta",
          text: noMapa + " de " + lista.length + " no mapa",
        }),
      ),
    );
    if (p.passosResumo)
      sec.append(el("p", { class: "passos-resumo", text: p.passosResumo }));
    const ol = el("ol", { class: "passos-lista" });
    for (const s of lista) {
      const tem = temLugar(s);
      const corpo = el(
        "div",
        { class: "passo-corpo" },
        el("p", { class: "passo-texto", text: s.texto }),
      );
      if (s.lugar)
        corpo.append(el("p", { class: "passo-lugar", text: s.lugar }));
      if (s.foto) {
        // o el() só aceita link https/.html no href: a foto é do próprio site e o caminho já foi
        // validado (img/guias/passo-*.webp), então o href vai direto
        const abrir = el(
          "a",
          {
            target: "_blank",
            rel: "noopener noreferrer",
            "aria-label": "Abrir a foto do passo " + s.n + " inteira",
          },
          el("img", {
            src: s.foto.src,
            alt: "Foto do passo " + s.n,
            loading: "lazy",
            decoding: "async",
            onerror: (ev) => {
              const f = ev.target.closest(".passo-foto");
              if (f) f.remove();
            },
          }),
        );
        abrir.setAttribute("href", s.foto.src);
        corpo.append(
          el(
            "figure",
            { class: "passo-foto" },
            abrir,
            el("figcaption", { class: "passo-fonte" }, credito(s.foto)),
          ),
        );
      }
      if (tem) {
        const linha = el(
          "div",
          { class: "passo-mapa" },
          el("button", {
            type: "button",
            class: "passo-ver",
            "aria-label": "Ver o passo " + s.n + " no mapa",
            text: "Ver no mapa",
            onclick: () => focarPasso(s.n, { voar: true }),
          }),
        );
        if (s.conferir)
          linha.append(
            el("span", {
              class: "passo-conferir",
              text: "Falta conferir no jogo",
            }),
          );
        corpo.append(linha);
        const fs = (s.fontes || [])
          .map((x) => ({
            site: String((x && x.site) || "").slice(0, 40),
            url: linkSeguro(x && x.url),
          }))
          .filter((x) => x.url);
        if (fs.length)
          corpo.append(
            el(
              "p",
              { class: "passo-fonte" },
              "Posição: ",
              fs.flatMap((f, i) => [
                i ? ", " : null,
                el("a", {
                  href: f.url,
                  rel: "noopener noreferrer nofollow",
                  target: "_blank",
                  text: f.site || dominio(f.url),
                }),
              ]),
            ),
          );
      }
      ol.append(
        el(
          "li",
          {
            class: "passo " + (tem ? "com-lugar" : "sem-lugar"),
            "data-n": String(s.n),
          },
          el("span", {
            class: "passo-num",
            "aria-hidden": "true",
            text: String(s.n),
          }),
          corpo,
        ),
      );
    }
    sec.append(ol);
    if (passosComLugar(p).some((s) => s.conferir))
      sec.append(
        el("p", {
          class: "passos-nota",
          text: "Pino com “?” = posição de uma fonte só: confere no jogo.",
        }),
      );
    return sec;
  }

  // Desenha a linha e os pinos das etapas do ponto. Devolve true se algo foi para o mapa.
  function mostrarPassos(p) {
    esconderPassos();
    const lista = passosComLugar(p);
    if (!lista.length) return false;
    const cor = CATEGORIAS[p.cat].cor;
    const camada = L.layerGroup();
    for (let i = 1; i < lista.length; i++) {
      const a = lista[i - 1],
        b = lista[i];
      if (a.x === b.x && a.y === b.y) continue;
      const pts = [paraLatLng(a.x, a.y), paraLatLng(b.x, b.y)];
      const trac = a.conferir || b.conferir;
      const base = {
        pane: "passosLinha",
        interactive: false,
        dashArray: trac ? "6 6" : null,
        lineCap: trac ? "butt" : "round",
      };
      camada.addLayer(
        L.polyline(
          pts,
          Object.assign({}, base, {
            color: "#12072a",
            weight: 5,
            opacity: 0.7,
            className: "linha-passo-fundo",
          }),
        ),
      );
      camada.addLayer(
        L.polyline(
          pts,
          Object.assign({}, base, {
            color: cor,
            weight: 2,
            opacity: 0.95,
            className: "linha-passo" + (trac ? " conferir" : ""),
          }),
        ),
      );
    }
    // etapas no mesmo lugar viram 1 pino só ("7·8·9")
    const porLugar = new Map();
    for (const s of lista) {
      const k = s.x + "," + s.y;
      if (!porLugar.has(k)) porLugar.set(k, []);
      porLugar.get(k).push(s);
    }
    const pinos = new Map();
    for (const [k, ss] of porLugar) {
      const ns = ss.map((s) => s.n);
      const rotulo = ns.join("·");
      const conf = ss.some((s) => s.conferir);
      const pino = el(
        "span",
        { class: "pino-passo" + (conf ? " conferir" : ""), cor },
        // o "·" da Overpass é vazio (largura 0): o ponto do meio vem da letra do sistema
        ns.flatMap((n, i) => [
          i ? el("span", { class: "sep", text: "·" }) : null,
          String(n),
        ]),
      );
      const larg = Math.max(36, 18 + rotulo.length * 8);
      const descricao = ss
        .map(
          (s) =>
            "Passo " +
            s.n +
            (s.lugar ? ": " + s.lugar : "") +
            (s.conferir ? " (a conferir no jogo)" : ""),
        )
        .join(" / ");
      const m = L.marker(L.latLng(paraLatLng(ss[0].x, ss[0].y)), {
        pane: "passos",
        icon: L.divIcon({
          className: "pino-passo-wrap",
          html: pino,
          iconSize: [larg, 36],
          iconAnchor: [larg / 2, 18],
        }),
        title: descricao,
        keyboard: true,
      });
      // clicar: marca a etapa no cartão; com 2+ etapas no mesmo pino, cada clique vai à próxima
      const escolher = () => {
        const i = ns.indexOf(passoSel);
        focarPasso(ns[i < 0 ? 0 : (i + 1) % ns.length], { rolar: true });
      };
      m.on("click", escolher);
      m.on("keypress", (e) => {
        if (e.originalEvent && e.originalEvent.key === "Enter") escolher();
      });
      camada.addLayer(m);
      pinos.set(k, { m, pino, ns, descricao });
    }
    camada.addTo(mapa);
    pinos.forEach(({ m, ns, descricao }) => {
      const e = m.getElement();
      if (!e) return;
      e.setAttribute("role", "button");
      e.setAttribute("aria-label", descricao);
      e.dataset.passo = ns.join(",");
    });
    passosNaTela = { p, camada, pinos };
    mapa.getContainer().classList.add("com-passos");
    if (nomesGTA) nomesGTA.atualizar();
    return true;
  }
  function esconderPassos() {
    passoSel = null;
    if (!passosNaTela) return;
    passosNaTela.camada.remove();
    passosNaTela = null;
    mapa.getContainer().classList.remove("com-passos");
    if (nomesGTA) nomesGTA.atualizar();
  }
  // Caixas (px do mapa) dos pinos das etapas, para os nomes do mapa não ficarem por cima
  function retangulosPassos() {
    if (!passosNaTela) return [];
    const caixa = mapa.getContainer().getBoundingClientRect();
    const saida = [];
    passosNaTela.pinos.forEach(({ pino }) => {
      const r = pino.getBoundingClientRect();
      if (!r.width) return;
      saida.push({
        grupo: false,
        x1: r.left - caixa.left - 4,
        y1: r.top - caixa.top - 4,
        x2: r.right - caixa.left + 4,
        y2: r.bottom - caixa.top + 4,
      });
    });
    return saida;
  }
  // Ao abrir o ponto: todas as etapas com lugar (e o pino do ponto) na parte livre do mapa
  function enquadrarPassos(p) {
    const ll = passosComLugar(p).map((s) => L.latLng(paraLatLng(s.x, s.y)));
    if (p._ll) ll.push(p._ll);
    if (!ll.length) return;
    const b = L.latLngBounds(ll);
    const op = ehPC()
      ? { paddingTopLeft: [416 + 368 + 40, 64], paddingBottomRight: [64, 64] }
      : {
          paddingTopLeft: [40, 64],
          paddingBottomRight: [40, window.innerHeight * 0.58 + 32],
        };
    op.maxZoom = -0.5; // 1 etapa só (ou todas coladas): não chega no zoom máximo
    if (reduz()) mapa.fitBounds(b, Object.assign(op, { animate: false }));
    else mapa.flyToBounds(b, Object.assign(op, { duration: 0.8 }));
  }
  // Rola SÓ o cartão/folha até a etapa ficar na parte visível (no celular a folha está pela metade)
  function rolarAtePasso(li) {
    const r = $rolagem.getBoundingClientRect();
    const topo = Math.max(r.top, 0),
      fundo = Math.min(r.bottom, window.innerHeight);
    const rl = li.getBoundingClientRect();
    const livre = fundo - topo;
    const delta =
      rl.height + 24 > livre
        ? rl.top - topo - 12
        : rl.top - (topo + (livre - rl.height) / 2);
    $rolagem.scrollTo({
      top: $rolagem.scrollTop + delta,
      behavior: reduz() ? "auto" : "smooth",
    });
  }
  // Destaca a etapa n (pino maior + linha marcada no cartão). op.rolar = rola o cartão até ela;
  // op.voar = leva o mapa até o pino (com "menos movimento" só pula, sem voo).
  function focarPasso(n, op) {
    op = op || {};
    if (!passosNaTela) return;
    passoSel = n;
    let alvo = null;
    passosNaTela.pinos.forEach((x) => {
      const sel = x.ns.includes(n);
      x.pino.classList.toggle("passo-sel", sel);
      x.m.setZIndexOffset(sel ? 1000 : 0);
      if (sel) alvo = x;
    });
    $rolagem
      .querySelectorAll(".passo.ativo")
      .forEach((x) => x.classList.remove("ativo"));
    const li = $rolagem.querySelector(`.passo[data-n="${n}"]`);
    if (li) {
      li.classList.add("ativo");
      if (op.rolar) rolarAtePasso(li);
    }
    if (op.voar && alvo) {
      if (!ehPC() && folhaPonto.atual() === "cheia") folhaPonto.irPara("meia");
      const z = Math.max(mapa.getZoom(), -0.75);
      const t = mapa.getSize();
      const alvoTela = ehPC()
        ? L.point(clamp((416 + 368 + t.x) / 2, 420, t.x - 60), t.y / 2)
        : alvoNaTela();
      const centro = mapa.unproject(
        mapa
          .project(alvo.m.getLatLng(), z)
          .subtract(alvoTela)
          .add(t.divideBy(2)),
        z,
      );
      if (reduz()) mapa.setView(centro, z, { animate: false });
      else mapa.flyTo(centro, z, { duration: 0.6 });
    }
  }

  // ---------- Lista do Randy (carros de luxo que o Randy compra em Balsero), 29/11/2026 ----------
  // Igual ao mapa da live, no visual do site novo. Dados em dados/randy.json (estático). Na busca:
  // item próprio "Lista do Randy" no topo ("Carros para o Randy"); com texto, os carros achados
  // aparecem embaixo dele (clicar abre o Randy no carro). No cartão do Randy: a lista dos carros
  // (foto com crédito, valor, lugares com "Ver no mapa", "Posição: <site>", "Falta conferir").
  // No mapa: com o cartão do Randy aberto, 1 pino (silhueta de carro) por LUGAR de cada carro,
  // camada própria, fora dos grupos; "?" = a conferir/1 fonte; somem ao fechar. Sem "peguei":
  // os pinos nunca ficam cinza.
  const TIPO_LOCAL = {
    fixo: "Lugar fixo",
    area: "Aparece numa área",
    transito: "Trânsito",
    missao: "Missão",
  };
  const lugaresComPos = (c) => c.lugares.filter(temLugar);
  // texto da busca de cada carro (o nome do ponto antigo também acha o carro)
  function prepararRandy() {
    pontoRandy = randy ? porChave.get(randy.slug) || null : null;
    if (!pontoRandy || pontoRandy.soNoRandy) {
      pontoRandy = null;
      return;
    }
    for (const c of randy.carros) {
      const antigo = c.ponto ? porChave.get(c.ponto) : null;
      c.busca = semAcento(
        [
          c.nome,
          c.fabricante,
          c.modelo,
          antigo ? antigo.nome : "",
          ...c.lugares.map((l) => l.onde),
        ].join(" "),
      );
    }
    // o pino do Randy fica à mostra quando a busca acha um carro dele
    pontoRandy.busca += " " + randy.carros.map((c) => c.busca).join(" ");
  }
  const fotoCarro = (c) => (c.foto && fotosGuia[c.foto]) || null;
  function linksFonte(lista) {
    return (lista || []).flatMap((f, i) => [
      i ? ", " : null,
      el("a", {
        href: f.url,
        rel: "noopener noreferrer nofollow",
        target: "_blank",
        text: f.site || dominio(f.url),
      }),
    ]);
  }

  // Lateral: "Carros para o Randy". Devolve quantos itens mostrou (0 = bloco escondido).
  function desenharRandyLateral(t) {
    const bloco = $("bloco-randy"),
      ul = $("lista-randy");
    const p = pontoRandy;
    const termosB = t || [];
    const achados =
      p && termosB.length
        ? randy.carros.filter((c) => termosB.every((x) => c.busca.includes(x)))
        : [];
    const mostra =
      !!p &&
      tipoAMostra(p.cat) &&
      (!termosB.length || achados.length > 0 || combina(p, termosB));
    bloco.hidden = !mostra;
    if (!mostra) {
      ul.replaceChildren();
      return 0;
    }
    const nLug = randy.carros.reduce((n, c) => n + lugaresComPos(c).length, 0);
    const itens = [];
    const b = el(
      "button",
      {
        type: "button",
        class: "item item-randy",
        "data-chave": p.chave,
        "aria-label":
          "Lista do Randy: " +
          randy.carros.length +
          " carros, " +
          nLug +
          " lugares no mapa",
      },
      el("img", {
        src: iconeSrc(p.cat, false, "carro", "randy"),
        alt: "",
        width: 32,
        height: 32,
      }),
      el("span", { class: "item-nome", text: "Lista do Randy" }),
      el("span", {
        class: "item-sub",
        text: randy.carros.length + " carros de luxo · entrega em Balsero",
      }),
    );
    b.addEventListener("click", () => abrir(p, { botao: b }));
    itens.push(el("li", {}, b));
    for (const c of achados.slice(0, 24)) {
      const onde = c.lugares.find((l) => l.onde);
      const b2 = el(
        "button",
        {
          type: "button",
          class: "item item-randy-carro",
          "data-carro": c.chave,
        },
        el("img", {
          src: iconeSrc("veiculos", false, "carro", "randy"),
          alt: "",
          width: 32,
          height: 32,
          loading: "lazy",
        }),
        el("span", { class: "item-nome", text: c.nome }),
        el("span", {
          class: "item-sub",
          text:
            "Na Lista do Randy · " +
            (onde ? onde.onde : TIPO_LOCAL[c.tipo_local] || "sem lugar fixo"),
        }),
      );
      b2.addEventListener("click", () =>
        focarCarroRandy(c, null, true, { botao: b2 }),
      );
      itens.push(el("li", {}, b2));
    }
    ul.replaceChildren(...itens);
    return itens.length;
  }

  // Cartão do Randy: a lista dos carros
  function montarRandy() {
    const carros = randy ? randy.carros : [];
    const nLug = carros.reduce((n, c) => n + lugaresComPos(c).length, 0);
    const semLugar = carros.filter((c) => !lugaresComPos(c).length).length;
    const sec = el("section", {
      class: "ponto-secao randy",
      cor: CATEGORIAS.veiculos.cor,
    });
    sec.append(
      el(
        "div",
        { class: "passos-cab" },
        el("h3", { text: "Carros da lista" }),
        el("p", {
          class: "passos-conta",
          id: "randy-no-mapa",
          text:
            carros.length +
            " carros · " +
            nLug +
            (nLug === 1 ? " lugar" : " lugares") +
            " no mapa",
        }),
      ),
    );
    if (semLugar)
      sec.append(
        el("p", {
          class: "randy-aviso-sem",
          text:
            semLugar +
            (semLugar === 1
              ? " carro ainda sem lugar no mapa (aparece numa área ou no trânsito)."
              : " carros ainda sem lugar no mapa (aparecem numa área ou no trânsito)."),
        }),
      );
    if (randy && randy.resumo)
      sec.append(
        el(
          "details",
          { class: "randy-mais randy-pesquisa" },
          el("summary", { text: "Resumo da pesquisa" }),
          el("p", { text: randy.resumo }),
        ),
      );
    const ul = el("ul", { class: "randy-lista", id: "randy-lista" });
    for (const c of carros) ul.append(itemRandy(c));
    sec.append(ul);
    if (carros.some((c) => lugaresComPos(c).some((l) => l.conferir)))
      sec.append(
        el("p", {
          class: "passos-nota",
          text: "Pino com “?” = posição de uma fonte só: confere no jogo.",
        }),
      );
    if (randy && randy.fontes.length)
      sec.append(
        el(
          "p",
          { class: "passo-fonte randy-fontes" },
          "Fontes da lista: ",
          linksFonte(randy.fontes),
        ),
      );
    return sec;
  }
  function itemRandy(c) {
    const foto = fotoCarro(c);
    const sub = [c.fabricante, c.modelo].filter(Boolean).join(" ");
    const tipo = TIPO_LOCAL[c.tipo_local] || "";
    const linhaSub = [
      sub && semAcento(sub) !== semAcento(c.nome) ? sub : "",
      tipo,
    ]
      .filter(Boolean)
      .join(" · ");
    const cab = el(
      "div",
      { class: "randy-cab" },
      foto
        ? el(
            "button",
            {
              type: "button",
              class: "randy-foto",
              "aria-label": "Ampliar a foto: " + c.nome,
              onclick: () =>
                ampliarFoto(foto.src, "Foto de " + c.nome, credito(foto)),
            },
            el("img", {
              src: foto.src,
              alt: "",
              width: 88,
              height: 56,
              loading: "lazy",
              decoding: "async",
              onerror: (ev) => {
                const b = ev.target.closest(".randy-foto");
                if (b) b.remove();
              },
            }),
          )
        : null,
      el(
        "div",
        { class: "randy-txt" },
        el("p", { class: "randy-nome", text: c.nome }),
        linhaSub ? el("p", { class: "randy-sub", text: linhaSub }) : null,
        c.valor ? el("p", { class: "randy-valor", text: c.valor }) : null,
      ),
    );
    const li = el(
      "li",
      {
        class: "randy-carro" + (randyDestacado === c.chave ? " ativo" : ""),
        "data-chave": c.chave,
      },
      cab,
    );
    if (c.lugares.length) {
      const ls = el("ul", { class: "randy-lugares" });
      for (const l of c.lugares) {
        const tem = temLugar(l);
        const item = el(
          "li",
          {
            class: "randy-lugar " + (tem ? "com-lugar" : "sem-lugar"),
            "data-lugar": l.chave,
          },
          el("p", {
            class: "randy-onde",
            text: l.onde || "Lugar sem descrição",
          }),
        );
        const linha = el("div", { class: "passo-mapa" });
        if (tem)
          linha.append(
            el("button", {
              type: "button",
              class: "passo-ver randy-ver",
              "aria-label": "Ver no mapa: " + c.nome + ", " + (l.onde || ""),
              text: "Ver no mapa",
              onclick: () => focarCarroRandy(c, l.chave, true),
            }),
          );
        else
          linha.append(
            el("span", { class: "randy-sem-pos", text: "Sem posição no mapa" }),
          );
        if (l.conferir)
          linha.append(
            el("span", {
              class: "passo-conferir",
              text: "Falta conferir no jogo",
            }),
          );
        item.append(linha);
        if (l.fontes.length)
          item.append(
            el(
              "p",
              { class: "passo-fonte" },
              tem ? "Posição: " : "Fonte: ",
              linksFonte(l.fontes),
            ),
          );
        ls.append(item);
      }
      li.append(ls);
    } else {
      li.append(
        el("p", {
          class: "randy-sem-pos randy-semlugar",
          text:
            "Sem lugar fixo" +
            (c.tipo_local === "transito" ? ": aparece no trânsito." : "."),
        }),
      );
    }
    if (foto)
      li.append(el("p", { class: "passo-fonte randy-credito" }, credito(foto)));
    const ficha = [];
    if (c.condicao)
      ficha.push(
        el("dt", { text: "Quando aparece" }),
        el("dd", { text: c.condicao }),
      );
    if (c.como_pegar)
      ficha.push(
        el("dt", { text: "Como pegar" }),
        el("dd", { text: c.como_pegar }),
      );
    if (c.confianca)
      ficha.push(
        el("dt", { text: "Confiança" }),
        el("dd", { text: c.confianca }),
      );
    if (ficha.length || c.fontes.length)
      li.append(
        el(
          "details",
          { class: "randy-mais" },
          el("summary", { text: "Detalhes" }),
          ficha.length ? el("dl", { class: "randy-ficha" }, ficha) : null,
          c.fontes.length
            ? el(
                "p",
                { class: "passo-fonte" },
                "Fontes: ",
                linksFonte(c.fontes),
              )
            : null,
        ),
      );
    return li;
  }

  // Pinos dos carros (1 por lugar com posição). Devolve true se algo foi para o mapa.
  function mostrarRandy() {
    esconderRandy();
    if (!randy || !pontoRandy) return false;
    const pinos = new Map();
    for (const c of randy.carros) {
      for (const l of lugaresComPos(c)) {
        const pino = el(
          "span",
          {
            class:
              "pino pino-carta pino-randy" +
              (l.conferir ? " conferir" : "") +
              (randyDestacado === c.chave ? " carta-sel" : ""),
            cor: CATEGORIAS.veiculos.cor,
          },
          el("img", {
            src: iconeSrc("veiculos", false, "carro", "randy"),
            alt: "",
            width: 24,
            height: 24,
            draggable: "false",
          }),
        );
        const pos = L.latLng(paraLatLng(l.x, l.y));
        const descricao =
          c.nome +
          (l.onde ? ", " + l.onde : "") +
          (l.conferir ? " (a conferir no jogo)" : "");
        const m = L.marker(pos, {
          pane: "randy",
          icon: L.divIcon({
            className: "pino-wrap",
            html: pino,
            iconSize: [36, 36],
            iconAnchor: [18, 18],
          }),
          title:
            descricao.length > 140 ? descricao.slice(0, 139) + "…" : descricao,
          keyboard: true,
          zIndexOffset: randyDestacado === c.chave ? 1000 : 0,
        }).addTo(mapa);
        const elm = m.getElement();
        if (elm) {
          elm.setAttribute("role", "button");
          elm.setAttribute(
            "aria-label",
            "Carro da Lista do Randy: " + descricao,
          );
          elm.dataset.randy = c.chave;
          elm.dataset.lugar = l.chave;
        }
        m.on("click", () =>
          focarCarroRandy(c, l.chave, false, { rolar: true }),
        );
        m.on("keypress", (e) => {
          if (e.originalEvent && e.originalEvent.key === "Enter")
            focarCarroRandy(c, l.chave, false, { rolar: true });
        });
        pinos.set(l.chave, { m, pino, c, l, pos });
      }
    }
    if (!pinos.size) return false;
    randyNaTela = { pinos };
    mapa.getContainer().classList.add("com-randy");
    if (nomesGTA) nomesGTA.atualizar();
    return true;
  }
  function esconderRandy() {
    if (!randyNaTela) return;
    randyNaTela.pinos.forEach(({ m }) => m.remove());
    randyNaTela = null;
    mapa.getContainer().classList.remove("com-randy");
    if (nomesGTA) nomesGTA.atualizar();
  }
  // Caixas (px do mapa) dos pinos dos carros, para os nomes do mapa não ficarem por cima
  function retangulosRandy() {
    if (!randyNaTela) return [];
    const caixa = mapa.getContainer().getBoundingClientRect();
    const saida = [];
    randyNaTela.pinos.forEach(({ pino }) => {
      const r = pino.getBoundingClientRect();
      if (!r.width) return;
      saida.push({
        grupo: false,
        x1: r.left - caixa.left - 4,
        y1: r.top - caixa.top - 4,
        x2: r.right - caixa.left + 4,
        y2: r.bottom - caixa.top + 4,
      });
    });
    return saida;
  }
  // Ao abrir o Randy: todos os lugares dos carros (e o pino do Randy) na parte livre do mapa
  function enquadrarRandy(p) {
    if (!randyNaTela) return;
    const ll = [...randyNaTela.pinos.values()].map((x) => x.pos);
    if (p && p._ll) ll.push(p._ll);
    const b = L.latLngBounds(ll);
    const op = ehPC()
      ? { paddingTopLeft: [416 + 368 + 40, 64], paddingBottomRight: [64, 64] }
      : {
          paddingTopLeft: [32, 64],
          paddingBottomRight: [32, window.innerHeight * 0.44 + 32],
        };
    op.maxZoom = -0.5;
    if (reduz()) mapa.fitBounds(b, Object.assign(op, { animate: false }));
    else mapa.flyToBounds(b, Object.assign(op, { duration: 0.8 }));
  }
  // Destaca o carro c (pinos maiores + linha marcada no cartão). Abre o Randy se precisar.
  // lugarChave = lugar escolhido; voar = leva o mapa até o lugar (com "menos movimento" só pula);
  // op.rolar = rola o cartão até o carro (clique no pino).
  function focarCarroRandy(c, lugarChave, voar, op) {
    op = op || {};
    if (!pontoRandy || !c) return;
    const ls = lugaresComPos(c);
    if (aberto !== pontoRandy) {
      randyDestacado = c.chave;
      abrir(pontoRandy, {
        botao: op.botao,
        semHistorico: op.semHistorico,
        semFoco: op.semFoco,
        // vai voar até o carro: não enquadra todos antes
        semVoo: !!voar && ls.length > 0,
      });
      op.rolar = true;
    }
    randyDestacado = c.chave;
    if (randyNaTela)
      randyNaTela.pinos.forEach((x) => {
        const sel = x.c.chave === c.chave;
        x.pino.classList.toggle("carta-sel", sel);
        x.m.setZIndexOffset(sel ? 1000 : 0);
      });
    $rolagem
      .querySelectorAll(".randy-carro.ativo")
      .forEach((x) => x.classList.remove("ativo"));
    const li = $rolagem.querySelector(
      `.randy-carro[data-chave="${CSS.escape(c.chave)}"]`,
    );
    if (li) {
      li.classList.add("ativo");
      if (op.rolar) rolarAtePasso(li);
    }
    if (voar && ls.length && randyNaTela) {
      const l = ls.find((x) => x.chave === lugarChave) || ls[0];
      const alvo = randyNaTela.pinos.get(l.chave);
      if (!alvo) return;
      if (!ehPC() && folhaPonto.atual() === "cheia") folhaPonto.irPara("meia");
      const z = Math.max(mapa.getZoom(), -0.75);
      const t = mapa.getSize();
      const alvoTela = ehPC()
        ? L.point(clamp((416 + 368 + t.x) / 2, 420, t.x - 60), t.y / 2)
        : alvoNaTela();
      const centro = mapa.unproject(
        mapa.project(alvo.pos, z).subtract(alvoTela).add(t.divideBy(2)),
        z,
      );
      if (reduz()) mapa.setView(centro, z, { animate: false });
      else mapa.flyTo(centro, z, { duration: 0.6 });
    }
  }

  // ---------- Acampamentos (Operações Ilegais de gangue), 29/11/2026 ----------
  // Igual ao mapa da live, sem "peguei": o cartão do acampamento lista os itens (foto com crédito,
  // tipo, como pegar, fontes). Os pontos antigos que viraram item não têm pino; abrir um deles (#p=)
  // abre o acampamento com o item marcado.
  function montarAcamp(p) {
    const ac = p.acamp;
    const sec = el("section", {
      class: "ponto-secao randy acamp",
      cor: CATEGORIAS.acampamentos.cor,
    });
    sec.append(
      el(
        "div",
        { class: "passos-cab" },
        el("h3", { text: "Itens do acampamento" }),
        el("p", {
          class: "passos-conta",
          text:
            (ac.gangue_nome ? "Gangue: " + ac.gangue_nome + " · " : "") +
            ac.itens.length +
            (ac.itens.length === 1 ? " item" : " itens"),
        }),
      ),
    );
    if (!ac.itens.length) {
      sec.append(
        el("p", {
          class: "randy-aviso-sem",
          text: "Ainda sem a lista de itens deste acampamento.",
        }),
      );
      return sec;
    }
    const ul = el("ul", { class: "randy-lista" });
    for (const it of ac.itens) {
      const foto = it.foto ? fotosGuia[it.foto] : null;
      const li = el(
        "li",
        {
          class:
            "randy-carro acamp-item" +
            (acampDestacado === it.chave ? " ativo" : ""),
          "data-chave": it.chave,
        },
        el(
          "div",
          { class: "randy-cab" },
          foto
            ? el(
                "button",
                {
                  type: "button",
                  class: "randy-foto",
                  "aria-label": "Ampliar a foto: " + it.nome,
                  onclick: () =>
                    ampliarFoto(foto.src, "Foto de " + it.nome, credito(foto)),
                },
                el("img", {
                  src: foto.src,
                  alt: "",
                  width: 88,
                  height: 56,
                  loading: "lazy",
                  decoding: "async",
                  onerror: (ev) => {
                    const b = ev.target.closest(".randy-foto");
                    if (b) b.remove();
                  },
                }),
              )
            : null,
          el(
            "div",
            { class: "randy-txt" },
            el("p", { class: "randy-nome", text: it.nome }),
            it.tipo ? el("p", { class: "randy-sub", text: it.tipo }) : null,
          ),
        ),
      );
      if (it.como_pegar)
        li.append(el("p", { class: "acamp-como", text: it.como_pegar }));
      if (foto)
        li.append(
          el("p", { class: "passo-fonte randy-credito" }, credito(foto)),
        );
      if (it.confianca || it.fontes.length)
        li.append(
          el(
            "details",
            { class: "randy-mais" },
            el("summary", { text: "Detalhes" }),
            it.confianca
              ? el(
                  "dl",
                  { class: "randy-ficha" },
                  el("dt", { text: "Confiança" }),
                  el("dd", { text: it.confianca }),
                )
              : null,
            it.fontes.length
              ? el(
                  "p",
                  { class: "passo-fonte" },
                  "Fontes: ",
                  linksFonte(it.fontes),
                )
              : null,
          ),
        );
      ul.append(li);
    }
    sec.append(ul);
    return sec;
  }
  // item de acampamento achado na busca geral
  function itemAcamp(dono, it) {
    const b = el(
      "button",
      { type: "button", class: "item item-acamp" },
      el("img", {
        src: iconePonto(dono),
        alt: "",
        width: 32,
        height: 32,
        loading: "lazy",
      }),
      el("span", { class: "item-nome", text: it.nome }),
      el("span", {
        class: "item-sub",
        text:
          "Item do acampamento " +
          dono.nome +
          (dono.acamp.gangue_nome ? " · " + dono.acamp.gangue_nome : ""),
      }),
    );
    b.addEventListener("click", () =>
      abrir(dono, { botao: b, acampItem: it.chave }),
    );
    return b;
  }

  // ---------- Grupos de tipos (29/11/2026, igual à lateral do mapa da live) ----------
  // 4 grupos que abrem e fecham (o aberto/fechado fica no navegador), cada um com o total de pontos e
  // "Mostrar/Esconder" do grupo; dentro, os tipos (toque liga/desliga). "Mostrar tudo"/"Esconder tudo".
  // Sem "peguei" no site: os números são de pontos no mapa. "Esconder" é diferente do chip (que
  // mostra SÓ aquele tipo): o tipo escondido some do mapa e da lista até mostrar de novo.
  const CHAVE_GRUPOS = "mapa-leonida-grupos-fechados";
  let gruposAbertos = new Set();
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_GRUPOS) || "null");
    if (Array.isArray(salvo)) gruposAbertos = new Set(salvo);
  } catch (e) {
    /* sem localStorage: todos fechados */
  }
  function guardarGrupos() {
    try {
      localStorage.setItem(CHAVE_GRUPOS, JSON.stringify([...gruposAbertos]));
    } catch (e) {
      /* sem localStorage: só nesta visita */
    }
  }
  function gruposComOutros() {
    const usados = new Set(LD.GRUPOS.flatMap((g) => g.categorias));
    const outros = ORDEM.filter((c) => !usados.has(c));
    return outros.length
      ? LD.GRUPOS.concat([{ id: "outros", nome: "Outros", categorias: outros }])
      : LD.GRUPOS;
  }
  function desenharGrupos() {
    const bloco = $("bloco-grupos");
    if (!bloco) return;
    const conta = {};
    pontos.forEach((p) => (conta[p.cat] = (conta[p.cat] || 0) + 1));
    const cats = ORDEM.filter((c) => conta[c]);
    const tudoMostra = cats.every((c) => !ocultas.has(c));
    const tudoEsconde = cats.every((c) => ocultas.has(c));
    const total = cats.reduce((n, c) => n + conta[c], 0);
    // tipos escondidos dentro da categoria (assaltos/serviços) também saem da conta
    const aMostra = pontos.filter(
      (p) => conta[p.cat] && !ocultas.has(p.cat) && !tipoOculto(p),
    ).length;
    const cab = el(
      "div",
      { class: "grupos-cab" },
      el(
        "p",
        { class: "grupos-total" },
        el("strong", { text: String(aMostra) }),
        aMostra === total
          ? " pontos no mapa"
          : " de " + total + " pontos à mostra",
      ),
      el(
        "div",
        { class: "grupos-acoes" },
        el("button", {
          type: "button",
          class: "grupos-botao",
          id: "grupos-mostrar-tudo",
          disabled: tudoMostra && !filtros.size && !tiposOcultos.size,
          text: "Mostrar tudo",
          onclick: () => {
            ocultas.clear();
            filtros.clear();
            // liga também os tipos (inclusive o caixa eletrônico, escondido por padrão)
            tiposOcultos.clear();
            lembrarTipos();
            depoisDeOcultar();
          },
        }),
        el("button", {
          type: "button",
          class: "grupos-botao",
          id: "grupos-esconder-tudo",
          disabled: tudoEsconde,
          text: "Esconder tudo",
          onclick: () => {
            cats.forEach((c) => ocultas.add(c));
            depoisDeOcultar();
          },
        }),
      ),
    );
    const lista = el("div", { class: "grupos-lista" });
    for (const g of gruposComOutros()) {
      const gc = g.categorias.filter((c) => conta[c]);
      if (!gc.length) continue;
      const n = gc.reduce((s, c) => s + conta[c], 0);
      const visiveis = gc.filter((c) => !ocultas.has(c));
      const aberto_ = gruposAbertos.has(g.id);
      const idCorpo = "grupo-corpo-" + g.id;
      const cabG = el(
        "button",
        {
          type: "button",
          class: "grupo-abrir",
          "aria-expanded": String(aberto_),
          "aria-controls": idCorpo,
          "data-grupo": g.id,
          onclick: () => {
            if (gruposAbertos.has(g.id)) gruposAbertos.delete(g.id);
            else gruposAbertos.add(g.id);
            guardarGrupos();
            desenharGrupos();
          },
        },
        el("span", { class: "grupo-seta", "aria-hidden": "true", text: "›" }),
        el("span", { class: "grupo-nome", text: g.nome }),
        el("span", {
          class: "grupo-n",
          text:
            visiveis.length === gc.length
              ? n + (n === 1 ? " ponto" : " pontos")
              : visiveis.length
                ? visiveis.length + " de " + gc.length + " tipos"
                : "escondido",
        }),
      );
      const algumVisivel = visiveis.length > 0;
      const alternarG = el("button", {
        type: "button",
        class: "grupo-alternar",
        "data-grupo": g.id,
        "aria-label":
          (algumVisivel ? "Esconder o grupo " : "Mostrar o grupo ") + g.nome,
        text: algumVisivel ? "Esconder" : "Mostrar",
        onclick: () => {
          gc.forEach((c) =>
            algumVisivel ? ocultas.add(c) : ocultas.delete(c),
          );
          // "Mostrar" do grupo liga também os tipos das categorias dele
          if (!algumVisivel) {
            gc.forEach(ligarTiposDe);
            lembrarTipos();
          }
          depoisDeOcultar();
        },
      });
      const corpo = el("ul", {
        class: "grupo-tipos",
        id: idCorpo,
        hidden: !aberto_,
      });
      for (const c of gc) {
        const mostra = !ocultas.has(c);
        const b = el(
          "button",
          {
            type: "button",
            class: "grupo-tipo",
            "aria-pressed": String(mostra),
            "data-cat": c,
            "aria-label":
              CATEGORIAS[c].nome +
              ", " +
              conta[c] +
              (mostra ? " pontos à mostra" : " pontos escondidos"),
            onclick: () => {
              if (ocultas.has(c)) ocultas.delete(c);
              else ocultas.add(c);
              depoisDeOcultar();
            },
          },
          el("img", { src: iconeSrc(c), alt: "", width: 24, height: 24 }),
          el("span", { class: "grupo-tipo-nome", text: CATEGORIAS[c].nome }),
          el("span", { class: "grupo-tipo-n", text: String(conta[c]) }),
          el("span", {
            class: "grupo-tipo-estado",
            "aria-hidden": "true",
            text: mostra ? "à mostra" : "escondido",
          }),
        );
        b.style.setProperty("--cor-chip", CATEGORIAS[c].cor);
        const tipos = tiposDe(c);
        if (!tipos.length) {
          corpo.append(el("li", {}, b));
          continue;
        }
        corpo.append(blocoTipos(c, b, tipos, mostra));
      }
      lista.append(
        el(
          "section",
          {
            class: "grupo" + (algumVisivel ? "" : " grupo-escondido"),
            "data-grupo": g.id,
          },
          el("div", { class: "grupo-linha" }, cabG, alternarG),
          corpo,
        ),
      );
    }
    bloco.replaceChildren(
      el("h2", { class: "bloco-randy-titulo", text: "Tipos no mapa" }),
      cab,
      lista,
    );
  }
  // 30/11/2026: tipos de uma categoria (lidos dos pontos): {chave, nome, total}, na ordem do comum.js
  function tiposDe(cat) {
    if (!LD.temTipos(cat)) return [];
    const m = new Map();
    for (const p of pontos) {
      if (p.cat !== cat || !p.tipo || p.soNoRandy || p.soNoAcamp) continue;
      let t = m.get(p.tipo);
      if (!t)
        m.set(p.tipo, (t = { chave: p.tipo, nome: p.tipoNome, total: 0 }));
      t.total++;
    }
    return [...m.values()].sort(
      (a, b) =>
        LD.ordemSubtipo(cat, a.chave) - LD.ordemSubtipo(cat, b.chave) ||
        a.nome.localeCompare(b.nome, "pt-BR"),
    );
  }
  function ligarTiposDe(cat) {
    [...tiposOcultos]
      .filter((k) => k.startsWith(cat + ":"))
      .forEach((k) => tiposOcultos.delete(k));
  }
  // linha da categoria + setinha "N tipos" que abre a lista dos tipos (aberta/fechada lembrada).
  // Cada tipo liga/desliga sozinho; com a categoria escondida, os tipos ficam apagados.
  function blocoTipos(c, b, tipos, catMostra) {
    const abertoT = !!tiposAbertos[c];
    const idT = "tipos-" + c;
    const escondidosN = tipos.filter((t) =>
      tiposOcultos.has(c + ":" + t.chave),
    ).length;
    const seta = el(
      "button",
      {
        type: "button",
        class: "tipos-seta",
        "data-cat": c,
        "aria-expanded": String(abertoT),
        "aria-controls": idT,
        "aria-label":
          (abertoT ? "Fechar os tipos de " : "Ver os tipos de ") +
          CATEGORIAS[c].nome,
        onclick: () => {
          tiposAbertos[c] = !abertoT;
          lembrarTipos();
          desenharGrupos();
        },
      },
      el("span", {
        class: "tipos-seta-n",
        text:
          tipos.length +
          " tipos" +
          (escondidosN ? " · " + escondidosN + " escondido" + (escondidosN > 1 ? "s" : "") : ""),
      }),
      el("span", { class: "tipos-seta-ic", "aria-hidden": "true", text: "›" }),
    );
    const ul = el("ul", {
      class: "grupo-subtipos" + (catMostra ? "" : " cat-escondida"),
      id: idT,
      hidden: !abertoT,
      "aria-label": "Tipos de " + CATEGORIAS[c].nome,
    });
    for (const t of tipos) {
      const k = c + ":" + t.chave;
      const ligado = !tiposOcultos.has(k);
      const tb = el(
        "button",
        {
          type: "button",
          class: "grupo-tipo grupo-subtipo",
          "aria-pressed": String(ligado),
          "data-cat": c,
          "data-tipo": t.chave,
          "aria-label":
            t.nome +
            ", " +
            t.total +
            (ligado ? " pontos à mostra" : " pontos escondidos"),
          onclick: () => {
            if (ligado) tiposOcultos.add(k);
            else tiposOcultos.delete(k);
            lembrarTipos();
            depoisDeOcultar();
          },
        },
        el("img", {
          src: iconeSrc(c, false, t.chave),
          alt: "",
          width: 22,
          height: 22,
        }),
        el("span", { class: "grupo-tipo-nome", text: t.nome }),
        el("span", { class: "grupo-tipo-n", text: String(t.total) }),
        el("span", {
          class: "grupo-tipo-estado",
          "aria-hidden": "true",
          text: ligado ? "à mostra" : "escondido",
        }),
      );
      tb.style.setProperty("--cor-chip", CATEGORIAS[c].cor);
      ul.append(el("li", {}, tb));
    }
    return el(
      "li",
      { class: "grupo-com-tipos" + (abertoT ? " tipos-abertos" : "") },
      el("div", { class: "grupo-tipo-linha" }, b, seta),
      ul,
    );
  }
  function depoisDeOcultar() {
    $chips.querySelectorAll(".chip[data-cat]").forEach((b) => {
      b.classList.toggle("oculta", ocultas.has(b.dataset.cat));
      b.setAttribute("aria-pressed", String(filtros.has(b.dataset.cat)));
    });
    const lim = $chips.querySelector(".chip-limpar");
    if (lim) lim.hidden = !filtros.size;
    // o ponto aberto de um tipo escondido fecha
    if (aberto && (ocultas.has(aberto.cat) || tipoOculto(aberto))) fechar();
    semLugarAberto = false;
    atualizarPinos();
    atualizarLista();
    if (ehPC()) medirBusca();
  }

  // ---------- Sugerir lugar (precisa entrar com o Discord) ----------
  let escolhendo = false;
  let marcadorNovo = null;
  let posicaoNova = null;
  function cancelarEscolha() {
    escolhendo = false;
    $("escolher").hidden = true;
    mapa.getContainer().classList.remove("escolhendo");
  }
  function tirarMarcadorNovo() {
    if (marcadorNovo) {
      marcadorNovo.remove();
      marcadorNovo = null;
    }
  }
  $("escolher-cancelar").addEventListener("click", () => {
    cancelarEscolha();
    tirarMarcadorNovo();
  });
  $("btn-sugerir").addEventListener("click", () => {
    if (!perfil) {
      avisar("Entra com o Discord pra sugerir um lugar.");
      const b = $("btn-entrar");
      if (b) b.focus();
      return;
    }
    if (perfil.banido) {
      aviso("Tua conta está suspensa e não pode enviar sugestões.", "erro");
      return;
    }
    if (aberto) fechar();
    if (formAberto) fecharFormulario();
    if (ehPC()) abrirLista(false);
    else folhaBusca.irPara("peek");
    escolhendo = true;
    $("escolher").hidden = false;
    mapa.getContainer().classList.add("escolhendo");
  });
  function marcarLugar(latlng) {
    cancelarEscolha();
    posicaoNova = deLatLng(latlng);
    tirarMarcadorNovo();
    marcadorNovo = L.marker(paraLatLng(posicaoNova.x, posicaoNova.y), {
      icon: iconeNovo(),
      draggable: true,
      title: "Lugar sugerido (arrasta pra ajustar)",
      zIndexOffset: 2000,
    }).addTo(mapa);
    marcadorNovo.on("dragend", () => {
      posicaoNova = deLatLng(marcadorNovo.getLatLng());
      const pos = $("form-posicao");
      if (pos) pos.textContent = textoPosicao();
    });
    abrirFormulario();
  }
  function textoPosicao() {
    return (
      "Posição marcada (x " +
      posicaoNova.x +
      ", y " +
      posicaoNova.y +
      "). Arrasta o pino pra ajustar."
    );
  }
  function grupo(id, rotulo, controle, ajuda) {
    if (ajuda) controle.setAttribute("aria-describedby", id + "-ajuda");
    return el(
      "div",
      { class: "campo" },
      el("label", { for: id, text: rotulo }),
      controle,
      ajuda
        ? el("p", { class: "campo-ajuda", id: id + "-ajuda", text: ajuda })
        : null,
    );
  }
  function abrirFormulario() {
    let preparado = null;
    const opcoes = ORDEM.map((v) =>
      el("option", { value: v, text: CATEGORIAS[v].nome }),
    );
    const preview = el("div", { class: "print-preview", hidden: true });
    const erro = el("p", { class: "form-erro", role: "alert", hidden: true });
    const arquivo = el("input", {
      type: "file",
      id: "f-print",
      accept: "image/jpeg,image/png,image/webp",
    });
    const enviar = el("button", {
      type: "submit",
      class: "btn btn-principal btn-largo",
      text: "Enviar pra moderação",
    });
    arquivo.addEventListener("change", async () => {
      erro.hidden = true;
      preparado = null;
      preview.replaceChildren();
      preview.hidden = true;
      const f = arquivo.files[0];
      if (!f) return;
      try {
        preview.hidden = false;
        preview.append(
          el("p", { class: "campo-ajuda", text: "Preparando o print…" }),
        );
        preparado = await window.prepararPrint(f);
        const url = URL.createObjectURL(preparado.blob);
        preview.replaceChildren(
          el("img", { src: url, alt: "Prévia do print" }),
          el("p", {
            class: "campo-ajuda",
            id: "print-info",
            text:
              preparado.largura +
              " × " +
              preparado.altura +
              " px, " +
              Math.round(preparado.blob.size / 1024) +
              " KB. Dados escondidos da foto (GPS, celular) removidos.",
          }),
        );
      } catch (e) {
        preview.hidden = true;
        arquivo.value = "";
        erro.hidden = false;
        erro.textContent = textoErro(e);
      }
    });
    const form = el(
      "form",
      { class: "form-sugestao", id: "form-sugestao", novalidate: true },
      el("h2", { id: "ponto-nome", tabindex: "-1", text: "Sugerir lugar" }),
      el("p", {
        class: "campo-ajuda",
        id: "form-posicao",
        text: textoPosicao(),
      }),
      grupo(
        "f-nome",
        "Nome do lugar *",
        el("input", {
          id: "f-nome",
          name: "nome",
          required: true,
          minlength: 3,
          maxlength: 80,
          autocomplete: "off",
        }),
      ),
      grupo(
        "f-categoria",
        "Tipo *",
        el(
          "select",
          { id: "f-categoria", name: "categoria", required: true },
          opcoes,
        ),
      ),
      grupo(
        "f-oque",
        "O que tem *",
        el("input", {
          id: "f-oque",
          name: "o_que_tem",
          required: true,
          minlength: 3,
          maxlength: 500,
          placeholder: "Ex.: pistola dourada, maleta de dinheiro",
        }),
      ),
      grupo(
        "f-valor",
        "Valor em US$ (se for dinheiro)",
        el("input", {
          id: "f-valor",
          name: "valor",
          type: "number",
          min: 0,
          max: 100000000,
          step: 1,
          inputmode: "numeric",
        }),
      ),
      grupo(
        "f-como",
        "Como pegar *",
        el("textarea", {
          id: "f-como",
          name: "como_pegar",
          required: true,
          minlength: 3,
          maxlength: 1500,
          rows: 4,
          placeholder: "Passo a passo: por onde entrar, o que fazer",
        }),
      ),
      grupo(
        "f-codigo",
        "Código (opcional)",
        el("input", {
          id: "f-codigo",
          name: "codigo",
          maxlength: 60,
          autocomplete: "off",
          placeholder: "Ex.: cofre 1234",
        }),
      ),
      grupo(
        "f-print",
        "Print do jogo (opcional)",
        arquivo,
        "JPG, PNG ou WebP até 8 MB. Só print TEU, nunca imagem de site de guia.",
      ),
      preview,
      el(
        "p",
        { class: "campo-ajuda" },
        "Ao enviar, tu aceita as ",
        el("a", {
          href: "regras.html",
          target: "_blank",
          rel: "noopener",
          text: "regras",
        }),
        ". Teu nome do Discord aparece no ponto se ele for aprovado.",
      ),
      erro,
      enviar,
    );
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      erro.hidden = true;
      const d = Object.fromEntries(new FormData(form));
      const faltando = [];
      if ((d.nome || "").trim().length < 3) faltando.push("nome");
      if ((d.o_que_tem || "").trim().length < 3) faltando.push("o que tem");
      if ((d.como_pegar || "").trim().length < 3) faltando.push("como pegar");
      if (faltando.length) {
        erro.hidden = false;
        erro.textContent =
          "Preenche: " + faltando.join(", ") + " (pelo menos 3 letras).";
        return;
      }
      const valor =
        d.valor === "" || d.valor == null ? null : Math.round(Number(d.valor));
      if (
        valor !== null &&
        (!Number.isFinite(valor) || valor < 0 || valor > 1e8)
      ) {
        erro.hidden = false;
        erro.textContent = "Valor inválido.";
        return;
      }
      if (arquivo.files[0] && !preparado) {
        erro.hidden = false;
        erro.textContent = "Espera o print terminar de preparar.";
        return;
      }
      enviar.disabled = true;
      enviar.textContent = "Enviando…";
      try {
        await api.enviarSugestao(
          {
            nome: d.nome.trim(),
            categoria: d.categoria,
            o_que_tem: d.o_que_tem.trim(),
            valor,
            como_pegar: d.como_pegar.trim(),
            codigo: (d.codigo || "").trim() || null,
            x: posicaoNova.x,
            y: posicaoNova.y,
          },
          preparado && preparado.blob,
          preparado && preparado.ext,
        );
        fecharFormulario();
        avisar("Sugestão enviada! Valeu demais, a moderação vai conferir.");
        carregarMinhas();
      } catch (e) {
        erro.hidden = false;
        erro.textContent = textoErro(e);
        enviar.disabled = false;
        enviar.textContent = "Enviar pra moderação";
      }
    });

    formAberto = true;
    $ponto.classList.add("ponto-form", "ponto-sem-foto");
    $rolagem.replaceChildren(el("div", { class: "ponto-corpo" }, form));
    if (!(history.state && history.state.form))
      history.pushState(
        { form: true },
        "",
        location.pathname + location.search,
      );
    mostrarCartao();
    if (!ehPC()) {
      detenteAntes =
        folhaBusca.atual() === "escondida" ? detenteAntes : folhaBusca.atual();
      folhaBusca.irPara("escondida");
      if (!folhaPonto.ativo()) folhaPonto.ligar(true);
      folhaPonto.irPara("cheia");
    }
    $rolagem.scrollTop = 0;
    setTimeout(() => {
      const n = $("f-nome");
      if (n) n.focus({ preventScroll: true });
    }, 60);
  }
  function fecharFormulario(op) {
    op = op || {};
    if (!formAberto) return;
    formAberto = false;
    tirarMarcadorNovo();
    $ponto.classList.remove("ponto-form");
    if (!op.manterCartao) esconderCartao();
    if (!op.semHistorico && history.state && history.state.form) history.back();
  }

  // ---------- Minhas sugestões ----------
  const ROTULO_STATUS = {
    pendente: "Em análise",
    aprovada: "Aprovada",
    recusada: "Recusada",
  };
  async function carregarMinhas() {
    const bloco = $("bloco-minhas");
    if (!perfil) {
      bloco.hidden = true;
      return;
    }
    let lista = [];
    try {
      lista = await api.minhasSugestoes();
    } catch (e) {
      lista = [];
    }
    bloco.hidden = false;
    $("conta-minhas").textContent = String(lista.length);
    const ul = $("lista-minhas");
    ul.replaceChildren();
    if (!lista.length)
      ul.append(
        el(
          "li",
          { class: "vazio" },
          el("p", {
            text: "Nada por aqui ainda. Bora marcar o primeiro lugar em “Sugerir lugar”?",
          }),
        ),
      );
    for (const s of lista) {
      const cat = CATEGORIAS[s.categoria] ? s.categoria : "misterios";
      const ponto = s.ponto_id ? porChave.get(String(s.ponto_id)) : null;
      ul.append(
        el(
          "li",
          { class: "minha" },
          el("img", {
            src: iconeSrc(cat, false, s.subtipo),
            alt: "",
            width: 28,
            height: 28,
          }),
          el(
            "div",
            { class: "minha-texto" },
            el("span", { class: "item-nome", text: s.nome }),
            el(
              "span",
              { class: "item-sub" },
              el("span", {
                class: "status status-" + s.status,
                text: ROTULO_STATUS[s.status] || s.status,
              }),
              ", " + data(s.criado),
            ),
            s.status === "recusada" && s.motivo
              ? el("span", {
                  class: "minha-motivo",
                  text: "Motivo: " + s.motivo,
                })
              : null,
          ),
          s.status === "aprovada" && ponto
            ? el("button", {
                type: "button",
                class: "btn btn-calmo btn-peq",
                text: "Ver",
                onclick: () => abrir(ponto),
              })
            : s.status === "pendente"
              ? el("button", {
                  type: "button",
                  class: "btn btn-calmo btn-peq",
                  text: "Apagar",
                  "aria-label": "Apagar a sugestão " + s.nome,
                  onclick: async () => {
                    const ok = await perguntar({
                      titulo: "Apagar sugestão?",
                      texto:
                        "A sugestão e o print dela serão apagados. Não dá pra desfazer.",
                      confirmar: "Apagar",
                      perigo: true,
                    });
                    if (!ok) return;
                    try {
                      await api.apagarSugestao(s);
                      avisar("Sugestão apagada.");
                      carregarMinhas();
                    } catch (e) {
                      aviso(textoErro(e), "erro");
                    }
                  },
                })
              : null,
        ),
      );
    }
  }
  $("menu-minhas").addEventListener("click", () => {
    const menu = $("menu-conta");
    if (menu) menu.hidden = true;
    $("btn-conta").setAttribute("aria-expanded", "false");
    if (aberto) fechar();
    if (ehPC()) abrirLista(true);
    else folhaBusca.irPara("cheia");
    setTimeout(
      () =>
        $("bloco-minhas").scrollIntoView({
          block: "start",
          behavior: reduz() ? "auto" : "smooth",
        }),
      280,
    );
  });

  // ---------- Ofertas e patrocínio (opcionais; se falhar, só não aparecem) ----------
  function imagemOferta(src) {
    const ok = imagemSegura(src || "");
    return ok
      ? el("img", { src: ok, alt: "", loading: "lazy", width: 48, height: 48 })
      : null;
  }
  async function carregarOfertas() {
    try {
      const [pat, ofs] = await Promise.all([api.patrocinio(), api.afiliados()]);
      const ul = $("lista-ofertas");
      ul.replaceChildren();
      for (const o of ofs || []) {
        const link = linkSeguro(o.link);
        if (!link) continue;
        ul.append(
          el(
            "li",
            {},
            el(
              "a",
              {
                class: "oferta",
                href: link,
                target: "_blank",
                rel: "sponsored noopener noreferrer",
              },
              imagemOferta(o.imagem),
              el(
                "span",
                { class: "oferta-texto" },
                el("strong", { text: o.titulo }),
                o.descricao ? el("span", { text: o.descricao }) : null,
                el("span", {
                  class: "oferta-loja",
                  text: [o.loja, o.preco_texto].filter(Boolean).join(", "),
                }),
              ),
            ),
          ),
        );
      }
      $("bloco-ofertas").hidden = !ul.children.length;
      const caixa = $("patrocinio");
      caixa.replaceChildren();
      const link = pat && linkSeguro(pat.link);
      if (pat && pat.texto && link) {
        caixa.append(
          el("span", { class: "patrocinio-rotulo", text: "Patrocínio" }),
          el(
            "a",
            {
              class: "patrocinio-link",
              href: link,
              target: "_blank",
              rel: "sponsored noopener noreferrer",
            },
            imagemOferta(pat.imagem),
            el("span", { text: pat.texto }),
          ),
        );
        caixa.hidden = false;
      } else caixa.hidden = true;
    } catch (e) {
      /* opcional */
    }
  }

  // ---------- Carregar (no fim: todas as funções e variáveis acima já existem) ----------
  async function iniciar() {
    try {
      api = await window.prepararApi();
    } catch (e) {
      erroCarregar(e);
      return;
    }
    // Conta (Discord): não segura o mapa; quando chega, mostra o menu e as minhas sugestões
    window.Conta.iniciar(api, (p) => {
      perfil = p;
      $("aviso-banido").hidden = !(p && p.banido);
      carregarMinhas();
    }).catch(() => {
      /* sem conta: o mapa continua */
    });

    try {
      const [lista] = await Promise.all([
        api.pontos(),
        pedidoCartas,
        pedidoFotos,
        pedidoPassos,
        pedidoRandy,
        pedidoConjuntos,
        pedidoAcamp,
      ]);
      // os carros que viraram "só no Randy" ficam fora da lista de pontos (porChave guarda)
      slugsDoBanco = new Set((lista || []).map((p) => p.slug).filter(Boolean));
      pontos = (lista || [])
        .map(preparar)
        .filter((p) => !p.soNoRandy && !p.soNoAcamp);
      prepararRandy();
    } catch (e) {
      erroCarregar(e);
      return;
    }
    montarChips();
    atualizarPinos();
    pedidoLugares.then((dl) => {
      const lugares = dl && Array.isArray(dl.lugares) ? dl.lugares : [];
      const nomes = GTA.criarNomes(L, mapa, lugares, {
        // nomes desviam dos grupos, dos pinos e dos pinos numerados dos passos
        obstaculos: () =>
          agrup.retangulos().concat(retangulosPassos(), retangulosRandy()),
        escalonar: true,
        faixas: () => GTA.FAIXAS_JOGO,
        nuncaPorCima: true,
      });
      agrup.aoMudar(nomes.atualizar);
      nomesGTA = nomes;
      nomes.atualizar();
    });
    aplicarModo();
    atualizarLista();
    abrirPeloEndereco(true);
    if (veioDeLink && !aberto) {
      const n = pontos.filter(visivel).length;
      avisar(
        n
          ? "Filtro aplicado: " +
              n +
              (n === 1 ? " ponto." : " pontos.") +
              " Toca em Limpar pra ver tudo."
          : "Ainda não tem ponto disso no mapa. Toca em Limpar pra ver tudo.",
      );
      if (ehPC()) abrirLista(true);
      else folhaBusca.irPara("meia");
    }
    carregarOfertas();
    api
      .urlsPrints(pontos.map((p) => p.print_path))
      .then((m) => {
        prints = m || {};
        if (aberto && aberto.print_path && prints[aberto.print_path])
          montarPonto(aberto);
      })
      .catch(() => {});
    // Para os testes automáticos saberem que a página terminou de carregar.
    document.documentElement.dataset.pronto = "1";
  }
  iniciar();
})();
