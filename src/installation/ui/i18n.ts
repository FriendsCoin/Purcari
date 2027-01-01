import type { Readout } from '../engine/Scene';
import { NAMES } from './names';

/**
 * The scenes write French — the survey's own language — and everything a visitor
 * reads is turned into theirs here, at the display boundary, keyed on that
 * French. The scenes know nothing about language, which keeps eleven chapters
 * out of the business of it.
 *
 * What has no translation shows in French rather than as a machine's guess, so
 * a missing one is easy to see: `untranslated` below collects them.
 */

export type Lang = 'fr' | 'en' | 'ru';

type Pair = { en: string; ru: string };

/** Exact matches: labels, chips, eyebrow segments, short UI strings. */
const EXACT: Record<string, Pair> = {
  ...NAMES,
  // -- the red book ------------------------------------------------------------
  'Le livre l’attend sur le bas Dniestr, au passage. Nos micros l’ont entendu ici, 21 fois.': {
    en: 'The book expects it on the lower Dniester, on passage. Our microphones heard it here 21 times.',
    ru: 'Книга ждёт его на нижнем Днестре, на пролёте. Наши микрофоны услышали его здесь 21 раз.',
  },
  'Le plus grand hibou d’Europe. Il dîne de rats et de campagnols.': {
    en: 'The largest owl in Europe. It dines on rats and voles.',
    ru: 'Самая большая сова Европы. На ужин у неё крысы и полёвки.',
  },
  'Le plus petit aigle d’Europe. Un seul cri, à dix heures du matin, sûr à 97 %.': {
    en: 'The smallest eagle in Europe. A single cry, at ten in the morning, 97% certain.',
    ru: 'Самый маленький орёл Европы. Один крик в десять утра, уверенность 97 %.',
  },
  'Une famille avale des milliers de campagnols par an : la meilleure gardienne d’une vigne.': {
    en: 'One family eats thousands of voles a year: a vineyard has no better guard.',
    ru: 'Одна семья съедает за год тысячи полёвок. Лучшего сторожа винограднику не найти.',
  },
  'Ce n’est pas un chat perdu : c’est le vrai chat sauvage. Photographié deux nuits de juin.': {
    en: 'Not a lost pet but the true wildcat. Photographed on two nights in June.',
    ru: 'Это не заблудившийся домашний кот, а настоящий дикий. Попал в кадр две июньские ночи.',
  },
  'Il creuse les trous où dormiront, après lui, des pigeons, des chouettes et des martres.': {
    en: 'It carves the holes where doves, owls and martens will sleep after it.',
    ru: 'Он долбит дупла, в которых после него спят голуби, совы и куницы.',
  },
  'Le seul pigeon d’Europe qui niche dans les arbres creux. Souvent, c’est le pic noir qui a creusé.':
    {
      en: 'The one pigeon in Europe that nests in hollow trees. Often it was the black woodpecker that made the hollow.',
      ru: 'Единственный голубь Европы, который гнездится в дуплах. Часто дупло ему выдолбил желна.',
    },
  'En quarante ans, l’Europe en a perdu près de huit sur dix. Ici, elle chante encore.': {
    en: 'In forty years Europe has lost nearly eight in ten. Here it still sings.',
    ru: 'За сорок лет Европа потеряла почти восемь горлиц из десяти. Здесь они ещё поют.',
  },
  'Elle court au sommet des arbres et sème les graines des fruits qu’elle mange.': {
    en: 'It runs through the treetops and sows the seeds of the fruit it eats.',
    ru: 'Бегает по верхушкам деревьев и сеет семена плодов, которые ест.',
  },
  'Son bec courbe va chercher les vers à 15 centimètres sous la vase.': {
    en: 'Its curved bill reaches worms 15 centimetres down in the mud.',
    ru: 'Изогнутый клюв достаёт червей из ила с глубины 15 сантиметров.',
  },
  'Pas plus lourd qu’un œuf de poule, il vole de l’Arctique jusqu’à l’Afrique.': {
    en: 'No heavier than a hen’s egg, it flies from the Arctic to Africa.',
    ru: 'Весит не больше куриного яйца, а летает из Арктики в Африку.',
  },
  'Son duvet est l’un des plus chauds du monde. Un canard de mer, entendu ici une seule fois.': {
    en: 'Its down is among the warmest in the world. A sea duck, heard here just once.',
    ru: 'Её пух — один из самых тёплых в мире. Морская утка, которую здесь слышали всего один раз.',
  },
  'Dans les forêts du centre du pays.': {
    en: 'In the forests in the middle of the country.',
    ru: 'В лесах центра страны.',
  },
  'Dans les forêts d’Orhei et de Cornești.': {
    en: 'In the forests of Orhei and Cornești.',
    ru: 'В лесах Оргеева и Корнешт.',
  },
  'Signalé pour la dernière fois en 1963.': {
    en: 'Last reported in 1963.',
    ru: 'Последний раз замечен в 1963 году.',
  },
  'Signalé pour la dernière fois en 1965.': {
    en: 'Last reported in 1965.',
    ru: 'Последний раз замечен в 1965 году.',
  },
  'Dans les Codri, le long du Prut et du Dniestr.': {
    en: 'In the Codri, along the Prut and the Dniester.',
    ru: 'В Кодрах, вдоль Прута и Днестра.',
  },
  'Sur le bas Dniestr et dans la forêt de Cuhnești.': {
    en: 'On the lower Dniester and in Cuhnești forest.',
    ru: 'На нижнем Днестре и в лесу Кухнешты.',
  },
  'Dans les rochers du Dniestr, vers Orhei.': {
    en: 'In the rocks of the Dniester, near Orhei.',
    ru: 'В скалах Днестра, у Оргеева.',
  },
  'Au centre du pays.': { en: 'In the middle of the country.', ru: 'В центре страны.' },
  'Au centre et au sud du pays.': {
    en: 'In the middle and the south of the country.',
    ru: 'В центре и на юге страны.',
  },
  'Sur le bas Prut et le bas Dniestr.': {
    en: 'On the lower Prut and the lower Dniester.',
    ru: 'На нижнем Пруте и нижнем Днестре.',
  },
  'Partout dans le pays, mais rarement.': {
    en: 'All over the country, but rarely.',
    ru: 'По всей стране, но редко.',
  },
  'Sur le bas Prut.': { en: 'On the lower Prut.', ru: 'На нижнем Пруте.' },
  'Dans les steppes de Bălți et du Boudjak, en 1962.': {
    en: 'On the steppes of Bălți and the Budjak, in 1962.',
    ru: 'В Бельцкой и Буджакской степях, в 1962 году.',
  },
  'Dans les vallées du Prut et du Dniestr.': {
    en: 'In the valleys of the Prut and the Dniester.',
    ru: 'В долинах Прута и Днестра.',
  },
  'Vers Orhei et Strășeni.': { en: 'Near Orhei and Strășeni.', ru: 'У Оргеева и Страшен.' },
  'Dans quelques grottes vers Orhei.': {
    en: 'In a few caves near Orhei.',
    ru: 'В нескольких пещерах у Оргеева.',
  },
  'Dans les Codri, au centre du pays.': {
    en: 'In the Codri, in the middle of the country.',
    ru: 'В Кодрах, в центре страны.',
  },
  'Signalée dans le sud en 1982.': {
    en: 'Reported in the south in 1982.',
    ru: 'Замечен на юге в 1982 году.',
  },
  'Au nord et au centre du pays.': {
    en: 'In the north and the middle of the country.',
    ru: 'На севере и в центре страны.',
  },
  'Près du Dniestr, vers Soroca.': {
    en: 'By the Dniester, near Soroca.',
    ru: 'У Днестра, близ Сорок.',
  },
  'Dans les steppes de Bălți et du Boudjak.': {
    en: 'On the steppes of Bălți and the Budjak.',
    ru: 'В Бельцкой и Буджакской степях.',
  },
  'Sur le haut et le moyen Dniestr.': {
    en: 'On the upper and the middle Dniester.',
    ru: 'На верхнем и среднем Днестре.',
  },
  'Dans tout le pays.': { en: 'All over the country.', ru: 'По всей стране.' },
  'Dans les Codri et les plaines inondables.': {
    en: 'In the Codri and the flood plains.',
    ru: 'В Кодрах и в поймах рек.',
  },
  'Sur les pentes du Dniestr et du Răut.': {
    en: 'On the slopes of the Dniester and the Răut.',
    ru: 'На склонах Днестра и Реута.',
  },
  'Rencontrés ici': { en: 'Met here', ru: 'Встречены здесь' },
  'Pas encore vus': { en: 'Not met yet', ru: 'Ещё не встречены' },
  'pas encore vu': { en: 'not met yet', ru: 'ещё не встречен' },
  'Les absents': { en: 'The absent', ru: 'Кого не встретили' },
  'Dans le livre': { en: 'In the book', ru: 'В книге' },
  'Vus ici': { en: 'Met here', ru: 'Встречены здесь' },
  'Tournez la page': { en: 'Turn the page', ru: 'Переверните страницу' },
  'Touchez l’animal': { en: 'Touch the animal', ru: 'Коснитесь животного' },
  'Touchez une silhouette': { en: 'Touch a silhouette', ru: 'Коснитесь силуэта' },
  // -- the vine of the species ----------------------------------------------
  Ensemble: { en: 'Whole', ru: 'Вместе' },
  'Jour et nuit': { en: 'Day and night', ru: 'День и ночь' },
  Lieux: { en: 'Places', ru: 'Места' },
  'À plusieurs endroits': { en: 'In several places', ru: 'В нескольких местах' },
  'De jour': { en: 'By day', ru: 'Днём' },
  'De nuit': { en: 'By night', ru: 'Ночью' },
  'Un seul pied de vigne, un sarment par espèce. Chaque grain est une voix ou un passage.': {
    en: 'One vine, one shoot for every species. Each grape is a voice heard or an animal seen.',
    ru: 'Одна лоза, у каждого вида свой побег. Каждая ягода — чей-то голос или проход.',
  },
  'La même vigne, un pied par groupe.': {
    en: 'The same vine, a stock for every group.',
    ru: 'Та же лоза, для каждой группы свой куст.',
  },
  'Un pied par lieu : chaque espèce pousse là où on l’a le plus rencontrée.': {
    en: 'A stock for every place: each species grows where it was met most.',
    ru: 'У каждого места свой куст: вид растёт там, где его встречали чаще всего.',
  },
  'Un pied pour les espèces du jour, un pied pour celles de la nuit.': {
    en: 'One stock for the species of the day, one for those of the night.',
    ru: 'Один куст для дневных видов, другой для ночных.',
  },
  // -- the seventeen boats ---------------------------------------------------
  Micros: { en: 'Microphones', ru: 'Микрофоны' },
  Jours: { en: 'Days', ru: 'Дни' },
  'Voix ce jour': { en: 'Voices that day', ru: 'Голосов в этот день' },
  'Voix en tout': { en: 'Voices in all', ru: 'Голосов всего' },
  'Photos ce jour': { en: 'Pictures that day', ru: 'Снимков в этот день' },
  'Photos en tout': { en: 'Pictures in all', ru: 'Снимков всего' },
  'Sans ces postes, nous ne saurions rien de ce jour.': {
    en: 'Without these posts we would know nothing of this day.',
    ru: 'Без этих постов мы ничего не знали бы об этом дне.',
  },
  'La première voix, à 23 h 04 : un petit-duc.': {
    en: 'The first voice, at 23:04: a scops owl.',
    ru: 'Первый голос, в 23:04: сплюшка.',
  },
  'Le premier jour entier.': { en: 'The first whole day.', ru: 'Первый полный день.' },
  'Le jour le plus sonore : 347 voix.': {
    en: 'The loudest day: 347 voices.',
    ru: 'Самый громкий день: 347 голосов.',
  },
  'La barque la plus pleine : 63 espèces.': {
    en: 'The fullest boat: 63 species.',
    ru: 'Самая полная лодка: 63 вида.',
  },
  'Vingt espèces de ce jour n’ont été entendues que par AU-05.': {
    en: 'Twenty species of this day were heard by AU-05 alone.',
    ru: 'Двадцать видов этого дня слышал только AU-05.',
  },
  'Neuf minutes après minuit, AU-05 entend sa dernière voix.': {
    en: 'At nine minutes past midnight AU-05 hears its last voice.',
    ru: 'В девять минут первого AU-05 слышит свой последний голос.',
  },
  'Une lanterne de moins. À 11 h 08, CT47 se tait à son tour.': {
    en: 'One lantern fewer. At 11:08 CT47 goes silent in its turn.',
    ru: 'Одним фонарём меньше. В 11:08 замолкает и CT47.',
  },
  'Deux lanternes de moins, et pourtant AU-03 entend 29 espèces : dix de plus que le premier jour entier.':
    {
      en: 'Two lanterns fewer, and yet AU-03 hears 29 species: ten more than on the first whole day.',
      ru: 'Двух фонарей уже нет, а AU-03 слышит 29 видов — на десять больше, чем в первый полный день.',
    },
  'À 9 h 07, AU-03 se tait.': { en: 'At 9:07 AU-03 goes silent.', ru: 'В 9:07 замолкает AU-03.' },
  'Un seul micro écoute encore. Huit voix, toutes avant le lever du soleil.': {
    en: 'One microphone is still listening. Eight voices, all of them before sunrise.',
    ru: 'Слушает всего один микрофон. Восемь голосов, и все до восхода.',
  },
  'Plus de voix : un lièvre, pris en photo à 5 h 04.': {
    en: 'No more voices: one hare, photographed at 5:04.',
    ru: 'Голосов больше нет. Один заяц, снят в 5:04.',
  },
  'Plus de voix : un renard, pris en photo à 20 h 10.': {
    en: 'No more voices: one fox, photographed at 20:10.',
    ru: 'Голосов больше нет. Одна лиса, снята в 20:10.',
  },
  'Un dernier lièvre, pris en photo à 5 h 32. Puis les cinq lanternes sont éteintes.': {
    en: 'One last hare, photographed at 5:32. Then all five lanterns are out.',
    ru: 'Последний заяц, снят в 5:32. Дальше все пять фонарей погашены.',
  },
  // -- the two horas, of Chapter V ------------------------------------------
  'Le renard': { en: 'The fox', ru: 'Лисица' },
  'Le plus proche': { en: 'The closest', ru: 'Ближе всех' },
  'Le plus loin': { en: 'The furthest', ru: 'Дальше всех' },
  'Le plus fort': { en: 'The strongest', ru: 'Самая крепкая' },
  Lien: { en: 'Bond', ru: 'Связь' },
  Liens: { en: 'Bonds', ru: 'Связи' },
  Rang: { en: 'Rank', ru: 'Место' },
  'De la nuit au jour': { en: 'Night to day', ru: 'Ночь с днём' },
  'Ronde de nuit': { en: 'The night hora', ru: 'Ночная хора' },
  'Ronde de jour': { en: 'The day hora', ru: 'Дневная хора' },
  'Entre la nuit et le jour': { en: 'Between night and day', ru: 'Между ночью и днём' },
  'un lien dès +0,3': { en: 'a bond from +0.3 up', ru: 'связь\u00a0— от\u00a0+0,3' },
  'Sept mammifères. Les plus inséparables : le blaireau et le sanglier.': {
    en: 'Seven mammals. The most inseparable: the badger and the boar.',
    ru: 'Семь зверей. Неразлучнее всех\u00a0— барсук и кабан.',
  },
  'Neuf oiseaux et un chien. Les plus inséparables : le merle et le faisan.': {
    en: 'Nine birds and a dog. The most inseparable: the blackbird and the pheasant.',
    ru: 'Девять птиц и собака. Неразлучнее всех\u00a0— чёрный дрозд и фазан.',
  },
  'Pas tout à fait de la nuit, pas tout à fait du jour. Des dix-sept autres, aucun ne tient ses heures.':
    {
      en: 'Not quite of the night, not quite of the day. Of the other seventeen, none keeps its hours.',
      ru: 'Не совсем ночная и не совсем дневная. Из семнадцати соседей никто не живёт по её часам.',
    },
  Inséparables: { en: 'Inseparable', ru: 'Неразлучны' },
  'Quand l’un est dehors, l’autre l’est aussi.': {
    en: 'When one is out, so is the other.',
    ru: 'Вышел один — значит, вышел и другой.',
  },
  'Main dans la main': { en: 'Hand in hand', ru: 'Рука об руку' },
  'Souvent dehors aux mêmes heures.': {
    en: 'Often out at the same hours.',
    ru: 'Часто выходят в одни и те же часы.',
  },
  'Au hasard': { en: 'By chance', ru: 'Как придётся' },
  'Leurs heures ne se cherchent pas, et ne se fuient pas non plus.': {
    en: 'Their hours do not seek each other out, nor do they avoid each other.',
    ru: 'Их часы не тянутся друг к другу, но и не избегают.',
  },
  'À chacun son heure': { en: 'Each its own hour', ru: 'Каждому своё время' },
  'Quand l’un sort, l’autre est le plus souvent rentré.': {
    en: 'When one goes out, the other has usually gone home.',
    ru: 'Когда выходит один, другой чаще всего уже дома.',
  },
  'Le jour et la nuit': { en: 'Night and day', ru: 'Как день и ночь' },
  'Quand l’un entre en scène, l’autre la quitte.': {
    en: 'As one comes on, the other leaves.',
    ru: 'Один выходит на сцену — другой уходит.',
  },
  // -- stat labels ----------------------------------------------------------
  Détections: { en: 'Detections', ru: 'Записи' },
  Voix: { en: 'Voices', ru: 'Голоса' },
  Photos: { en: 'Pictures', ru: 'Снимки' },
  'Part du total': { en: 'Share of all', ru: 'Доля от всех' },
  'Avant le lever': { en: 'Before sunrise', ru: 'До восхода' },
  'Lever · coucher': { en: 'Sunrise · sunset', ru: 'Восход · закат' },
  Nuit: { en: 'Night', ru: 'Ночь' },
  Jour: { en: 'Day', ru: 'День' },
  'Nuits sans rien': { en: 'Empty nights', ru: 'Пустых ночей' },
  'Après le coucher': { en: 'After sunset', ru: 'После заката' },
  'Deux fois ou moins': { en: 'Twice or less', ru: 'Дважды и реже' },
  'Jours de relevé': { en: 'Days of survey', ru: 'Дней наблюдений' },
  Entendue: { en: 'Heard', ru: 'Слышали' },
  Vue: { en: 'Seen', ru: 'Видели' },
  Espèces: { en: 'Species', ru: 'Виды' },
  Stations: { en: 'Stations', ru: 'Станции' },
  Postes: { en: 'Posts', ru: 'Посты' },
  Passages: { en: 'Passings', ru: 'Проходы' },
  Pièges: { en: 'Camera traps', ru: 'Фотоловушки' },
  Confiance: { en: 'Confidence', ru: 'Уверенность' },
  'Confiance médiane': { en: 'Median confidence', ru: 'Медианная уверенность' },
  'La nuit': { en: 'At night', ru: 'Ночью' },
  'Le jour': { en: 'By day', ru: 'Днём' },
  Tous: { en: 'All', ru: 'Все' },
  'Heure moyenne': { en: 'Mean hour', ru: 'Средний час' },
  Nocturnes: { en: 'Nocturnal', ru: 'Ночных' },
  Groupes: { en: 'Groups', ru: 'Группы' },
  Partagées: { en: 'Shared', ru: 'Общие' },
  'Une seule fois': { en: 'Heard once', ru: 'Единожды' },
  'À Purcari': { en: 'At Purcari', ru: 'В Пуркарь' },
  Heure: { en: 'Hour', ru: 'Час' },
  'Pic du chœur': { en: 'Chorus peak', ru: 'Пик хора' },
  Domaine: { en: 'Estate', ru: 'Поместье' },
  'Esp. sauvages': { en: 'Wild species', ru: 'Диких видов' },
  'Protégés ici': { en: 'Protected here', ru: 'Под охраной' },
  'Du livre national': { en: 'Of the national book', ru: 'Из книги страны' },
  'Postes concernés': { en: 'Posts involved', ru: 'Задействовано постов' },
  'Trouvées ici': { en: 'Found here', ru: 'Найдено здесь' },
  'Distance au château': { en: 'Distance to the château', ru: 'До замка' },
  'Seuil BirdNET': { en: 'BirdNET threshold', ru: 'Порог BirdNET' },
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
  // -- the call
  'Oiseaux appelés': { en: 'Birds called', ru: 'Позвано птиц' },
  Doigt: { en: 'Finger', ru: 'Палец' },
  'Capteur refusé': { en: 'Sensor refused', ru: 'Доступ закрыт' },
  Capteur: { en: 'Sensor', ru: 'Сенсор' },
  // -- what a hand can do ---------------------------------------------------
  'Touchez : la nuée se pose sur la carte': {
    en: 'Touch to bring the flock down',
    ru: 'Коснитесь: стая опустится на карту',
  },
  'Touchez un cercle': { en: 'Touch a circle', ru: 'Коснитесь круга' },
  'Touchez un animal': { en: 'Touch an animal', ru: 'Коснитесь животного' },
  'Touchez un filament': { en: 'Touch a filament', ru: 'Коснитесь нити' },
  'Faites tourner les heures': { en: 'Turn the hours', ru: 'Поверните часы' },
  'Faites passer le jour': { en: 'Draw the day across', ru: 'Проведите день по небу' },
  'Touchez l’oiseau : une autre voix vient': {
    en: 'Touch the bird: another voice comes',
    ru: 'Коснитесь птицы: появится другая',
  },
  'Touchez un oiseau de la vigne': {
    en: 'Touch a bird on the vine',
    ru: 'Коснитесь птицы на лозе',
  },
  'Tirez le fleuve : les jours défilent': {
    en: 'Pull the river: the days go by',
    ru: 'Потяните реку — поплывут дни',
  },
  'Touchez un passager : il chante': {
    en: 'Touch a passenger: it sings',
    ru: 'Коснитесь пассажира — он запоёт',
  },
  'Éteignez une lanterne : qui part ?': {
    en: 'Put out a lantern: who goes?',
    ru: 'Погасите фонарь: кто исчезнет?',
  },
  'Touchez un danseur': { en: 'Touch a dancer', ru: 'Коснитесь любого в круге' },
  'Touchez-en un second': { en: 'Now touch another', ru: 'Теперь коснитесь второго' },
  'Tirez la file : l’été défile': {
    en: 'Pull the line: the summer runs by',
    ru: 'Потяните вереницу — лето побежит',
  },
  'Touchez un animal : il vient à vous': {
    en: 'Touch an animal: it comes to you',
    ru: 'Коснитесь зверя — он выйдет к вам',
  },
  'Touchez un tonneau': { en: 'Touch a cask', ru: 'Коснитесь бочки' },
  'Touchez le fond de la cave': {
    en: 'Touch the far end to walk on',
    ru: 'Коснитесь глубины погреба, чтобы идти дальше',
  },
  'Touchez un oiseau': { en: 'Touch a bird', ru: 'Коснитесь птицы' },
  'Faites tourner la salle': { en: 'Turn the hall', ru: 'Поверните зал' },
  'Touchez une nuée': { en: 'Touch a flock', ru: 'Коснитесь стаи' },
  'Glissez sur les tuyaux du nai': {
    en: 'Slide along the pipes',
    ru: 'Проведите по трубкам ная',
  },
  'Tournez sur vous-même': { en: 'Turn on the spot', ru: 'Поворачивайтесь вокруг себя' },
  // -- eyebrow segments -----------------------------------------------------
  'Piège photo': { en: 'Camera trap', ru: 'Фотоловушка' },
  Ici: { en: 'Here', ru: 'Здесь' },
  Partout: { en: 'In all', ru: 'Всего' },
  'Livre rouge de Moldavie': { en: 'Red Book of Moldova', ru: 'Красная книга Молдовы' },
  'Liste rouge mondiale': { en: 'Global Red List', ru: 'Мировой красный список' },
  'Sur le domaine': { en: 'On the estate', ru: 'На поместье' },
  Biodiversité: { en: 'Biodiversity', ru: 'Живая природа' },
  Voir: { en: 'Seeing', ru: 'Смотреть' },
  'Vue et entendue': { en: 'Seen and heard', ru: 'И видели, и слышали' },
  // -- the clock of birds ---------------------------------------------------
  'Avant le lever du soleil': { en: 'Before sunrise', ru: 'До восхода солнца' },
  'Après le coucher du soleil': { en: 'After sunset', ru: 'После заката солнца' },
  'En plein jour': { en: 'In daylight', ru: 'При свете дня' },
  'Plus le poteau est haut, plus il y a de voix': {
    en: 'The taller the post, the more voices',
    ru: 'Чем выше столб, тем больше голосов',
  },
  'C’est l’heure la plus sonore': {
    en: 'It is the loudest hour of the day',
    ru: 'Это самый громкий час суток',
  },
  'C’est l’heure la plus calme': {
    en: 'It is the quietest hour of the day',
    ru: 'Это самый тихий час суток',
  },
  'C’est le creux de la journée': {
    en: 'It is the quiet of the day',
    ru: 'Это дневное затишье',
  },
  'En une heure, les voix ont plus que doublé': {
    en: 'More than twice as many voices as an hour ago',
    ru: 'За час голосов прибавилось больше чем вдвое',
  },
  'En une heure, presque trois fois moins de voix': {
    en: 'Nearly three times fewer voices than an hour ago',
    ru: 'За час голосов стало почти втрое меньше',
  },
  'Les autres voix': { en: 'The other voices', ru: 'Остальные голоса' },
  'cris imités au synthétiseur': {
    en: 'calls imitated on a synthesiser',
    ru: 'голоса сыграны на синтезаторе',
  },
  // What is true of each animal the camera traps saw.
  'Personne ne passe plus souvent.': {
    en: 'Nobody comes by more often.',
    ru: 'Никто не проходит чаще.',
  },
  'Surtout à l’aube et le soir.': {
    en: 'Mostly at dawn and in the evening.',
    ru: 'Чаще всего на рассвете и вечером.',
  },
  'Un animal du plein jour.': { en: 'An animal of broad daylight.', ru: 'Ходит средь бела дня.' },
  'Parfois à deux.': { en: 'Sometimes two together.', ru: 'Иногда идут вдвоём.' },
  'Une nuit de juin, ils étaient quatre.': {
    en: 'One night in June there were four of them.',
    ru: 'Однажды июньской ночью их было четверо.',
  },
  'Jamais avant le coucher du soleil.': {
    en: 'Never before sunset.',
    ru: 'До заката не выходит никогда.',
  },
  'Surtout entre minuit et l’aube.': {
    en: 'Mostly between midnight and dawn.',
    ru: 'Чаще всего между полуночью и рассветом.',
  },
  'Un matin d’août, ils étaient trois.': {
    en: 'One morning in August there were three of them.',
    ru: 'Однажды августовским утром их было трое.',
  },
  'Toujours devant le même piège.': {
    en: 'Always at the same trap.',
    ru: 'Всегда у одной и той же ловушки.',
  },
  'Une semaine de juin, puis plus rien.': {
    en: 'One week in June, and never again.',
    ru: 'Одна неделя в июне — и больше ни разу.',
  },
  'Elle ne passe que le jour.': { en: 'Only ever by day.', ru: 'Только днём.' },
  'Deux matins de suite.': { en: 'Two mornings running.', ru: 'Два утра подряд.' },
  'Deux rencontres, toutes deux avant le lever du soleil.': {
    en: 'Two encounters, both before sunrise.',
    ru: 'Две встречи, и обе до восхода солнца.',
  },
  'Passé une seule fois.': { en: 'Came by just once.', ru: 'Всего один раз за лето.' },
  'chants imités au synthétiseur': {
    en: 'songs imitated on a synthesiser',
    ru: 'песни сыграны на синтезаторе',
  },
  // -- the cellar ------------------------------------------------------------
  'Les huit': { en: 'The eight', ru: 'Восьмёрка' },
  'Les verres': { en: 'The glasses', ru: 'Бокалы' },
  'Huit verres': { en: 'Eight glasses', ru: 'Восемь бокалов' },
  'Plus on entend un oiseau, plus son verre est plein. Passez le doigt sur les bords.': {
    en: 'The more a bird is heard, the fuller its glass. Run a finger along the rims.',
    ru: 'Чем чаще слышна птица, тем полнее её бокал. Проведите пальцем по краям.',
  },
  'Glissez le doigt sur les verres': {
    en: 'Slide a finger over the glasses',
    ru: 'Проведите пальцем по бокалам',
  },
  'Chante plus tôt': { en: 'Sings earlier', ru: 'Поёт раньше' },
  'Chante plus tard': { en: 'Sings later', ru: 'Поёт позже' },
  'À l’aveugle': { en: 'Blind tasting', ru: 'Вслепую' },
  'La moitié des voix': { en: 'Half of all voices', ru: 'Половина всех голосов' },
  'Les trois quarts': { en: 'Three quarters', ru: 'Три четверти' },
  'Neuf voix sur dix': { en: 'Nine voices in ten', ru: 'Девять из десяти' },
  'Dans cette cave, une voix est une bouteille. Huit tonneaux en gardent la moitié.': {
    en: 'In this cellar every voice is a bottle of wine. Eight casks hold half of them all.',
    ru: 'В этом погребе каждый голос — бутылка вина. Половина всех голосов — в восьми бочках.',
  },
  'Huit oiseaux ont rempli la moitié de la cave. Les cent sept autres se partagent le reste.': {
    en: 'Eight birds filled half of the cellar. The other hundred and seven share the rest.',
    ru: 'Восемь птиц заполнили полпогреба. Остальные сто семь делят другую половину.',
  },
  'Douze tonneaux de plus, et les trois quarts des voix sont derrière vous.': {
    en: 'Twelve more casks, and three quarters of the voices are behind you.',
    ru: 'Ещё двенадцать бочек — и три четверти голосов у вас за спиной.',
  },
  'Restent soixante-dix-sept oiseaux, et quelques bouteilles pour chacun.': {
    en: 'Seventy-seven birds are still to come, with a few bottles each.',
    ru: 'Впереди ещё семьдесят семь птиц, и у каждой — считаные бутылки.',
  },
  'Vingt-neuf oiseaux, une bouteille chacun. Touchez-en un : on l’ouvre.': {
    en: 'Twenty-nine birds, one bottle each. Touch one, and it is opened.',
    ru: 'Двадцать девять птиц, у каждой одна бутылка. Коснитесь птицы — и бутылку откроют.',
  },
  'En vin': { en: 'In wine', ru: 'Вином' },
  'Confiance BirdNET': { en: 'BirdNET confidence', ru: 'Уверенность BirdNET' },
  'Dégustation à l’aveugle': { en: 'Blind tasting', ru: 'Слепая дегустация' },
  'Qui chante ?': { en: 'Who is singing?', ru: 'Кто поёт?' },
  'Trois ombres dans le vin, une seule voix. Touchez celle que vous entendez.': {
    en: 'Three shadows in the wine, one voice. Touch the one you hear.',
    ru: 'Три тени в вине, один голос. Коснитесь того, кого слышите.',
  },
  'Bien entendu ! Touchez pour la suivante.': {
    en: 'Well heard! Touch for the next one.',
    ru: 'Верно! Коснитесь, чтобы услышать следующего.',
  },
  'Raté cette fois. Touchez pour la suivante.': {
    en: 'Not this time. Touch for the next one.',
    ru: 'На этот раз мимо. Коснитесь, чтобы услышать следующего.',
  },
  Reconnus: { en: 'Recognised', ru: 'Угадано' },
  // -- where it all comes from ----------------------------------------------
  'pièges photo': { en: 'camera traps', ru: 'фотоловушки' },
  'pièges photographiques': { en: 'camera traps', ru: 'фотоловушки' },
  UICN: { en: 'IUCN', ru: 'МСОП' },
  'Cartea Roșie a Republicii Moldova': { en: 'Red Book of Moldova', ru: 'Красная книга Молдовы' },
  '4 enregistreurs': { en: '4 recorders', ru: '4 рекордера' },
  '8 pièges photo, 4 enregistreurs': {
    en: '8 camera traps, 4 recorders',
    ru: '8 фотоловушек, 4 рекордера',
  },
  // -- guilds & tiers (legend + eyebrows) ----------------------------------
  'Oiseaux des champs et des bois': {
    en: 'Birds of field and wood',
    ru: 'Птицы полей и лесов',
  },
  'Oiseaux de nuit': { en: 'Night birds', ru: 'Ночные птицы' },
  'Rapaces diurnes': { en: 'Raptors', ru: 'Дневные хищники' },
  'Oiseaux d’eau': { en: 'Waterbirds', ru: 'Водные птицы' },
  Mammifères: { en: 'Mammals', ru: 'Млекопитающие' },
  Mammifère: { en: 'Mammal', ru: 'Млекопитающее' },
  Oiseaux: { en: 'Birds', ru: 'Птицы' },
  Domestiques: { en: 'Domestic', ru: 'Домашние' },
  Domestique: { en: 'Domestic', ru: 'Домашнее' },
  'Les deux': { en: 'Both', ru: 'Вместе' },
  'L’oreille': { en: 'The ear', ru: 'Слух' },
  'L’œil': { en: 'The eye', ru: 'Зрение' },
  Entendues: { en: 'Heard', ru: 'Слышно' },
  Vues: { en: 'Seen', ru: 'Видно' },
  Enregistreurs: { en: 'Recorders', ru: 'Рекордеры' },
  'Pièges photo': { en: 'Camera traps', ru: 'Фотоловушки' },
  Caméras: { en: 'Cameras', ru: 'Камеры' },
  Animaux: { en: 'Animals', ru: 'Животные' },
  'Entendus et vus': { en: 'Heard and seen', ru: 'И слышно, и видно' },
  'Espèces en tout': { en: 'Species in all', ru: 'Всего видов' },
  Certitude: { en: 'Certainty', ru: 'Уверенность' },
  'Tirez le rayon de lumière': { en: 'Drag the line of light', ru: 'Тяните луч света' },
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
    starts: 'Des voix entendues ici en quatorze jours',
    en: 'Voices heard here in fourteen days. They rise from the vines and become a stork, the bird of Moldovan wine.',
    ru: 'Голоса, услышанные здесь за четырнадцать дней. Они поднимаются из лоз и становятся аистом — птицей молдавского вина.',
  },
  {
    starts: 'Chaque cercle est un lieu',
    en: 'Every circle is a place: touch it, and those who passed there come back.',
    ru: 'Каждый круг — это место: коснитесь, и те, кто там прошёл, вернутся.',
  },
  {
    starts: 'Tous ceux qu’elle a vus passer',
    en: 'Everyone it saw go by. Each has a voice.',
    ru: 'Все, кто прошёл перед ней. У каждого свой голос.',
  },
  {
    starts: 'Chaque filament est une voix',
    en: 'Every filament is a voice heard here, standing at the hour it sings.',
    ru: 'Каждая нить — голос, услышанный здесь. Она стоит в тот час, когда поёт.',
  },
  {
    starts: 'Deux horas',
    en: 'Two horas, one by night and one by day. Everyone gives a hand to whoever keeps the same hours. Nobody gives one to the fox.',
    ru: 'Две хоры, ночная и дневная. Каждый подаёт руку тому, с кем делит свои часы. Лисице\u00a0— никто.',
  },
  {
    starts: 'Tous ceux que les pièges photo',
    en: 'Everyone the camera traps saw go by, in the order they came. Each small moon is a midnight, with the phase it really had.',
    ru: 'Все, кого сняли фотоловушки, — в том порядке, как они шли. Каждая маленькая луна — полночь, и фаза у неё настоящая.',
  },
  {
    starts: 'Dix-sept jours, dix-sept barques',
    en: 'Seventeen days, seventeen boats. On board, everyone heard or photographed that day; along the side, a lantern for every post.',
    ru: 'Семнадцать дней — семнадцать лодок. На борту все, кого услышали или сняли в этот день, а вдоль борта — по фонарю на каждый пост.',
  },
  {
    starts: 'À gauche, ce que le micro entend',
    en: 'On the left, what the microphone hears. On the right, what the camera sees. In shadow, those they miss.',
    ru: 'Слева — то, что слышит микрофон. Справа — то, что видит камера. Тени — те, кого они не заметили.',
  },
  {
    starts: 'Dix minutes au début de chaque heure',
    en: 'Ten minutes at the start of every hour, day and night. BirdNET put a name to every voice: birds, and nothing but birds.',
    ru: 'Десять минут в начале каждого часа, днём и ночью. BirdNET дал имя каждому голосу: одни птицы, и никого больше.',
  },
  {
    starts: 'Quelqu’un passe, la caméra',
    en: 'Somebody passes, the camera fires. Never the oriole, nor the owl: almost every bird escapes it.',
    ru: 'Кто-то прошёл — камера сработала. Но ни иволги, ни совы на снимках нет: почти все птицы от неё ускользают.',
  },
  {
    starts: 'Quatre espèces seulement',
    en: 'Four species only. Without the microphones, a hundred and eleven would be lost; without the cameras, eleven.',
    ru: 'Всего четыре вида. Без микрофонов мы потеряли бы сто одиннадцать, без камер — одиннадцать.',
  },
  {
    starts: 'Douze animaux protégés',
    en: 'Twelve protected animals, met on this estate. Turn the page, touch the animal: it wakes.',
    ru: 'Двенадцать охраняемых животных, встреченных здесь. Листайте и касайтесь: они оживут.',
  },
  {
    starts: 'Quarante-quatre animaux du livre',
    en: 'Forty-four animals of the book have not been met here yet. Their place is kept.',
    ru: 'Сорок четыре животных из книги здесь пока не встретили. Место для каждого оставлено.',
  },
  {
    starts:
      'Une nuée par espèce, à son heure. Appelez-la : l’oiseau se pose sur le nai, la flûte de Pan moldave, et chante. Touchez une nuée, ou glissez le ciel.',
    en: 'One flock to a species, at its own hour. Call it: the bird lands on the nai, the pan flute of Moldova, and sings. Touch a flock, or drag the sky.',
    ru: 'Каждая стая — один вид в свой час. Позовите её: птица сядет на най, молдавскую флейту Пана, и запоёт. Коснитесь стаи или ведите небо пальцем.',
  },
  {
    starts:
      'Une nuée par espèce, à son heure. Appelez-la : l’oiseau se pose sur le nai, la flûte de Pan moldave, et chante. Tournez sur vous-même : le téléphone vise.',
    en: 'One flock to a species, at its own hour. Call it: the bird lands on the nai, the pan flute of Moldova, and sings. Turn on the spot: the phone is the sight.',
    ru: 'Каждая стая — один вид в свой час. Позовите её: птица сядет на най, молдавскую флейту Пана, и запоёт. Поворачивайтесь: телефон и есть прицел.',
  },
  {
    starts:
      'Une nuée par espèce, à son heure. Appelez-la : l’oiseau se pose sur le nai, la flûte de Pan moldave, et chante. Le capteur est refusé : touchez une nuée, ou glissez le ciel.',
    en: 'One flock to a species, at its own hour. Call it: the bird lands on the nai, the pan flute of Moldova, and sings. The sensor was refused: touch a flock, or drag the sky.',
    ru: 'Каждая стая — один вид в свой час. Позовите её: птица сядет на най, молдавскую флейту Пана, и запоёт. Доступ к датчику закрыт: коснитесь стаи или ведите небо пальцем.',
  },
  {
    starts: 'Chant imité au synthétiseur. Un oiseau',
    en: 'Sung by a synthesiser. Each bird in the flock is one voice heard.',
    ru: 'Песня сыграна на синтезаторе. Каждая птица в стае — один услышанный голос.',
  },
  {
    starts: 'Chant imité au synthétiseur',
    en: 'A song imitated on a synthesiser, note by note: the survey kept no sound. The flock has as many birds as voices were heard.',
    ru: 'Песня сыграна на синтезаторе, нота за нотой: звук при наблюдениях не сохраняли. В стае столько птиц, сколько голосов услышали.',
  },
];

/** Sentences with a number or a name in them. `$1` is what the pattern caught. */
const PATTERNS: { match: RegExp; en: string; ru: string }[] = [
  { match: /^(\d+) h$/, en: '$1:00', ru: '$1:00' },
  { match: /^Chapitre ([IVX]+)$/, en: 'Chapter $1', ru: 'Глава $1' },
  { match: /^Poste d’écoute (.+)$/, en: 'Listening post $1', ru: 'Пост прослушки $1' },
  { match: /^(.+) détections$/, en: '$1 detections', ru: '$1 {запись|записи|записей}' },
  { match: /^(\d+) espèces$/, en: '$1 species', ru: '$1 {вид|вида|видов}' },
  { match: /^(\d+) espèces représentées$/, en: '$1 species shown', ru: 'показано видов: $1' },
  { match: /^Jour (\d+)$/, en: 'Day $1', ru: 'День $1' },
  { match: /^([\d\s\u00a0\u202f]+) voix$/, en: '$1 voices', ru: '$1 {голос|голоса|голосов}' },
  { match: /^(\d+) postes$/, en: '$1 posts', ru: '$1 {пост|поста|постов}' },
  {
    match: /^(.+) voix, (\d+) photos$/,
    en: '$1 voices, $2 pictures',
    ru: '$1 {голос|голоса|голосов}, $2 {снимок|снимка|снимков}',
  },
  {
    match: /^Sans (.+), une espèce de ce jour serait restée inconnue\.$/,
    en: 'Without $1, one species of this day would have stayed unknown.',
    ru: 'Без $1 один вид этого дня остался бы неизвестным.',
  },
  {
    match: /^Sans (.+), (\d+) espèces de ce jour seraient restées inconnues\.$/,
    en: 'Without $1, $2 species of this day would have stayed unknown.',
    ru: 'Без $1 мы не узнали бы о $2 {виде|видах|видах} этого дня.',
  },
  {
    match: /^Sans (.+), personne ne manquerait ce jour-là\.$/,
    en: 'Without $1, nobody would be missing that day.',
    ru: 'Без $1 в этот день никто бы не пропал.',
  },
  {
    match: /^(\d+) espèces à bord, relevées par (\d+) postes\.$/,
    en: '$1 species on board, recorded by $2 posts.',
    ru: '$1 {вид|вида|видов} на борту. Отметили посты: $2.',
  },
  {
    match: /^Un seul jour à bord\. Relevé par (.+)\.$/,
    en: 'On board for one day only. Recorded by $1.',
    ru: 'На борту всего один день. Отметил пост: $1.',
  },
  {
    match: /^À bord (\d+) jours sur (\d+)\. Ce jour-là, relevé par (.+)\.$/,
    en: 'On board $1 days out of $2. Recorded that day by $3.',
    ru: 'На борту $1 {день|дня|дней} из $2. Отметили в этот день: $3.',
  },
  { match: /^(\d+) passages$/, en: '$1 passings', ru: '$1 {проход|прохода|проходов}' },
  {
    match: /^Entendu (\d+) fois, jamais sur une photo\.$/,
    en: 'Heard $1 {time|times}, never in a picture.',
    ru: '$1 {запись|записи|записей} голоса и ни одного снимка.',
  },
  {
    match: /^Vu (\d+) fois, jamais entendu\.$/,
    en: 'Seen $1 {time|times}, never heard.',
    ru: '$1 {встреча|встречи|встреч} перед камерой и ни одной записи голоса.',
  },
  {
    match: /^Entendu (\d+) fois, vu (\d+) fois\. Ils ne sont que quatre dans ce cas\.$/,
    en: 'Heard $1 {time|times}, seen $2 {time|times}. Only four of them can say so.',
    ru: 'Голос — $1 {раз|раза|раз}, снимок — $2 {раз|раза|раз}. Таких всего четверо.',
  },
  {
    match: /^(\d+) pièges photo$/,
    en: '$1 camera traps',
    ru: '$1 {фотоловушка|фотоловушки|фотоловушек}',
  },
  { match: /^tracé d’après (.+)$/, en: 'drawn after $1', ru: 'карта по снимкам $1' },
  { match: /^rang (\d+) sur (\d+)$/, en: 'rank $1 of $2', ru: '$1-е место из $2' },
  {
    match: /^Aux mêmes heures : (.+?), (.+?), (.+?)\.$/,
    en: 'Heard at the same hours: $1, $2, $3.',
    ru: 'В те же часы: %1, %2, %3.',
  },
  {
    match: /^Entendu une seule fois, le (.+) à (.+)\.$/,
    en: 'Heard only once, on $1 at $2.',
    ru: 'Услышали один раз: $1, $2.',
  },
  {
    match: /^Le soleil se lève à (\d\d:\d\d)$/,
    en: 'The sun rises at $1',
    ru: 'Солнце встаёт в $1',
  },
  {
    match: /^Le soleil se couche à (\d\d:\d\d)$/,
    en: 'The sun sets at $1',
    ru: 'Солнце садится в $1',
  },
  { match: /^Lever (\d\d:\d\d)$/, en: 'Sunrise $1', ru: 'Восход $1' },
  { match: /^Coucher (\d\d:\d\d)$/, en: 'Sunset $1', ru: 'Закат $1' },
  {
    match: /^(\d+) voix sur (\d+)\. ([^.]+)\.$/,
    en: '$1 of $2 voices. $3.',
    ru: '$1 {голос|голоса|голосов} из $2. $3.',
  },
  {
    match: /^Déjà (\d+) espèces chantent$/,
    en: '$1 species are singing already',
    ru: 'Поют уже $1 {вид|вида|видов}',
  },
  {
    match: /^(\d+) voix sur (\d+)\. (.+?)\. (.+?)\.$/,
    en: '$1 of $2 voices. $3. $4.',
    ru: '$1 {голос|голоса|голосов} из $2. $3. $4.',
  },
  {
    match: /^Au plus près : (.+)\. Au plus loin : (.+)\.$/,
    en: 'Closest: $1. Furthest: $2.',
    ru: 'Ближе всех: %1. Дальше всех: %2.',
  },
  {
    match: /^Piège (\w+) · (\d+) animaux\. (.+)$/,
    en: 'Trap $1, $2 animals. $3',
    ru: 'Ловушка $1, на снимке сразу $2. $3',
  },
  { match: /^Piège (\w+)\. (.+)$/, en: 'Trap $1. $2', ru: 'Ловушка $1. $2' },
  {
    match: /^(\d+) voix, donc (\d+) bouteilles : un tonneau de (\d+) litres\.$/,
    en: '$1 voices, so $2 bottles: a cask of $3 litres.',
    ru: '$1 {голос|голоса|голосов} — это $2 {бутылка|бутылки|бутылок}: бочка на $3 {литр|литра|литров}.',
  },
  {
    match: /^(\d+) voix, donc (\d+) bouteilles\.$/,
    en: '$1 voices, so $2 bottles.',
    ru: '$1 {голос|голоса|голосов} — это $2 {бутылка|бутылки|бутылок}.',
  },
  {
    match: /^Vu une seule fois, le (.+) à (.+)\.$/,
    en: 'Seen only once, on $1 at $2.',
    ru: 'Увидели один раз: $1, $2.',
  },
  { match: /^(\d+) oiseaux$/, en: '$1 birds', ru: '$1 {птица|птицы|птиц}' },
  { match: /^([\d,]+) l$/, en: '$1 l', ru: '$1 л' },
  { match: /^Moins de (.+)$/, en: 'Less than $1', ru: 'Меньше $1' },
  {
    match:
      /^Une des (\d+) espèces que les deux instruments ont trouvées\. (\d+) fois au micro, (\d+) fois devant l’objectif\.$/,
    en: 'One of the $1 species both instruments found. $2 times at the microphone, $3 times in front of the lens.',
    ru: 'Один из $1 видов, которых нашли оба инструмента. В микрофоне — $2 {раз|раза|раз}, перед объективом — $3.',
  },
  { match: /^Fondé en (\d+)$/, en: 'Founded in $1', ru: 'Основано в $1' },
  { match: /^(\S+ \S+) — (\S+ \S+) (\d{4})$/, en: '$1 — $2 $3', ru: '$1 — $2 $3' },
  { match: /^juin (\d+) — mars (\d+)$/, en: 'June $1 — March $2', ru: 'июнь $1 — март $2' },
  {
    match:
      /^(\d+) voix à ce poste, sur (\d+) dans tout le relevé\. Ici, son heure moyenne est (.+)\.$/,
    en: '$1 of its $2 voices were heard at this post. Its average hour here is $3.',
    ru: 'Голосов на этом посту: $1 из $2. Здесь его средний час — $3.',
  },
  {
    match: /^Le domaine et ses deux étangs\. La station (.+), à (\d+) m d’ici, .+$/,
    en: 'The estate and its two ponds. Station $1, $2 m away, recorded more than any other.',
    ru: 'Поместье и два его пруда. Станция $1 в $2 м отсюда записала больше любой другой.',
  },
];

/** French months, short and long, against the genitive a date wants. */
const MONTHS: Record<string, Pair> = {
  mai: { en: 'May', ru: 'мая' },
  juin: { en: 'June', ru: 'июня' },
  juil: { en: 'July', ru: 'июля' },
  juillet: { en: 'July', ru: 'июля' },
  août: { en: 'August', ru: 'августа' },
};
const DATE = new RegExp(`^(\\d{1,2})(?:er)? (${Object.keys(MONTHS).join('|')})$`);

/** Recorders by their numbers: ct47, or ct47 + AU-05. The same in any language. */
const CODES = /^(ct|CT|AU-)\d+( \+ (ct|CT|AU-)\d+)*$/;

/** Species are written in lower case in the middle of a French sentence. */
const LOWER = new Map(Object.entries(NAMES).map(([name, pair]) => [name.toLowerCase(), pair]));

const FIGURE = /^[+−-]?\d[\d\s\u00a0\u202f.,]*( ?(%|m|h))?( \/ \d+)?$/;

/** A number the way the language writes it: 1 234,5 % or 1,234.5%. */
function figure(value: string, lang: Lang): string {
  const signed = value.replace(/^-/, '−');
  if (lang !== 'en') {
    const local = signed.replace(/(\d)\.(\d)/g, '$1,$2');
    return lang === 'ru' ? local.replace(/ m$/, ' м').replace(/ h$/, ' ч') : local;
  }
  return signed
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d)[\s\u00a0\u202f](?=\d{3}(\D|$))/g, '$1,')
    .replace(/[\s\u00a0\u202f]%/g, '%');
}

/** один вид, два вида, пять видов. */
/** Three forms as Russian has them, or the two of English. */
function plural(count: number, forms: string[]): string {
  if (forms.length === 2) return forms[count === 1 ? 0 : 1];
  const tens = count % 100;
  const ones = count % 10;
  if (ones === 1 && tens !== 11) return forms[0];
  return ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? forms[1] : forms[2];
}

/** French that reached a visitor who had asked for something else. */
export const untranslated = new Set<string>();

function exact(value: string, lang: Lang): string {
  if (lang === 'fr') return FIGURE.test(value) ? figure(value, lang) : value;
  const hit = EXACT[value] ?? LOWER.get(value);
  if (hit) return hit[lang];
  if (CODES.test(value)) return value;
  if (FIGURE.test(value)) return figure(value, lang);
  const date = DATE.exec(value);
  if (date) return `${Number(date[1])} ${MONTHS[date[2]][lang]}`;

  for (const rule of PATTERNS) {
    const caught = rule.match.exec(value);
    if (!caught) continue;
    let count = 0;
    return (
      rule[lang]
        // A clause in brackets stands only if what it is about was there.
        .replace(/\[(.*?)\]/g, (_, clause: string) => (caught[1] === undefined ? '' : clause))
        // A name with a % for its $ is in the middle of a sentence.
        .replace(/%(\d)/g, (_, index: string) => lower(phrase(caught[Number(index)] ?? '', lang)))
        .replace(/\$(\d)|\{(.+?)\}/g, (_, index?: string, forms?: string) => {
          if (forms) return plural(count, forms.split('|'));
          const part = caught[Number(index)] ?? '';
          const digits = part.replace(/[\s\u00a0\u202f]/g, '');
          if (/^\d+$/.test(digits)) count = Number(digits);
          return phrase(part, lang);
        })
    );
  }
  if (FRENCH.test(value)) untranslated.add(value);
  return value;
}

const lower = (name: string): string => name.charAt(0).toLowerCase() + name.slice(1);

/** Letters or little words that only French would have here. */
const FRENCH = /[àâçèêëîïôùûœ]|\b(le|la|les|des?|du|un|une|et|sur|à|en|au)\b/i;

/** Dot-joined segments, each of them turned on its own. */
function phrase(value: string, lang: Lang): string {
  if (EXACT[value]) return exact(value, lang);
  return value
    .split(' · ')
    .map(part => exact(part.trim(), lang))
    .join(' · ');
}

/** A name written outside the readout: a chapter in the list, a label on the map. */
export function word(value: string, lang: Lang): string {
  return lang === 'fr' ? value : phrase(value, lang);
}

/** Returns the readout as the visitor's language sees it. */
export function translateReadout(readout: Readout, lang: Lang): Readout {
  const stats = readout.stats?.map(stat => ({
    label: exact(stat.label, lang),
    value: phrase(stat.value, lang),
  }));
  if (lang === 'fr')
    return { ...readout, stats, body: readout.body?.replace(/(\d)\.(\d)/g, '$1,$2') };

  const body = readout.body
    ? (BODIES.find(rule => readout.body!.startsWith(rule.starts))?.[lang] ??
      exact(readout.body, lang))
    : readout.body;

  return {
    ...readout,
    // One of the surveys has no name but the Latin for the wildcat; above a title it is Latin.
    eyebrow:
      readout.eyebrow && readout.eyebrow !== 'Felis silvestris'
        ? phrase(readout.eyebrow, lang)
        : readout.eyebrow,
    title: readout.title ? exact(readout.title, lang) : readout.title,
    period: readout.period ? exact(readout.period, lang) : readout.period,
    source: readout.source ? phrase(readout.source, lang) : readout.source,
    body,
    stats,
    hint: readout.hint && { ...readout.hint, text: exact(readout.hint.text, lang) },
    legend: readout.legend?.map(entry => ({ ...entry, label: exact(entry.label, lang) })),
    modes: readout.modes?.map(mode => ({
      ...mode,
      label: exact(mode.label, lang),
    })),
  };
}

const STORE = 'le-choeur.lang';

/**
 * The visitor's own choice if there has been one, or else the first language of
 * the three that their browser asks for. English for everybody else: it is the
 * likeliest of the three to be read.
 */
export function initialLang(): Lang {
  try {
    const kept = window.localStorage.getItem(STORE);
    if (kept === 'fr' || kept === 'en' || kept === 'ru') return kept;
  } catch {
    // Storage can be closed to a page in a frame. The browser still knows.
  }
  for (const tag of navigator.languages ?? [navigator.language]) {
    const code = tag.slice(0, 2).toLowerCase();
    if (code === 'fr' || code === 'en' || code === 'ru') return code;
  }
  return 'en';
}

export function rememberLang(lang: Lang): void {
  try {
    window.localStorage.setItem(STORE, lang);
  } catch {
    // Then it holds for as long as the page is open.
  }
}

/** The few DOM strings that live outside the readout. */
export function ui(key: 'more' | 'close' | 'sub' | 'chapters', lang: Lang): string {
  const table: Record<typeof key, Record<Lang, string>> = {
    more: { fr: 'En savoir plus', en: 'Learn more', ru: 'Подробнее' },
    close: { fr: 'Fermer', en: 'Close', ru: 'Закрыть' },
    chapters: { fr: 'Chapitres', en: 'Chapters', ru: 'Главы' },
    sub: {
      fr: 'Observatoire de la biodiversité',
      en: 'Biodiversity observatory',
      ru: 'Обсерватория биоразнообразия',
    },
  };
  return table[key][lang];
}
