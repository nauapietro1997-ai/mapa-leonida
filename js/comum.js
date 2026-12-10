// Comum à entrada (index.html) e ao mapa (mapa.html) do site novo (29/11/2026, do protótipo
// entregas/site-premium aprovado pelo dono). Lê o js/config.js (window.CONFIG). Sem dependências.
(function () {
  "use strict";
  const C = window.CONFIG || {};

  // Ladrilhos do fundo (os mesmos do mapa: MAPA_TILES_VETOR, com o ?v= de cada versão)
  const TILES =
    C.MAPA_TILES_VETOR || "img/tiles-decalque-v11/{z}/{x}/{y}.webp?v=20261128";

  // Pôster 5775x7900 (ladrilhos) x pontos em 4000x5472 (banco)
  const POSTER = {
    w: C.MAPA_TILES_LARGURA || 5775,
    h: C.MAPA_TILES_ALTURA || 7900,
  };
  const PONTOS = { w: C.MAPA_LARGURA || 4000, h: C.MAPA_ALTURA || 5472 };
  const FX = POSTER.w / PONTOS.w;
  const FY = POSTER.h / PONTOS.h;

  const CATEGORIAS = {
    armas: { nome: "Armas", cor: "#ff2e88" },
    dinheiro: { nome: "Dinheiro", cor: "#31e7ff" },
    "tesouro-mar": { nome: "Tesouros do mar", cor: "#2a9df4" },
    colecionaveis: { nome: "Colecionáveis", cor: "#fff36b" },
    "easter-eggs": { nome: "Easter eggs", cor: "#ffb347" },
    misterios: { nome: "Mistérios", cor: "#c13cff" },
    eventos: { nome: "Eventos aleatórios", cor: "#ff4d5e" },
    estranhos: { nome: "Estranhos e Malucos", cor: "#18c7a5" },
    missoes: { nome: "Missões opcionais", cor: "#c6f432" },
    veiculos: { nome: "Veículos", cor: "#ffd3ea" },
    lojas: { nome: "Lojas", cor: "#ff7a2f" },
    // 29/11/2026: Operações Ilegais de gangue (vieram do mapa da live), amarelo forte (escolha do dono)
    acampamentos: { nome: "Acampamentos", cor: "#f7c600" },
    // 30/11/2026: vieram do mapa da live; têm TIPOS (coluna subtipo, ver SUBTIPOS_CAT abaixo)
    assaltos: { nome: "Assaltos e cofres", cor: "#6f7dff" },
    servicos: { nome: "Serviços da cidade", cor: "#8a97ff" },
    // 10/12/2026: acrobacias, voos, corridas... (vieram do mapa da live; cada atividade é um conjunto com pinos)
    atividades: { nome: "Atividades e acrobacias", cor: "#8affd9" },
  };
  // ordem do carrossel: o que mais se procura primeiro
  const ORDEM = [
    "armas",
    "dinheiro",
    "acampamentos",
    "assaltos",
    "colecionaveis",
    "tesouro-mar",
    "veiculos",
    "lojas",
    "servicos",
    "easter-eggs",
    "misterios",
    "eventos",
    "estranhos",
    "missoes",
    "atividades",
  ];
  // nomes no plural minúsculo para a entrada ("68 armas")
  const PLURAL = {
    armas: ["arma", "armas"],
    dinheiro: ["lugar de grana", "lugares de grana"],
    "tesouro-mar": ["tesouro do mar", "tesouros do mar"],
    colecionaveis: ["colecionável", "colecionáveis"],
    "easter-eggs": ["easter egg", "easter eggs"],
    misterios: ["mistério", "mistérios"],
    eventos: ["evento", "eventos"],
    estranhos: ["estranho", "estranhos"],
    missoes: ["missão", "missões"],
    veiculos: ["veículo", "veículos"],
    lojas: ["loja", "lojas"],
    acampamentos: ["acampamento", "acampamentos"],
    assaltos: ["lugar para assaltar", "lugares para assaltar"],
    servicos: ["serviço da cidade", "serviços da cidade"],
    atividades: ["atividade", "atividades"],
  };
  // 29/11/2026: GRUPOS da lista de tipos (igual ao mapa da live). Categoria nova: ponha o id em
  // "categorias" do grupo certo; categoria fora de todos os grupos cai em "Outros" sozinha.
  const GRUPOS = [
    {
      id: "colecionaveis",
      nome: "Colecionáveis",
      categorias: ["colecionaveis", "tesouro-mar"],
    },
    {
      id: "armas-dinheiro",
      nome: "Armas e dinheiro",
      categorias: ["armas", "dinheiro", "acampamentos", "assaltos"],
    },
    {
      id: "veiculos-lojas",
      nome: "Veículos, lojas e serviços",
      categorias: ["veiculos", "lojas", "servicos"],
    },
    {
      id: "atividades",
      nome: "Atividades e segredos",
      categorias: [
        "missoes",
        "eventos",
        "estranhos",
        "easter-eggs",
        "misterios",
        "atividades",
      ],
    },
  ];
  // gangues dos acampamentos com ícone próprio (assets/icones/acamp-<gangue>.png, 29/11/2026)
  const GANGUES = {
    kingfishers: 1,
    kolt: 1,
    m7: 1,
    "la-polilla-negra": 1,
    "final-chapter": 1,
    san4san: 1,
    "ptt-youngins": 1,
    "guardia-brothers": 1,
    independente: 1,
  };

  // 30/11/2026: TIPOS dentro da categoria (coluna "subtipo" do banco), igual ao mapa da live.
  // Só as categorias daqui têm tipos (os veículos usam subtipo para o ícone, não viram tipo).
  // Ordem = ordem na lista; nome = o "subtipo_nome" do mapa da live (o banco não guarda o nome).
  // Tipo novo nos dados que não estiver aqui aparece depois, com a própria chave como nome.
  const SUBTIPOS_CAT = {
    assaltos: [
      ["banco", "Banco"],
      ["banco-cofre", "Banco grande (cofre)"],
      ["loja-emprestimo", "Loja de empréstimo"],
      ["joalheria-simples", "Joalheria simples"],
      ["joalheria-luxo", "Joalheria de luxo"],
      ["casa-de-penhores", "Casa de penhores"],
      ["cofre", "Cofre"],
      ["atm-rebocavel", "Caixa eletrônico (rebocável)"],
      ["conveniencia", "Loja de conveniência"],
      ["loja-bebidas", "Loja de bebidas"],
      ["lanchonete", "Lanchonete"],
      ["contato", "Contato"],
      ["lab-kitty-litter", "Laboratório Kitty Litter"],
      ["info", "Informações gerais"],
    ],
    servicos: [
      ["posto", "Posto de gasolina"],
      ["oficina-pintura", "Oficina de pintura (Pay n Spray)"],
      ["oficina-tuning", "Oficina de tuning"],
      ["cabelo", "Cabeleireiro / barbearia"],
      ["tatuagem", "Estúdio de tatuagem"],
      ["hospital", "Hospital"],
      ["delegacia", "Delegacia"],
      ["bombeiros", "Corpo de Bombeiros"],
      ["concessionaria", "Concessionária"],
      ["banco", "Banco"],
      ["penhor", "Casa de penhores"],
      ["restaurante", "Restaurante / fast-food"],
      ["cafe-lanche", "Café / lanche para viagem"],
      ["comida-de-rua", "Comida de rua"],
      ["bar", "Bar"],
      ["balada", "Balada / boate"],
      ["roupa-casual", "Roupas casuais e streetwear"],
      ["roupa-esporte", "Roupas esportivas"],
      ["roupa-social", "Roupas sociais"],
      ["brecho", "Brechó"],
      ["souvenir-praia", "Souvenirs e moda praia"],
      ["calcado", "Calçados"],
      ["eletronicos", "Loja de eletrônicos"],
      ["caixa-eletronico", "Caixa eletrônico (fixo)"],
      ["onibus", "Ponto de ônibus"],
      ["estacao", "Estação de trem / metrô"],
      ["balsa", "Terminal de balsa"],
      ["cesta-basquete", "Cesta de basquete"],
      ["lava-rapido", "Lava-rápido"],
      ["carregador-eletrico", "Carregador de carro elétrico"],
      ["locadora", "Locadora de veículos"],
      ["marina", "Marina"],
      ["estacionamento", "Estacionamento / garagem"],
      ["heliponto", "Heliponto"],
      ["aeroporto", "Aeroporto / aeródromo"],
    ],
  };
  // tipos desligados na 1ª visita (depois vale o que o visitante escolher, guardado no navegador)
  const SUBTIPOS_ESCONDIDOS_PADRAO = [
    "assaltos:atm-rebocavel",
    "servicos:caixa-eletronico",
    "servicos:onibus",
    "servicos:cesta-basquete",
    "servicos:carregador-eletrico",
    "servicos:comida-de-rua",
    "servicos:heliponto",
  ];
  // PNG por tipo (assets/icones/<categoria>-<subtipo>.png, arte do Flow de 30/11/2026); "info" não tem
  const ICONES_SUBTIPO = new Set([
    "assaltos-banco",
    "assaltos-banco-cofre",
    "assaltos-loja-emprestimo",
    "assaltos-joalheria-simples",
    "assaltos-joalheria-luxo",
    "assaltos-casa-de-penhores",
    "assaltos-cofre",
    "assaltos-atm-rebocavel",
    "assaltos-conveniencia",
    "assaltos-loja-bebidas",
    "assaltos-lanchonete",
    "assaltos-contato",
    "assaltos-lab-kitty-litter",
    "servicos-posto",
    "servicos-oficina-pintura",
    "servicos-oficina-tuning",
    "servicos-cabelo",
    "servicos-tatuagem",
    "servicos-hospital",
    "servicos-delegacia",
    "servicos-banco",
    "servicos-penhor",
    "servicos-restaurante",
    "servicos-cafe-lanche",
    "servicos-comida-de-rua",
    "servicos-bar",
    "servicos-balada",
    "servicos-roupa-casual",
    "servicos-roupa-esporte",
    "servicos-roupa-social",
    "servicos-brecho",
    "servicos-souvenir-praia",
    "servicos-calcado",
    "servicos-eletronicos",
    "servicos-caixa-eletronico",
    "servicos-onibus",
    "servicos-estacao",
    "servicos-balsa",
    "servicos-cesta-basquete",
    "servicos-lava-rapido",
    "servicos-carregador-eletrico",
    "servicos-locadora",
    "servicos-estacionamento",
  ]);
  const temTipos = (cat) => !!SUBTIPOS_CAT[cat];
  function nomeSubtipo(cat, sub) {
    if (!sub || !SUBTIPOS_CAT[cat]) return "";
    const t = SUBTIPOS_CAT[cat].find((x) => x[0] === sub);
    return t ? t[1] : String(sub).replace(/-/g, " ");
  }
  function ordemSubtipo(cat, sub) {
    const i = (SUBTIPOS_CAT[cat] || []).findIndex((x) => x[0] === sub);
    return i < 0 ? 999 : i;
  }

  // Ícones em silhueta (arte do Flow). ?v= troca o cache quando os ícones mudam (igual ao util.js).
  const SUBTIPOS = { moto: 1, barco: 1, aviao: 1, helicoptero: 1 };
  // acampamento: subtipo = gangue (ícone da gangue; sem ele, o da categoria)
  // conj = tipo do conjunto (ícone do jogo, assets/icones/conj-<tipo>.png, 10/12/2026)
  const ICONES_CONJ = new Set([
    "meditacao", "waink", "leitura", "mural", "playlist", "salto", "ponte", "faca",
    "basejump", "corrida", "moses", "standout", "randy", "carcaca",
  ]);
  function iconeSrc(categoria, ehConjunto, subtipo, conj) {
    if (conj && ICONES_CONJ.has(conj))
      return "assets/icones/conj-" + conj + ".png?v=20261210d";
    if (ehConjunto) return "assets/icones/carta.png?v=20261210d";
    if (categoria === "acampamentos")
      return (
        "assets/icones/" +
        (GANGUES[subtipo] ? "acamp-" + subtipo : "acampamentos") +
        ".png?v=20261129"
      );
    // 30/11/2026: assaltos e serviços: ícone do tipo; sem ele, o da categoria
    if (temTipos(categoria))
      return (
        "assets/icones/" +
        (ICONES_SUBTIPO.has(categoria + "-" + subtipo)
          ? categoria + "-" + subtipo
          : categoria) +
        ".png?v=20261210d"
      );
    const nome =
      categoria === "veiculos" && SUBTIPOS[subtipo]
        ? subtipo
        : CATEGORIAS[categoria]
          ? categoria
          : "misterios";
    return "assets/icones/" + nome + ".png?v=20261210d";
  }

  // Zoom que o Leaflet escolhe no fitBounds (padding 8, zoomSnap 0.25): a entrada termina
  // exatamente nesse enquadramento, para a troca de página não ter emenda.
  function zoomEncaixe(largura, altura) {
    const z = Math.log2(
      Math.min((largura - 16) / POSTER.w, (altura - 16) / POSTER.h),
    );
    return Math.floor(z / 0.25) * 0.25;
  }

  const reduzMovimento = () =>
    !!(
      window.matchMedia &&
      matchMedia("(prefers-reduced-motion: reduce)").matches
    );

  // Quadrante discreto (K10): só na busca e no link copiado, nunca como enfeite.
  function quadrante(x, y) {
    if (x == null || y == null) return null;
    const letra = "ABCDEFGHIJKLMNOP"[Math.min(15, Math.floor(x / 250))];
    return letra + (Math.floor(y / 250) + 1);
  }

  const semAcento = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase();

  // Elemento com texto seguro: usa o el() do util.js quando ele está na página (confere href/src);
  // na entrada (sem util.js) faz o mesmo de forma simples. Nunca innerHTML com dado.
  function el(tag, attrs, ...filhos) {
    if (window.U && window.U.el) return window.U.el(tag, attrs, ...filhos);
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.startsWith("on") && typeof v === "function")
        e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? "" : v);
    }
    for (const f of filhos.flat())
      if (f != null && f !== false)
        e.append(f instanceof Node ? f : document.createTextNode(f));
    return e;
  }

  const linkSeguro = (u) =>
    /^https:\/\/[^\s<>"'`]+$/.test(String(u || "")) && String(u).length <= 500
      ? u
      : null;
  const dominio = (u) => {
    try {
      return new URL(u).hostname.replace(/^www\./, "");
    } catch (e) {
      return "";
    }
  };

  window.Leonida = {
    TILES,
    POSTER,
    PONTOS,
    FX,
    FY,
    CATEGORIAS,
    ORDEM,
    PLURAL,
    GRUPOS,
    SUBTIPOS_CAT,
    SUBTIPOS_ESCONDIDOS_PADRAO,
    temTipos,
    nomeSubtipo,
    ordemSubtipo,
    iconeSrc,
    ICONES_CONJ,
    zoomEncaixe,
    reduzMovimento,
    quadrante,
    semAcento,
    el,
    linkSeguro,
    dominio,
  };
})();
