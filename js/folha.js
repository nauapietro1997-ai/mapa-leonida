// Folha de baixo (bottom sheet) com física de mola, no jeito da Apple (WWDC 2018, "Designing Fluid Interfaces").
//  - segue o dedo 1:1 (com captura do ponteiro) e respeita onde a pessoa pegou;
//  - interrompível: tocar na folha no meio do movimento segura ela onde está (valor da tela, não o alvo);
//  - ao soltar: projeta o impulso (desaceleração 0,99) e escolhe o detente mais perto do ponto projetado;
//  - a mola herda a velocidade do dedo (sem emenda entre arrastar e animar);
//  - passou do limite: elástico (rubber-band), não parede.
// Só mexe em transform. Sem dependências.
(function () {
  "use strict";

  const reduz = () =>
    !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

  // Molas em "amortecimento + resposta" (Apple). Massa 1: k = (2π/resposta)², c = 4π·ζ/resposta.
  const MOLA_PADRAO = { amortecimento: 1, resposta: 0.36 }; // sem passar do ponto
  const MOLA_IMPULSO = { amortecimento: 0.82, resposta: 0.32 }; // só quando o gesto trouxe impulso
  const VEL_IMPULSO = 420; // px/s: acima disso o soltar conta como "jogada"
  const HISTERESE = 10; // px antes de decidir que é arrasto (toque continua sendo toque)

  // Projeção do impulso no formato da Apple (não é v²/2a). Taxa 0,99 (a "rápida"): numa folha, a 0,998
  // da rolagem jogava longe demais (um arrasto médio fechava a folha).
  const projetar = (v, taxa = 0.99) => ((v / 1000) * taxa) / (1 - taxa);
  // Elástico: quanto mais passa do limite, menos a folha acompanha
  const elastico = (passou, dim, k = 0.55) => (passou * dim * k) / (dim + k * Math.abs(passou));

  function criarFolha(el, op) {
    // op: detentes() -> {nome: y}, ordem [nomes de cima pra baixo], inicial, fechar (nome do detente
    //     que fecha, opcional), rolagem (elemento que rola por dentro), aoMover(y), aoParar(nome)
    let ativo = false;
    let y = 0, v = 0, alvo = null, nomeAlvo = op.inicial, raf = 0, ultimo = 0;
    let mola = MOLA_PADRAO;
    let pend = null, arrasto = null, suprimirClique = false;

    const d = () => op.detentes();
    const topo = () => d()[op.ordem[0]];
    const fundo = () => {
      const lista = op.ordem.filter((n) => n !== op.fechar);
      return d()[lista[lista.length - 1]];
    };
    const escrever = () => {
      el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
      if (op.aoMover) op.aoMover(y);
    };
    const marcarTopo = () => el.classList.toggle("no-topo", nomeAlvo === op.ordem[0]);

    function passo(agora) {
      const dtTotal = Math.min(0.064, (agora - ultimo) / 1000 || 0.016);
      ultimo = agora;
      const k = Math.pow((2 * Math.PI) / mola.resposta, 2);
      const c = (4 * Math.PI * mola.amortecimento) / mola.resposta;
      // passos pequenos e fixos: estável mesmo com a aba engasgando
      let resta = dtTotal;
      while (resta > 0) {
        const dt = Math.min(1 / 240, resta);
        const a = -k * (y - alvo) - c * v;
        v += a * dt;
        y += v * dt;
        resta -= dt;
      }
      if (Math.abs(v) < 4 && Math.abs(y - alvo) < 0.4) {
        y = alvo; v = 0; raf = 0;
        escrever();
        if (op.aoParar) op.aoParar(nomeAlvo);
        return;
      }
      escrever();
      raf = requestAnimationFrame(passo);
    }

    function parar() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    function irPara(nome, opcoes) {
      const o = opcoes || {};
      const destino = d()[nome];
      if (destino == null) return;
      nomeAlvo = nome;
      marcarTopo();
      alvo = destino;
      if (!ativo) return;
      if (o.velocidade != null) v = o.velocidade;
      mola = o.mola || MOLA_PADRAO;
      if (o.instantaneo || reduz()) {
        parar();
        y = alvo; v = 0;
        escrever();
        if (op.aoParar) op.aoParar(nomeAlvo);
        return;
      }
      if (!raf) {
        ultimo = performance.now();
        raf = requestAnimationFrame(passo);
      }
    }

    // ---------- Arrastar ----------
    function noPonteiroBaixo(e) {
      if (!ativo || arrasto || pend) return; // multitoque: ignora o 2º dedo
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (e.target.closest("input, textarea, select, [data-sem-arrasto]")) return;
      const naRolagem = !!(op.rolagem && op.rolagem.contains(e.target));
      const estavaAndando = !!raf;
      parar(); // segura a folha onde ela ESTÁ na tela
      pend = { id: e.pointerId, x0: e.clientX, y0: e.clientY, naRolagem, estavaAndando };
    }
    function noMover(e) {
      if (pend && e.pointerId === pend.id && !arrasto) {
        const dx = e.clientX - pend.x0, dy = e.clientY - pend.y0;
        if (Math.abs(dy) < HISTERESE || Math.abs(dy) < Math.abs(dx)) return;
        // lista rolando por dentro (folha no alto): quem manda é a rolagem
        if (pend.naRolagem && nomeAlvo === op.ordem[0] && (op.rolagem.scrollTop > 0 || dy < 0)) {
          pend = null;
          return;
        }
        arrasto = { id: pend.id, yIni: y, yDedo: e.clientY, hist: [[performance.now(), y]] };
        pend = null;
        try { el.setPointerCapture(e.pointerId); } catch (_) { /* ok */ }
        el.classList.add("arrastando");
      }
      if (!arrasto || e.pointerId !== arrasto.id) return;
      const bruto = arrasto.yIni + (e.clientY - arrasto.yDedo);
      const alto = topo();
      const baixo = op.fechar ? d()[op.fechar] : fundo();
      const H = window.innerHeight;
      if (bruto < alto) y = alto - elastico(alto - bruto, H);
      else if (bruto > baixo) y = baixo + elastico(bruto - baixo, H);
      else y = bruto;
      const agora = performance.now();
      arrasto.hist.push([agora, y]);
      while (arrasto.hist.length > 2 && agora - arrasto.hist[0][0] > 90) arrasto.hist.shift();
      escrever();
      e.preventDefault();
    }
    function noSoltar(e) {
      if (pend && e.pointerId === pend.id) {
        // foi só um toque: se a folha estava andando, ela continua até o mesmo destino
        if (pend.estavaAndando) irPara(nomeAlvo);
        pend = null;
        return;
      }
      if (!arrasto || e.pointerId !== arrasto.id) return;
      const h = arrasto.hist;
      const [t0, y0] = h[0], [t1, y1] = h[h.length - 1];
      const vel = t1 - t0 > 0 ? ((y1 - y0) / (t1 - t0)) * 1000 : 0;
      arrasto = null;
      el.classList.remove("arrastando");
      suprimirClique = true;
      setTimeout(() => (suprimirClique = false), 0);
      // destino = detente mais perto do ponto PROJETADO (para onde o gesto ia)
      const projetado = y + projetar(vel);
      let melhor = null, dist = Infinity;
      for (const nome of op.ordem) {
        const yy = d()[nome];
        const dd = Math.abs(yy - projetado);
        if (dd < dist) { dist = dd; melhor = nome; }
      }
      irPara(melhor, {
        velocidade: vel,
        mola: Math.abs(vel) > VEL_IMPULSO ? MOLA_IMPULSO : MOLA_PADRAO,
      });
    }
    el.addEventListener("dragstart", (e) => e.preventDefault());
    el.addEventListener("pointerdown", noPonteiroBaixo);
    // mover/soltar na janela: antes da captura, o dedo pode sair da borda da folha
    window.addEventListener("pointermove", noMover, { passive: false });
    window.addEventListener("pointerup", noSoltar);
    window.addEventListener("pointercancel", (e) => {
      if (pend && e.pointerId === pend.id) pend = null;
      if (arrasto && e.pointerId === arrasto.id) {
        arrasto = null;
        el.classList.remove("arrastando");
        irPara(nomeAlvo);
      }
    });
    // arrastou: o "soltar" não vira clique no botão que estava embaixo do dedo
    el.addEventListener("click", (e) => {
      if (suprimirClique) { e.stopPropagation(); e.preventDefault(); suprimirClique = false; }
    }, true);

    return {
      irPara,
      atual: () => nomeAlvo,
      y: () => y,
      ligar(sim) {
        ativo = !!sim;
        el.classList.toggle("folha-ativa", ativo);
        if (!ativo) {
          parar();
          el.style.transform = "";
          return;
        }
        // entra direto no detente atual (sem animação)
        y = d()[nomeAlvo] != null ? d()[nomeAlvo] : topo();
        v = 0;
        marcarTopo();
        escrever();
      },
      // tamanho da tela mudou: os detentes também; vai para o mesmo detente sem animar
      recalcular() {
        if (!ativo) return;
        irPara(nomeAlvo, { instantaneo: true });
      },
      ativo: () => ativo,
    };
  }

  window.Folha = { criarFolha, MOLA_PADRAO, MOLA_IMPULSO };
})();
