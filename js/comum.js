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
  };
  // ordem do carrossel: o que mais se procura primeiro
  const ORDEM = [
    "armas",
    "dinheiro",
    "colecionaveis",
    "tesouro-mar",
    "veiculos",
    "lojas",
    "easter-eggs",
    "misterios",
    "eventos",
    "estranhos",
    "missoes",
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
  };

  // Ícones em silhueta (arte do Flow). ?v= troca o cache quando os ícones mudam (igual ao util.js).
  const SUBTIPOS = { moto: 1, barco: 1, aviao: 1, helicoptero: 1 };
  function iconeSrc(categoria, ehConjunto, subtipo) {
    if (ehConjunto) return "assets/icones/carta.png?v=20261128b";
    const nome =
      categoria === "veiculos" && SUBTIPOS[subtipo]
        ? subtipo
        : CATEGORIAS[categoria]
          ? categoria
          : "misterios";
    return "assets/icones/" + nome + ".png?v=20261128";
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
    iconeSrc,
    zoomEncaixe,
    reduzMovimento,
    quadrante,
    semAcento,
    el,
    linkSeguro,
    dominio,
  };
})();
