/**
 * Names for everything the two exports contain.
 *
 * The exports disagree with each other: the acoustic file names species in
 * French, the camera file in English, and a fox is "Renard" in one and "Red fox"
 * in the other. Both spellings point at one scientific name here, and the
 * scientific name is what a species *is* for the rest of the pipeline.
 *
 * [export title(s), Russian, scientific, voice]
 * `voice` picks the synthesiser patch the installation sings it with.
 */
const BIRDS = [
  [["Verdier d'Europe"], 'Обыкновенная зеленушка', 'Chloris chloris', 'trill'],
  [['Tourterelle turque'], 'Кольчатая горлица', 'Streptopelia decaocto', 'coo'],
  [['Hirondelle rustique'], 'Деревенская ласточка', 'Hirundo rustica', 'twitter'],
  [['Hirondelle de fenêtre'], 'Воронок', 'Delichon urbicum', 'twitter'],
  [['Chardonneret élégant'], 'Черноголовый щегол', 'Carduelis carduelis', 'twitter'],
  [["Guêpier d'Europe"], 'Золотистая щурка', 'Merops apiaster', 'roll'],
  [["Loriot d'Europe"], 'Обыкновенная иволга', 'Oriolus oriolus', 'flute'],
  [['Gobemouche gris'], 'Серая мухоловка', 'Muscicapa striata', 'chip'],
  [['Pigeon ramier'], 'Вяхирь', 'Columba palumbus', 'coo'],
  [["Engoulevent d'Europe"], 'Обыкновенный козодой', 'Caprimulgus europaeus', 'churr'],
  [['Chouette hulotte'], 'Серая неясыть', 'Strix aluco', 'hoot'],
  [['Petit-duc scops'], 'Сплюшка', 'Otus scops', 'pip'],
  [['Pic syriaque'], 'Сирийский дятел', 'Dendrocopos syriacus', 'drum'],
  [['Tourterelle des bois'], 'Обыкновенная горлица', 'Streptopelia turtur', 'purr'],
  [['Linotte mélodieuse'], 'Коноплянка', 'Linaria cannabina', 'twitter'],
  [['Pic épeiche'], 'Большой пёстрый дятел', 'Dendrocopos major', 'drum'],
  [['Gobemouche noir'], 'Мухоловка-пеструшка', 'Ficedula hypoleuca', 'chip'],
  [['Bihoreau gris'], 'Кваква', 'Nycticorax nycticorax', 'croak'],
  [['Coucou gris'], 'Обыкновенная кукушка', 'Cuculus canorus', 'cuckoo'],
  [['Pouillot véloce'], 'Пеночка-теньковка', 'Phylloscopus collybita', 'chip'],
  [['Faisan de Colchide', 'Common Pheasant'], 'Обыкновенный фазан', 'Phasianus colchicus', 'croak'],
  [['Blongios nain'], 'Волчок', 'Ixobrychus minutus', 'croak'],
  [['Rougequeue à front blanc'], 'Обыкновенная горихвостка', 'Phoenicurus phoenicurus', 'chip'],
  [['Buse variable'], 'Обыкновенный канюк', 'Buteo buteo', 'mew'],
  [['Merle noir'], 'Чёрный дрозд', 'Turdus merula', 'flute'],
  [['Bergeronnette printanière'], 'Жёлтая трясогузка', 'Motacilla flava', 'chip'],
  [['Pinson des arbres'], 'Зяблик', 'Fringilla coelebs', 'trill'],
  [['Rossignol progné'], 'Обыкновенный соловей', 'Luscinia luscinia', 'flute'],
  [['Cygne chanteur'], 'Лебедь-кликун', 'Cygnus cygnus', 'croak'],
  [["Chevêche d'Athéna"], 'Домовый сыч', 'Athene noctua', 'pip'],
  [['Gros-bec casse-noyaux'], 'Обыкновенный дубонос', 'Coccothraustes coccothraustes', 'chip'],
  [['Mésange charbonnière', 'Mesange Charbonniere', 'Great Tit'], 'Большая синица', 'Parus major', 'chip'],
  [['Grand Corbeau'], 'Ворон', 'Corvus corax', 'croak'],
  [['Effraie des clochers'], 'Сипуха', 'Tyto alba', 'churr'],
  [['Sizerin flammé'], 'Обыкновенная чечётка', 'Acanthis flammea', 'twitter'],
  [['Chevalier cul-blanc'], 'Черныш', 'Tringa ochropus', 'pip'],
  [['Pouillot fitis'], 'Пеночка-весничка', 'Phylloscopus trochilus', 'flute'],
  [['Fauvette babillarde'], 'Славка-завирушка', 'Curruca curruca', 'trill'],
  [['Pic mar'], 'Средний пёстрый дятел', 'Dendrocoptes medius', 'drum'],
  [['Grive musicienne'], 'Певчий дрозд', 'Turdus philomelos', 'flute'],
  [['Huppe fasciée'], 'Удод', 'Upupa epops', 'hoot'],
  [['Butor étoilé'], 'Большая выпь', 'Botaurus stellaris', 'boom'],
  [['Caille des blés'], 'Перепел', 'Coturnix coturnix', 'pip'],
  [['Orite à longue queue'], 'Длиннохвостая синица', 'Aegithalos caudatus', 'trill'],
  [['Grue cendrée'], 'Серый журавль', 'Grus grus', 'croak'],
  [['Marouette poussin'], 'Малый погоныш', 'Zapornia parva', 'pip'],
  [['Corbeau freux'], 'Грач', 'Corvus frugilegus', 'croak'],
  [['Marouette ponctuée'], 'Погоныш', 'Porzana porzana', 'pip'],
  [['Rossignol philomèle'], 'Южный соловей', 'Luscinia megarhynchos', 'flute'],
  [['Courlis corlieu'], 'Средний кроншнеп', 'Numenius phaeopus', 'pip'],
  [["Grand-duc d'Europe"], 'Филин', 'Bubo bubo', 'boom'],
  [['Pie-grièche écorcheur', 'Red-backed Shrike'], 'Обыкновенный жулан', 'Lanius collurio', 'chip'],
  [['Héron cendré'], 'Серая цапля', 'Ardea cinerea', 'croak'],
  [['Mésange bleue'], 'Лазоревка', 'Cyanistes caeruleus', 'trill'],
  [['Grive litorne'], 'Рябинник', 'Turdus pilaris', 'chip'],
  [['Moineau friquet'], 'Полевой воробей', 'Passer montanus', 'chip'],
  [['Grive mauvis'], 'Белобровик', 'Turdus iliacus', 'flute'],
  [['Pipit des arbres'], 'Лесной конёк', 'Anthus trivialis', 'trill'],
  [['Choucas des tours'], 'Галка', 'Coloeus monedula', 'chip'],
  [['Pic épeichette'], 'Малый пёстрый дятел', 'Dryobates minor', 'drum'],
  [['Alouette hausse-col'], 'Рогатый жаворонок', 'Eremophila alpestris', 'twitter'],
  [['Locustelle luscinioïde'], 'Соловьиный сверчок', 'Locustella luscinioides', 'churr'],
  [['Gobemouche à collier'], 'Мухоловка-белошейка', 'Ficedula albicollis', 'chip'],
  [['Hirondelle de rivage'], 'Береговушка', 'Riparia riparia', 'twitter'],
  [['Foulque macroule'], 'Лысуха', 'Fulica atra', 'chip'],
  [['Courlis cendré'], 'Большой кроншнеп', 'Numenius arquata', 'flute'],
  [["Chevêchette d'Europe"], 'Воробьиный сыч', 'Glaucidium passerinum', 'pip'],
  [['Roselin cramoisi'], 'Обыкновенная чечевица', 'Carpodacus erythrinus', 'flute'],
  [['Hibou moyen-duc'], 'Ушастая сова', 'Asio otus', 'hoot'],
  [['Jaseur boréal'], 'Свиристель', 'Bombycilla garrulus', 'trill'],
  [['Bergeronnette citrine'], 'Желтоголовая трясогузка', 'Motacilla citreola', 'chip'],
  [['Moineau domestique'], 'Домовый воробей', 'Passer domesticus', 'chip'],
  [['Rougegorge familier', 'European Robin'], 'Зарянка', 'Erithacus rubecula', 'twitter'],
  [['Nyctale de Tengmalm'], 'Мохноногий сыч', 'Aegolius funereus', 'hoot'],
  [['Fauvette à tête noire'], 'Черноголовая славка', 'Sylvia atricapilla', 'flute'],
  [['Bécasseau variable'], 'Чернозобик', 'Calidris alpina', 'churr'],
  [['Geai des chênes'], 'Сойка', 'Garrulus glandarius', 'croak'],
  [['Bergeronnette grise'], 'Белая трясогузка', 'Motacilla alba', 'chip'],
  [['Oie cendrée'], 'Серый гусь', 'Anser anser', 'croak'],
  [['Avocette élégante'], 'Шилоклювка', 'Recurvirostra avosetta', 'pip'],
  [['Laughing Dove'], 'Малая горлица', 'Spilopelia senegalensis', 'coo'],
  [['Pie bavarde'], 'Сорока', 'Pica pica', 'croak'],
  [['Rémiz penduline'], 'Обыкновенный ремез', 'Remiz pendulinus', 'mew'],
  [['Cigogne blanche'], 'Белый аист', 'Ciconia ciconia', 'drum'],
  [['Pouillot siffleur'], 'Пеночка-трещотка', 'Phylloscopus sibilatrix', 'trill'],
  [['Bruant zizi'], 'Огородная овсянка', 'Emberiza cirlus', 'trill'],
  [['Bec-croisé des sapins'], 'Клёст-еловик', 'Loxia curvirostra', 'chip'],
  [["Râle d'eau"], 'Водяной пастушок', 'Rallus aquaticus', 'croak'],
  [['Aigle botté'], 'Орёл-карлик', 'Hieraaetus pennatus', 'mew'],
  [['Locustelle tachetée'], 'Обыкновенный сверчок', 'Locustella naevia', 'churr'],
  [['Grèbe castagneux'], 'Малая поганка', 'Tachybaptus ruficollis', 'trill'],
  [['Bécasse des bois'], 'Вальдшнеп', 'Scolopax rusticola', 'croak'],
  [['Pluvier doré'], 'Золотистая ржанка', 'Pluvialis apricaria', 'flute'],
  [['Accenteur mouchet'], 'Лесная завирушка', 'Prunella modularis', 'twitter'],
  [['Bouvreuil pivoine'], 'Снегирь', 'Pyrrhula pyrrhula', 'flute'],
  [["Sarcelle d'hiver"], 'Чирок-свистунок', 'Anas crecca', 'pip'],
  [['Tarier pâtre'], 'Черноголовый чекан', 'Saxicola rubicola', 'chip'],
  [['Bruant ortolan'], 'Садовая овсянка', 'Emberiza hortulana', 'trill'],
  [["Gallinule poule-d'eau"], 'Камышница', 'Gallinula chloropus', 'croak'],
  [['Héron pourpré'], 'Рыжая цапля', 'Ardea purpurea', 'croak'],
  [['Sterne naine'], 'Малая крачка', 'Sternula albifrons', 'chip'],
  [['Pinson du Nord'], 'Вьюрок', 'Fringilla montifringilla', 'mew'],
  [['Eider à duvet'], 'Обыкновенная гага', 'Somateria mollissima', 'coo'],
  [['Macreuse noire'], 'Синьга', 'Melanitta nigra', 'pip'],
  [['Pigeon colombin'], 'Клинтух', 'Columba oenas', 'coo'],
  [['Alouette lulu'], 'Лесной жаворонок', 'Lullula arborea', 'flute'],
  [["Garrot à oeil d'or"], 'Гоголь', 'Bucephala clangula', 'churr'],
  [['Linotte à bec jaune'], 'Горная чечётка', 'Linaria flavirostris', 'twitter'],
  [['Fauvette épervière'], 'Ястребиная славка', 'Curruca nisoria', 'twitter'],
  [['Pipit farlouse'], 'Луговой конёк', 'Anthus pratensis', 'trill'],
  [['Fauvette grisette'], 'Серая славка', 'Curruca communis', 'twitter'],
  [['Tadorne casarca'], 'Огарь', 'Tadorna ferruginea', 'croak'],
  [['Pic noir'], 'Желна', 'Dryocopus martius', 'drum'],
  [['Perdrix grise'], 'Серая куропатка', 'Perdix perdix', 'croak'],
  [['Hirondelle de rochers'], 'Скалистая ласточка', 'Ptyonoprogne rupestris', 'twitter'],
];

const MAMMALS = [
  [['Renard', 'Red fox'], 'Обыкновенная лисица', 'Vulpes vulpes', 'mammal'],
  [['Lievre', 'Brown Hare'], 'Заяц-русак', 'Lepus europaeus', 'mammal'],
  [['Golden jackal'], 'Обыкновенный шакал', 'Canis aureus', 'mammal'],
  [['Eurasian Wild Pig'], 'Кабан', 'Sus scrofa', 'mammal'],
  [['Badger'], 'Барсук', 'Meles meles', 'mammal'],
  [['European Roe'], 'Европейская косуля', 'Capreolus capreolus', 'mammal'],
  [['European Pine Marten'], 'Лесная куница', 'Martes martes', 'mammal'],
  [['Stone Marten'], 'Каменная куница', 'Martes foina', 'mammal'],
  [['Wildcat'], 'Лесной кот', 'Felis silvestris', 'mammal'],
  [['Dog', '2 Chiens', '3 Chiens'], 'Собака', 'Canis familiaris', 'domestic'],
  [['Cat'], 'Домашняя кошка', 'Felis catus', 'domestic'],
  [['Horse'], 'Лошадь', 'Equus caballus', 'domestic'],
];

/** Export title → { ru, sci, kind, voice }. */
export const BOOK = new Map();
for (const [titles, ru, sci, voice] of BIRDS) {
  for (const t of titles) BOOK.set(t, { ru, sci, kind: 'bird', voice });
}
for (const [titles, ru, sci, kind] of MAMMALS) {
  for (const t of titles) BOOK.set(t, { ru, sci, kind, voice: 'none' });
}

/**
 * Records the specialists have renamed since these files were exported, by record id.
 * The five martens of CT49 left the platform as pine martens. The expert review of
 * 30 September 2026 has five stone martens at that camera and no pine marten. Its
 * figures carry no record ids: the match is by camera, number and hour, and its clock
 * runs an hour ahead of this archive for every species. The export is left as it came.
 */
export const REVIEWED = new Map(
  [
    '49f47649-5225-4e53-bc52-bc023e3e5665',
    'd20c2418-1eb2-425e-8b31-8715ee656c9a',
    'baf0b612-1894-4b5a-b3fc-66032c0fe919',
    '12813765-bd50-4284-a811-4dfcd3c6fed1',
    'ac7daf90-d17f-44b4-8f9b-c495c953db30',
  ].map((id) => [id, { was: 'European Pine Marten', is: 'Stone Marten' }])
);

/**
 * Species that have no business in a steppe vineyard in early August: arctic sea
 * ducks, taiga owls, winter visitors, mountain and Mediterranean birds. Every one
 * comes from BirdNET alone, unreviewed. They stay in the archive — deleting
 * inconvenient rows is not this script's call — but the piece marks them.
 */
export const DOUBTFUL = new Set([
  'Somateria mollissima', 'Melanitta nigra', 'Bucephala clangula', 'Cygnus cygnus',
  'Acanthis flammea', 'Linaria flavirostris', 'Bombycilla garrulus', 'Aegolius funereus',
  'Glaucidium passerinum', 'Fringilla montifringilla', 'Turdus iliacus', 'Turdus pilaris',
  'Eremophila alpestris', 'Pyrrhula pyrrhula', 'Spilopelia senegalensis',
  'Ptyonoprogne rupestris', 'Emberiza cirlus',
]);

/**
 * Global IUCN categories worth surfacing; everything else here is Least Concern. The dunlin
 * went up in October 2024; the redwing came back down in October 2025.
 */
export const IUCN = {
  'Streptopelia turtur': 'VU', 'Numenius arquata': 'NT',
  'Calidris alpina': 'NT', 'Somateria mollissima': 'NT',
};
