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
  L.control
    .attribution({ prefix: false, position: "bottomleft" })
    .addAttribution(
      "Site de fã, não oficial. GTA e Leonida são marcas da Rockstar Games.",
    )
    .addTo(mapa);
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
        meia: Math.round(h * 0.42),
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

  // ---------- Dados ----------
  const lerJson = (url) =>
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  const pedidoCartas = lerJson("dados/cartas.json").then((j) => {
    const c =
      j && j.conjuntos && typeof j.conjuntos === "object" ? j.conjuntos : {};
    const m = {};
    for (const [slug, lista] of Object.entries(c)) {
      if (!/^[a-z0-9-]{1,80}$/.test(slug) || !Array.isArray(lista)) continue;
      m[slug] = lista.filter((x) => x && typeof x.nome === "string");
    }
    conjuntos = m;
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

  function erroCarregar(e) {
    $titulo.textContent = "Não consegui carregar os pontos.";
    $conta.textContent = textoErro(e);
    console.warn(e);
  }

  function preparar(p) {
    p.cat = CATEGORIAS[p.categoria] ? p.categoria : "misterios";
    p.chave = p.slug || String(p.id);
    p.ehConjunto = !!(p.slug && conjuntos[p.slug] && conjuntos[p.slug].length);
    p.conferir = /conferir/i.test(p.precisao || "");
    const pp = p.slug ? passosPorSlug[p.slug] : null;
    p.passos = pp ? pp.passos : null;
    p.passosResumo = pp ? pp.resumo : "";
    p.busca = semAcento(
      [
        p.nome,
        p.regiao,
        p.referencia,
        CATEGORIAS[p.cat].nome,
        p.o_que_tem,
        // a busca geral também acha o texto e o lugar das etapas
        ...(p.passos || []).map((s) => s.texto + " " + s.lugar),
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
        src: iconeSrc(p.cat, p.ehConjunto, p.subtipo),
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
  function visivel(p) {
    if (filtros.size && !filtros.has(p.cat)) return false;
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
      b.addEventListener("click", () => alternarFiltro(cat, b));
      $chips.append(b);
    }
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
    else filtros.add(cat);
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
    const primeiro = $lista.querySelector(".item");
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
    let semLugar = pontos.filter(
      (p) => !p._ll && !p.ehConjunto && (!filtros.size || filtros.has(p.cat)),
    );

    if (q) {
      $titulo.textContent = "Resultados";
      if (quad) frag.append(el("li", {}, itemQuadrante(quad)));
      const achados = pontos
        .filter((p) => (!filtros.size || filtros.has(p.cat)) && combina(p, t))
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
        if (!dono || (filtros.size && !filtros.has(dono.cat))) continue;
        for (const c of lista) {
          const txt = semAcento([c.nome, c.cor, c.local, c.area].join(" "));
          if (t.every((x) => txt.includes(x))) cartas.push({ dono, c });
        }
      }
      itensPontos
        .slice(0, 80)
        .forEach((p) => frag.append(el("li", {}, itemPonto(p))));
      cartas
        .slice(0, 24)
        .forEach(({ dono, c }) =>
          frag.append(el("li", {}, itemCarta(dono, c))),
        );
      total = achados.length + cartas.length + (quad ? 1 : 0);
      $conta.textContent = total
        ? total + (total === 1 ? " achado" : " achados")
        : "";
    } else {
      const base = pontos.filter((p) => !filtros.size || filtros.has(p.cat));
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
              text: "Nada marcado nesta parte do mapa. Afasta um pouco.",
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
    const sub = p.ehConjunto
      ? CATEGORIAS[p.cat].nome +
        ", " +
        n +
        (n === 1 ? " carta no mapa" : " cartas no mapa")
      : !p._ll
        ? CATEGORIAS[p.cat].nome + ". Ainda sem lugar no mapa"
        : CATEGORIAS[p.cat].nome + (p.regiao ? ", " + p.regiao : "");
    const b = el(
      "button",
      { type: "button", class: "item", "data-chave": p.chave },
      el("img", {
        src: iconeSrc(p.cat, p.ehConjunto, p.subtipo),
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
        src: iconeSrc(dono.cat, true),
        alt: "",
        width: 32,
        height: 32,
        loading: "lazy",
      }),
      el("span", {
        class: "item-nome",
        text: c.nome + (c.cor ? " (" + c.cor + ")" : ""),
      }),
      el("span", {
        class: "item-sub",
        text: "Carta de " + dono.nome.replace(/^Conjunto de cartas:?\s*/i, ""),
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
    const meia = Math.round(window.innerHeight * 0.42);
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
    cancelarEscolha();
    if (formAberto)
      fecharFormulario({ semHistorico: true, manterCartao: true });
    if (aberto && aberto !== p) limparSelecao();
    const jaEra = aberto === p;
    aberto = p;
    if (!jaEra) abridor = op.botao || document.activeElement;
    $ponto.classList.remove("ponto-form");
    montarPonto(p);
    // passo a passo: pinos numerados só com o ponto aberto (antes do cartão: no PC ele fica fixo)
    const comPassos = mostrarPassos(p);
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
    } else if (p._ll && !op.semVoo)
      levarAte(p._ll, Math.max(mapa.getZoom(), -1.25));
    if (p.ehConjunto) mostrarCartas(p, op.carta);
    else esconderCartas();
    $rolagem.scrollTop = 0;
    const nome = $("ponto-nome");
    if (nome && !op.semFoco) nome.focus({ preventScroll: true });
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
    } else if (!aberto._ll || passosNaTela) {
      // sem pino, ou com os passos no mapa: fixo ao lado da busca (preso ao pino cobriria as etapas)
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
    if (!aberto || !aberto._ll || !ehPC() || passosNaTela) return;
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
          src: iconeSrc(p.cat, p.ehConjunto, p.subtipo),
          alt: "",
          width: 24,
          height: 24,
        }),
        cat.nome,
      ),
      el("h2", { id: "ponto-nome", tabindex: "-1", text: p.nome }),
    );
    if (p.regiao)
      corpo.append(el("p", { class: "ponto-regiao", text: p.regiao }));
    if (autor)
      corpo.append(
        el(
          "p",
          { class: "ponto-autor" },
          "Marcado por ",
          el("strong", { text: autor }),
          p.descoberto_em ? ", " + data(p.descoberto_em) : "",
        ),
      );
    if (p.o_que_tem)
      corpo.append(el("p", { class: "ponto-recompensa", text: p.o_que_tem }));
    if (p.valor)
      corpo.append(
        el("p", {
          class: "ponto-recompensa ponto-valor",
          text: dinheiro(p.valor),
        }),
      );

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

    if (!p._ll && !p.ehConjunto) {
      corpo.append(
        el(
          "p",
          { class: "ponto-aviso" },
          el("strong", { text: "Ainda sem lugar no mapa." }),
          " Quando alguém achar no jogo, a gente marca aqui.",
        ),
      );
    } else if (p.conferir) {
      corpo.append(
        el(
          "p",
          { class: "ponto-aviso" },
          el("strong", { text: "Ainda falta conferir no jogo." }),
          " O lugar pode estar um pouco fora.",
        ),
      );
    } else if (p.precisao && p._ll) {
      corpo.append(
        el("p", { class: "ponto-precisao", text: "Posição: " + p.precisao }),
      );
    }
    if (p.referencia)
      corpo.append(secao("Onde fica", el("p", { text: p.referencia })));
    if (p.como_pegar)
      corpo.append(secao("Como pegar", el("p", { text: p.como_pegar })));
    if (p.codigo)
      corpo.append(
        secao(
          "Código",
          el("ul", { class: "codigos" }, el("li", { text: p.codigo })),
        ),
      );
    if (p.ehConjunto) corpo.append(montarCartas(p));
    if (p.passos) corpo.append(montarPassos(p));
    if (p.observacoes)
      corpo.append(
        el(
          "section",
          { class: "ponto-secao ponto-atencao" },
          el("h3", { text: "Atenção" }),
          el("p", { text: p.observacoes }),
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
      corpo.append(secao("Achado por", el("ul", { class: "fontes" }, links)));
    }
    corpo.append(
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
    const sec = el("section", { class: "ponto-secao cartas" });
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
        el("h3", { text: lista.length + " cartas, " + noMapa + " no mapa" }),
        el(
          "label",
          { class: "alternar", for: "cartas-ligadas" },
          "Mostrar no mapa",
          chave,
        ),
      ),
    );
    const porArea = new Map();
    for (const c of lista) {
      const a = c.area || "Outros lugares";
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
            src: iconeSrc(p.cat, true),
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
          ),
          el(
            "span",
            { class: "carta-local" },
            c.local || "Sem descrição do lugar.",
            c.conferir ? el("em", { text: " Falta conferir no jogo." }) : null,
          ),
        );
        b.addEventListener("click", () =>
          selecionarCarta(c.chave, { daLista: true }),
        );
        const li = el("li", {}, b);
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
        el("div", { class: "cartas-area" }, el("h4", { text: area }), ul),
      );
    }
    sec.append(
      el("p", {
        class: "cartas-nota",
        text: "Cada cor conta como carta separada. Pino com “?” = posição de uma fonte só: confere no jogo.",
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
        { class: "pino pino-carta" + (c.conferir ? " conferir" : "") },
        el("img", {
          src: iconeSrc(p.cat, true),
          alt: "",
          width: 20,
          height: 20,
          draggable: "false",
        }),
      );
      const pos = L.latLng(paraLatLng(c.x, c.y));
      const nome = c.nome + (c.cor ? " " + c.cor : "");
      const m = L.marker(pos, {
        pane: "cartas",
        icon: L.divIcon({
          className: "pino-wrap",
          html: pino,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        }),
        title:
          nome +
          (c.local ? ", " + c.local : "") +
          (c.conferir ? " (a conferir no jogo)" : ""),
        keyboard: true,
      }).addTo(mapa);
      const elm = m.getElement();
      if (elm) {
        elm.setAttribute("role", "button");
        elm.setAttribute(
          "aria-label",
          "Carta " + nome + (c.local ? ", " + c.local : ""),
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
    cartasNaTela = { p, marcadores };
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
      ]);
      pontos = (lista || []).map(preparar);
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
        obstaculos: () => agrup.retangulos().concat(retangulosPassos()),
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
