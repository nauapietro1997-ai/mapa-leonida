// A raiz do site era o mapa até 28/11/2026 (agora é a entrada de cinema e o mapa é mapa.html).
// Links antigos e compartilhados seguem direto para o mapa, sem passar pela abertura:
//   .../mapa-leonida/#p=<ponto>            -> mapa.html#p=<ponto>
//   .../mapa-leonida/?categoria=x&busca=y  -> mapa.html?categoria=x&busca=y
//   volta do login do Discord (?code=...)  -> mapa.html?code=... (o supabase-js termina o login lá)
// Roda no <head>, antes de qualquer coisa da página.
(function () {
  "use strict";
  try {
    var q = new URLSearchParams(location.search);
    var ponto = /^#p=./.test(location.hash);
    var filtro = q.has("categoria") || q.has("busca");
    var login = q.has("code") || q.has("error") || q.has("error_description");
    if (ponto || filtro || login)
      location.replace("mapa.html" + location.search + location.hash);
  } catch (e) {
    /* navegador muito antigo: fica na entrada */
  }
})();
