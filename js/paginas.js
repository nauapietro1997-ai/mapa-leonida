// Topo das páginas de dentro (Platina, Regras, Privacidade, Moderação).
// No alto da página o topo é transparente (com um véu suave); depois de rolar um pouco ele vira
// vidro. Só troca uma classe no <html>; o CSS faz o resto (só opacidade).
(function () {
  "use strict";
  var raiz = document.documentElement;
  var rolou = false;
  var pedido = 0;
  function conferir() {
    pedido = 0;
    var agora = window.scrollY > 8;
    if (agora !== rolou) {
      rolou = agora;
      raiz.classList.toggle("rolou", agora);
    }
  }
  window.addEventListener(
    "scroll",
    function () {
      if (!pedido) pedido = requestAnimationFrame(conferir);
    },
    { passive: true },
  );
  conferir();
})();
