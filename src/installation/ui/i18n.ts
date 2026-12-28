import type { Readout } from '../engine/Scene';

/**
 * The piece speaks French — that is its typographic voice, and the species
 * names are the survey's own French vernaculars. EN and RU are reading
 * languages layered over it: the narration (chapter texts, labels, buttons,
 * chips) translates, the names of species and places do not, and any deep
 * detail sentence without a translation falls back to French rather than to a
 * machine guess.
 *
 * Translation happens here, at the display boundary, keyed on the French
 * strings the scenes emit — the scenes themselves know nothing about language,
 * which keeps eleven chapters out of the refactor.
 */

export type Lang = 'fr' | 'en' | 'ru';

type Pair = { en: string; ru: string };

/** Exact matches: labels, chips, eyebrow segments, short UI strings. */
const EXACT: Record<string, Pair> = {
  // -- chrome ---------------------------------------------------------------
  'Touchez pour explorer': { en: 'Touch to explore', ru: 'Коснитесь, чтобы исследовать' },
  'En savoir plus': { en: 'Learn more', ru: 'Подробнее' },
  Fermer: { en: 'Close', ru: 'Закрыть' },
  'Observatoire de la biodiversité': {
    en: 'Biodiversity observatory',
    ru: 'Обсерватория биоразнообразия',
  },
  // -- stat labels ----------------------------------------------------------
  Détections: { en: 'Detections', ru: 'Детекции' },
  Espèces: { en: 'Species', ru: 'Виды' },
  Stations: { en: 'Stations', ru: 'Станции' },
  Postes: { en: 'Posts', ru: 'Посты' },
  Passages: { en: 'Passings', ru: 'Проходы' },
  Pièges: { en: 'Camera traps', ru: 'Фотоловушки' },
  Confiance: { en: 'Confidence', ru: 'Уверенность' },
  'Confiance médiane': { en: 'Median confidence', ru: 'Медианная уверенность' },
  'La nuit': { en: 'At night', ru: 'Ночью' },
  'Heure moyenne': { en: 'Mean hour', ru: 'Средний час' },
  Nocturnité: { en: 'Nocturnality', ru: 'Ночной образ' },
  Nocturnes: { en: 'Nocturnal', ru: 'Ночных' },
  Ressorts: { en: 'Springs', ru: 'Пружины' },
  Tension: { en: 'Tension', ru: 'Натяжение' },
  Groupes: { en: 'Groups', ru: 'Группы' },
  Partagées: { en: 'Shared', ru: 'Общие' },
  'Une seule fois': { en: 'Heard once', ru: 'Единожды' },
  Catégorie: { en: 'Category', ru: 'Категория' },
  Groupe: { en: 'Group', ru: 'Группа' },
  'À Purcari': { en: 'At Purcari', ru: 'В Пуркарь' },
  'non trouvée': { en: 'not found', ru: 'не найден' },
  Heure: { en: 'Hour', ru: 'Час' },
  'Pic du chœur': { en: 'Chorus peak', ru: 'Пик хора' },
  Domaine: { en: 'Estate', ru: 'Поместье' },
  'Espèces protégées ici': { en: 'Protected species here', ru: 'Охраняемых видов здесь' },
  'Du livre national': { en: 'Of the national book', ru: 'Из национальной книги' },
  'Postes concernés': { en: 'Posts involved', ru: 'Задействовано постов' },
  'Livre transcrit': { en: 'Book transcribed', ru: 'Транскрибировано' },
  'Trouvées ici': { en: 'Found here', ru: 'Найдено здесь' },
  'Distance au château': { en: 'Distance to the château', ru: 'До замка' },
  'Espèces au ciel': { en: 'Species in the sky', ru: 'Видов в небе' },
  Visée: { en: 'Sight', ru: 'Прицел' },
  'espèce en vue': { en: 'species in sight', ru: 'вид в прицеле' },
  'ciel libre': { en: 'open sky', ru: 'чистое небо' },
  Voix: { en: 'Voice', ru: 'Голос' },
  'Seuil BirdNET': { en: 'BirdNET threshold', ru: 'Порог BirdNET' },
  Altitude: { en: 'Altitude', ru: 'Высота' },
  // -- chapters -------------------------------------------------------------
  'Le chœur': { en: 'The chorus', ru: 'Хор' },
  Terroir: { en: 'Terroir', ru: 'Терруар' },
  Circadien: { en: 'Circadian', ru: 'Сутки' },
  Flux: { en: 'Flow', ru: 'Поток' },
  Chevauchement: { en: 'Overlap', ru: 'Пересечения' },
  'La traîne': { en: 'The long tail', ru: 'Шлейф' },
  'Livre rouge': { en: 'Red Book', ru: 'Красная книга' },
  Méthodes: { en: 'Methods', ru: 'Методы' },
  'L’appel': { en: 'The call', ru: 'Зов' },
  // -- the sculpted animals -------------------------------------------------
  'Renard roux': { en: 'Red fox', ru: 'Лисица' },
  'Lièvre d’Europe': { en: 'European hare', ru: 'Заяц-русак' },
  'Faisan de Colchide': { en: 'Common pheasant', ru: 'Фазан' },
  'Chacal doré': { en: 'Golden jackal', ru: 'Шакал' },
  Sanglier: { en: 'Wild boar', ru: 'Кабан' },
  'Blaireau européen': { en: 'European badger', ru: 'Барсук' },
  Chevreuil: { en: 'Roe deer', ru: 'Косуля' },
  Chien: { en: 'Dog', ru: 'Собака' },
  'Mésange charbonnière': { en: 'Great tit', ru: 'Большая синица' },
  'Martre des pins': { en: 'Pine marten', ru: 'Лесная куница' },
  'Pie-grièche écorcheur': { en: 'Red-backed shrike', ru: 'Сорокопут-жулан' },
  Chat: { en: 'Cat', ru: 'Кошка' },
  Cheval: { en: 'Horse', ru: 'Лошадь' },
  'Chat forestier': { en: 'European wildcat', ru: 'Лесной кот' },
  'Rougegorge familier': { en: 'European robin', ru: 'Зарянка' },
  'Cygne chanteur': { en: 'Whooper swan', ru: 'Лебедь-кликун' },
  "Grand-duc d'Europe": { en: 'Eurasian eagle-owl', ru: 'Филин' },
  'Aigle botté': { en: 'Booted eagle', ru: 'Орёл-карлик' },
  'Effraie des clochers': { en: 'Barn owl', ru: 'Сипуха' },
  'Pic noir': { en: 'Black woodpecker', ru: 'Желна' },
  'Pigeon colombin': { en: 'Stock dove', ru: 'Клинтух' },
  'Tourterelle des bois': { en: 'Turtle dove', ru: 'Обыкновенная горлица' },
  'Courlis cendré': { en: 'Eurasian curlew', ru: 'Большой кроншнеп' },
  'Bécasseau variable': { en: 'Dunlin', ru: 'Чернозобик' },
  'Eider à duvet': { en: 'Common eider', ru: 'Обыкновенная гага' },
  // -- the listening posts --------------------------------------------------
  'Station la plus proche': { en: 'Nearest station', ru: 'Ближайшая станция' },
  'Ses détections': { en: 'Its detections', ru: 'Её записей' },
  'Ses espèces': { en: 'Its species', ru: 'Её видов' },
  'Heure de pointe': { en: 'Busiest hour', ru: 'Час пик' },
  'Part du corpus': { en: 'Share of all', ru: 'Доля от всех' },
  'Part du poste': { en: 'Share of the post', ru: 'Доля поста' },
  'Dans le relevé': { en: 'In the survey', ru: 'Во всей записи' },
  Espèce: { en: 'Species', ru: 'Вид' },
  // -- mode chips -----------------------------------------------------------
  Vus: { en: 'Seen', ru: 'Видели' },
  Entendus: { en: 'Heard', ru: 'Слышали' },
  Rythme: { en: 'Rhythm', ru: 'Ритм' },
  Guildes: { en: 'Guilds', ru: 'Гильдии' },
  Abondance: { en: 'Abundance', ru: 'Обилие' },
  Doigt: { en: 'Finger', ru: 'Палец' },
  Capteur: { en: 'Sensor', ru: 'Сенсор' },
  // -- eyebrow segments -----------------------------------------------------
  'Piège photo': { en: 'Camera trap', ru: 'Фотоловушка' },
  Ici: { en: 'Here', ru: 'Здесь' },
  Partout: { en: 'In all', ru: 'Всего' },
  'Livre rouge de Moldavie': { en: 'Red Book of Moldova', ru: 'Красная книга Молдовы' },
  'Liste rouge mondiale': { en: 'Global Red List', ru: 'Мировой красный список' },
  'Sur le domaine': { en: 'On the estate', ru: 'На поместье' },
  'en visée': { en: 'in the sight', ru: 'в прицеле' },
  'Château Purcari · Biodiversité': {
    en: 'Château Purcari · Biodiversity',
    ru: 'Château Purcari · Биоразнообразие',
  },
  // -- guilds & tiers (legend + eyebrows) ----------------------------------
  Passereaux: { en: 'Songbirds', ru: 'Воробьиные' },
  'Rapaces nocturnes': { en: 'Owls', ru: 'Совы' },
  'Rapaces diurnes': { en: 'Raptors', ru: 'Дневные хищники' },
  'Oiseaux d’eau': { en: 'Waterbirds', ru: 'Водные птицы' },
  Mammifères: { en: 'Mammals', ru: 'Млекопитающие' },
  Mammifère: { en: 'Mammal', ru: 'Млекопитающее' },
  Oiseau: { en: 'Bird', ru: 'Птица' },
  'Non identifié': { en: 'Unidentified', ru: 'Не определено' },
  'En danger critique': { en: 'Critically endangered', ru: 'На грани исчезновения' },
  'En danger': { en: 'Endangered', ru: 'Под угрозой' },
  Vulnérable: { en: 'Vulnerable', ru: 'Уязвимый' },
  'Quasi menacée': { en: 'Near threatened', ru: 'Близок к угрозе' },
};

/**
 * Narration: the chapter texts, matched on a distinctive opening and replaced
 * whole. The numbers inside are constants of this dataset, so baking them into
 * the translations is safe — the build that changes the data regenerates the
 * French too, and an unmatched body simply stays French.
 */
const BODIES: { starts: string; en: string; ru: string }[] = [
  {
    starts: '2 665 détections, 121 espèces',
    en: '2,665 detections, 121 species, five listening stations. 31 July to 16 August 2025.',
    ru: '2 665 детекций, 121 вид, пять станций прослушивания. С 31 июля по 16 августа 2025.',
  },
  {
    starts: 'Chaque cercle est un lieu',
    en: 'Every circle is a place: touch it, and those who passed there come back.',
    ru: 'Каждый круг — это место: коснитесь, и те, кто там прошёл, вернутся.',
  },
  {
    starts: 'Touchez un animal.',
    en: 'Touch an animal.',
    ru: 'Коснитесь животного.',
  },
  {
    starts: 'Chaque filament est une voix',
    en: 'Every filament is a voice heard here, standing at the hour it sings.',
    ru: 'Каждая нить — голос, услышанный здесь. Она стоит в тот час, когда поёт.',
  },
  {
    starts: 'L’étalon : chaque nœud',
    en: 'The reference: every node at the mean hour of its song, radius from abundance, and a spring toward the species that share its rhythm. The springs are calibrated on this figure — it is the shape at rest. Sort the same species any other way and they pull.',
    ru: 'Эталон: каждый узел — на среднем часе своего пения, радиус — от обилия, и пружина к видам с общим ритмом. Пружины откалиброваны по этой фигуре — это форма покоя. Разложите те же виды иначе — и они натянутся.',
  },
  {
    starts: 'Les mêmes 121 espèces en 6 îles',
    en: 'The same 121 species in 6 islands, one per group, each island the same clock in miniature. The springs have not moved: the ones that must now cross the void burn gold. That is what this sorting costs the rhythm.',
    ru: 'Те же 121 вид на 6 островах, по одному на группу, и каждый остров — те же часы в миниатюре. Пружины не сдвинулись: те, что теперь тянутся через пустоту, горят золотом. Вот чего эта сортировка стоит ритму.',
  },
  {
    starts: 'Une île par enregistreur',
    en: 'One island per recorder, in the estate’s own north-south order. 47 species were heard at a single post and stay on their island; 74 travel between several and gather in the middle. The gold here is rhythms shared from post to post.',
    ru: 'Остров на каждый рекордер, в порядке север–юг самого поместья. 47 видов слышны лишь на одном посту и остаются на своём острове; 74 кочуют и собираются в центре. Золото здесь — ритмы, общие между постами.',
  },
  {
    starts: 'Le classement pur',
    en: 'The bare ranking: the most heard at the centre, the tail toward the rim. 8 species make half the record, 32 were heard exactly once. Gold is everywhere — rank says nothing about rhythm.',
    ru: 'Чистый ранг: самый слышимый в центре, хвост к краю. 8 видов дают половину записи, 32 слышны ровно один раз. Золото повсюду — ранг ничего не говорит о ритме.',
  },
  {
    starts: 'Dix-huit espèces partagent',
    en: 'Eighteen species share the estate without meeting. The ring is ordered by the dominant axis of their rhythms: the mammals on one side, the birds on the other, and every chord between two species is how much of the day they share.',
    ru: 'Восемнадцать видов делят поместье, не встречаясь. Кольцо упорядочено по главной оси их ритмов: млекопитающие с одной стороны, птицы с другой, и каждая хорда между двумя видами — сколько суток они делят.',
  },
  {
    starts: 'Quatre-vingts nuits',
    en: 'Eighty nights, one per row, midnight at both edges and noon at the centre. Every light is an animal passing a camera trap. The violet field is the real night for this latitude, computed day by day.',
    ru: 'Восемьдесят ночей, по одной на строку, полночь по краям и полдень в центре. Каждый огонёк — животное, прошедшее мимо фотоловушки. Фиолетовое поле — настоящая ночь этой широты, посчитанная по дням.',
  },
  {
    starts: 'Douze animaux protégés',
    en: 'Twelve protected animals, found on this estate. Touch one: it wakes, out of its own traces.',
    ru: 'Двенадцать охраняемых животных, найденных на этой земле. Коснитесь одного — он проснётся из собственных следов.',
  },
  {
    starts: 'Les 2 665 détections vous entourent',
    en: 'All 2,665 detections surround you: every species has its patch of sky, at the hour it sings, the higher the more nocturnal it is. Aim at one and it gathers, then it speaks.',
    ru: 'Все 2 665 детекций вокруг вас: у каждого вида свой участок неба, на часе его пения, тем выше, чем он ночнее. Прицельтесь — вид соберётся и заговорит.',
  },
  {
    starts: 'Voix de synthèse',
    en: 'A synthesised voice: the register follows the species’ nocturnality, the syllable count its number of detections, the phrasing its guild. No recording is played — the survey kept detections, not sound.',
    ru: 'Синтезированный голос: регистр — от ночного образа вида, число слогов — от числа детекций, фразировка — от гильдии. Записи не воспроизводятся — обследование сохранило детекции, а не звук.',
  },
];

/** Sentences with a number or a name in them. `$1` is what the pattern caught. */
const PATTERNS: { match: RegExp; en: string; ru: string }[] = [
  { match: /^Chapitre ([IVX]+)$/, en: 'Chapter $1', ru: 'Глава $1' },
  { match: /^Poste d’écoute (.+)$/, en: 'Listening post $1', ru: 'Пост прослушки $1' },
  { match: /^(.+) détections$/, en: '$1 detections', ru: 'Записей: $1' },
  { match: /^Fondé en (\d+)$/, en: 'Founded in $1', ru: 'Основано в $1' },
  {
    match: /^31 juillet — 16 août 2025$/,
    en: '31 July — 16 August 2025',
    ru: '31 июля — 16 августа 2025',
  },
  {
    match: /^29 mai — 16 août 2025$/,
    en: '29 May — 16 August 2025',
    ru: '29 мая — 16 августа 2025',
  },
  {
    match:
      /^(\d+) détections? à ce poste, sur (\d+) dans tout le relevé\. Ici, son heure moyenne est (.+)\.$/,
    en: '$1 of its $2 recordings were made at this post. Its average hour here is $3.',
    ru: 'Записей на этом посту: $1 из $2. Среднее время голоса здесь — $3.',
  },
  {
    match: /^Le domaine et ses deux étangs\. La station (.+), à (\d+) m d’ici, .+$/,
    en: 'The estate and its two ponds. Station $1, $2 m away, recorded more than any other.',
    ru: 'Поместье и два его пруда. Станция $1 в $2 м отсюда записала больше любой другой.',
  },
  {
    match: /^(.+), dans le Livre rouge de la République de Moldova\. .+$/,
    en: '$1 — in the Red Book of Moldova. Neither the microphones nor the camera traps found it on the estate. The list transcribed here holds 39 birds and 14 mammals of the third edition’s 62 and 30.',
    ru: '$1 — в Красной книге Молдовы. Ни микрофоны, ни фотоловушки не нашли этот вид в поместье. Здесь переписаны 39 птиц и 14 млекопитающих из 62 и 30 в третьем издании.',
  },
];

function exact(value: string, lang: Lang): string {
  const hit = EXACT[value];
  if (hit) return hit[lang as 'en' | 'ru'];
  const rule = PATTERNS.find(p => p.match.test(value));
  return rule ? value.replace(rule.match, rule[lang as 'en' | 'ru']) : value;
}

/** Eyebrows are dot-joined segments; translate each segment that matches. */
function eyebrow(value: string, lang: Lang): string {
  return value
    .split(' · ')
    .map(part => exact(part.trim(), lang))
    .join(' · ');
}

/** A name written outside the readout: a chapter in the list, a label on the map. */
export function word(value: string, lang: Lang): string {
  return lang === 'fr' ? value : eyebrow(value, lang);
}

/** Returns the readout as the visitor's language sees it. French passes through. */
export function translateReadout(readout: Readout, lang: Lang): Readout {
  if (lang === 'fr') return readout;

  const body = readout.body
    ? (BODIES.find(rule => readout.body!.startsWith(rule.starts))?.[lang] ??
      exact(readout.body, lang))
    : readout.body;

  return {
    ...readout,
    eyebrow: readout.eyebrow ? eyebrow(readout.eyebrow, lang) : readout.eyebrow,
    title: readout.title ? exact(readout.title, lang) : readout.title,
    period: readout.period ? exact(readout.period, lang) : readout.period,
    body,
    stats: readout.stats?.map(stat => ({
      label: exact(stat.label, lang),
      value: exact(stat.value, lang),
    })),
    legend: readout.legend?.map(entry => ({ ...entry, label: exact(entry.label, lang) })),
    modes: readout.modes?.map(mode => ({
      ...mode,
      label: exact(mode.label, lang),
    })),
  };
}

/** The few DOM strings that live outside the readout. */
export function ui(key: 'hint' | 'more' | 'close' | 'sub', lang: Lang): string {
  const table: Record<string, Record<Lang, string>> = {
    hint: {
      fr: 'Touchez pour explorer',
      en: 'Touch to explore',
      ru: 'Коснитесь, чтобы исследовать',
    },
    more: { fr: 'En savoir plus', en: 'Learn more', ru: 'Подробнее' },
    close: { fr: 'Fermer', en: 'Close', ru: 'Закрыть' },
    sub: {
      fr: 'Observatoire de la biodiversité',
      en: 'Biodiversity observatory',
      ru: 'Обсерватория биоразнообразия',
    },
  };
  return table[key][lang];
}
