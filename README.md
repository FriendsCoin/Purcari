# Purcari Biodiversity Dashboard

![Version](https://img.shields.io/badge/version-2.0.0-blue.svg)
![License](https://img.shields.io/badge/license-MIT-green.svg)
![React](https://img.shields.io/badge/React-18.3-61dafb.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-5.3-3178c6.svg)

An interactive data visualization dashboard for analyzing biodiversity monitoring data at the Purcari Winery in Moldova. This application processes wildlife observation data from camera traps and BirdNET audio recordings, providing insights into species diversity, temporal patterns, and ecological interactions.

## Living Archive — the installation

The front door of the app is **Живой архив**, a WebGL piece built on the
monitoring data. Every bird on screen is one sound a microphone picked up; every
pair of eyes is one photograph. There are 2,999 of them, and any one can be
clicked and read back. They move through ten scenes over one night and one day
at the place they were recorded, on their own when nobody is driving.

It opens at `/`; the analytical dashboard lives at `/#dashboard`.

```bash
npm install
npm run dev              # http://localhost:3000
npm run build:standalone # one self-contained HTML file, no server needed
npm run build:page       # the piece alone as a folder of files, for a web host
```

`build:standalone` writes `dist-standalone/purcari-living-archive.html`, about
54 MB with code, fonts, data and images inlined. It opens from `file://`
and makes no network requests, which is what you want on a gallery machine. For
unattended use add `?kiosk` to skip the entrance; `?q=low` or `?q=min` lowers the
rendering quality.

`build:page` writes `dist-page/`, which is the one to put on the web: the first words are
in the page itself, the doors open after about 0.8 MB, and the rest comes in the order it
is needed. The estate's pictures come in three sizes (small at once, then the size the
screen can show), the valley's when the visitor is on the way there, a voice when its bird
is first called on. `arrive.ts` keeps that order and asks again for whatever got lost.

What a pasted link shows (name, line, picture, icons) is written by `vite.card.ts` from
`public/`. Messengers need the picture's whole address: a build on GitHub works it out for
Pages, any other is told with `SITE_URL=https://example.org`. The picture is the first scene
without its words, 1200×630, with the château inside the middle square that some crop to.

### The scenes

|     | Scene         | Hour        | What the records become                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | ------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Живой архив   | 21:03       | A murmuration over the château and its pond, every bird flying for itself and shying from the hand; of the photographed animals four have come out to the near bank, the rest are eyes in the grass                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2   | Долина        | 06:12       | Sunrise through the mist over the Dniester; a flock wheels over each station's true coordinate, as high as its records are many, and goes up when touched                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 3   | Карта         | 17:48       | The same ground as a scale model on an oak table late in the afternoon, the sun coming in low through a window grown over with vine: its bars and leaves lie over the wood and climb over the hills, and a glass of red out of the picture throws its light across the boards. Each zone is made of its own stuff: the vines are garnet beads threaded along their real rows, the woods crowns of moss, the fields as the satellite has them, the village 1163 tiled roofs, and the cut side shows black earth, loess and shell limestone. At every station stands the same glass tube with a bead in it for every record, by the hour from midnight up, a photograph red. Hold a species and its own beads shine while the others shrink to crumbs. Touch a zone and it rises in a gold thread while the rest goes to dusk, and the caption says who was recorded within 100 m of it |
| 4   | Станции       | 20:45       | A paper lantern for every one of the 2999 records, let go over the Dniester where it was made: a stream to a station, a puff to a day, the first day the furthest downwind, the colour of the paper the hour and red for a photograph. The river has them all again, and voices cross the vines as rings of light                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 5   | Сутки         | sweeps 24 h | A model of the valley inside a ring of the sky of 4 August; the sun rides the hand and lights it. Voices are 24 petals, as long as their hour was loud, opening as the hand comes (Linnaeus's flower clock); photographs are the stamens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 6   | Лето          | 20:51       | A record of cast glass standing in the lake, clear until the summer is poured into its groove from the middle out: a turn a day for 80 days, each in the colours of its own sky (midnight at the top), as bright as it was full and raised where the records crowd (log scale), a flat of the rim for every quarter of an hour, with the real phases of the moon down the midnight side. The moon in the sky can be dragged round its phases: the nights it stood like that stay lit on the record, eyes open on the far shore (a pair for every frame the cameras took in the dark of those nights), and the caption counts them The sun is down behind the eye, the earth's own shadow stands on the far horizon under a belt of rose, and the moon is up in it.                                                                                                                    |
| 7   | Арфа          | 01:12       | Rank abundance as a harp grown from an old vine in gilt bronze: the trunk comes up out of the lake, bends over into the neck and runs down the abundance curve, with a string for each of the 126 species, as long as its records are many and as thick, the small hours at the water and the evening on top. A leaf of enamel over each string has the colour of the hour the species was recorded in most. The 62 species recorded five times or fewer hang in the tendril as glass berries, one for each record. Whoever sings shakes the string and lights the leaf, and the name stands over it for as long The moon has set, and the Milky Way comes down to the water behind the strings.                                                                                                                                                                                      |
| 8   | Красная книга | 03:42       | One animal at a time out of the 21 species that a red list names, most endangered first, alive over the night lake as 120 000 strokes of light. A lantern under the hand lights it and its shadow falls on itself; it turns its head after the flame. On the water burns a light for every pair left in the country, four for the eagle owl and six hundred for the stork, with a dead one for each that was there before. Asked for the next, it goes to sparks and that one gathers out of them                                                                                                                                                                                                                                                                                                                                                                                     |
| 9   | Хор           | 05:08       | 115 bird species as vessels of clear glass on a lake, each with its own voice written into the wall: a reassigned spectrogram of the phrase it sings, time round the glass and pitch upwards, wound up it line over line. As tall as the species was heard often, in a shape for each kind of voice, in the colour of the hour it was heard in most. A glass that sings turns like the barrel of a musical box, so that what is heard goes by in front white-hot and cools behind. The animals listen from grassy islets It is the hour of the dawn chorus, with the last of an old moon over the glow: between four and six the microphones heard eight times as many voices.                                                                                                                                                                                                        |
| 10  | Мера          | 06:05       | An old vine held out over the lake at sunrise, seen against the light. A bunch of grapes for each of the ten stations, from the river up the slope: a berry to a species, the bigger the more often it was recorded there, gold if it was mostly heard and red if it was mostly photographed. The light comes through the pulp upside down, past the seeds, and lies on the water under each bunch in its colours. Two stations sent nothing and hang bare. Point at a berry and its species lights up in every other bunch that has it, and the caption counts them. The voices leave in wedges, one species to each                                                                                                                                                                                                                                                                 |

Neighbouring scenes are joined by a passage of their own, each a single shot
(`gl/routes.ts`): the valley turns out to be the model as the camera backs away
from it, a lake rises round the model and swallows it, and the last scene ends in
the biggest berry of the nearest bunch, through its juice and up out of the château's pond. Any other jump
goes by way of the sky. Left alone, time only runs forward.

### Reading the data honestly

`npm run data` builds `public/installation.json` from the E1C exports and fails if
the result contradicts itself.

- **Clock.** The exports carry no time zone. Read as local time, nightjars call in
  sunshine. Shifted hour by hour against the sun's position, the records agree with
  bird behaviour only at **UTC+1**, so everything is converted from that to local
  summer time. Voices peak at 07:00, animals at 04:00. This is inferred, not
  documented: confirm it with Every1Counts.
- **Duplicates.** Fourteen camera records appear in both exports and are counted
  once. Species are keyed by scientific name, which merges those listed twice
  under different common names: 126 species, 115 of them birds.
- **Doubtful species.** The acoustic identifications come from BirdNET and nothing
  in the export says they were reviewed. Seventeen species (70 records) are
  implausible here in August, common eider among them, and are marked as such. The
  list in `scripts/species-book.mjs` is an editorial judgement for an ornithologist
  to correct. So is the grouping by voice.
- **Martens.** The export names five records of CT49 pine martens. The expert review of
  30 September 2026 has five stone martens at that camera and no pine marten, so `REVIEWED` in
  `scripts/species-book.mjs` renames them; the export itself is untouched. The match is by camera,
  number and hour, since the review's figures carry no record ids.
- **Red lists.** `red.ts` holds the standing of 21 species, each with the list and page it was
  read from: the Red Book of Moldova (2015) first, then the global IUCN list, then the European
  one (2021). Numbers of pairs are the book's and may have changed since. A light on the water is
  one of them, the upper number where the book gives a range; where nobody has counted in Moldova,
  a hundred stand for the Europe of 1980 and the share it has lost since is out. A species recorded
  once or twice by the microphones alone is marked as a find to be confirmed, and those already
  listed as doubtful are left out.
- **Zones.** On _Карта_ vineyards, houses and roads are the map's; what lies between them comes
  from a satellite classification with cells of 10 m, so edges are approximate. A record belongs
  to every zone within 100 m of its station (`EARSHOT` in `zones.ts`), which is an assumption
  about how far a station hears and sees, not a measurement.
- **Heights.** The receivers count height from the ellipsoid, which lies some 29.5 m
  under the level of the sea here. The build takes that off, and a test holds the ten
  stations to within 12 m of the terrain model they stand on.
- **Effort.** The recorder listens for the first ten minutes of each hour, the
  cameras wait continuously, and our acoustic export covers only 31 July to
  13 August. The two networks are never put on a common scale.
- **Bunches.** A full bunch in _Мера_ also tells what watched that spot: a microphone names many
  more species than a camera, and not every station had one. The other three sites of the network
  are known only by their indices; the ledger lists them there.
- **Flocks.** One bird is one record. How it flies is a simulation (Reynolds' rules,
  seven neighbours each), not something anybody tracked. A flinch passes from bird to bird,
  which is the band of light that runs through a flock.
  Each of the 115 kinds of bird has its own silhouette, plumage and beat, written down in
  `plumage.ts` from what is known of the species, not measured here. Differences in size are kept
  in order but compressed.
- **Moon.** The phases in _Лето_ are the almanac's for summer 2025, and the moon that can be
  dragged there counts real nights (`moon.ts`). Eighty nights are fewer than three rounds of
  it and the microphones ran for a fortnight of one, so what it shows is what was recorded,
  not a law. The moon over the other lake scenes and the one in _Сутки_ are light, not data.
- **Berries.** A berry's volume follows the count far more gently than in proportion, or the
  commonest bird would hide the rest: the figure beside it is the count. Leaves, tendrils and dew
  measure nothing. The sun rises where it rose on 4 August.

### The film

A layer of its own. Until it is asked for only the cut end of it hangs in at the side of the page,
and by that it is pulled in; «Плёнка» in the header, `F` or `?film` in the address do the same.
Without it every scene is what it was. A strip of 35 mm film then hangs through all ten, each
frame on it a clip of two or three seconds from the same camera traps, all of them moving at once.
It is cut anew for every scene: by the calendar over the château, from near to far in the valley,
camera by camera over the map, the dark half of it in _Станции_, by the hour in _Сутки_, where it
also turns the day, and so on; the caption says how. Under the caption the whole of that cut is
drawn as a ruler, a mark for every frame, warm by day and blue by night, with a gap where one strip
of it ends; taken hold of anywhere it runs the film there.

«Разложить всю» (`T`) takes all 81 off the scene and lays them on a light table, moving as they
were. There they are cut by month, species, camera or part of the day, each strip behind a leader
with its name and count, and only those by day, by night or with a photograph can be left. The frame
under the hand comes up as under a loupe; a click goes into it, and out of it one is at the table
again. A click on a leader leaves that strip alone. What is left on the table can be let through
the scenes instead of the whole roll («Пустить по сценам»); if it is a species the archive knows, the
scenes themselves follow it as well. Running by itself, the piece goes round once without the film and once
with it, and lays it out over the château.

It is about the animals, and about this being where they live. Every picture is kept on whoever is
in it, and in the gate the animal comes out of the frame. Where the scene has the valley in it, the
frame is thrown on to the land, to the place where its camera stands; the caption draws that place on
a surveyor's sheet and says how far it is from the door. «Показать место» leads there from inside a
frame.

- **What it is.** 81 clips, 18 August 2025 to 28 July 2026. They begin two days after the archive
  ends and count towards none of its figures. Hour, date and temperature are the camera's stamp,
  its clock left as it was. Clips with people in them were left out, and so were three in which the
  animal could not be made out.
- **What is added.** The pictures are flat. The depth one looks into by leaning to the side, and
  the torch that lights a night frame, rest on a depth map computed by
  [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small)
  (Apache 2.0) and packed beside the picture in the same clip. The animal is told from what is behind
  it by an outline that [EdgeTAM](https://github.com/facebookresearch/EdgeTAM) (Apache 2.0) followed
  from frame to frame, and that is packed there too: by it the animal is lighter and the ground
  darker than in the camera's picture, less so inside a frame. The end of a clip is dissolved into
  its beginning to let it run round, and a clip begins and ends with the animal in it. Clips shorter
  than 2.4 seconds are played slower, down to 0.6 of their speed.
- **What is made.** Ten frames were made into photographs, and round these the film is marked in red
  wax pencil. «Проявить снимок» stops the clip at the very moment and the photograph comes up over
  it under a red lamp; a line drawn across holds the one against the other. They are not
  photographs: [MAI Image 2.7](https://microsoft.ai/models/mai-image-2-7/) by Microsoft was given the camera's frame and told to take
  the same moment as a wildlife photographer would, adding nothing. It did add: skies where the frame was
  burnt out, eyes where the lamp of the camera left a white spot, fur where there was a smear. What was
  drawn is said under each, by comparing the two. Each was then shifted by a pixel or two to lie on its
  frame (`film/prints.ts`, `assets/film/prints`).
- **Where it was.** `film/places.ts` has the ten cameras to a hundred metres and no nearer: they
  still work, and four have gone missing. CT47 was moved on 16 August 2025; the film has its new place,
  the archive the old one.
- **How it travels.** `assets/film/sheet*` holds all 81 small, as one moving sheet, loaded when the
  film is first asked for; a clip in full (`assets/film/clips`) comes when it nears the gate.
  `build:standalone` is one file and leaves the film out.

The light table is `film/table.ts` (what lies where) and `gl/spread.ts`, its words
`ui/TableWords.tsx`; the end at the side of the page `gl/tail.ts` and `ui/Tail.tsx`; the ruler
`ui/Ruler.tsx`. `film/clips.ts` is the log of the clips, `film/cuts.ts` cuts them, `film/paths.ts` hangs the strip
in each scene, `film/reel.ts` runs it, `gl/strip.ts` and `gl/Film.tsx` draw it, `gl/Pull.tsx` is the
hand on it, `gl/gate.ts` and `ui/FrameView.tsx` the frame one has gone into. `film/tracks.ts` is the
window kept on each animal, `gl/animal.ts` its light, `gl/figure.ts` the animal out of its frame and
`gl/cast.ts` the one thrown on to the land; `film/survey.ts` and `ui/Where.tsx` draw the place.

### The place

`npm run landscape` bakes `public/landscape.json` and the satellite image. It is
manual because it goes to the network; its results are committed. `npm run horizon`
does the same, coarser, for the twenty kilometres around it.

- The Moon: colour map of the Lunar Reconnaissance Orbiter,
  [NASA's Scientific Visualization Studio](https://svs.gsfc.nasa.gov/4720), public
  domain, turned into the face seen from Earth (`assets/moon.webp`)
- Ground colour: [Sentinel-2 cloudless 2016](https://s2maps.eu) by EOX IT Services
  GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0
- Kinds of ground on _Карта_: [ESA WorldCover 2021](https://esa-worldcover.org), © ESA WorldCover
  project, contains modified Copernicus Sentinel data (2021), CC BY 4.0
- Relief: Terrain Tiles (Mapzen, AWS Open Data), exaggerated 3×
- Vineyards, buildings, roads, water: © OpenStreetMap contributors, ODbL

- Animals of _Красная книга_ (`assets/clouds`): made by neural networks after public-domain plates,
  hand-coloured lithographs by J. G. Keulemans from H. E. Dresser, _A History of the Birds of
  Europe_ (1871–1881), and the wildcat by A. Thorburn from _British Mammals_ (1920). Pose and
  plumage are the plate's, the side it does not show is the model's guess: an image of the species,
  not a record of it. The body is a Gaussian cloud by [Idol](https://huggingface.co/speridlabs/idol)
  (Apache 2.0); `scripts/bake/clouds.py` tells how each came about
- Red lists: [Red Book of the Republic of Moldova, 3rd ed.](https://gbni.usm.md/wp-content/uploads/2023/05/Cartea_Rosie_2015.pdf)
  (2015), [European Red List of Birds](https://www.birdlife.org/wp-content/uploads/2022/05/BirdLife-European-Red-List-of-Birds-2021.pdf.pdf)
  (BirdLife International, 2021), [IUCN Red List](https://www.iucnredlist.org), and trends since
  1980 from [PECBMS](https://pecbms.info/trends-and-indicators/species-trends/)
- Photographs in `assets/shots` and clips in `assets/film`: camera traps of Every1Counts, August
  2025 to July 2026. The rights stay with their owners; the licence of the code does not cover them.
  The ten pictures in `assets/film/prints` are made from those clips by a neural network and are
  nobody's record of anything

Keep these credits wherever the piece is shown; they are in its «О работе» panel.
The château is modelled from photographs and is a likeness, not a survey. It stands
larger than life in the valley scenes. The garden and the woods are grown, not
surveyed: positions of woods, vines and houses come from the map, single trees do not.
The lake of scenes 6 to 10 is invented, and so are the layers of soil under the model.

### The baked light

The château, its garden and the valley's trees are path-traced offline in Blender
Cycles and shipped as textures, so a browser gets light it could never compute.
Each surface is rendered twice, once under the sky and once under the lamps, and
the page mixes the two by the hour. Scripts are in `scripts/bake/`; the results are
committed, so none of this is needed to run or build the piece.

```bash
pip install bpy scipy pillow fonttools
cd scripts/bake
python stage.py all OUT --rich --gpu --ppd 52 --spp 256 --atlas 4096x3072 --bakespp 384
python pack.py OUT ../../src/installation/assets/estate
python penumbra.py
python impostors.py ../../src/installation/assets/trees.webp ../../src/installation/assets/trees-normal.webp
python crowns.py ../../src/installation/assets/trees.webp
```

`pack.py` also writes the smaller sizes of each picture and squeezes the geometry
(`squeeze.py`). The first command takes a few minutes on an RTX 4090; leave out `--gpu` and
lower `--ppd` and `--spp` for a draft on a laptop. The garden is baked for one point
of view, which is why the camera only leans in that scene.

`crowns.py` evens the light across each crown on the sheet of trees, so that from far off
a tree is a tree and not a dark blot with a bright line round it. Run it once, on a sheet
fresh from `impostors.py`.

`penumbra.py` softens the shadow of the gable where it ends by the sign. It too is for a fresh
`pack.py` only.

The wire sign on the wall is set in Monsieur La Doulaise (SIL Open Font License),
drawn to an image by `sign.py`.

### Sound

The archive holds names and times, not recordings. The voices are other people's, a phrase of
each species under a free licence (CC0, CC BY, CC BY-SA; nothing non-commercial): most of them from
iNaturalist, the rest from xeno-canto by way of Wikimedia Commons. `assets/voices-credits.json` and «О работе» name
the recordist, the source and the licence of each. The few species without one are synthesised:
fifteen WebAudio patches in `audio.ts`.

`scripts/voices` makes the pack (Python with numpy, scipy and `birdnet`, and ffmpeg):

```bash
python scripts/voices/find.py <work>    # look the recordings up and fetch them, slowly
python scripts/voices/score.py <work>   # BirdNET finds where in each its bird is clearest
python scripts/voices/cut.py <work>     # one phrase each, cleaned and levelled
python scripts/voices/write.py          # the phrases as the glasses of «Хор» have them written
```

`find.py` honours the pauses the servers ask for, so it can take hours; it picks up where it left
off, and a recording from xeno-canto takes the place of any other. `choice.json` holds the phrases
picked by eye from the sonograms; names in `<work>/skip.json` are passed over.

### Controls

| Input                        | Action                                                                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Drag                         | Swing the camera; it drifts back                                                                                              |
| Click a point                | It opens on the spot into a flower of beams, words beside it                                                                  |
| Point at a beam              | Read the figure it stands for                                                                                                 |
| Click a bird or eyes         | The record opens at the bird itself                                                                                           |
| Click a singer, string       | That species opens, in «Хор» and «Арфа»                                                                                       |
| Reach into a flock           | It parts round the hand, in «Живой архив» and «Долина»                                                                        |
| Click a flock                | It goes up and its station is heard, in «Долина»                                                                              |
| `←` `→`, wheel, `1`–`9`, `0` | Change scene                                                                                                                  |
| Drag the ring of sky         | Turn the day, in «Сутки»                                                                                                      |
| Click a petal                | Call the day to that hour, in «Сутки»                                                                                         |
| Point at a lantern           | Read its record and its day in «Станции»; click to open it and hear the day                                                   |
| Click a turn                 | The needle comes down there in «Лето» and the record plays                                                                    |
| Drag the needle              | Carry it along the record; `P` plays and pauses                                                                               |
| Drag the moon                | Turn its phase in «Лето»: the nights it stood so stay lit; on a phone, «Вести луну» in the caption                            |
| «Взять вид с собой»          | One species stays in hand through all ten scenes                                                                              |
| `‹` `›`, `[` `]`             | The species in hand gives way to the next one in the ledger                                                                   |
| Sweep over the choir         | Conduct it in «Хор»: singers answer, louder higher up                                                                         |
| Strum the harp               | Species answer one by one in «Арфа»                                                                                           |
| Click a piece of ground      | Its zone rises in «Карта» and says who was recorded near it                                                                   |
| Carry the lantern            | It lights the animal of «Красная книга»; drag to walk round it, click to open its species                                     |
| `[` `]`, a swipe on a phone  | The next animal of «Красная книга» gathers out of the sparks of the last                                                      |
| Point at a berry             | Read that species at that station in «Мера» and find it in the other bunches; click to open it, click a bunch for the station |
| Swipe up or down             | Next scene, the one before; on a touch screen                                                                                 |
| Tip the phone                | Look round, and the bunches in «Мера» swing                                                                                   |
| `F`, «Плёнка»                | The film on or off; or pull it in by the end that hangs at the side of the page                                               |
| `T`, «Разложить всю»         | All of the film on the light table: point at a frame, go into it, leave one strip, let that through the scenes                |
| Drag the film, wheel over it | Pull it; `[` `]` and `‹` `›` go a frame on or back                                                                            |
| Click a frame, `Enter`       | Go into it: it fills the window                                                                                               |
| In a frame: move the pointer | Lean to the side and look past what stands in front; at night the pointer is a torch                                          |
| In a frame: drag sideways    | Wind time forward and back; space stops it, `,` and `.` go by single pictures, `←` `→` or the wheel to the next clip          |
| `P`, «Проявить снимок»       | The photograph made from this frame, if it has one; drag the line across, click or space for the whole of the camera's frame  |
| `D`                          | Ledger: tables, filters by kind and hour, species search, «Только под охраной»                                                |
| `S`                          | Sound                                                                                                                         |
| Space                        | Autoplay on or off; it resumes after 14 s without input                                                                       |
| `Esc`                        | Close what is open, then let the species go, clear filters                                                                    |

The record of «Лето» plays like one: under the needle every record sounds in the order it was
made, a day full of voices taking ten seconds and an empty one hardly more than one. Whose
voice it is stands written beside the needle, and each one goes out from it as a ring. A species
taken along is answered by every scene in its own way: its lanterns in «Станции», the flower of
«Сутки» folded to its own day (petals as long as it sang in each hour, stamens where it was
photographed), its days on the record, its berries in the bunches of «Мера», its singer and its
string on the lake, with the camera coming up to both, the zones that hear it on the map and its
body in the Red Book.

### Code

`src/installation/`: `acts.ts` is the score, `layouts.ts` places the records,
`flock.ts` flies the birds, `zones.ts` divides the ground, `red.ts` holds the red lists, `plumage.ts` knows what each kind looks like and `gl/birds.ts` gives them wings,
`stories.ts` writes what each point has to say, `gl/Hotspots.tsx` and `gl/bloom.ts` open it in the scene,
`world.ts` turns the hour into light, `gl/shafts.ts` lets it through the mist, `gl/baked.ts` unpacks the baked estate,
`gl/grove.ts` plants the valley, `gl/horizon.ts` is the country beyond it, `gl/Lake.tsx` is the night the last four scenes
share, `bunches.ts` packs the grapes and `gl/grapes.ts` lets the sun through them, `gl/river.ts` bends the Dniester, `gl/routes.ts` flies the
camera between scenes, `gl/touch.ts` finds what a finger lands on, `relief.ts` raises
the hills of the summer, `gl/plate.ts` casts the glass of the record and `gl/spiral.ts` pours the summer into it, `gl/harp.ts` strings the species, `aloft.ts` says where every lantern is and `gl/lanterns.ts` lights it and `gl/calls.ts` the vines around them, `gl/corolla.ts` is the flower of hours, `gl/singers.ts` blows the choir and `writing.ts` has what is written on it, `gl/crystal.ts` is the night that glass has to show, `herd.ts` says which animals have come out of the dark and `gl/Beasts.tsx` stands them on their bank, the rest of `gl/` renders and `ui/` is the page around it. Built on `three` through `@react-three/fiber`.

### Even motion

- `gl/Rehearsal.tsx` builds the shaders and sends the pictures of scenes nobody has opened
  yet, a little per frame while the camera rests, so that no flight has to wait for them.
- `gl/pace.ts` holds the clock, which takes the jitter out of frame times, and the governor:
  when frames get slow it draws the scene at a smaller size and sharpens it on the way up,
  and takes the size back when there is room. Text is always at full size.
- `gl/streak.ts` smears the picture along the camera's way for half a frame, as a shutter
  does; it is off whenever the camera is still.
- `gl/choice.ts` lets a filter, a lit petal or the hour fade out where it stands, so nothing
  switches in a single frame.
- A phone starts at three quarters of its full size and climbs from there.
- `?q=high`, `?q=low` and `?q=min` choose the quality by hand, `?pin` keeps the size fixed.

## Terroir vivant and Presence

The repository also contains two **media-art installations** built on the
survey — a touchscreen piece for inside the château and a sensor-driven piece for
outdoors. See **[docs/INSTALLATION.md](docs/INSTALLATION.md)**.

|                                         | Entry           | Input                                   |
| --------------------------------------- | --------------- | --------------------------------------- |
| **Terroir vivant** — indoor touchscreen | `/indoor.html`  | Touch                                   |
| **Presence** — outdoor sensor piece     | `/outdoor.html` | Camera + microphone (+ optional serial) |

Both run unattended, share `public/data/installation.json`, and are built from a
full survey year: 12 stations, 213 species, 37,948 detections, 363 days. On the site
they are also at `/live/`, as one file (`docs/live/index.html`).

```bash
npm run data:survey  # rebuild the installation bundle from the raw sensor exports
npm run dev          # then open /indoor.html or /outdoor.html
```

## Features

- **Interactive Map Visualization** - Leaflet-based mapping with hotspot markers and heatmaps
- **Data Analysis** - Comprehensive analysis of species diversity, temporal patterns, and habitat usage
- **Hypothesis Testing** - Statistical analysis of biodiversity hypotheses with confidence intervals
- **Project Recommendations** - AI-powered suggestions for art installations based on data insights
- **Real-time Filtering** - Dynamic data filtering by time range, species type, and location
- **Export Capabilities** - Export analysis results to CSV and other formats
- **Responsive Design** - Mobile-friendly interface with Tailwind CSS
- **Accessibility** - WCAG 2.1 compliant with keyboard navigation support

## Technology Stack

- **Frontend Framework**: React 18 with TypeScript
- **Build Tool**: Vite
- **Styling**: Tailwind CSS
- **Mapping**: Leaflet with React-Leaflet
- **Charts**: Recharts
- **Icons**: Lucide React
- **Testing**: Jest + React Testing Library
- **Code Quality**: ESLint + Prettier

## Getting Started

### Prerequisites

- Node.js >= 18.0.0
- npm >= 9.0.0

### Installation

```bash
# Clone the repository
git clone https://github.com/FriendsCoin/Purcari.git
cd Purcari

# Install dependencies
npm install

# Start development server
npm run dev
```

The application will be available at `http://localhost:3000`

### Building for Production

```bash
# Type check
npm run type-check

# Run linter
npm run lint

# Build the project
npm run build

# Preview production build
npm run preview
```

## Project Structure

```
purcari-biodiversity-dashboard/
├── src/
│   ├── components/          # React components
│   │   ├── common/         # Reusable UI components
│   │   ├── dashboard/      # Dashboard-specific components
│   │   ├── map/            # Map-related components
│   │   ├── projects/       # Project recommendation components
│   │   └── analysis/       # Data analysis components
│   ├── hooks/              # Custom React hooks
│   ├── services/           # API and data services
│   ├── types/              # TypeScript type definitions
│   ├── utils/              # Utility functions
│   ├── assets/             # Static assets
│   │   ├── styles/         # Global styles
│   │   └── images/         # Images and icons
│   └── __tests__/          # Test files
├── public/                 # Public static files
├── data (1).geojson        # Wildlife observation data
├── index.html              # Original HTML dashboard (legacy)
├── purcari_data_analysis.tsx  # Original TSX component (legacy)
├── 250918_Purcari_prelimenary_analysis_V01.pdf  # Analysis document
├── package.json            # Project dependencies
├── tsconfig.json           # TypeScript configuration
├── vite.config.ts          # Vite configuration
├── tailwind.config.js      # Tailwind CSS configuration
└── README.md               # This file
```

## Data Format

The application processes GeoJSON data with the following structure:

```json
{
  "count": 2665,
  "items": [
    {
      "id": "unique-id",
      "title": "Species Name",
      "startdate": "2025-08-16T03:32:08.000Z",
      "enddate": "2025-08-16T03:32:20.000Z",
      "geojson": {
        "type": "Point",
        "coordinates": [29.8767, 46.50326]
      },
      "properties": {
        "sensor": { "ref": "ct45" },
        "isnight": true,
        "classification": {
          "countManual": 1,
          "taxrefManual": "species-code"
        }
      }
    }
  ]
}
```

## Development

### Code Quality

```bash
# Run linter
npm run lint

# Fix linting issues
npm run lint:fix

# Format code
npm run format

# Check formatting
npm run format:check
```

### Testing

```bash
# Run tests
npm test

# Run tests in watch mode
npm test:watch

# Generate coverage report
npm test:coverage
```

## Key Features Explained

### 1. Interactive Map

The map component displays camera trap locations and observation points across the Purcari vineyard. Features include:

- Marker clustering for better performance
- Heatmap visualization of activity density
- Custom popups with species information
- Filter by species type and time range

### 2. Data Analysis

Comprehensive analysis tools include:

- **Species Diversity Metrics**: Shannon index, Simpson's index, species richness
- **Temporal Patterns**: Hourly, daily, and seasonal activity patterns
- **Spatial Analysis**: Hotspot identification and comparison
- **Hypothesis Testing**: Statistical validation of ecological hypotheses

### 3. Hypothesis Testing

The application tests several ecological hypotheses:

1. **Water Proximity → Bird Diversity**: Areas near water sources show higher bird diversity
2. **Nocturnal Mammals**: Mammalian activity peaks at night
3. **Breeding Season Peak**: Bird detections peak during May-June breeding season
4. **Forest Edge Biodiversity**: Edge habitats support higher species diversity
5. **Temporal Niche Partitioning**: Predator-prey pairs show temporal separation

### 4. Project Recommendations

AI-powered recommendations for data-driven art installations:

- **The Living Clock**: 24-hour biodiversity visualization
- **Species Network**: Interactive ecosystem web
- **Soundscape Timeline**: Audio journey through monitoring period
- **Rarity Hunt**: Gamified species collection app
- **Temporal Layers**: Particle-based seasonal visualization

## Performance Optimizations

- Code splitting for faster initial load
- Lazy loading of components
- Memoization of expensive computations
- Virtual scrolling for large datasets
- Optimized map rendering

## Accessibility

- ARIA labels and roles
- Keyboard navigation support
- High contrast mode
- Screen reader compatibility
- Focus management

## Browser Support

- Chrome/Edge (last 2 versions)
- Firefox (last 2 versions)
- Safari (last 2 versions)
- Mobile browsers (iOS Safari, Chrome Mobile)

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Acknowledgments

- **Purcari Winery** - For providing biodiversity monitoring data
- **Every1Counts** - Data collection platform
- **BirdNET** - Audio species identification
- Camera trap volunteers and researchers

## Contact

For questions or support, please contact:

- Project Repository: https://github.com/FriendsCoin/Purcari
- Email: biodiversity@purcari.wine

## Changelog

### Version 2.0.0 (Current)

- Complete TypeScript rewrite
- Modular component architecture
- Improved performance and code quality
- Enhanced accessibility
- Comprehensive testing
- Modern build system with Vite

### Version 1.0.0 (Legacy)

- Initial HTML/React dashboard
- Basic data visualization
- Map integration
- Hypothesis testing framework

---

Made with ❤️ for biodiversity conservation
