"use strict";

/**
 * The core's own translations for the game's other languages, keyed by the English text, the same way
 * the game's language packs are. One row: English -> [Español, Français, Português (Brasil), العربية].
 * German has its own table in i18n.js; anything missing here is looked up in the game's packs, then shown
 * in English. Language pack plugins add more ("core" part of their file).
 */
const ROWS = {
  // ---- frame, hints
  BoostHub: ["BoostHub", "BoostHub", "BoostHub", "BoostHub"],
  Close: ["Cerrar", "Fermer", "Fechar", "إغلاق"],
  Back: ["Atrás", "Retour", "Voltar", "رجوع"],
  Menu: ["Menú", "Menu", "Menu", "القائمة"],
  Move: ["Mover", "Déplacer", "Mover", "تحريك"],
  Select: ["Seleccionar", "Sélectionner", "Selecionar", "اختيار"],
  Section: ["Sección", "Section", "Seção", "القسم"],
  Tab: ["Pestaña", "Onglet", "Aba", "علامة تبويب"],
  "Restart the game": ["Reiniciar el juego", "Redémarrer le jeu", "Reiniciar o jogo", "إعادة تشغيل اللعبة"],
  "Changes take effect after the game restarts.": [
    "Los cambios se aplican al reiniciar el juego.",
    "Les changements s'appliquent après le redémarrage du jeu.",
    "As alterações valem após reiniciar o jogo.",
    "تسري التغييرات بعد إعادة تشغيل اللعبة.",
  ],
  Saved: ["Guardado", "Enregistré", "Salvo", "تم الحفظ"],
  "Error: {msg}": ["Error: {msg}", "Erreur : {msg}", "Erro: {msg}", "خطأ: {msg}"],
  "The link to BoostHub is missing. Start the game with the BoostHub shortcut.": [
    "Falta la conexión con BoostHub. Inicia el juego con el acceso directo de BoostHub.",
    "La liaison avec BoostHub manque. Lance le jeu avec le raccourci BoostHub.",
    "A conexão com o BoostHub está faltando. Inicie o jogo pelo atalho do BoostHub.",
    "الاتصال بـ BoostHub مفقود. شغّل اللعبة من اختصار BoostHub.",
  ],
  "RL Career Hub {version} is installed. Update BoostHub to it from the BoostHub menu.": [
    "RL Career Hub {version} está instalado. Actualiza BoostHub desde el menú de BoostHub.",
    "RL Career Hub {version} est installé. Mets BoostHub à jour depuis le menu BoostHub.",
    "RL Career Hub {version} está instalado. Atualize o BoostHub pelo menu do BoostHub.",
    "تم تثبيت RL Career Hub {version}. حدّث BoostHub من قائمة BoostHub.",
  ],
  "RL Career Hub {version} is installed, BoostHub still runs on {current}.": [
    "RL Career Hub {version} está instalado, BoostHub sigue en {current}.",
    "RL Career Hub {version} est installé, BoostHub tourne encore sur {current}.",
    "RL Career Hub {version} está instalado, o BoostHub ainda roda na {current}.",
    "تم تثبيت RL Career Hub {version}، و BoostHub لا يزال يعمل على {current}.",
  ],
  "Update now": ["Actualizar ahora", "Mettre à jour", "Atualizar agora", "تحديث الآن"],

  // ---- settings
  Settings: ["Ajustes", "Paramètres", "Configurações", "الإعدادات"],
  General: ["General", "Général", "Geral", "عام"],
  Controls: ["Controles", "Commandes", "Controles", "التحكم"],
  Advanced: ["Avanzado", "Avancé", "Avançado", "متقدم"],
  "Only with a career loaded": ["Solo con una carrera cargada", "Seulement avec une carrière chargée", "Só com uma carreira carregada", "فقط عند تحميل مسيرة"],
  Default: ["Predeterminado", "Par défaut", "Padrão", "افتراضي"],
  "No settings.": ["Sin ajustes.", "Aucun paramètre.", "Sem configurações.", "لا توجد إعدادات."],
  Language: ["Idioma", "Langue", "Idioma", "اللغة"],
  "Language of the BoostHub menus. Auto = same as the game.": [
    "Idioma de los menús de BoostHub. Automático = igual que el juego.",
    "Langue des menus BoostHub. Automatique = comme le jeu.",
    "Idioma dos menus do BoostHub. Automático = igual ao jogo.",
    "لغة قوائم BoostHub. تلقائي = نفس لغة اللعبة.",
  ],
  Automatic: ["Automático", "Automatique", "Automático", "تلقائي"],
  "Key for the BoostHub menu": ["Tecla del menú de BoostHub", "Touche du menu BoostHub", "Tecla do menu do BoostHub", "مفتاح قائمة BoostHub"],
  "Show the BoostHub button in the game": ["Mostrar el botón de BoostHub en el juego", "Afficher le bouton BoostHub dans le jeu", "Mostrar o botão do BoostHub no jogo", "إظهار زر BoostHub في اللعبة"],
  "Controller support in the menu": ["Mando en el menú", "Manette dans le menu", "Controle no menu", "دعم وحدة التحكم في القائمة"],
  "Stick/D-pad moves, ✕/A selects, ○/B goes back, L1/R1 switch section, L2/R2 switch tab, Options/Start opens the menu.": [
    "Stick/cruceta: mover, ✕/A: seleccionar, ○/B: atrás, L1/R1: sección, L2/R2: pestaña, Options/Start: menú.",
    "Stick/croix : déplacer, ✕/A : sélectionner, ○/B : retour, L1/R1 : section, L2/R2 : onglet, Options/Start : menu.",
    "Analógico/direcional: mover, ✕/A: selecionar, ○/B: voltar, L1/R1: seção, L2/R2: aba, Options/Start: menu.",
    "العصا/الأسهم: تحريك، ✕/A: اختيار، ○/B: رجوع، L1/R1: القسم، L2/R2: التبويب، Options/Start: القائمة.",
  ],
  "Performance mode": ["Modo rendimiento", "Mode performance", "Modo desempenho", "وضع الأداء"],
  "For slower PCs: no blur, shadows or animations.": [
    "Para PCs más lentos: sin desenfoque, sombras ni animaciones.",
    "Pour les PC lents : sans flou, ombres ni animations.",
    "Para PCs mais fracos: sem desfoque, sombras ou animações.",
    "للأجهزة الأبطأ: بدون تمويه أو ظلال أو حركات.",
  ],
  "Detailed log": ["Registro detallado", "Journal détaillé", "Log detalhado", "سجل مفصّل"],
  "New home screen": ["Nueva pantalla de inicio", "Nouvel écran d'accueil", "Nova tela inicial", "شاشة رئيسية جديدة"],
  "Off: the game's own home screen in the new look.": [
    "Desactivado: la pantalla de inicio del juego con el nuevo estilo.",
    "Désactivé : l'écran d'accueil du jeu avec le nouveau style.",
    "Desligado: a tela inicial do próprio jogo no novo visual.",
    "عند الإيقاف: الشاشة الرئيسية للعبة بالمظهر الجديد.",
  ],

  // ---- plugins page
  Plugins: ["Plugins", "Plugins", "Plugins", "الإضافات"],
  Active: ["Activo", "Actif", "Ativo", "مفعّل"],
  Off: ["Desactivado", "Désactivé", "Desligado", "متوقف"],
  Problem: ["Problema", "Problème", "Problema", "مشكلة"],
  "Starts after a restart": ["Se inicia tras reiniciar", "Démarre après un redémarrage", "Inicia após reiniciar", "يبدأ بعد إعادة التشغيل"],
  "Off after a restart": ["Se desactiva tras reiniciar", "Désactivé après un redémarrage", "Desliga após reiniciar", "يتوقف بعد إعادة التشغيل"],
  "Built in": ["Incluido", "Intégré", "Incluído", "مدمج"],
  Installed: ["Instalado", "Installé", "Instalado", "مثبّت"],
  "Turn on": ["Activar", "Activer", "Ligar", "تشغيل"],
  "Turn off": ["Desactivar", "Désactiver", "Desligar", "إيقاف"],
  "Open plugin folder": ["Abrir carpeta de plugins", "Ouvrir le dossier des plugins", "Abrir pasta de plugins", "فتح مجلد الإضافات"],
  "No plugins installed yet. Put a plugin folder in the plugin folder and restart the game.": [
    "Aún no hay plugins. Pon la carpeta de un plugin en la carpeta de plugins y reinicia el juego.",
    "Aucun plugin pour l'instant. Mets le dossier d'un plugin dans le dossier des plugins et redémarre le jeu.",
    "Nenhum plugin ainda. Coloque a pasta de um plugin na pasta de plugins e reinicie o jogo.",
    "لا توجد إضافات بعد. ضع مجلد الإضافة في مجلد الإضافات وأعد تشغيل اللعبة.",
  ],
  Provides: ["Ofrece", "Fournit", "Oferece", "يوفّر"],
  Needs: ["Necesita", "Nécessite", "Precisa de", "يحتاج"],
  Careers: ["Carreras", "Carrières", "Carreiras", "المسيرات"],
  Player: ["Jugador", "Joueur", "Jogador", "لاعب"],
  Manager: ["Entrenador", "Entraîneur", "Treinador", "مدرب"],

  // ---- system page
  System: ["Sistema", "Système", "Sistema", "النظام"],
  "BoostHub is an unofficial add-on for RL Career Hub (by STA & Elekid). Not affiliated with Psyonix or Epic Games.": [
    "BoostHub es un complemento no oficial para RL Career Hub (de STA & Elekid). Sin relación con Psyonix ni Epic Games.",
    "BoostHub est un module non officiel pour RL Career Hub (de STA & Elekid). Sans lien avec Psyonix ni Epic Games.",
    "BoostHub é um complemento não oficial para o RL Career Hub (de STA & Elekid). Sem vínculo com a Psyonix ou a Epic Games.",
    "BoostHub إضافة غير رسمية لـ RL Career Hub (من STA & Elekid). لا علاقة لها بـ Psyonix أو Epic Games.",
  ],
  "Bugs and ideas: {url}": ["Errores e ideas: {url}", "Bugs et idées : {url}", "Bugs e ideias: {url}", "الأخطاء والأفكار: {url}"],
  Game: ["Juego", "Jeu", "Jogo", "اللعبة"],
  Career: ["Carrera", "Carrière", "Carreira", "المسيرة"],
  "none loaded": ["ninguna cargada", "aucune chargée", "nenhuma carregada", "لا شيء محمّل"],
  "Game link": ["Conexión con el juego", "Liaison avec le jeu", "Conexão com o jogo", "الربط باللعبة"],
  "Changes to the game": ["Cambios en el juego", "Modifications du jeu", "Alterações no jogo", "تعديلات على اللعبة"],
  Services: ["Servicios", "Services", "Serviços", "الخدمات"],
  Log: ["Registro", "Journal", "Log", "السجل"],
  "Open log folder": ["Abrir carpeta de registros", "Ouvrir le dossier des journaux", "Abrir pasta de logs", "فتح مجلد السجلات"],
  found: ["encontrado", "trouvé", "encontrado", "موجود"],
  missing: ["falta", "manquant", "faltando", "مفقود"],
  nobody: ["nadie", "personne", "ninguém", "لا أحد"],

  // ---- languages page
  Languages: ["Idiomas", "Langues", "Idiomas", "اللغات"],
  "Language pack": ["Paquete de idioma", "Pack de langue", "Pacote de idioma", "حزمة لغة"],
  "In use": ["En uso", "Utilisée", "Em uso", "قيد الاستخدام"],
  "{n}% translated": ["{n}% traducido", "{n} % traduit", "{n}% traduzido", "مترجم بنسبة {n}%"],
  Use: ["Usar", "Utiliser", "Usar", "استخدام"],
  "New languages come as language packs: plugins anyone can make and share. Start one here, translate the file, restart the game.": [
    "Los idiomas nuevos llegan como paquetes de idioma: plugins que cualquiera puede crear y compartir. Empieza uno aquí, traduce el archivo y reinicia el juego.",
    "Les nouvelles langues arrivent en packs de langue : des plugins que chacun peut créer et partager. Commence-en un ici, traduis le fichier, redémarre le jeu.",
    "Novos idiomas vêm como pacotes de idioma: plugins que qualquer um pode criar e compartilhar. Comece um aqui, traduza o arquivo e reinicie o jogo.",
    "تأتي اللغات الجديدة كحزم لغة: إضافات يمكن لأي شخص إنشاؤها ومشاركتها. ابدأ واحدة هنا، ترجم الملف، ثم أعد تشغيل اللعبة.",
  ],
  "Missing your language? Make a language pack, translate it and share it.": [
    "¿Falta tu idioma? Crea un paquete de idioma, tradúcelo y compártelo.",
    "Ta langue manque ? Crée un pack de langue, traduis-le et partage-le.",
    "Seu idioma está faltando? Crie um pacote de idioma, traduza e compartilhe.",
    "لغتك غير موجودة؟ أنشئ حزمة لغة وترجمها وشاركها.",
  ],
  Create: ["Crear", "Créer", "Criar", "إنشاء"],
  "New language": ["Idioma nuevo", "Nouvelle langue", "Novo idioma", "لغة جديدة"],
  "Language code": ["Código de idioma", "Code de langue", "Código do idioma", "رمز اللغة"],
  Name: ["Nombre", "Nom", "Nome", "الاسم"],
  "Start from": ["Partir de", "Partir de", "Começar de", "البدء من"],
  "Empty (English)": ["Vacío (inglés)", "Vide (anglais)", "Vazio (inglês)", "فارغ (الإنجليزية)"],
  "Create language pack": ["Crear paquete de idioma", "Créer le pack de langue", "Criar pacote de idioma", "إنشاء حزمة لغة"],
  "Created in {dir}. Translate {file} and restart the game.": [
    "Creado en {dir}. Traduce {file} y reinicia el juego.",
    "Créé dans {dir}. Traduis {file} et redémarre le jeu.",
    "Criado em {dir}. Traduza {file} e reinicie o jogo.",
    "تم الإنشاء في {dir}. ترجم {file} ثم أعد تشغيل اللعبة.",
  ],
  "Open folder": ["Abrir carpeta", "Ouvrir le dossier", "Abrir pasta", "فتح المجلد"],
  "{game} game texts and {core} BoostHub texts to translate.": [
    "{game} textos del juego y {core} textos de BoostHub para traducir.",
    "{game} textes du jeu et {core} textes de BoostHub à traduire.",
    "{game} textos do jogo e {core} textos do BoostHub para traduzir.",
    "{game} نصًا من اللعبة و{core} نصًا من BoostHub للترجمة.",
  ],

  "Quick navigation": ["Navegación rápida", "Navigation rapide", "Navegação rápida", "تنقل سريع"],
  "Jump straight to any screen": ["Ve directo a cualquier pantalla", "Va directement à n'importe quel écran", "Vá direto para qualquer tela", "انتقل مباشرة إلى أي شاشة"],

  // ---- career frame and home screen (career-ui plugin)
  Home: ["Inicio", "Accueil", "Início", "الرئيسية"],
  Team: ["Equipo", "Équipe", "Time", "الفريق"],
  Competitions: ["Competiciones", "Compétitions", "Competições", "المسابقات"],
  Stats: ["Estadísticas", "Statistiques", "Estatísticas", "الإحصائيات"],
  "Welcome back": ["Bienvenido de nuevo", "Bon retour", "Bem-vindo de volta", "مرحبًا بعودتك"],
  "Fight for titles, climb the rankings and write your own Rocket League story.": [
    "Lucha por títulos, sube en el ranking y escribe tu propia historia en Rocket League.",
    "Bats-toi pour des titres, grimpe au classement et écris ta propre histoire de Rocket League.",
    "Lute por títulos, suba no ranking e escreva sua própria história no Rocket League.",
    "نافس على الألقاب، وتقدّم في التصنيف، واكتب قصتك الخاصة في Rocket League.",
  ],
  "Run your team, fight for titles and write your own Rocket League story.": [
    "Dirige tu equipo, lucha por títulos y escribe tu propia historia en Rocket League.",
    "Dirige ton équipe, bats-toi pour des titres et écris ta propre histoire de Rocket League.",
    "Comande seu time, lute por títulos e escreva sua própria história no Rocket League.",
    "أدر فريقك، ونافس على الألقاب، واكتب قصتك الخاصة في Rocket League.",
  ],
  "Next match": ["Próximo partido", "Prochain match", "Próxima partida", "المباراة القادمة"],
  "No match today.": ["Hoy no hay partido.", "Pas de match aujourd'hui.", "Sem partida hoje.", "لا مباراة اليوم."],
  Away: ["Fuera", "Extérieur", "Fora", "خارج الأرض"],
  "Season overview": ["Resumen de temporada", "Aperçu de la saison", "Visão geral da temporada", "نظرة عامة على الموسم"],
  Season: ["Temporada", "Saison", "Temporada", "الموسم"],
  "Season ": ["Temporada ", "Saison ", "Temporada ", "الموسم "],
  "Group stage": ["Fase de grupos", "Phase de groupes", "Fase de grupos", "دور المجموعات"],
  Table: ["Clasificación", "Classement", "Classificação", "الترتيب"],
  "My team": ["Mi equipo", "Mon équipe", "Meu time", "فريقي"],
  "Squad & line-up": ["Plantilla y alineación", "Effectif et composition", "Elenco e escalação", "التشكيلة والقائمة"],
  "Events & leagues": ["Torneos y ligas", "Tournois et ligues", "Torneios e ligas", "البطولات والدوريات"],
  Training: ["Entrenamiento", "Entraînement", "Treino", "التدريب"],
  Inbox: ["Bandeja de entrada", "Boîte de réception", "Caixa de entrada", "صندوق الوارد"],
  "No new messages": ["No hay mensajes nuevos", "Aucun nouveau message", "Nenhuma mensagem nova", "لا رسائل جديدة"],
  News: ["Noticias", "Actualités", "Notícias", "الأخبار"],
  "Your money": ["Tu dinero", "Ton argent", "Seu dinheiro", "أموالك"],
  "Saved games": ["Partidas guardadas", "Sauvegardes", "Jogos salvos", "الحفظ"],
  "Save and main menu": ["Guardar y menú principal", "Sauvegarder et menu principal", "Salvar e menu principal", "حفظ والعودة للقائمة الرئيسية"],
  "Delete career": ["Borrar carrera", "Supprimer la carrière", "Excluir carreira", "حذف المسيرة"],
  "Quit game": ["Salir del juego", "Quitter le jeu", "Sair do jogo", "الخروج من اللعبة"],
  "My career": ["Mi carrera", "Ma carrière", "Minha carreira", "مسيرتي"],
  "This season": ["Esta temporada", "Cette saison", "Esta temporada", "هذا الموسم"],
  "Whole career": ["Toda la carrera", "Toute la carrière", "Carreira inteira", "المسيرة كاملة"],
  "Titles and awards": ["Títulos y premios", "Titres et récompenses", "Títulos e prêmios", "الألقاب والجوائز"],
  Games: ["Partidos", "Matchs", "Jogos", "المباريات"],
  Wins: ["Victorias", "Victoires", "Vitórias", "انتصارات"],
  Losses: ["Derrotas", "Défaites", "Derrotas", "هزائم"],
  Goals: ["Goles", "Buts", "Gols", "أهداف"],
  Assists: ["Asistencias", "Passes décisives", "Assistências", "تمريرات حاسمة"],
  Saves: ["Paradas", "Arrêts", "Defesas", "تصديات"],
  Shots: ["Tiros", "Tirs", "Chutes", "تسديدات"],
  MVPs: ["MVPs", "MVP", "MVPs", "أفضل لاعب"],
  "Series win rate": ["Victorias en series", "Séries gagnées", "Aproveitamento em séries", "نسبة الفوز بالسلاسل"],
  "Shot accuracy": ["Precisión de tiro", "Précision des tirs", "Precisão dos chutes", "دقة التسديد"],
};

const CODES = ["es", "fr", "pt", "ar"];

const TABLES = {};
for (const [i, code] of CODES.entries()) {
  TABLES[code] = {};
  for (const [en, row] of Object.entries(ROWS)) if (row[i]) TABLES[code][en] = row[i];
}

module.exports = { TABLES, ENGLISH: Object.keys(ROWS) };
