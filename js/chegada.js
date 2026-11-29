// Roda no <head> do mapa.html, antes de desenhar a página (precisa do js/config.js antes):
// 1) veio da abertura (index.html)? a interface "materializa" por cima do mapa (só nesta chegada);
// 2) começa a baixar já os ladrilhos do primeiro enquadramento (o mapa aparece mais cedo no celular).
(function () {
  "use strict";
  try {
    if (sessionStorage.getItem("leonida-veio")) {
      document.documentElement.classList.add("chegando");
      sessionStorage.removeItem("leonida-veio");
    }
  } catch (e) {
    /* sem armazenamento: entra sem a animação */
  }
  // Fundo = mapa do jogo (gtadb, 29/11/2026): mesma ideia, no quadro dos ladrilhos do gtadb
  try {
    const C = window.CONFIG || {};
    const J = C.MAPA_JOGO;
    if (
      C.MAPA_BASE_JOGO &&
      J &&
      /^img\/tiles-jogo\/\{z\}\/\{z\},\{y\},\{x\}\.jpg(\?v=\d{8}[a-z]?)?$/.test(
        C.MAPA_TILES_JOGO || "",
      )
    ) {
      const w = innerWidth,
        h = innerHeight,
        cel = w < 768;
      const W = C.MAPA_LARGURA || 4000,
        H = C.MAPA_ALTURA || 5472;
      // tela por px do pôster no zoom 0 (crsMapa do js/mapa.js)
      const s0x = J.K * J.ax,
        s0y = J.K * J.ay;
      let z = Math.log2(
        Math.min((w - 16) / (W * s0x), (h - (cel ? 158 : 16)) / (H * s0y)),
      );
      z = Math.floor(z / 0.25) * 0.25 + (cel ? 0.25 : 0);
      const nivel = Math.max(0, Math.min(6, Math.round(z) + J.zoomOffset));
      const lado = 256 * Math.pow(2, 5 - nivel); // metros (px do nível 5) por ladrilho
      const x0 = Math.floor(J.bx / lado),
        x1 = Math.floor((J.ax * W + J.bx) / lado),
        y0 = Math.floor(J.by / lado),
        y1 = Math.floor((J.ay * H + J.by) / lado);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > 30) return;
      for (let x = x0; x <= x1; x++)
        for (let y = y0; y <= y1; y++) {
          const img = new Image();
          img.fetchPriority = "high";
          img.decoding = "async";
          img.src = C.MAPA_TILES_JOGO.split("{z}")
            .join(nivel)
            .replace("{x}", x)
            .replace("{y}", y);
        }
      return;
    }
  } catch (e) {
    /* sem pré-carga */
  }
  try {
    const C = window.CONFIG || {};
    const url = C.MAPA_BASE_VETOR && C.MAPA_TILES_VETOR;
    if (
      !url ||
      !/^img\/[a-z0-9-]+\/\{z\}\/\{x\}\/\{y\}\.webp(\?v=\d{8}[a-z]?)?$/.test(
        url,
      )
    )
      return;
    // mesmo cálculo do fitBounds do mapa (app.js): o celular desconta a folha da busca e chega 1/4 mais perto
    const w = innerWidth,
      h = innerHeight,
      cel = w < 768;
    const pw = C.MAPA_TILES_LARGURA || 5775,
      ph = C.MAPA_TILES_ALTURA || 7900;
    let z = Math.log2(Math.min((w - 16) / pw, (h - (cel ? 158 : 16)) / ph));
    z = Math.floor(z / 0.25) * 0.25 + (cel ? 0.25 : 0);
    const nivel = Math.max(
      0,
      Math.min(6, Math.round(z) + (C.MAPA_TILES_NIVEL || 5)),
    );
    const lado = 256 * Math.pow(2, 5 - nivel); // px do pôster por ladrilho
    const nx = Math.ceil(pw / lado),
      ny = Math.ceil(ph / lado);
    if (nx * ny > 24) return; // só o enquadramento inicial (pôster inteiro), nunca o mapa todo de perto
    for (let x = 0; x < nx; x++)
      for (let y = 0; y < ny; y++) {
        const img = new Image();
        img.fetchPriority = "high";
        img.decoding = "async";
        img.src = url.replace("{z}", nivel).replace("{x}", x).replace("{y}", y);
      }
  } catch (e) {
    /* sem pré-carga: o mapa baixa normalmente */
  }
})();
