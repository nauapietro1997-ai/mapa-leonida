// Camadas "estilo mapa do GTA" para um mapa Leaflet. Não depende do app.js:
// dá para levar para o site público só com este arquivo + css/camadas-gta.css
// (o site-publico usa uma CÓPIA, feita por site-publico/ferramentas/copiar-camadas-gta.js).
// Tudo é montado com elementos + textContent (sem HTML em texto nem style inline): passa na CSP do site público.
//   CamadasGTA.criarNomes(L, mapa, lugares, opcoes)      -> nomes que trocam com o zoom
//   CamadasGTA.criarAgrupamento(L, mapa, opcoes)          -> bolinhas com o número de pontos
//   CamadasGTA.centralizar(L, mapa, latlng, opcoes)       -> centraliza descontando o painel aberto
//   CamadasGTA.destacar(mapa, ligado)                     -> apaga os outros pinos quando há um selecionado
//   CamadasGTA.criarFundoLimpo(L, mapa, opcoes)           -> de perto, troca o pôster pela cópia SEM os nomes pintados
//   CamadasGTA.semPintados(lugares, preservados)          -> tira os nossos nomes cujo nome pintado ficou no pôster
(function () {
  // Faixas de zoom de cada nível de nome: [a partir de, até] (zoom do Leaflet; -4.5 longe ... 0.5 perto).
  // 1 = região/condado (nome grande), 2 = cidade/bairro/ilha, 3 = bairro pequeno/detalhe.
  // Igual ao mapa do GTA: de longe, os nomes grandes; ao aproximar eles SOMEM aos poucos e
  // aparecem os de cidade e bairro. Na mesma hora o fundo troca do pôster original para a cópia
  // sem os nomes pintados (criarFundoLimpo, ZOOM_FUNDO_LIMPO), então de perto só ficam os nossos.
  const FAIXAS_ZOOM = {
    1: [-Infinity, -2.5],
    2: [-2.5, Infinity],
    3: [-2.0, Infinity],
  };
  // Sem a cópia sem nomes (ladrilhos faltando): os nossos somem quando os nomes IMPRESSOS no
  // pôster ficam legíveis (~-1.5), para não aparecer o mesmo nome duas vezes.
  const FAIXAS_SEM_FUNDO_LIMPO = {
    1: [-Infinity, -2.5],
    2: [-2.5, -1.75],
    3: [-2.0, -1.5],
  };
  // Fundo SEM nenhum nome pintado (site, desde 22/11): os nomes são só os nossos, no estilo do jogo.
  // Região some ao aproximar; cidade/ilha e bairro vão surgindo AOS POUCOS (cada nome entra um pouco
  // depois do outro, até ESCALONAR de zoom de diferença) e ficam até o zoom máximo.
  const FAIXAS_JOGO = {
    1: [-Infinity, -2.25],
    2: [-3.25, Infinity],
    3: [-2.0, Infinity],
  };
  const ESCALONAR = 0.9;
  // Largura (em zoom) da troca do fundo (criarFundoLimpo) e da folga para reservar lugar aos nomes
  // que vão surgir. Os nomes em si trocam de uma vez na borda da faixa e o CSS anima (~0,6 s).
  const FADE = 0.35;
  // Zoom em que o fundo troca para a cópia sem nomes (no meio do esmaecer dos nomes grandes).
  const ZOOM_FUNDO_LIMPO = -2.5;
  const reduzMovimento = () =>
    !!(
      window.matchMedia &&
      matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  const limitar = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  // Estado de um nome no zoom z (o CSS anima a troca, ~0,6 s):
  //   "visivel"   = na faixa do zoom e com lugar livre
  //   "passou"    = já aproximou além da faixa: o nome cresce, desfoca e some ("câmera passou por ele")
  //   ""          = ainda longe demais: o nome fica menor e borrado; ao aproximar surge nítido
  //   "sem-lugar" = na faixa, mas sem lugar livre (pino/outro nome): só esmaece, rápido
  // A faixa vale de (de, até]: dois níveis nunca aparecem juntos e, no zoom da troca (-2.5,
  // fundo ainda meio pintado), ficam os nomes grandes, que caem em cima dos nomes pintados iguais.
  function estadoNome(f, z, permitido) {
    if (!f || z <= f[0]) return "";
    if (z > f[1]) return "passou";
    return permitido ? "visivel" : "sem-lugar";
  }
  // número fixo de 0 a ESCALONAR para cada nome (não muda entre visitas)
  function atrasoDe(texto) {
    let h = 7;
    for (const c of String(texto)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return ((h % 7) / 6) * ESCALONAR;
  }
  const naFaixaAgora = (f, z) => !!f && z > f[0] && z <= f[1];
  // Grupos de pinos: até este zoom (exclusivo) os pinos perto viram uma bolinha com o número.
  const ZOOM_SEM_GRUPOS = -1.25;
  const CELULA_GRUPO = 56; // px da grade do agrupamento
  // Até quanto (px) um nome de região/cidade pode subir ou descer para sair de baixo de
  // uma bolinha de grupo ou de um pino (no celular a bolinha cobria o nome grande).
  const DESLOCAMENTO_MAX = 64;

  function criarEl(tag, classe, texto) {
    const n = document.createElement(tag);
    n.className = classe;
    if (texto != null) n.textContent = String(texto);
    return n;
  }
  const encosta = (a, b) =>
    a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;

  // ---------- Nomes por zoom ----------
  // lugares: [{nome, x, y, nivel, tipo, apelido_de}] em pixels do pôster; opcoes.paraLatLng converte.
  // opcoes.obstaculos: () => [{x1,y1,x2,y2,grupo}] (px do mapa) que os nomes devem evitar
  // (grupos e pinos; grupo: true = bolinha com número, que nunca pode cobrir o nome).
  function criarNomes(L, mapa, lugares, opcoes) {
    const op = Object.assign(
      {
        faixas: FAIXAS_ZOOM,
        paraLatLng: (l) => [-l.y, l.x],
        pane: "nomesGTA",
        obstaculos: null,
        tamanho: { w: 4000, h: 5472 }, // pôster (mesmo espaço dos x,y de lugares.json)
        // true (site público novo, 29/11/2026): nem o nome grande de região fica em cima de pino
        // ou grupo; sem lugar livre, some. false (mapa da live): comportamento de antes.
        nuncaPorCima: false,
      },
      opcoes,
    );
    if (!mapa.getPane(op.pane)) {
      const p = mapa.createPane(op.pane);
      p.style.zIndex = 450; // acima do fundo, abaixo dos pinos (600)
      p.style.pointerEvents = "none";
    }
    const PRIORIDADE = { regiao: 0, agua: 1, condado: 2 };
    const itens = lugares
      .filter((l) => l.nivel && !l.apelido_de && isFinite(l.x) && isFinite(l.y))
      .map((l, i) => {
        const tipo = String(l.tipo || "lugar").replace(/[^a-z]/g, "");
        const nivel = Number(l.nivel) || 3;
        const m = L.marker(op.paraLatLng(l), {
          pane: op.pane,
          interactive: false,
          keyboard: false,
          icon: L.divIcon({
            className: "nome-gta-wrap",
            html: criarEl(
              "span",
              `nome-gta nome-n${nivel} nome-${tipo}`,
              l.nome,
            ),
            iconSize: null,
            iconAnchor: [0, 0],
          }),
        }).addTo(mapa);
        return {
          l,
          m,
          el: () => m.getElement() && m.getElement().firstChild,
          ordem: nivel * 10 + (PRIORIDADE[tipo] ?? 5) + i / 1000,
          // atraso (em zoom) para o nome surgir aos poucos: sempre o mesmo para o mesmo nome
          atraso: op.escalonar && nivel >= 2 ? atrasoDe(l.nome) : 0,
        };
      })
      .sort((a, b) => a.ordem - b.ordem);

    const faixas = () =>
      typeof op.faixas === "function" ? op.faixas() : op.faixas;
    // faixa de zoom deste nome (com o atraso, se houver)
    const faixaDe = (it, fx) => {
      const f = (fx || faixas())[it.l.nivel];
      return f && it.atraso ? [f[0] + it.atraso, f[1]] : f;
    };
    // Entra na conta de espaço (quem encosta em quem) se já aparece ou vai aparecer logo
    // (até meio zoom antes), para o nome já ter lugar reservado quando começar a surgir.
    function naFaixa(it, z) {
      const f = faixaDe(it);
      return !!f && z >= f[0] - FADE / 2 - 0.5 && z < f[1] + FADE / 2 + 0.5;
    }
    // Só troca classes (barato, sem medir nada): roda a cada quadro do zoom animado.
    // A animação de sumir/aparecer é do CSS (css/camadas-gta.css).
    function aplicarOpacidade(z) {
      const fx = faixas();
      for (const it of itens) {
        const el = it.el();
        if (!el) continue;
        const e = estadoNome(faixaDe(it, fx), z, it.permitido);
        if (it.estado === e) continue;
        it.estado = e;
        el.classList.toggle("visivel", e === "visivel");
        el.classList.toggle("passou", e === "passou");
        el.classList.toggle("sem-lugar", e === "sem-lugar");
      }
    }
    // Trocar o nome de camada (pane) o tira e põe de volta na página, e o navegador perde a
    // animação no meio (o nome "pula" para o fim). Aqui ele continua de onde estava.
    function mudarDeCamada(el, wrap, destino) {
      const s = getComputedStyle(el);
      const antes =
        s.visibility === "visible" && !reduzMovimento()
          ? { opacity: s.opacity, filter: s.filter, scale: s.scale }
          : null;
      destino.appendChild(wrap);
      if (!antes) return;
      el.style.transition = "none";
      for (const k in antes) el.style[k] = antes[k];
      void el.offsetWidth; // aplica o "de onde estava" antes de soltar a animação
      el.style.transition = "";
      for (const k in antes) el.style[k] = "";
    }
    // Camada de cima (acima dos pinos) para o nome que não tem como sair de baixo de um grupo.
    const paneCima = op.pane + "Cima";
    if (!mapa.getPane(paneCima)) {
      const p = mapa.createPane(paneCima);
      p.style.zIndex = 640; // acima dos pinos (600), abaixo das dicas/popups (650+)
      p.style.pointerEvents = "none";
    }

    // Mostra os nomes da faixa do zoom; se dois se encostam, fica o mais importante.
    // Nome de região/cidade (nível 1 e 2) embaixo de um grupo ou pino:
    //  1) desliza (cima/baixo/lado, só o necessário, até DESLOCAMENTO_MAX) para um lugar livre;
    //  2) se não há lugar livre de grupos, fica onde está mas POR CIMA dos pinos, com fundo escuro.
    function atualizar() {
      const z = mapa.getZoom();
      const tela = mapa.getSize();
      const ocupado = [];
      const obst =
        typeof op.obstaculos === "function" ? op.obstaculos() || [] : [];
      const grupos = obst.filter((o) => o.grupo);
      // quem já está aparecendo escolhe lugar primeiro; os que ainda vão surgir depois
      const fx = faixas();
      const ordem = itens
        .map((it) => ({
          it,
          ja: naFaixaAgora(faixaDe(it, fx), z) ? 0 : 1,
        }))
        .sort((a, b) => a.ja - b.ja || a.it.ordem - b.it.ordem)
        .map((x) => x.it);
      for (const it of ordem) {
        const el = it.el();
        if (!el) continue;
        let mostrar = naFaixa(it, z);
        let dx = 0,
          dy = 0,
          ax = 0, // empurrão para o nome não sair do pôster
          ay = 0,
          porCima = false;
        if (mostrar) {
          const pt = mapa.latLngToContainerPoint(it.m.getLatLng());
          const w = el.offsetWidth,
            h = el.offsetHeight;
          // o nome nunca passa da borda do pôster (ex.: "PORT GELLHORN" saía para a margem)
          const p0 = mapa.latLngToContainerPoint(op.paraLatLng({ x: 0, y: 0 }));
          const p1 = mapa.latLngToContainerPoint(
            op.paraLatLng({ x: op.tamanho.w, y: op.tamanho.h }),
          );
          const [bx1, bx2] = [
            Math.min(p0.x, p1.x) + 6,
            Math.max(p0.x, p1.x) - 6,
          ];
          const [by1, by2] = [
            Math.min(p0.y, p1.y) + 6,
            Math.max(p0.y, p1.y) - 6,
          ];
          if (bx2 - bx1 > w) {
            if (pt.x - w / 2 < bx1) ax = bx1 - (pt.x - w / 2);
            else if (pt.x + w / 2 > bx2) ax = bx2 - (pt.x + w / 2);
          }
          if (by2 - by1 > h) {
            if (pt.y - h / 2 < by1) ay = by1 - (pt.y - h / 2);
            else if (pt.y + h / 2 > by2) ay = by2 - (pt.y + h / 2);
          }
          const caixa = (a, b) => ({
            x1: pt.x + ax + a - w / 2 - 4,
            y1: pt.y + ay + b - h / 2 - 2,
            x2: pt.x + ax + a + w / 2 + 4,
            y2: pt.y + ay + b + h / 2 + 2,
          });
          let r = caixa(0, 0);
          const foraDaTela =
            r.x2 < -200 ||
            r.y2 < -200 ||
            r.x1 > tela.x + 200 ||
            r.y1 > tela.y + 200;
          if (!foraDaTela) {
            // dentro do pôster (quando cabe) e sem encostar em obstáculo nem em outro nome
            const dentro = (c) =>
              (bx2 - bx1 <= w ||
                (c.x1 + 4 >= bx1 - 0.5 && c.x2 - 4 <= bx2 + 0.5)) &&
              (by2 - by1 <= h ||
                (c.y1 + 2 >= by1 - 0.5 && c.y2 - 2 <= by2 + 0.5));
            const livre = (c, lista) =>
              dentro(c) &&
              !lista.some((o) => encosta(c, o)) &&
              !ocupado.some((o) => encosta(c, o));
            if (obst.some((o) => encosta(r, o))) {
              // posições candidatas: encostar em cada borda de cada obstáculo próximo
              const cand = [];
              for (const o of obst) {
                if (
                  o.x2 < r.x1 - DESLOCAMENTO_MAX ||
                  o.x1 > r.x2 + DESLOCAMENTO_MAX ||
                  o.y2 < r.y1 - DESLOCAMENTO_MAX ||
                  o.y1 > r.y2 + DESLOCAMENTO_MAX
                )
                  continue;
                cand.push(
                  [0, o.y1 - r.y2 - 1],
                  [0, o.y2 - r.y1 + 1],
                  [o.x1 - r.x2 - 1, 0],
                  [o.x2 - r.x1 + 1, 0],
                );
              }
              const perto = cand
                .filter(
                  ([a, b]) =>
                    Math.abs(a) <= DESLOCAMENTO_MAX &&
                    Math.abs(b) <= DESLOCAMENTO_MAX,
                )
                // andar de lado "custa" mais que subir/descer (o nome fica longe do lugar)
                .sort(
                  (u, v) =>
                    Math.abs(u[0]) * 1.5 +
                    Math.abs(u[1]) -
                    (Math.abs(v[0]) * 1.5 + Math.abs(v[1])),
                );
              // nome grande de região (nível 1, só de longe): pode ficar em cima de pino solto
              // e, sem saída, vai por cima com tarja. Cidade/bairro (de perto): NUNCA em cima de
              // pino nem de grupo; sem lugar livre, some (esmaece).
              const grande = it.l.nivel === 1 && !op.nuncaPorCima;
              const escolha =
                perto.find(([a, b]) => livre(caixa(a, b), obst)) ||
                (grande
                  ? livre(r, grupos)
                    ? [0, 0]
                    : perto.find(([a, b]) => livre(caixa(a, b), grupos))
                  : null);
              if (escolha) {
                [dx, dy] = escolha.map(Math.round);
                r = caixa(dx, dy);
              } else if (grande) porCima = grupos.some((o) => encosta(r, o));
              else mostrar = false;
            }
            if (!mostrar) {
              /* sem lugar livre de pinos: some */
            } else if (ocupado.some((o) => encosta(r, o))) mostrar = false;
            else ocupado.push(r);
          }
        }
        dx = Math.round(dx + ax);
        dy = Math.round(dy + ay);
        for (const [k, v] of [
          ["--dx", dx],
          ["--dy", dy],
        ]) {
          const txt = v ? v + "px" : "";
          if (el.style.getPropertyValue(k) !== txt) {
            if (v) el.style.setProperty(k, txt);
            else el.style.removeProperty(k);
          }
        }
        el.classList.toggle("por-cima", mostrar && porCima);
        const wrap = el.parentNode;
        const destino = mapa.getPane(mostrar && porCima ? paneCima : op.pane);
        if (wrap && wrap.parentNode !== destino)
          mudarDeCamada(el, wrap, destino);
        it.permitido = mostrar;
      }
      aplicarOpacidade(z);
    }
    mapa.on("zoomend moveend resize", atualizar);
    // durante o zoom (pinça, roda, voo): só a opacidade, sem medir nada (não trava)
    mapa.on("zoom", () => aplicarOpacidade(mapa.getZoom()));
    mapa.on("zoomanim", (e) => aplicarOpacidade(e.zoom));
    // as fontes podem chegar depois: mede de novo
    if (document.fonts && document.fonts.ready)
      document.fonts.ready.then(atualizar);
    requestAnimationFrame(atualizar);
    return { atualizar, faixas: op.faixas };
  }

  // ---------- Agrupamento em grade ----------
  // itens: [{id, marcador (L.Marker), latlng, cor, pego, fixo}] — só os que devem aparecer.
  // "fixo" (selecionado, próximo alvo) nunca entra em grupo.
  function criarAgrupamento(L, mapa, opcoes) {
    const op = Object.assign(
      {
        zoomSemGrupos: ZOOM_SEM_GRUPOS,
        celula: CELULA_GRUPO,
        corMarca: "#ff2e88",
        // true (site público novo, 29/11/2026): a bolinha ganha a cor do tipo que mais aparece no
        // grupo (itens com "cor"); false (mapa da live): sempre corMarca.
        corPorTipo: false,
      },
      opcoes,
    );
    let itens = [];
    const naTela = new Set(); // marcadores de ponto que estão no mapa
    let grupos = []; // marcadores de grupo no mapa
    const ouvintes = []; // avisados depois de cada recálculo (ex.: nomes que desviam dos grupos)

    function definir(lista) {
      itens = lista;
      recalcular();
    }

    // Tela estreita (celular) e mapa bem de longe: bolinha menor, cobre menos os nomes de região.
    function iconeGrupo(membros) {
      const n = membros.length;
      const todosPegos = membros.every((x) => x.pego);
      const pequena = mapa.getSize().x < 600 && mapa.getZoom() < -2.5;
      const tam = pequena
        ? n < 5
          ? 28
          : n < 15
            ? 32
            : 36
        : n < 5
          ? 34
          : n < 15
            ? 40
            : 46;
      const bola = criarEl(
        "span",
        "grupo-gta" + (todosPegos ? " pego" : "") + (pequena ? " pequeno" : ""),
      );
      let corBola = op.corMarca;
      if (op.corPorTipo) {
        const conta = {};
        membros.forEach((x) => {
          if (x.cor) conta[x.cor] = (conta[x.cor] || 0) + 1;
        });
        corBola =
          Object.keys(conta).sort((p, q) => conta[q] - conta[p])[0] || corBola;
      }
      bola.style.setProperty("--cor", corBola);
      bola.style.width = tam + "px";
      bola.style.height = tam + "px";
      bola.append(criarEl("span", "grupo-gta-n", n));
      return L.divIcon({
        className: "grupo-gta-wrap",
        html: bola,
        iconSize: [tam, tam],
        iconAnchor: [tam / 2, tam / 2],
      });
    }

    function aproximarGrupo(membros) {
      const b = L.latLngBounds(membros.map((x) => x.latlng));
      const z = mapa.getZoom();
      let alvo = mapa.getBoundsZoom(b.pad(0.35));
      alvo = Math.min(mapa.getMaxZoom(), Math.max(alvo, z + 1));
      voar(mapa, b.getCenter(), alvo);
    }

    function recalcular() {
      const z = mapa.getZoom();
      const agrupar = z < op.zoomSemGrupos;
      const soltos = [];
      const celulas = new Map();
      for (const it of itens) {
        if (!agrupar || it.fixo) {
          soltos.push(it);
          continue;
        }
        const p = mapa.project(it.latlng, z);
        const k =
          Math.floor(p.x / op.celula) + ":" + Math.floor(p.y / op.celula);
        if (!celulas.has(k)) celulas.set(k, []);
        celulas.get(k).push(it);
      }
      // junta células vizinhas cujos centros ficaram encostados (a grade sozinha deixa
      // dois grupos lado a lado quando os pontos caem na divisa)
      const blocos = [...celulas.values()].map((membros) => {
        const c = membros.reduce(
          (s, x) => s.add(mapa.project(x.latlng, z)),
          L.point(0, 0),
        );
        return { membros, c: c.divideBy(membros.length) };
      });
      const perto = op.celula * 0.8;
      for (let juntou = true; juntou;) {
        juntou = false;
        for (let i = 0; i < blocos.length && !juntou; i++)
          for (let j = i + 1; j < blocos.length; j++) {
            const a = blocos[i],
              b = blocos[j];
            if (a.c.distanceTo(b.c) < perto) {
              const n = a.membros.length + b.membros.length;
              a.c = a.c
                .multiplyBy(a.membros.length)
                .add(b.c.multiplyBy(b.membros.length))
                .divideBy(n);
              a.membros = a.membros.concat(b.membros);
              blocos.splice(j, 1);
              juntou = true;
              break;
            }
          }
      }
      const novosGrupos = [];
      for (const { membros } of blocos) {
        if (membros.length === 1) soltos.push(membros[0]);
        else novosGrupos.push(membros);
      }
      // pinos soltos: põe/tira do mapa só o que mudou (sem piscar)
      const querer = new Set(soltos.map((x) => x.marcador));
      for (const m of naTela)
        if (!querer.has(m)) {
          m.remove();
          naTela.delete(m);
        }
      const animar = !reduzMovimento();
      for (const m of querer)
        if (!naTela.has(m)) {
          m.addTo(mapa);
          naTela.add(m);
          // pino que sai de um grupo: entra com esmaecer + leve crescimento (css .gta-entra)
          const e = m.getElement && m.getElement();
          if (e && animar) {
            e.classList.remove("gta-entra");
            void e.offsetWidth; // reinicia a animação
            e.classList.add("gta-entra");
            setTimeout(() => e.classList.remove("gta-entra"), 320);
          }
        }
      // grupos: refeitos a cada zoom (são poucos); os velhos saem esmaecendo
      grupos.forEach((g) => {
        const e = g.getElement && g.getElement();
        if (!animar || !e) return g.remove();
        e.classList.add("gta-saindo");
        g.off();
        setTimeout(() => g.remove(), 220);
      });
      grupos = novosGrupos.map((membros) => {
        let la = 0,
          ln = 0;
        membros.forEach((x) => {
          la += x.latlng.lat;
          ln += x.latlng.lng;
        });
        const g = L.marker([la / membros.length, ln / membros.length], {
          icon: iconeGrupo(membros),
          keyboard: true, // Tab chega nele; Enter aproxima
          title: `${membros.length} pontos aqui. Clique ou Enter para aproximar.`,
          alt: `${membros.length} pontos`,
          riseOnHover: true,
          zIndexOffset: 200,
        });
        g.on("click", () => aproximarGrupo(membros));
        // o Leaflet não transforma Enter em clique: fazemos aqui (acessível pelo teclado)
        g.on("keypress", (e) => {
          const k = e.originalEvent;
          if (k && (k.key === "Enter" || k.keyCode === 13))
            aproximarGrupo(membros);
        });
        g.on("add", () => {
          const el = g.getElement();
          if (el) el.setAttribute("role", "button");
        });
        return g.addTo(mapa);
      });
      ouvintes.forEach((f) => f());
    }

    // Retângulos (px do mapa) dos grupos e pinos soltos na tela: o que os nomes devem evitar.
    function retangulos() {
      const caixa = mapa.getContainer().getBoundingClientRect();
      const saida = [];
      for (const m of [...grupos, ...naTela]) {
        const e = m.getElement && m.getElement();
        if (!e) continue;
        // pino solto: mede o desenho (.pino), não o invólucro. O invólucro tem 40x40 para o
        // toque no celular e o desenho é menor (28 px desde 24/11); sem isso os nomes
        // desviariam de uma caixa maior que o pino.
        const desenho = grupos.includes(m) ? null : e.querySelector(".pino");
        const r = (desenho || e).getBoundingClientRect();
        if (!r.width) continue;
        const folga = 4; // o anel/sombra do pino passa um pouco da caixa
        saida.push({
          grupo: grupos.includes(m),
          x1: r.left - caixa.left - folga,
          y1: r.top - caixa.top - folga,
          x2: r.right - caixa.left + folga,
          y2: r.bottom - caixa.top + folga,
        });
      }
      return saida;
    }

    // Diz se o ponto está aparecendo solto (fora de grupo). O selecionado e o alvo vão como "fixo" e nunca entram em grupo.
    function estaSolto(id) {
      const it = itens.find((x) => x.id === id);
      return !!it && naTela.has(it.marcador);
    }

    mapa.on("zoomend", recalcular);
    return {
      definir,
      recalcular,
      estaSolto,
      retangulos,
      aoMudar: (f) => ouvintes.push(f),
      grupos: () => grupos.slice(),
    };
  }

  // ---------- Destaque do ponto aberto ----------
  // Põe o ponto no meio da parte do mapa que o painel NÃO cobre: à esquerda do painel no PC,
  // acima da folha de baixo no celular (mesmo quando a folha é alta).
  // opcoes: {zoom, painel (elemento), duracao}
  function deslocamentoPainel(mapa, painel) {
    const tam = mapa.getSize();
    let dx = 0,
      dy = 0;
    if (painel && !painel.hidden) {
      const caixaMapa = mapa.getContainer().getBoundingClientRect();
      const r = painel.getBoundingClientRect();
      if (r.width && r.height) {
        const cobreDireita = Math.max(0, caixaMapa.right - r.left);
        const cobreBaixo = Math.max(0, caixaMapa.bottom - r.top);
        // painel ao lado (cobre a direita do mapa) ou embaixo (folha do celular)
        if (r.width < caixaMapa.width * 0.8 && cobreDireita > 0)
          dx = Math.min(cobreDireita, tam.x - 60) / 2;
        else if (cobreBaixo > 0) dy = Math.min(cobreBaixo, tam.y - 56) / 2;
      }
    }
    return L.point(dx, dy);
  }

  // Ponto perto da borda do pôster: o limite de arrasto (maxBounds) não deixaria pôr o ponto
  // acima da folha / ao lado do painel. Enquanto há ponto aberto, o limite cresce só o
  // necessário; ao fechar (destacar(mapa, false)) volta o original e o mapa desliza de volta.
  function soltarLimites(L, mapa, centro, z) {
    if (!("_limitesGTA" in mapa)) {
      if (!mapa.options.maxBounds) return;
      mapa._limitesGTA = mapa.options.maxBounds;
    }
    const orig = mapa._limitesGTA;
    const c = mapa.project(centro, z);
    const meio = mapa.getSize().divideBy(2);
    mapa.setMaxBounds(
      L.latLngBounds(orig.getSouthWest(), orig.getNorthEast())
        .extend(mapa.unproject(c.subtract(meio), z))
        .extend(mapa.unproject(c.add(meio), z)),
    );
  }
  function prenderLimites(mapa) {
    if (!("_limitesGTA" in mapa)) return;
    const orig = mapa._limitesGTA;
    delete mapa._limitesGTA;
    mapa.setMaxBounds(orig);
  }

  // Duração do voo proporcional ao caminho: perto = 0,45 s, longe (uma tela inteira ou
  // 3 níveis de zoom) = 0,9 s. Assim um pulinho ao lado não demora e uma viagem longa não "teleporta".
  function duracaoVoo(mapa, destino, z) {
    const zAgora = mapa.getZoom();
    const tam = mapa.getSize();
    const tela = Math.hypot(tam.x, tam.y) || 1;
    const px = mapa
      .project(mapa.getCenter(), zAgora)
      .distanceTo(mapa.project(destino, zAgora));
    const longe = Math.min(1, px / tela + Math.abs(z - zAgora) / 3);
    return 0.45 + 0.45 * longe;
  }
  // Voa até o destino; com "menos movimento" ligado no sistema, vai direto (sem animação).
  function voar(mapa, destino, z, duracao) {
    if (reduzMovimento()) {
      mapa.setView(destino, z, { animate: false });
      return;
    }
    mapa.flyTo(destino, z, {
      duration: duracao == null ? duracaoVoo(mapa, destino, z) : duracao,
    });
  }

  function centralizar(L, mapa, latlng, opcoes) {
    const op = Object.assign({}, opcoes);
    const z = op.zoom == null ? mapa.getZoom() : op.zoom;
    const alvo = mapa
      .project(latlng, z)
      .add(deslocamentoPainel(mapa, op.painel));
    const centro = mapa.unproject(alvo, z);
    soltarLimites(L, mapa, centro, z);
    if (Math.abs(z - mapa.getZoom()) < 0.01) {
      if (reduzMovimento()) mapa.panTo(centro, { animate: false });
      else
        mapa.panTo(centro, {
          animate: true,
          duration: (op.duracao || duracaoVoo(mapa, centro, z)) * 0.8,
          easeLinearity: 0.2,
        });
    } else voar(mapa, centro, z, op.duracao);
  }

  // Diz se o ponto está fora da parte livre do mapa (embaixo do painel ou fora da tela).
  function coberto(mapa, latlng, painel, margem) {
    const m = margem == null ? 24 : margem;
    const pt = mapa.latLngToContainerPoint(latlng);
    const tam = mapa.getSize();
    let livreX = tam.x,
      livreY = tam.y;
    const d = deslocamentoPainel(mapa, painel);
    if (d.x) livreX = tam.x - d.x * 2;
    if (d.y) livreY = tam.y - d.y * 2;
    return pt.x < m || pt.y < m || pt.x > livreX - m || pt.y > livreY - m;
  }

  function destacar(mapa, ligado) {
    mapa.getContainer().classList.toggle("tem-selecionado", !!ligado);
    if (!ligado) prenderLimites(mapa);
  }

  // ---------- Fundo sem os nomes pintados (de perto) ----------
  // Põe por cima do pôster original uma 2ª camada de ladrilhos (cópia do pôster com os nomes
  // apagados, ferramentas/apagar-nomes.py). Ela surge aos poucos em volta de ZOOM_FUNDO_LIMPO,
  // junto com o sumiço dos nomes grandes. O original fica embaixo: ladrilho que faltar mostra o
  // original. Se a pasta inteira faltar, a camada sai sozinha e chama opcoes.aoFalhar().
  // opcoes: {url, opcoesTiles (as mesmas do original), zoom, aoFalhar}
  function criarFundoLimpo(L, mapa, opcoes) {
    const op = Object.assign({ zoom: ZOOM_FUNDO_LIMPO }, opcoes);
    let ativo = !!op.url;
    let camada = null;
    let erros = 0,
      carregados = 0;
    const opacidade = (z) => limitar((z - (op.zoom - FADE / 2)) / FADE);
    function falhou() {
      if (!ativo) return;
      ativo = false;
      if (camada) camada.remove();
      camada = null;
      if (typeof op.aoFalhar === "function") op.aoFalhar();
    }
    function criar() {
      camada = L.tileLayer(
        op.url,
        Object.assign({}, op.opcoesTiles, { zIndex: 2, opacity: 0 }),
      );
      camada.on("tileload", () => carregados++);
      camada.on("tileerror", () => {
        erros++;
        if ((carregados === 0 && erros >= 2) || erros >= 6) falhou();
      });
    }
    function aplicar(z) {
      if (!ativo) return;
      // de longe nem fica no mapa (não baixa ladrilho à toa); entra meio zoom antes de surgir
      if (z < op.zoom - FADE / 2 - 0.5) {
        if (camada && mapa.hasLayer(camada)) camada.remove();
        return;
      }
      if (!camada) criar();
      if (!mapa.hasLayer(camada)) {
        camada.addTo(mapa);
        const c = camada.getContainer();
        if (c && !reduzMovimento())
          c.style.transition = "opacity 0.3s cubic-bezier(0.16, 1, 0.3, 1)";
      }
      camada.setOpacity(Math.round(opacidade(z) * 50) / 50);
    }
    if (ativo) {
      mapa.on("zoom zoomend", () => aplicar(mapa.getZoom()));
      mapa.on("zoomanim", (e) => aplicar(e.zoom));
      aplicar(mapa.getZoom());
    }
    return {
      ativo: () => ativo,
      remover: () => {
        ativo = false;
        if (camada) camada.remove();
      },
      // faixas de nomes certas para o fundo atual
      faixas: () => (ativo ? FAIXAS_ZOOM : FAIXAS_SEM_FUNDO_LIMPO),
    };
  }

  // Nomes que ficaram PINTADOS na cópia sem nomes (dados/nomes-preservados.json, gerado por
  // ferramentas/apagar-nomes.py): o nosso nome do mesmo lugar (cidade/bairro) sai, senão aparece
  // duplicado de perto. Lista vazia ou ausente = todos os nossos nomes voltam.
  function semPintados(lugares, preservados) {
    const norm = (t) =>
      String(t || "")
        .trim()
        .toLowerCase();
    const pintados = new Set();
    for (const it of (preservados && preservados.nomes) || [])
      for (const n of String((it && it.nome) || "").split(" + "))
        if (norm(n)) pintados.add(norm(n));
    if (!pintados.size) return lugares;
    return lugares.filter(
      (l) => !(Number(l.nivel) >= 2 && pintados.has(norm(l.nome))),
    );
  }

  window.CamadasGTA = {
    semPintados,
    FAIXAS_ZOOM,
    FAIXAS_SEM_FUNDO_LIMPO,
    FAIXAS_JOGO,
    ZOOM_FUNDO_LIMPO,
    criarFundoLimpo,
    ZOOM_SEM_GRUPOS,
    criarNomes,
    criarAgrupamento,
    centralizar,
    coberto,
    destacar,
  };
})();
