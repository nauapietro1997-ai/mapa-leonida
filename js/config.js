// Configuração do site público. Este arquivo vai para a internet junto com o site.
// A chave "anon" do Supabase é PÚBLICA de propósito (quem protege os dados é o RLS do banco).
// NUNCA coloque aqui a chave "service_role" nem nenhuma senha.
window.CONFIG = Object.freeze({
  // true = site de demonstração, com dados de mentira no próprio navegador (sem Supabase).
  // Troque para false depois de configurar o Supabase (veja CONFIGURAR.md).
  MODO_DEMO: false,

  // Supabase > Project Settings > API (ou Data API): "Project URL" e a chave "anon public".
  SUPABASE_URL: "https://klqsnsdhavjslghxeovw.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_DWjRy7pDyAS_9LhLlNEBuQ_5DTovkvf",

  // Mapa: ladrilhos (tiles) do pôster original 5775x7900, gerados por ../ferramentas/gerar-tiles.py
  // (ou ferramentas/preparar-mapa.js); não ficam no git deste projeto, só na pasta dist/.
  // MAPA_IMAGEM = imagem única de reserva (se os ladrilhos faltarem).
  MAPA_TILES: "img/tiles-sem-nomes/{z}/{x}/{y}.webp?v=20261124",
  // Cópia do pôster SEM os nomes pintados: aparece de perto (o nome vem do nosso texto).
  // Faltando a pasta, o site continua só com o original.
  MAPA_TILES_SEM_NOMES: "img/tiles-sem-nomes/{z}/{x}/{y}.webp?v=20261124",
  // Decisão do dono (22/11): de perto vale o pôster AMPLIADO com IA (nível 6, 2x) com os nomes pintados
  // dele; a cópia sem nomes fica desligada (MAPA_FUNDO_LIMPO: false). Os nossos nomes só de longe.
  MAPA_FUNDO_LIMPO: false,
  // Fundo = pôster SEM nenhum nome pintado (img/tiles-sem-nomes, até o nível 6); os nomes são só os nossos.
  MAPA_BASE_SEM_NOMES: true,
  // FUNDO VETORIAL (24/11, escolha do dono): mapa desenhado por programa a partir do pôster, estilo
  // menu do GTA 6. Desde 24/11 (noite) é o DECALQUE (../ferramentas/vetor/decalque.py inteiro), níveis
  // 0-6 (6 = 2x, nítido). Ligado, ele é o fundo em TODOS os zooms; faltando img/tiles-decalque, o site
  // volta sozinho para MAPA_TILES. Trocar o ?v= sempre que os ladrilhos forem refeitos.
  MAPA_BASE_VETOR: true,
  // 28/11/2026: Vice City com a v11 (mapa do jogo de dia), igual à live (img/tiles-decalque-v11 = cópia
  // de assets/baixados/tiles-decalque-v11). Desfazer: "img/tiles-decalque/{z}/{x}/{y}.webp?v=20261124b".
  MAPA_TILES_VETOR: "img/tiles-decalque-v11/{z}/{x}/{y}.webp?v=20261128",
  // 29/11/2026 (decisão do dono): fundo = MAPA DE DIA DO JOGO, ladrilhos "day" do gtadb.org
  // (CC BY 4.0, crédito obrigatório em MAPA_CREDITO_JOGO). INTERRUPTOR: MAPA_BASE_JOGO: false = volta
  // na hora ao decalque v11 (MAPA_TILES_VETOR). img/tiles-jogo = cópia de
  // ../assets/baixados/gtadb-day/repo/maps/tiles/6/day (fora do git; ../ferramentas/fundo_jogo.py site).
  // Usados direto: o encaixe pôster -> jogo é só escala + deslocamento (erro mediano 0,29 px do pôster).
  // Trocar o ?v= se os ladrilhos mudarem.
  // 30/11/2026: versão dos arquivos dados/*.json (cartas, conjuntos, passos, randy, acampamentos). O GitHub Pages
  // deixa o navegador guardar por ~10 min; trocar a data ao publicar posições/textos novos (vira ?v= no pedido).
  DADOS_V: "20261210c",
  MAPA_BASE_JOGO: true,
  MAPA_TILES_JOGO: "img/tiles-jogo/{z}/{z},{y},{x}.jpg?v=20261129",
  // u5 = ax*x + bx ; v5 = ay*y + by (pixel do nível 5 do gtadb, 1 m/px; x,y = pinos 4000x5472)
  // (../dados/fundo-jogo-encaixe.json). K/tileSize/zoomOffset: zoom 0 = mesma escala do pôster.
  MAPA_JOGO: Object.freeze({
    ax: 3.843486705406988,
    bx: 5085.761911127749,
    ay: 3.8437117422664833,
    by: 5068.61911899044,
    K: 0.375,
    tileSize: 192,
    zoomOffset: 4,
    limites: [
      [-5574.6, -190.9],
      [186.4, 4271.7],
    ],
  }),
  MAPA_CREDITO_JOGO: "Mapa: gtadb.org e colaboradores (CC BY 4.0) · arte e ícones © Rockstar Games",
  MAPA_TILES_NIVEL_EXTRA: false, // existe img/tiles/6 (pôster 2x, ferramentas/gerar-tiles-nivel6.py)
  MAPA_TILES_LARGURA: 5775,
  MAPA_TILES_ALTURA: 7900,
  MAPA_TILES_NIVEL: 5, // nível do tamanho real (0 = 1 ladrilho só)
  MAPA_IMAGEM: "img/mapa-leonida.jpg",
  // Posições (x, y) dos pontos ficam em pixels da cópia 4000x5472 (banco e sugestões); não mudar.
  MAPA_LARGURA: 4000,
  MAPA_ALTURA: 5472,

  // Canais do Nauã Pietro (aparecem no topo e no rodapé). Endereço vazio = não aparece.
  CANAIS: [
    { nome: "TikTok", url: "https://www.tiktok.com/@naua.pietro" },
    { nome: "YouTube", url: "" },
    { nome: "Kick", url: "" },
    { nome: "Instagram", url: "" },
    { nome: "Discord", url: "" },
  ],

  // Páginas do menu do topo das páginas de dentro (para criar uma página nova, só acrescentar uma
  // linha aqui). O mapa não entra: o topo já tem o botão "Abrir o mapa".
  PAGINAS: [
    { nome: "Platina", url: "platina.html" },
    { nome: "Regras", url: "regras.html" },
  ],

  // E-mail de contato para assuntos de privacidade (LGPD). Vazio = mostra "pelo Discord da live".
  CONTATO_EMAIL: "",

  // Limites do print (o banco e o Storage conferem de novo; isto é só para avisar antes).
  PRINT_MAX_ENTRADA_MB: 8,
  PRINT_MAX_SAIDA_MB: 2,
  PRINT_MAX_LADO: 1600,
});
