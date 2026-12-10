// Mapa (Leaflet) usado na página principal e no mini mapa da moderação.
// Pinos montados como elementos (sem HTML em texto), para respeitar a CSP.
(function () {
  "use strict";
  const { CATEGORIAS, el, iconeCategoria } = window.U;

  function paraLatLng(x, y) {
    return [-y, x];
  }
  function deLatLng(ll) {
    const c = window.CONFIG;
    return {
      x: Math.min(c.MAPA_LARGURA, Math.max(0, Math.round(ll.lng))),
      y: Math.min(c.MAPA_ALTURA, Math.max(0, Math.round(-ll.lat))),
    };
  }

  // Os pontos ficam em pixels 4000x5472; os ladrilhos vêm do pôster 5775x7900.
  // Este sistema de coordenadas estica um sobre o outro (pinos no mesmo lugar do pôster).
  // Zoom 0 = pôster no tamanho real; ZOOM_MAX 0.5 = no máximo 1,4x (nunca pixelado).
  // (Antes, com a imagem única, os zooms eram ~0,5 maiores: -1 de antes = -1.5 agora.)
  const ZOOM_MIN = -4.5;
  // Com o nível 6 (pôster ampliado 2x com IA) dá para aproximar mais: zoom 1 = nível 6 no tamanho real.
  const EXTRA = () => !!(window.CONFIG && window.CONFIG.MAPA_TILES_NIVEL_EXTRA);
  // Fundo vetorial (MAPA_BASE_VETOR): tem nível 6 nítido, zoom máximo 1 (nível 6 em tamanho real).
  const VETOR = () => !!(window.CONFIG && window.CONFIG.MAPA_BASE_VETOR && window.CONFIG.MAPA_TILES_VETOR);
  // Mapa do jogo (MAPA_BASE_JOGO, 29/11/2026): zoom 2.4 = nível 6 do gtadb (0,5 m/px) em tamanho real
  const JOGO = () => !!(window.CONFIG && window.CONFIG.MAPA_BASE_JOGO && window.CONFIG.MAPA_TILES_JOGO && window.CONFIG.MAPA_JOGO);
  const ZOOM_MAX = JOGO() ? 2.4 : EXTRA() || VETOR() ? 1 : 0.5; // zoom 1 = nível 6 em tamanho real (o fundo da IA fica mole se esticar mais)
  function crsMapa(c) {
    // mapa do jogo: os ladrilhos do gtadb entram direto; os pinos (4000x5472) vão para o quadro deles
    if (JOGO()) {
      const j = c.MAPA_JOGO;
      return L.extend({}, L.CRS.Simple, {
        transformation: new L.Transformation(j.K * j.ax, j.K * j.bx, -j.K * j.ay, j.K * j.by),
      });
    }
    return L.extend({}, L.CRS.Simple, {
      transformation: new L.Transformation(
        c.MAPA_TILES_LARGURA / c.MAPA_LARGURA,
        0,
        -c.MAPA_TILES_ALTURA / c.MAPA_ALTURA,
        0,
      ),
    });
  }

  // Fundo em ladrilhos; se eles faltarem, usa a imagem única (MAPA_IMAGEM).
  // Devolve um objeto que dispara "error" se nem a reserva carregar.
  function camadaMapa(mapa, c, limites) {
    const avisos = new L.Evented();
    const n = c.MAPA_TILES_NIVEL;
    const opcoesTiles = {
      tileSize: 256,
      zoomOffset: n,
      minZoom: -n - 5,
      minNativeZoom: -n,
      maxNativeZoom: EXTRA() ? 1 : 0,
      maxZoom: 5,
      noWrap: true,
      bounds: L.latLngBounds(limites),
      keepBuffer: 4,
    };
    avisos.opcoesTiles = opcoesTiles; // para a camada sem nomes usar as mesmas
    const jogo = JOGO();
    let vetor = VETOR() || jogo; // fundo sem nome pintado (vetor ou jogo)
    avisos.usandoVetor = () => vetor;
    avisos.usandoJogo = () => jogo;
    let tiles = null,
      erros = 0,
      carregados = 0,
      trocou = false;
    function ligar(url, opcoes, aoFalhar) {
      erros = 0;
      carregados = 0;
      tiles = L.tileLayer(url, opcoes);
      tiles.on("tileload", () => carregados++);
      tiles.on("tileerror", () => {
        erros++;
        if ((carregados === 0 && erros >= 2) || erros >= 6) aoFalhar();
      });
      tiles.addTo(mapa);
    }
    function usarReserva() {
      if (trocou) return;
      trocou = true;
      tiles.remove();
      avisos.fire("reserva");
      const img = L.imageOverlay(c.MAPA_IMAGEM, limites, {
        alt: "Pôster do mapa de Leonida",
      }).addTo(mapa);
      img.on("error", () => avisos.fire("error"));
    }
    if (jogo) {
      // mapa do jogo (gtadb day): sistema de coordenadas próprio; se faltar, direto para a imagem única
      const j = c.MAPA_JOGO;
      avisos.opcoesTiles = null;
      ligar(
        c.MAPA_TILES_JOGO,
        {
          tileSize: j.tileSize,
          zoomOffset: j.zoomOffset,
          minZoom: -12,
          minNativeZoom: -j.zoomOffset,
          maxNativeZoom: 6 - j.zoomOffset,
          maxZoom: 5,
          noWrap: true,
          bounds: L.latLngBounds(j.limites),
          keepBuffer: 4,
          className: "fundo-jogo",
        },
        () => {
          vetor = false;
          usarReserva();
        },
      );
    } else if (vetor) {
      // ladrilhos do vetor faltando: volta para o pôster (MAPA_TILES) e depois para a imagem única
      ligar(c.MAPA_TILES_VETOR, { ...opcoesTiles, maxNativeZoom: 1, className: "fundo-vetor" }, () => {
        if (!vetor) return;
        vetor = false;
        tiles.remove();
        avisos.fire("semVetor");
        ligar(c.MAPA_TILES, opcoesTiles, usarReserva);
      });
    } else {
      ligar(c.MAPA_TILES, opcoesTiles, usarReserva);
    }
    return avisos;
  }

  // Crédito obrigatório do fundo do jogo (CC BY 4.0): texto com links (map.gtadb.org e a licença)
  function creditoJogo() {
    return 'Mapa: <a href="https://map.gtadb.org" target="_blank" rel="noopener noreferrer">gtadb.org</a> e colaboradores (<a href="https://creativecommons.org/licenses/by/4.0/deed.pt_BR" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>) · arte e ícones © Rockstar Games';
  }

  function criarMapa(elemento, opcoes) {
    const c = window.CONFIG;
    const W = c.MAPA_LARGURA,
      H = c.MAPA_ALTURA;
    const limites = [
      [-H, 0],
      [0, W],
    ];
    const mapa = L.map(elemento, {
      crs: crsMapa(c),
      minZoom: ZOOM_MIN,
      maxZoom: ZOOM_MAX,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      maxBounds: [
        [-H - 600, -600],
        [600, W + 600],
      ],
      maxBoundsViscosity: 0.8,
      attributionControl: !(opcoes && opcoes.mini),
      ...(opcoes || {}),
    });
    if (mapa.attributionControl)
      mapa.attributionControl
        .setPrefix(false)
        .addAttribution(
          "Fan site não oficial · GTA e Leonida são marcas da Rockstar Games",
        );
    if (mapa.attributionControl && JOGO()) mapa.attributionControl.addAttribution(creditoJogo());
    const camada = camadaMapa(mapa, c, limites);
    mapa.fitBounds(limites, { padding: [8, 8] });
    const ajustar = () =>
      elemento.classList.toggle("mapa-longe", mapa.getZoom() < -2.5);
    mapa.on("zoomend", ajustar);
    ajustar();
    return { mapa, camada, limites };
  }

  // Pino = ícone gerado da categoria (assets/icones). Sem o arquivo, vira o círculo com emoji.
  // ehConjunto: ponto de conjunto de cartas (cartinha no lugar da estrela)
  function iconePino(categoria, extra, subtipo, ehConjunto) {
    const cat = CATEGORIAS[categoria] || CATEGORIAS.misterios;
    const pino = el("span", { class: "pino " + (extra || ""), cor: cat.cor }, iconeCategoria(categoria, subtipo, "pino-ic", ehConjunto));
    return L.divIcon({ className: "pino-wrap", html: pino, iconSize: [40, 40], iconAnchor: [20, 20] });
  }

  function iconeNovo() {
    const pino = el(
      "span",
      { class: "pino pino-novo" },
      el("span", { class: "pino-ic", "aria-hidden": "true", text: "+" }),
    );
    return L.divIcon({
      className: "pino-wrap",
      html: pino,
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });
  }

  window.Mapa = { criarMapa, iconePino, iconeNovo, paraLatLng, deLatLng, creditoJogo, usaJogo: JOGO };
})();
