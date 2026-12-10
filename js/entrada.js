// Entrada de cinema: uma câmera só, guiada pela rolagem, sobre o mapa real de Leonida.
// Um "motor" (estado da câmera) controla tudo o que conta a história: posição, inclinação,
// pinos que levantam do chão, cartas, o outdoor da Platina e o véu do texto.
// GSAP + ScrollTrigger (linha do tempo), SplitText (palavras do título), Lenis (rolagem suave).
// Site público (29/11/2026): pontos lidos do Supabase (só x, y e tipo; leitura pública), cartas do
// dados/cartas.json; os números do texto (lugares, tipos, cartas) saem desses dados.
(function () {
  "use strict";
  const L = window.Leonida;
  const raiz = document.documentElement;
  const temGsap = window.gsap && window.ScrollTrigger;
  if (!temGsap) return; // sem GSAP: a página fica no modo simples (tudo legível, uma seção embaixo da outra)

  const gsap = window.gsap;
  gsap.registerPlugin(window.ScrollTrigger);
  if (window.SplitText) gsap.registerPlugin(window.SplitText);
  const ST = window.ScrollTrigger;
  const reduz = L.reduzMovimento();
  // menos movimento: página simples (seções uma embaixo da outra, tudo legível); a câmera só pula de pose
  if (!reduz) raiz.classList.add("cinema");

  const camera = document.querySelector(".camera");
  const chao = document.getElementById("chao");
  const palco = document.querySelector(".palco");
  const veu = document.querySelector(".veu");
  const paradas = [...document.querySelectorAll(".parada")];
  const linksRota = [...document.querySelectorAll(".rota a")];
  const rodape = document.querySelector(".rodape");
  const contador = document.querySelector("[data-conta]");
  let TOTAL = Number(contador && contador.dataset.conta) || 309;

  // ---------- Chão: ladrilhos reais ----------
  const p2c = (x, y) => ({ x: (x * L.FX) / 4, y: (y * L.FY) / 4 }); // pontos 4000x5472 -> chão (nível 3)
  const tileUrl = (z, x, y) =>
    L.TILES.replace("{z}", z).replace("{x}", x).replace("{y}", y);
  const ladrilhos = L.el("div", { class: "ladrilhos" });
  for (let x = 0; x < 6; x++)
    for (let y = 0; y < 8; y++) {
      const img = L.el("img", {
        src: tileUrl(3, x, y),
        alt: "",
        draggable: "false",
        decoding: "async",
      });
      img.style.transform = `translate(${x * 256}px, ${y * 256}px)`;
      img.style.left = img.style.top = "0";
      ladrilhos.append(img);
    }
  // detalhe de Vice City (nível 5): só aparece de perto
  const detalhe = L.el("div", { class: "detalhe" });
  let detalheMontado = false;
  function montarDetalhe() {
    if (detalheMontado) return;
    detalheMontado = true;
    for (let x = 12; x <= 19; x++)
      for (let y = 13; y <= 20; y++) {
        const img = L.el("img", {
          src: tileUrl(5, x, y),
          alt: "",
          draggable: "false",
          decoding: "async",
          loading: "lazy",
        });
        img.style.transform = `translate(${x * 64}px, ${y * 64}px)`;
        img.style.left = img.style.top = "0";
        detalhe.append(img);
      }
  }
  const pinos = L.el("div", { class: "pinos-3d" });
  const cartas3d = L.el("div", { class: "cartas-3d" });
  pinos.style.cssText = cartas3d.style.cssText =
    "position:absolute;inset:0;transform-style:preserve-3d";
  // outdoor da Platina na praia (Vice Beach, no pôster)
  const praia = p2c(3470, 2700);
  const outdoor = L.el("div", { class: "outdoor" });
  outdoor.style.setProperty("--x", praia.x + "px");
  outdoor.style.setProperty("--y", praia.y + "px");
  const capa = L.el("img", {
    src: "img/platina-capa.webp",
    alt: "",
    decoding: "async",
    loading: "lazy",
  });
  capa.style.objectPosition = "62% 40%";
  const video = L.el("video", {
    muted: true,
    loop: true,
    playsinline: true,
    preload: "none",
    "aria-hidden": "true",
  });
  video.muted = true;
  video.style.objectPosition = "62% 40%";
  outdoor.append(capa, video);
  chao.append(ladrilhos, detalhe, cartas3d, pinos, outdoor);

  const celular = () => innerWidth <= 760;

  // ---------- Pinos de verdade (pontos.json) e cartas (cartas.json) ----------
  const centroPinos = p2c(2700, 3050);
  function semear(lista, alvo, max, raioMax) {
    const comDist = lista
      .map((p) => {
        const c = p2c(p.x, p.y);
        return {
          ...p,
          c,
          dist: Math.hypot(c.x - centroPinos.x, c.y - centroPinos.y),
        };
      })
      .sort((a, b) => a.dist - b.dist)
      .slice(0, max);
    const longe = Math.max(1, ...comDist.map((p) => p.dist));
    for (const p of comDist) {
      const s = L.el(
        "span",
        { class: "p3" },
        L.el("img", {
          src: L.iconeSrc(p.categoria, p.conjunto),
          alt: "",
          width: 64,
          height: 64,
          decoding: "async",
        }),
      );
      s.style.setProperty("--x", p.c.x + "px");
      s.style.setProperty("--y", p.c.y + "px");
      // o atraso cresce com a distância: os pinos levantam como uma onda saindo de Vice City
      s.style.setProperty("--d", ((p.dist / longe) * raioMax).toFixed(3));
      alvo.append(s);
    }
  }
  // Pontos do banco (leitura pública do Supabase, só x, y e tipo: leve, sem a biblioteca inteira)
  function lerPontos() {
    const C = window.CONFIG || {};
    if (
      C.MODO_DEMO ||
      !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(C.SUPABASE_URL || "")
    )
      return Promise.resolve(null);
    // O Supabase devolve no máximo 1000 linhas por pedido: lê em páginas (offset/limit), ordem estável.
    const PAGINA = 1000;
    const pagina = (de) =>
      fetch(
        C.SUPABASE_URL +
          "/rest/v1/pontos?select=x,y,categoria&order=criado.asc,id.asc&limit=" +
          PAGINA +
          "&offset=" +
          de,
        {
          headers: { apikey: C.SUPABASE_ANON_KEY },
          referrerPolicy: "no-referrer",
          credentials: "omit",
        },
      ).then((r) => (r.ok ? r.json() : null));
    const tudo = [];
    const proxima = (de) =>
      pagina(de).then((l) => {
        if (!Array.isArray(l)) return de === 0 ? null : tudo;
        tudo.push(...l);
        return l.length < PAGINA || de + PAGINA >= 5000
          ? tudo
          : proxima(de + PAGINA);
      });
    return proxima(0).catch(() => null);
  }
  const lerCartas = () =>
    fetch("dados/cartas.json" + (C.DADOS_V ? "?v=" + C.DADOS_V : ""))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

  // Os números do texto vêm dos dados (o HTML tem os de 28/11 para quem chega sem JavaScript)
  function escreverNumeros(lista, cj) {
    if (lista && lista.length) {
      TOTAL = lista.length;
      if (contador) {
        contador.dataset.conta = String(TOTAL);
        contador.textContent = String(reduz ? TOTAL : contador.textContent);
      }
      const conta = {};
      lista.forEach((p) => {
        if (L.CATEGORIAS[p.categoria])
          conta[p.categoria] = (conta[p.categoria] || 0) + 1;
      });
      const top = Object.keys(conta)
        .sort((a, b) => conta[b] - conta[a])
        .slice(0, 5);
      const ul = document.getElementById("tipos");
      if (ul && top.length) {
        ul.replaceChildren(
          ...top.map((c) =>
            L.el(
              "li",
              {},
              L.el("img", {
                src: L.iconeSrc(c),
                alt: "",
                width: 28,
                height: 28,
              }),
              L.el("span", {
                text: conta[c] + " " + L.PLURAL[c][conta[c] === 1 ? 0 : 1],
              }),
            ),
          ),
        );
      }
    }
    if (cj && cj.conjuntos) {
      const listas = Object.values(cj.conjuntos).filter(Array.isArray);
      const n = listas.reduce((s, l) => s + l.length, 0);
      if (n) trocarNumero("[data-total-cartas]", n);
      if (listas.length) trocarNumero("[data-total-conjuntos]", listas.length);
    }
  }
  // Troca um número do texto. Se o SplitText já dividiu o título, ele deixa uma cópia vazia do
  // <span> e põe o número dentro de uma .palavra: escreve só ali (antes saía "480480" no celular lento).
  function trocarNumero(sel, n) {
    document.querySelectorAll(sel).forEach((e) => {
      const palavra = e.querySelector(".palavra");
      if (palavra) palavra.textContent = String(n);
      else if (e.textContent.trim()) e.textContent = String(n);
      const rot = e.closest("[aria-label]");
      if (rot)
        rot.setAttribute(
          "aria-label",
          rot.getAttribute("aria-label").replace(/\d+/, String(n)),
        );
    });
  }
  const dadosProntos = Promise.all([lerPontos(), lerCartas()])
    .then(([lista, cj]) => {
      escreverNumeros(lista, cj);
      if (lista) {
        const comLugar = lista.filter(
          (p) => Number.isFinite(p.x) && Number.isFinite(p.y),
        );
        semear(comLugar, pinos, celular() ? 110 : comLugar.length, 0.7);
      }
      const todas = [];
      if (cj && cj.conjuntos)
        for (const l of Object.values(cj.conjuntos))
          if (Array.isArray(l))
            for (const c of l)
              if (Number.isFinite(c.x))
                todas.push({
                  x: c.x,
                  y: c.y,
                  categoria: "colecionaveis",
                  conjunto: true,
                });
      semear(todas, cartas3d, celular() ? 64 : 220, 0.6);
    })
    .catch(() => {
      /* sem dados: a câmera e o texto continuam */
    });

  // ---------- Estado da câmera (o motor) ----------
  const cam = {
    x: 722,
    y: 988,
    z: 0.4,
    tilt: 0,
    head: 0,
    ax: 0.62,
    ay: 0.5,
    sobe: 0,
    ver: 0,
    cartas: 0,
    outdoor: 0,
    veu: 1,
  };
  let idle = 0;
  let ultimoEsc = 0;
  function aplicar() {
    const W = innerWidth,
      H = innerHeight;
    camera.style.transform =
      `translate3d(${(W * cam.ax).toFixed(1)}px, ${(H * cam.ay).toFixed(1)}px, 0) rotateX(${cam.tilt.toFixed(2)}deg) ` +
      `rotateZ(${(cam.head + idle).toFixed(3)}deg) scale3d(${cam.z.toFixed(4)}, ${cam.z.toFixed(4)}, ${cam.z.toFixed(4)}) translate3d(${(-cam.x).toFixed(1)}px, ${(-cam.y).toFixed(1)}px, 0)`;
    const esc = Math.min(
      2.6,
      Math.max(0.42, (celular() ? 16 : 19) / (22 * cam.z)),
    );
    if (Math.abs(esc - ultimoEsc) > 0.01) {
      chao.style.setProperty("--esc", esc.toFixed(3));
      ultimoEsc = esc;
    }
    pinos.style.setProperty("--sobe", cam.sobe.toFixed(3));
    pinos.style.setProperty("--ver", cam.ver.toFixed(3));
    cartas3d.style.setProperty("--sobe", cam.cartas.toFixed(3));
    cartas3d.style.setProperty("--ver", cam.cartas.toFixed(3));
    outdoor.style.setProperty("--levanta", cam.outdoor.toFixed(3));
    veu.style.setProperty("--veu", cam.veu.toFixed(3));
    if (contador && !reduz)
      contador.textContent = String(
        Math.round(TOTAL * Math.min(1, cam.sobe * 1.05)),
      );
    if (cam.z > escala * 2.6) {
      montarDetalhe();
      detalhe.classList.add("ligado");
    } else detalhe.classList.remove("ligado");
    controlarVideo();
  }

  // Vídeo da capa: só carrega quando o outdoor levanta; pausa fora da tela e com a aba escondida
  let videoPronto = false;
  function controlarVideo() {
    if (reduz) return;
    const quer = cam.outdoor > 0.35 && !document.hidden;
    if (quer && !videoPronto) {
      videoPronto = true;
      video.src = celular()
        ? "img/platina-capa-cel.mp4"
        : "img/platina-capa-pc.mp4";
      video.addEventListener("playing", () => video.classList.add("tocando"), {
        once: true,
      });
    }
    if (quer && video.paused && videoPronto) video.play().catch(() => {});
    else if (!quer && !video.paused) video.pause();
  }
  document.addEventListener("visibilitychange", controlarVideo);

  // ---------- Paradas (poses da câmera) ----------
  let escala = 0.4;
  function poses() {
    const W = innerWidth,
      H = innerHeight;
    escala = Math.pow(2, L.zoomEncaixe(W, H)) * 4; // igual ao fitBounds do mapa.html
    const s = escala;
    const meio = {
      x: ((L.PONTOS.w / 2) * L.FX) / 4,
      y: ((L.PONTOS.h / 2) * L.FY) / 4,
    };
    const vc = p2c(2930, 2910);
    const praiaBase = { x: praia.x, y: praia.y + 22 };
    if (celular()) {
      return [
        {
          x: meio.x,
          y: meio.y + 60,
          z: s * 1.45,
          tilt: 34,
          head: -12,
          ax: 0.5,
          ay: 0.34,
          sobe: 0,
          ver: 0,
          cartas: 0,
          outdoor: 0,
          veu: 1,
        },
        {
          x: 930,
          y: 1110,
          z: s * 2.3,
          tilt: 50,
          head: -10,
          ax: 0.5,
          ay: 0.36,
          sobe: 1,
          ver: 1,
          cartas: 0,
          outdoor: 0,
          veu: 1,
        },
        {
          x: vc.x,
          y: vc.y,
          z: s * 6.4,
          tilt: 58,
          head: 12,
          ax: 0.5,
          ay: 0.38,
          sobe: 1,
          ver: 0.35,
          cartas: 1,
          outdoor: 0,
          veu: 1,
        },
        {
          x: praiaBase.x,
          y: praiaBase.y,
          z: s * 5.2,
          tilt: 80,
          head: 0,
          ax: 0.5,
          ay: 0.36,
          sobe: 1,
          ver: 0.25,
          cartas: 0,
          outdoor: 1,
          veu: 1,
        },
        {
          x: 820,
          y: 1060,
          z: s * 1.5,
          tilt: 36,
          head: -22,
          ax: 0.5,
          ay: 0.36,
          sobe: 1,
          ver: 1,
          cartas: 0,
          outdoor: 0,
          veu: 1,
        },
        {
          x: meio.x,
          y: meio.y,
          z: s * 0.86,
          tilt: 0,
          head: 0,
          ax: 0.5,
          ay: 0.36,
          sobe: 0,
          ver: 1,
          cartas: 0,
          outdoor: 0,
          veu: 1,
        },
      ];
    }
    return [
      {
        x: meio.x + 40,
        y: meio.y + 90,
        z: s * 1.5,
        tilt: 36,
        head: -14,
        ax: 0.66,
        ay: 0.5,
        sobe: 0,
        ver: 0,
        cartas: 0,
        outdoor: 0,
        veu: 1,
      },
      {
        x: 950,
        y: 1120,
        z: s * 2.1,
        tilt: 52,
        head: -10,
        ax: 0.66,
        ay: 0.6,
        sobe: 1,
        ver: 1,
        cartas: 0,
        outdoor: 0,
        veu: 1,
      },
      {
        x: vc.x,
        y: vc.y,
        z: s * 6.2,
        tilt: 60,
        head: 12,
        ax: 0.66,
        ay: 0.6,
        sobe: 1,
        ver: 0.35,
        cartas: 1,
        outdoor: 0,
        veu: 1,
      },
      {
        x: praiaBase.x,
        y: praiaBase.y,
        z: s * 6.2,
        tilt: 79,
        head: 0,
        ax: 0.7,
        ay: 0.8,
        sobe: 1,
        ver: 0.25,
        cartas: 0,
        outdoor: 1,
        veu: 1,
      },
      {
        x: 820,
        y: 1060,
        z: s * 1.4,
        tilt: 38,
        head: -22,
        ax: 0.66,
        ay: 0.56,
        sobe: 1,
        ver: 1,
        cartas: 0,
        outdoor: 0,
        veu: 1,
      },
      {
        x: meio.x,
        y: meio.y,
        z: s,
        tilt: 0,
        head: 0,
        ax: 0.5,
        ay: 0.5,
        sobe: 0,
        ver: 1,
        cartas: 0,
        outdoor: 0,
        veu: 0.55,
      },
    ];
  }

  // Ritmo: [segurar na parada, viajar até a próxima]. O pico (pinos levantando) tem o maior trecho.
  const RITMO = [
    [0.55, 1.5],
    [0.85, 1.0],
    [0.6, 1.0],
    [0.75, 0.9],
    [0.55, 1.0],
    [0.7, 0],
  ];
  const VH_POR_UNIDADE = 95;
  let tl = null;
  let marcas = []; // progresso (0..1) de cada parada
  let st = null;

  // Menos movimento: sem linha do tempo. Cada seção que entra na tela põe a câmera na pose dela, com um esmaecer curto.
  let obsCalmo = null;
  function montarCalmo() {
    const P = poses();
    Object.assign(cam, P[0]);
    if (!obsCalmo) {
      obsCalmo = new IntersectionObserver(
        (es) => {
          for (const e of es) {
            if (!e.isIntersecting) continue;
            Object.assign(cam, poses()[paradas.indexOf(e.target)]);
            gsap.fromTo(
              palco,
              { opacity: 0.55 },
              { opacity: 1, duration: 0.2, ease: "power1.out" },
            );
            aplicar();
          }
        },
        { threshold: 0.55 },
      );
      paradas.forEach((p) => obsCalmo.observe(p));
    }
    aplicar();
  }

  function montarLinha() {
    if (reduz) {
      montarCalmo();
      return;
    }
    const prog = tl ? tl.progress() : 0;
    if (tl) {
      tl.scrollTrigger && tl.scrollTrigger.kill();
      tl.kill();
    }
    const P = poses();
    Object.assign(cam, P[0]);
    const total = RITMO.reduce((s, r) => s + r[0] + r[1], 0);
    raiz.style.setProperty(
      "--trilha-vh",
      String(Math.round(total * VH_POR_UNIDADE + 100)),
    );
    tl = gsap.timeline({
      paused: true,
      defaults: { ease: "none" },
      onUpdate: aplicar,
    });
    let t = 0;
    marcas = [];
    RITMO.forEach(([segura, viaja], i) => {
      marcas.push((t + segura * 0.5) / total);
      t += segura;
      if (i < P.length - 1) {
        tl.to(cam, { ...P[i + 1], duration: viaja, ease: "power2.inOut" }, t);
        // texto: o da parada atual sai cedo; o próximo chega antes do fim da viagem
        tl.to(
          paradas[i],
          { autoAlpha: 0, y: -24, duration: viaja * 0.32, ease: "power1.in" },
          t + viaja * 0.05,
        );
        const entra = i === 0 ? t + viaja * 0.32 : t + viaja * 0.62; // no pico o número aparece enquanto os pinos levantam
        tl.fromTo(
          paradas[i + 1],
          { autoAlpha: 0, y: 28 },
          {
            autoAlpha: 1,
            y: 0,
            duration: viaja * 0.34,
            ease: "power2.out",
            immediateRender: false,
          },
          entra,
        );
        if (i + 1 === P.length - 1 && rodape)
          tl.fromTo(
            rodape,
            { autoAlpha: 0 },
            { autoAlpha: 1, duration: viaja * 0.3, immediateRender: false },
            t + viaja * 0.7,
          );
        t += viaja;
      }
    });
    tl.set({}, {}, total);
    gsap.set(paradas.slice(1), { autoAlpha: 0 });
    gsap.set(paradas[0], { autoAlpha: 1, y: 0 });
    if (rodape) gsap.set(rodape, { autoAlpha: 0 });

    if (st) st.kill();
    st = ST.create({
      trigger: ".trilha",
      start: "top top",
      end: "bottom bottom",
      scrub: 0.5,
      animation: tl,
      onUpdate: (self) => marcarRota(paradaDe(self.progress)),
    });
    tl.progress(prog);
    aplicar();
  }
  function paradaDe(p) {
    let melhor = 0;
    marcas.forEach((m, i) => {
      if (Math.abs(m - p) < Math.abs(marcas[melhor] - p)) melhor = i;
    });
    return melhor;
  }
  function marcarRota(i) {
    linksRota.forEach((a, k) =>
      k === i
        ? a.setAttribute("aria-current", "step")
        : a.removeAttribute("aria-current"),
    );
    // só a parada visível recebe foco pelo teclado
    paradas.forEach((p, k) => (p.inert = k !== i));
  }

  // ---------- Rolagem suave (Lenis), ligada ao ScrollTrigger ----------
  let lenis = null;
  if (!reduz && window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.085, wheelMultiplier: 0.9 });
    lenis.on("scroll", ST.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  function rolarPara(i) {
    if (reduz || !st) {
      paradas[i].scrollIntoView({ block: "start" });
      return;
    }
    const y = st.start + (st.end - st.start) * marcas[i];
    if (lenis)
      lenis.scrollTo(y, {
        duration: 1.4,
        easing: (x) => 1 - Math.pow(1 - x, 3),
      });
    else scrollTo({ top: y, behavior: "auto" });
  }
  linksRota.forEach((a) =>
    a.addEventListener("click", (ev) => {
      ev.preventDefault();
      rolarPara(Number(a.dataset.ir));
    }),
  );
  document.querySelector(".marca").addEventListener("click", (ev) => {
    ev.preventDefault();
    rolarPara(0);
  });
  document.querySelector(".pular").addEventListener("click", (ev) => {
    ev.preventDefault();
    rolarPara(paradas.length - 1);
    setTimeout(
      () =>
        paradas[paradas.length - 1]
          .querySelector("a")
          .focus({ preventScroll: true }),
      50,
    );
  });

  // Avisa o mapa que a pessoa veio pela entrada (ele entra com a interface surgindo, sem corte)
  document.querySelectorAll("[data-abrir-mapa]").forEach((a) =>
    a.addEventListener("click", () => {
      try {
        sessionStorage.setItem("leonida-veio", "1");
      } catch (e) {
        /* sem armazenamento */
      }
    }),
  );

  // ---------- Respiração parada: a câmera gira bem devagar quando ninguém mexe ----------
  if (!reduz) {
    let t0 = performance.now();
    gsap.ticker.add(() => {
      if (document.hidden) return;
      const t = (performance.now() - t0) / 1000;
      idle = Math.sin(t * 0.21) * 0.9; // ~30 s por volta, menos de 1 grau
      aplicar();
    });
  }

  // ---------- Abertura (uma vez, ao carregar) ----------
  montarLinha();
  function abertura() {
    if (reduz) return;
    const titulo = document.querySelector(".letreiro");
    const resto = document.querySelectorAll(
      ".parada-heroi .linha-fina, .parada-heroi .acoes",
    );
    const linha = gsap.timeline({ defaults: { ease: "expo.out" } });
    linha.from(ladrilhos, { opacity: 0, duration: 1.1, ease: "power2.out" }, 0);
    linha.from(
      cam,
      {
        z: cam.z * 0.8,
        tilt: 0,
        head: 0,
        duration: 1.6,
        ease: "expo.inOut",
        onUpdate: aplicar,
      },
      0,
    );
    if (window.SplitText && titulo) {
      const sp = window.SplitText.create(titulo, {
        type: "lines,words",
        mask: "lines",
        linesClass: "linha-mascara",
        wordsClass: "palavra",
        aria: "auto",
      });
      linha.from(
        sp.words,
        { yPercent: 110, duration: 0.9, stagger: 0.06 },
        0.1,
      );
    }
    linha.from(
      resto,
      { opacity: 0, y: 16, duration: 0.7, stagger: 0.08 },
      0.45,
    );
    linha.from(".topo, .rota", { opacity: 0, duration: 0.7 }, 0.4);
  }
  const fontes = document.fonts
    ? Promise.race([
        document.fonts.ready,
        new Promise((r) => setTimeout(r, 600)),
      ])
    : Promise.resolve();
  fontes.then(() => abertura());
  // os títulos só se dividem depois que os números dos dados entraram (no máximo 1,5 s)
  Promise.all([
    fontes,
    Promise.race([dadosProntos, new Promise((r) => setTimeout(r, 1500))]),
  ]).then(dividirTitulos);

  // títulos das outras paradas: palavras sobem quando a parada chega (uma vez por parada)
  function dividirTitulos() {
    if (!reduz && window.SplitText) {
      paradas.slice(1).forEach((p) => {
        const h = p.querySelector(".titulo");
        if (!h) return;
        const sp = window.SplitText.create(h, {
          type: "lines,words",
          mask: "lines",
          linesClass: "linha-mascara",
          wordsClass: "palavra",
          aria: "auto",
        });
        let ja = false;
        const obs = new MutationObserver(() => {
          const visivel = getComputedStyle(p).visibility === "visible";
          if (visivel && !ja) {
            ja = true;
            gsap.killTweensOf(sp.words);
            gsap.fromTo(
              sp.words,
              { yPercent: 110 },
              {
                yPercent: 0,
                duration: 0.55,
                stagger: 0.035,
                ease: "expo.out",
                overwrite: true,
              },
            );
          }
          if (!visivel) {
            ja = false;
            gsap.killTweensOf(sp.words);
            gsap.set(sp.words, { yPercent: 0 });
          }
        });
        obs.observe(p, { attributes: true, attributeFilter: ["style"] });
      });
    }
  }

  let espera;
  addEventListener("resize", () => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      montarLinha();
      if (!reduz) ST.refresh();
    }, 150);
  });
  document.fonts && document.fonts.ready.then(() => ST.refresh());
})();
