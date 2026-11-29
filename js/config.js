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
