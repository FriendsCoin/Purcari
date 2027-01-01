# Le Chœur — touchscreen installation

A media-art piece for a wall-mounted touchscreen at Château Purcari, built from
the same biodiversity survey the analytics dashboard reads.

It is a **separate entry point** (`installation.html`), not a mode of the
dashboard. The two share the repository and nothing else: the kiosk bundle
carries no Leaflet, no Recharts, no dashboard code, and it boots from a 51 KB
pre-baked data file rather than parsing the 3.4 MB export.

```
npm install
npm run dev          # http://localhost:3000/installation.html
npm run build        # emits dist/index.html and dist/installation.html
```

---

## What is on screen

Eleven chapters, each a full-screen realtime composition, drawn from two surveys.
Four sound recorders made 2,649 records of 115 species, all birds, in fourteen days
between 31 July and 16 August 2025; what the screens call a voice is one of those.
Eight camera traps saw 258 animals of 15 species walk past between 29 May and
16 August; that is what they call a passage. Four birds are in both, so **126 species
in all**. The first file also holds sixteen photographs, which only chapter IV counts,
and counts apart (`points.voices`, `heard` and `tally` in `data/atlas.ts`).

Chapters II, IV, VII, X and the attract state are of the voices, V and VI of the
passages; I, III, VIII and IX put the two side by side. A figure is always given with
what it is a figure of: 115 birds, 126 species, 15 species before a camera.

| | Chapter | What it shows | Touch |
|---|---|---|---|
| — | **Le chœur** | Attract state, and the way in: one day over the vineyard, in forty-seven seconds. All 2,649 voices are asleep in the rows as points of light; as the hour of each comes round it lifts out of the leaves, the lights run together into a flock, and the flock closes into a white stork — the bird of Moldovan wine, and one of the 115 birds heard here. At dusk it comes apart again. The birds of the hour sing, one after another. | Tap, and the flock comes down onto the map; drag to look round |
| I | **Terroir** | The estate as a painting, over its real ground, and the way into everything else. A day goes by over it, from one afternoon to the next. Every mark is a circle. Eight hang by the spot where a camera stood, each with the animal that camera saw most standing in it: touching one falls to the ground there and calls up every animal it saw, sculpted, at the size of the company; where a microphone shared the post, *Entendus* turns the clearing into its listening post. Everyone has a voice: whoever is held calls, and on a filament the bird itself gathers, lands and sings. Seven more are other chapters, each where it would happen: the river’s on the river, the Red Book’s among the vines; one touch goes through. Touching the château comes up to its door, and there a drag moves the sun. With nobody at it, the map comes down by itself at one place after another, and two or three of whoever lives there step forward and speak. | Tap a circle; tap an animal to walk up to it, tap the ground to climb back; drag to look about, pinch to come nearer |
| II | **Circadien** | A clock made of birds, standing in the vineyard of the opening. Twenty-four posts in a ring, one to an hour, each as tall as its hour is loud; on each a sculpted bird that was heard in that hour, bronze until the hour comes round, then alive and singing. Everything heard sits on the wires between them, 2,649 small birds, and an hour's own take off when it faces the visitor. Sky, sun, moon and stars turn with the ring. The lowest post is three in the morning; the sun comes up at 05:49, and the two tallest, 06:00 and 07:00, stand in its first light. | Drag to turn the hours, tap a bird to bring it round, tap the one in front for another voice of its hour |
| III | **Espèces** | One old vine in the vineyard, with a shoot for each of the 126 species of both surveys. On the end of every shoot stands its animal, sculpted, or under it, if it is no climber; and it hangs a bunch with one grape for every time it was heard or walked past a camera, 2,907 in all, gold for the day and dark for the night. The vine whole is the reference; parted by group, by place or by day and night it regrows, shoot by shoot, into as many vines standing side by side. See *The vine and its shapes*. | Tap a bird, or its grapes: the vine brings it round, the sky goes to its hour, it sings, and the three species that keep the same hours are carried to it. Drag to turn the vine; pick another shape; on phones, tilting the device leans the shoots |
| IV | **Flux** | Seventeen days, seventeen boats, coming down the river from the house. The mast of each is an old vine, and on its branches sit the animals that were heard or photographed that day, sculpted: one on the first night, sixty-three on 5 August, one on each of the last three days. Five lanterns hang over the side, one to a post, as bright as what it noted; every one of the 2,665 detections is a flame on the water at its own minute, and the sky is the sky of the place on the river. | Pull the river to change the day; tap a passenger and it comes forward and sings; put a lantern out, by itself or by its name under the text, and whoever only that post noted goes with it; tap a boat further up and it comes; tap the water for rings |
| V | **Chevauchement** | Two *horas*, the ring dance of this country, on two round floors before the house. The road between them is the edge of the night: on its left hand it is dark, on its right it is day, from the grass up to the sky. Seven mammals dance in the one and nine birds and a dog in the other, and everybody holds, on a garland, somebody the camera traps found keeping the same hours. Of the 41 bonds among the eighteen species none reaches over the road; the fox walks on it, and has nobody's hand. See *What Chapter V is made of*. | Tap an animal: it climbs into a tub of grapes, those who share its hours dance round it, the closest nearest, and the hour of the whole land becomes theirs. Tap a second, and the two show what they are to each other; for a boar and a pheasant the light goes from one to the other and they are never awake together. Drag to push the night over the land |
| VI | **Passages** | The road comes down from the house through the vines, and on it walks the whole camera-trap survey: 258 animals, one after another in the order the pictures were taken. Whoever reaches the camera is photographed, under the sky of that very minute. Between one date and the next goes a small moon with the face the real one had that night. | Pull the line to run the summer forward or back; tap an animal and it comes to the front, tap it again to hear it; keep only the night, the day, or its own kind |
| VII | **La traîne** | The cellar of the house, where every voice is a bottle of wine. Each of the 115 birds has as many bottles as it was heard times: a cask for the common ones, with the number chalked on its head and the animal sitting on it, loose bottles on the ledge for the rest. Eight casks hold half of everything. Then the vault runs on, the casks shrink, and it opens on a round hall with twenty-nine birds in it, one bottle each: those heard exactly once. Beyond its gate are the vines and the house, and before the gate an oak board on three casks, for the glasses. | Tap a cask and its voices fly up as sparks, laid round a day. *Les verres*: the eight most heard birds, each on the rim of its own glass; run a finger over the rims, or several fingers, and the glasses ring and the birds sing. Tap a bird in the hall and its one bottle is poured into a glass, the one voice rises out of it, and the sky outside goes to that hour. *À l’aveugle*: three shadows in the wine, one song, whose is it; the one that sang comes up and sits on the rim |
| IX | **Méthodes** | One glade at night, an old oak, and a line of light down the middle. To the left of it is the glade as the microphone has it: dark, and lit only by the rings of sound that go out from whoever sings. To the right, as the camera has it: silver, and lit by its flash. Whoever an instrument noticed is in colour on its side; whoever it missed is a shadow. Thirty birds in the boughs and on the grass, eleven mammals; four species keep their colours on both sides. | Drag the light anywhere; tap a bird and it comes to the stump and sings its score into the recorder, which grows surer of it; tap a mammal and it is photographed, tap again for its next picture; tap either instrument to have the whole glade its way |
| VIII | **Livre rouge** | The Red Book of Moldova, several metres across, lying open in a clearing of the vineyard before the house. It is a pop-up book. On every spread a place stands up out of the page in painted card — a pond, a cliff under the moon, the loft of a barn, a bare shore — and in the middle of it an animal as an engraving, cut out round its edge. Thirteen silk bookmarks hang over the front, the colour of how threatened each animal is. The thirteenth is at the last spread: a dark screen with the other forty-four animals of the national list cut out of it and a light behind. They were not met here, and a hole is all there is of them. Untouched, the book turns its own pages. See *What Chapter VIII is made of*. | Pull a page over with a finger, or tap its side of the book; tap a bookmark to open the book there; tap the animal and it fills out, takes its colours and sings; tap a hole in the last screen and its animal comes forward as light, with where the book says it lives |
| X | **L’appel** | A nai, the pan flute of Moldova, hangs between two posts of the trellis, with the vineyard and the house behind it. Over the vines goes a day: a flock to a species, a bird in it to every time it was heard, rising in the east at its own hour and setting in the west. Call one of the fifty-nine and its flock comes down and closes into the bird itself, sculpted and in its colours; it perches on the canes and **sings its own song**, on a synthesiser, and every note leaves as light through the cane of its pitch. Every bird called is counted. Untouched, the chapter walks through the day from one bird to the next. | Tap a flock to call it; drag the sky to turn the day; slide along the canes to play them, and the bird answers; on a phone, tap *Capteur* and turn about: the day is then all the way round |

### The opening

`ChorusScene.ts` holds the day and the flock, `chorusLand.ts` everything under
it. The land is one full-screen triangle: sky, sun, moon, clouds, and vines in
ray-marched rows, so there is no geometry to load before the first picture. Chapters
III and X stand in the same land.

- `CLOCK` is the day as seconds against hours. Dawn and dusk are given the time;
  noon and midnight are hurried through. `hourAt` runs a monotone curve through
  it, so the hour never goes backwards and the day joins on to the next.
- Every detection is one spark and three brush marks of the bird. They wake in
  the order of their hour, counted from four in the morning, and a spark
  brightens at its own minute and when its species is the one singing.
- A touch starts `uFall`, and 1.7 s later the scene asks for the map. The engine
  only honours that from the chapter on screen: one that is fading out still
  runs, and must not overrule a chapter picked in the meantime.
- **The château is imagined.** A long house with a tower on the ridge stands for
  the real one, which nothing in the survey data describes. Redraw `house()` from
  a photograph when there is one.

### The call: the nai, the day over it, and what it plays

`nai.ts` is the instrument: twenty canes, long on the left and short on the right, in
two straps of needlework. Everything is measured in the radius of the bird on it, so a
phone and a wall need one number. Each cane stands for a pitch, in even steps of the
octave over everything the birds here sing, and a note goes up as a breath of light from
the one it belongs to; a slide is split among the canes it crosses. A bird that was
modelled on a branch has that branch laid along the mouths of the canes.

Played by hand, the canes are tuned to the mode of a doina, the minor with its fourth
raised (`naiSound.ts`), and the bird waits until a second after the last note before it
answers.

`callFlocks.ts` hangs the sky twice. Seen from the vineyard it goes round overhead, and
the hour is at the sight; through a phone it stands still, all the way round, and the
visitor turns. `uTall` is which of the two it is. In it are the 59 species listed
in `data/singers.ts`; the other 56, 149 of the 2,649 voices, have no flock of their own.

Through a phone it has to know which way the device is pointed. `deviceorientation` reports three angles that are a recipe,
not three directions: with the phone upright, `alpha` alone jumps by tens of
degrees while the hand moves by three. `engine/gaze.ts` follows the recipe
through and reads the direction it ends at — yaw, pitch and roll, exact in any
grip and any screen orientation. How the phone is held when the sensor comes on
counts as looking where the sight already was, so aiming is relative and never
depends on true north.

`engine/motion.ts` is the one conversation about the sensor, shared by every
chapter. It handles a browser that simply reports, iOS, which asks and only from
inside a gesture, and a page shown inside claude.ai, where the artifact declares
the `motion` capability, the visitor is asked once and the page reloads — the
chapter reopens where it was. A second of silence after asking means there is no
sensor, and the chip goes away. Where there is none, or it is refused, a finger
does the same job.

The hours are laid out in `scenes/callSky.ts`, and not as on a clock face: two birds in
three have their mean hour between seven and two, so the day is stretched where there is
more to hear, and the birds are then eased apart to about twenty degrees so that one can
be aimed at without its neighbour answering. On average a bird hangs within an hour of
its own mean hour.

**Nothing here is a recording.** The survey kept detections, not audio; the
repository holds no sound files. `engine/songs.ts` holds one score per species,
written by hand from the way that bird is described singing — the cuckoo's
falling third, the chaffinch's run-up and flourish, the woodpecker's drum — as
pitches, lengths, pulses and breath, and plays it on oscillators and filtered
noise. The light that leaves the canes is drawn from the same score. They are
imitations made by ear for a show, not reference material, and the chapter says
so under every bird: *chant imité au synthétiseur*. That line is not decoration;
a synthesised call passed off as a recording would be the one lie this piece
cannot afford.

To add a singer: sculpt it, write its song, and list it in `data/singers.ts`.

### Inside a station

Touching a recorder in Chapter I does not frame it — it falls to it. The map's own
altitude keeps going down to about a hundred metres, the tilt comes up with it,
and the recorder's own record unfolds on the ground it actually stands on:

- **twenty-four spokes** engraved around the microphone, one per hour, their
  length that station's own count for that hour — not the survey's. A third of
  what ct48 heard is of the night, and about a tenth at the other three;
- **a filament for every species it heard**, standing at the hour it sings (the
  same clock as everywhere else, so the dawn chorus gathers on one side and the
  owls on the other) and as tall as the log of its count here;
- the station's plume of detections, stepped back so the instrument reads.

The instrument is about a hundred and ten metres across, which is the clearing a
recorder listens over rather than a diagram floating in space. Touching a
filament opens that species **as this station heard it** — and the sparkline is
its hours *here*, which is the whole reason to stand at a post: the night heron
at the ponds is a bird of one in the morning. The eye comes down to the filament, the
bird gathers on the end of it, sculpted, and sings; another filament, and it is another
bird.
The species carries over to the other chapters like any other selection.
Anything that is not a filament is the way back up to the map.

### The map with nobody at it

`stroll` in `TerroirScene.ts` does what a visitor would. After a while without a hand
(`PATIENCE`) it goes down at a camera, two of the animals there step forward and call
(`SPEAKERS`), and it comes up and goes on to the next; every third stop is a recorder
and three of its birds. `itinerary` has the order: the places that saw the most species
first. A touch ends it at once and leaves the visitor where they are.

`estateVoice.ts` is the one voice on the map. Whoever is looked at is heard, and
whoever was being heard stops.

### The vine and its shapes

Chapter III is one vine with 126 shoots, and nothing in it is only decoration:

- **A shoot is a species.** The trunk is nothing but the shoots laid together, so
  a vine is as thick as the number of species in it.
- **A grape is a meeting**: a voice, or an animal that walked past a camera. Gold if it
  was between that day's sunrise and sunset, dark if not. A greenfinch hangs 255 of
  them, thirty species one.
- **An animal is a sculpture** from *The bestiary*.

`data/kinds.ts` puts the two surveys together, by scientific name. The sixteen pictures
in the first file are left out of it, because the cameras' own record has them already,
and with them *Inconnu*, two photographs nobody could put a name to. A recorder and a
camera on the same post are one place.

The whole vine is the reference. It comes apart three ways:

| | a vine for each | what it shows |
|---|---|---|
| **Ensemble** | — | the reference: everyone who was met |
| **Groupes** | group | the birds of field and wood are 76 of the 126, the mammals eleven; the birds of prey of the day are two |
| **Lieux** | post | each species grows where it was met most; 78 were met in several places. CT43 is nobody's first choice and has no vine. The vines stand in the order the posts do, the north at the back |
| **Jour et nuit** | half of the clock | 102 species of the day, 24 of the night: most of what was met of them falls between sunset and sunrise. The tawny, scops, little and eagle owls are there, with the nightjar |

`vineLayout.ts` grows the shapes once, on load: for each, thirty points and a
girth along every shoot, about the foot of its own vine. All of it goes into one
texture. A shoot's way from one shape to the next is worked out in the vertex
shader (`speciesVine.ts`, `shootAt`), and again on the CPU for the hundred or so
points that animals, labels and taps need. The two have to agree, so a change to
one is a change to the other. The change runs through the vine as a wave, each
shoot a little after the last, with its animal flying alongside.

The camera finds its own place for each shape: `frameFor` tries distances until
every vine is inside the part of the frame that the text and the chapter list
leave free, so a new shape, a phone and a tall panel need no numbers of their own.

When a bird is called from a vine at the back, the vines standing in front of it
fold into the ground until it is let go (`inTheWay`).

*The same hours* is measured: the cosine between the hourly counts of two
species, each blurred by an hour. Only species heard five times or more are
offered as company, and a species heard once is said to have been heard once.

Untouched for fourteen seconds the vine begins to go through its shapes by itself,
twelve seconds each, with one bird after another singing.

### A note on what the piece is

It is a show. It is meant to be beautiful and legible to somebody holding a glass
of wine, not to be a report — so it **selects**: the striking hour, the twelve
species that carry a status, the four that both instruments found. That is
curation, and it is allowed.

What it never does is state something that is not in a source. The distinction
matters and it is cheap to hold: choosing which true things to show is editing,
and saying an untrue one is a different act entirely — on a wall, under the
estate's own name. So the caveats live here and in the code, the credit lines
name the sources on screen, and nothing on screen is a claim the data cannot
carry.

### What Chapter VIII is made of, and what it deliberately does not claim

Two lists, joined to the survey by `npm run status`. Neither is written from
memory; both ship as snapshots in `scripts/sources/`, each carrying its own URL
and retrieval date, so the build needs no network and the provenance travels
with the data.

| | source | what it gives |
|---|---|---|
| global | Wikidata SPARQL (`P225` taxon name, `P141` IUCN category), retrieved 7 Aug 2026 | scientific name and IUCN Red List category for every vernacular name in both surveys |
| national | *Cartea Roșie a Republicii Moldova*, transcribed from the tables on Romanian Wikipedia, retrieved 7 Aug 2026 | category (CR/EN/VU) and known Moldovan range for 39 birds and 14 mammals |
| names | Wikidata SPARQL (`rdfs:label @fr` on the taxon matched by `P225`), retrieved 9 Aug 2026 | French vernacular name for every species on that national list, so the book can be read on a French panel |

The result is twelve species found: three critically endangered, four endangered,
two vulnerable, three near threatened. Eight are on the national list — including
the whooper swan, the eagle owl and the barn owl among the recordings, and the
pine marten and the wildcat on the camera traps. Four are on the global one, of
which the only one that is genuinely common here is the **European turtle dove**,
globally vulnerable, 54 detections.

**The chapter shows the whole book, not only those twelve.** The transcription has
52 entries: 39 critically endangered, 9 endangered, 4 vulnerable. Eight have a spread
of their own, with the four of the global list after them, in the order of how
threatened they are. The other forty-four are the holes of the last spread
(`missing.ts`), and touching one gives what the book gives and nothing more: the
name, the category, and the range as the transcription has it, shortened to one
sentence. “Not met yet” is meant literally. Two instruments listened and looked for a
summer, and that somebody was not noticed is not proof that it is not there.

**What is in a spread.** The page carries the Romanian name as the national book has
it, the Latin, the stamp of the category, and the animal's own twenty-four hours as
the survey recorded them. The hour of the whole land behind is one at which it was
really met. The scenery is a composition: where such an animal lives, not where the
post stands; the distance in the readout is the real one, from the house to the
nearest post. The sentence under the name says why it matters in general (what it
eats, what it builds, how many are left) and is common natural history, not a finding
of this survey; where it quotes the survey it quotes the counts.

**How the book is made.** Everything is cut in code. `paper.ts` is the scissors: an
outline, two tones and a kind of brushwork go in, and a piece of card on a hinge comes
out, with a bevelled edge for the lamp to find. `popups.ts` has the twelve places made
with it. `book.ts` is the block of pages, the cover, the leaf that turns (it bends as it
goes, and its near corner leads), the bookmarks, and one lamp with a real shadow map,
so a board throws its shadow on the boards behind it and on the page. `creature.ts`
draws an animal of `paper` with the same dabs as the living one: flat, in brown ink on
cream, each by its own middle tone so that a pale owl and a dark cat are both drawn; as
it wakes the dabs take their depth and their colours back. `lantern.ts` is the last
screen and the light through it, `silhouettes.ts` the outlines on it and on the
bookmarks, `ink.ts` the lettering, `lawn.ts` the clearing, `paperSound.ts` the page.

### The bestiary

One hundred and thirty species: every one either survey put a name to, the three more
that only the matrix of chapter V knows, and the white stork of the opening once more, in
flight. The boat of chapter IV (`boat.mjs`) and the tub of chapter V (`tub.mjs`) are in
the same file, because they are painted and lit the same way. They are modelled in code, in
`scripts/bestiary/species.mjs`, `birds.mjs` and `rare.mjs`, as clay — tapering limbs and masses blended with a
smooth minimum — with a coat painted on by a function of where on the body a point
is. `npm run bestiary` covers each surface with brush dabs (position, normal, the
way the coat lies, colour, how far it turns with the head or the tail), shuffles
them so any prefix is a coarser version of the whole, and writes
`public/installation/bestiary.bin` (143 sculptures, 444,055 dabs, 16 bytes each) with its index in
`src/installation/data/bestiary.json`. The run is seeded; it takes about two minutes, and
`npm run bestiary -- 'Strix|Otus'` re-fires only the species that match.

`scenes/creature.ts` draws them: opaque strokes, lit in the vertex shader, hiding
one another, so an animal has a far side. They breathe, look about and move their
tails. Sizes keep their order but not their proportion — a horse is fifteen times a
robin, and at true scale one of the two is not on the screen.

They also walk. The sculptor marks every dab of a leg as fore or hind when it bakes,
and the index keeps the height of the shoulder and the hip; `walk(advance, effort)`
swings each leg about its joint by the ground actually covered, so a foot that is down
stays where it is, forwards or back. Hares and martens bound instead. Nine animals that
were sculpted on a perch or sitting have a second figure for the ground, on their feet.

The camera survey files the estate's dogs as *Canis lupus*. They are sculpted, and
named, as dogs.

Two transcription details are handled explicitly rather than silently. Two
entries carry a spelling variant — *Aquila chrysaetus* and *Mustela eversmanni* —
and the accepted spelling that matched Wikidata is kept as `accepted`. One entry,
*Circus macrourus*, carries no category in the published table (its range note
reads "last reported in 1962"), and is left off the rings rather than assigned
one.

**The national layer under-reports and the chapter says so on screen.** The
transcription carries 39 birds against the third edition's 62, and 14 mammals
against 30. A species shown without a national category may simply be missing
from the transcription — never the other way round. Replace
`scripts/sources/redbook-md.json` with the official annex and rebuild; nothing
else changes.

Two guards are worth keeping:

- **Matching by vernacular name needs a class check.** Matching French names
  against Wikidata put *Renard* — the atlas' red fox — on *Alopias vulpinus*, the
  thresher shark, which is called *renard de mer* in French. Every match is
  therefore required to sit under Aves or Mammalia, and that one is dropped.
- **A category is a claim about a species; a detection is a claim about three
  seconds of audio.** They are not the same claim, so the chapter draws the
  second one too. Every acoustic species carries the BirdNET scores behind it,
  and the column is drawn loose in proportion to how low they are: the turtle
  dove is 54 records at a median of 0.93, the barn owl is 14 at 0.57, and the
  single booted eagle — nationally critically endangered — is one clip at 0.97
  and nothing else in seventeen days. Camera records carry no score at all,
  because a person identified them from a photograph, and are drawn firm.

Nothing in the export sits below 0.50: that is where the threshold was set, and
the median of all 2,649 scored detections is 0.71.

### What Chapter II is made of

`CircadianScene.ts` holds the turning, the birds and the singing; `birdClock.ts`
the posts, plates, wires and the flock. The land under it is the opening's
(`chorusLand.ts`), seen from higher up, with `summer()` over it: the opening
hurries through the middle of the day, and this chapter stands in it.

**The recorders listened for the first ten minutes of every hour.** All 2,649
voices fall in minutes 00 to 09. So an hour's post stands on the hour,
not at half past, its sky is the sky at the top of the hour, and the stretch of
wire around it is those ten minutes strung out, each detection at its own. The
voices of 05:00 were all heard by ten past, forty minutes before the sun, and
those of 06:00 are the first of the day.

**Post height, wire height and the number of birds on the wire are the same
number**: the detections of that hour. The birds on the wire that turn gold are
the hour's detections of the species on the post.

**The bird on a post was heard in that hour**, and the chapter says how often. A
strict ranking would put the same three finches on most of the day, so where
there is no clear leader the post goes to somebody else from the hour's list;
`castHours` throws if a name in `WATCH` was not recorded in its hour. Tapping the
bird in front goes on through the list, commonest first.

The sun is NOAA's solar equations for the middle of the survey, 05:49 to 20:24.
The seventeen days move sunrise by twenty minutes, less than the width of the
lamp that marks it on the wire. The figures below do not use it: each detection
is measured against the sunrise of **its own day**.

| | detections | share |
|---|---|---|
| before sunrise | 225 | 8.5 % |
| in the four hours after it | 892 | 33.7 % |
| after sunset | 115 | 4.3 % |

Seven voices in eight are sung by daylight, and a third of them in the four hours
after sunrise. The two loudest hours of the whole survey are the first two of the
day, 06:00 (221) and 07:00 (238); an hour earlier there were 92, more than a
quarter of them one bird, the nightjar. It is the nightjar that closes the day as well: of the 46
voices of 21:00, twenty are its own.

Earlier versions of this page said the opposite, that the chorus is over before the
sun is up. That was the recorders' clock: see *Timestamps*.

The moon is there for the light of it. It is full, as it was on 9 August, but it
crosses on the hour and not on an almanac.

### What Chapter I is made of

A painting of the estate as it lies. `data/estate.ts` is a map of it traced by hand:
every vineyard block with the way its rows run, the fields, woods, ponds, roads and
houses, the Dniester and the five wind turbines on the plateau. Everything that is in
the picture is there because it is on that map, except the château's own shape, which
is imagined.

| file | what it does |
|---|---|
| `estateRelief.ts` | the ground: the SRTM elevations, and which kind of field lies where |
| `estatePaint.ts` | paints the fields once, brush stroke by brush stroke, into a texture |
| `estateGround.ts` | lays the painting over the ground, with the shade of trees and houses, the ponds and the ring on the lawn |
| `estateGrove.ts` | the trees and the rows of vines |
| `estateHamlet.ts` | the village, the cellars, the turbines and the château |
| `estateSky.ts`, `estateLight.ts` | the sky and the light, which the whole painting shares |
| `estateMarks.ts` | the circles: cameos, needles, dials and signs |
| `estateVoice.ts` | who is speaking |
| `estateLayout.ts` | finds each circle a place |

**What is true and what is arranged.** Places are true: nothing was moved on the map.
Heights are three times what they are, and the far end is tipped up toward the visitor,
as painters of panoramas have always done it; seen truly, the plateau would be a line,
and two of the eight cameras stand on it. The house is drawn several times larger than
its neighbours, because it is the landmark.

**The circles find their own room.** Some of the cameras stood three hundred metres
apart, which from over the village is less than a fingertip. So a circle hangs off to one
side of its spot, on a needle that shows where the spot is, and `arrange` tries
directions and lengths until no circle or name touches another, the house or the type.
It is given the type as it stands on the screen (`keepClear` in `engine/Scene.ts`), so a
new language, a new hint or a new panel needs no numbers of its own; only the viewpoint
is chosen by hand, in `VIEWS`. A chapter that could hang in more than one place lists
them all in `GATES`, the best first.

Names on the picture that are marked `shy` are not written where they would run over
another or over the type. On an upright screen the animals of a post are seen from as far
back as it takes to fit them between the hint and the title.

This is the third Chapter I. The first was a landform with seven times the height, which
made a cliff of a gentle slope; the second was an aerial photograph, which was exact and
looked like nothing else in the piece. The elevations are quoted in the readouts as they
are:

| Station | Elevation | Voices | Species |
|---|---|---|---|
| ct45 | 157 m | none, 9 pictures | 4 |
| ct48 | 142 m | 257 | 52 |
| AU-03 | 91 m | 605 | 75 |
| **ct47** | **27 m** | **1 079** | **62** |
| **AU-05** | **35 m** | **708** | **69** |

The two recorders at the bottom of the drop logged more than the other two and
ct45 combined — ct45 had only a camera, and its nine records are pictures — and every heron, bittern, little bittern, crake, swan and crane in the
dataset came from them.

The map also **corrected the story**. ct47, the recorder that logged more than
any other, does not stand on the Dniester floodplain three kilometres north, as
the elevation model alone had suggested — it stands at the **two ponds in the
estate park**, about 120 m from the château. That is where the herons, bitterns,
crakes and little bitterns come from. The richest listening point in the survey is
on the château's doorstep.

Château Purcari itself is at 46.5295 N, 29.8719 E, from OpenStreetMap, which lands on
the manor range beside those ponds.

**Credit.** The map was drawn over Esri World Imagery (Esri, Maxar, Earthstar
Geographics), and the footer says so. The imagery itself is not in the repository.

Two ideas run through all eight so a visitor keeps their bearings: **midnight is
up and hours run clockwise** everywhere a clock appears, and **colour always
means ecological guild** (the legend in the footer is the only key needed). The
two camera-trap chapters have no guilds to colour by, so they swap the legend for
wild mammals / birds / domestic animals — and they use the same three hues as
each other, because they are the same fifteen animals.

A species picked in one chapter stays picked in the next. The selection is a
French vernacular name held in `engine/selection.ts`, which is the only thing the
three datasets have in common; a chapter that has never heard of the animal simply
opens unselected. Holding the red fox in VI and walking to V is the intended way
to read the two camera-trap chapters against each other.

### What Chapter V is made of, and where its numbers come from

Chapter V is the only one **not** built from `data.geojson`. It comes from the
Every1Counts analysis deck covering ten months of camera-trap data (June 2025 –
March 2026) — a different survey, a different method, and 18 species that barely
overlap with the 115 acoustic ones.

Because it is a different dataset, the overlay says so: chapters can set
`period`, `source` and `legend` on their readout, and this one overrides the
masthead dates, the footer credit and the guild legend. No chapter is ever
labelled with another chapter's provenance.

The deck ships the correlation matrix as a **rendered heatmap, not as numbers**,
so `scripts/extract-overlap-matrix.mjs` reads the values back out of the pixels.
That is a last resort, and it is only defensible because the encoding is fully
determined and independently checkable:

- the plot uses the ColorBrewer **RdBu** ramp with the scale pinned to [-1, 1]
  (the legend is labelled 1 / 0.5 / 0 / -0.5 / -1), so colour to value is a
  lookup rather than a judgement;
- every cell on the leading diagonal must come back as exactly **+1**;
- the matrix must be **symmetric** — rho(i,j) and rho(j,i) are sampled from two
  different pixels and have to agree.

All three run on every extraction and the script exits non-zero if any drifts.
On the current deck the symmetry error is **0.000** and the worst colour sits
22.7 units from the ramp, giving roughly ±0.02 on each value — far finer than
anything the chapter draws. **If the raw correlation table ever becomes
available, delete this script and use it.**

Which side of the road a species dances on is not a design choice either. It is the
sign of the dominant eigenvector of the matrix, recovered by power iteration
(`overlapAxis`), and it separates the community by itself:

```
Sanglier  Blaireau  Chacal  Mulot  Lièvre  Chat  Chevreuil  Renard | Grive  Pinson …
   -0.31    -0.30   -0.29  -0.22  -0.21  -0.15    -0.13    -0.01  | +0.08  +0.16
   \___________________ mammals _______________________/          \____ birds ____/
```

Seven mammals at one pole, nine birds at the other, the **red fox at almost exactly
zero**, and the dog among the birds, whose hours it keeps. The strongest bond in the
matrix is blackbird/pheasant +0.93; the widest gaps are pheasant/wild boar and
badger/pheasant, both -0.85.

**The hands.** `hora.ts` calls it a bond when two rhythms correlate by **+0.3 or more**
(`HOLDS`), and says so in the footer. That makes 41 bonds, 15 on the night's side and 26
on the day's, and none between the two. In both sets there is an order in which the ring
closes with a bond at every joint; `close()` looks for the one whose weakest bond is the
strongest. The weakest hand of the night is cat/boar, +0.31, and of the day
chaffinch/dog, +0.33. The fox's best is the chaffinch, at +0.23: it has no hand to hold.
The threshold is a choice, and the only one: raise it to +0.35 and both rings break, lower it to
+0.2 and the fox is let in, and the hare takes the song thrush's hand over the road.

The sentences on two animals together go by the same number: from +0.7 inseparable, from
+0.3 hand in hand, down to -0.3 by chance, down to -0.7 each its own hour, below that
night and day. They speak of rhythms over the day, not of meetings: a correlation does
not say that a boar and a pheasant were never in front of the same camera.

**The clearing.** `clearing.ts` lays the two floors and the road, and draws them once into
a small map for the land shader (`chorusLand.ts`, `SPLIT`), so that no vine stands in
front of a dancer. Whether a place lies in night or in day is asked in two languages,
`Clearing.daylight` and the shader's `daylight`: they must agree, or an animal stands in
a light the ground under it is not in. `uShare` pushes the edge over the land, from all
day (-1) to all night (1).

### What Chapter VI is made of

The camera-trap export: 350 records from 8 traps, 29 May to 16 August 2025, 15
species. They are 242 passages of 258 animals (thirteen passages are of more than
one). Seventy of the eighty days carry a passage; the other ten are kept as the
empty nights they are, because nothing walking past a lens is data too.

**A picture and its film are one passage.** A trap takes a picture and, eleven
seconds later, a film. Until 29 June the export lists the two apart, and stamps the
film two hours after the picture, four at CT41. So 108 of the 350 records tell again
what another has told: 104 to within three seconds of that gap, and four where a burst
was cut differently in the two but the same species stands before the same trap within
the minute. `scripts/build-passages-atlas.mjs` keeps the film and the larger of the two
counts. In one pair the picture was read as a fox and the film as two jackals (CT48, 13
June, 23:35); the film's reading stands.

**The films have the right clock.** At the pictures' hours pheasants walk at 03:40 in
the dark and a badger is out an hour before sunset. At the films' every badger passes
between sunset and sunrise and every pheasant by day. Everything that only has a
picture's time, which is all of it after 29 June, is moved onto the films' clock: two
hours on, four at CT41. What is not certain: whether CT41 was still four hours behind
in its last five records, and whether the 48 records of the first month without a twin
are all films, as the sun suggests.

**The line.** `procession.ts` puts the 242 passages in the order of their timestamps
and gives each the length of road its animals need; a group walks as a group, as many
as were counted. The eighty midnights stand between them as moons (`moonlets.ts`), and
the phase is reckoned from the date (`data/moon.ts`). A night nobody passed is a moon
with nobody behind it, because nothing walking past a lens is data too: by August they
follow each other almost alone. When only a kind, the night or the day is kept, the
others step off the road and the ranks close.

**The road.** `road.ts` lays an S from the gate to the visitor's feet, and draws it once
into a small map that the land shader reads (`chorusLand.ts`, `ROAD`): where the vines
stop, where the verge is, where the wheels ran. The eye does not move; they do.

**The hour.** The sky, the crickets and the light on the coats are those of the picture
being taken. Sunrise and sunset are computed per day with NOAA's solar position
equations (`data/solar.ts`), and the clock of the painted sky is stretched to fit, so
an animal that passed ten minutes before its own sunset passes here in daylight.
“After sunset” in this chapter counts by that same sun (59 %); the `nightShare` of the
export, which Chapter I quotes as “at night”, counts a fixed 21:00–05:00 (56 %).

**The camera.** Flash, brackets and the stamp under them are the chapter's own; the
flash is kept to less than two a second and is a third as strong by day, when the traps
work without one. The calls are played on a synthesiser (`engine/songs.ts`), and the
source line says so.

```
npm run bestiary   # sculpts the animals  species.mjs -> bestiary.bin (6.78 MB)
npm run single-file # the whole piece as one page -> dist/le-choeur.html (after build, which empties dist)
npm run passages   # camera traps  20251110_100018.csv -> passages.json (14 KB)
```


### What Chapter IX is made of

**The numbers.** `npm run senses` joins the two surveys into `senses.json`: for each of
the 115 birds how often it was heard and its surest record, for each of the 15 species
the cameras met up to six real pictures by post, day and minute. The percentage that
climbs over the recorder and the date over the viewfinder are read from there. Pheasant,
great tit, red-backed shrike and robin are in both lists, so 126 species in all: 111 of
them would be missing without the microphones, 11 without the cameras. A dog is not
silent; « jamais entendu » means that the recordings, as BirdNET read them, hold birds only.

**The line.** `senses.ts` is one function, `seamAt()`, written once for the shaders and
once for the hand, and everything asks it which side it is on: the land (painted small
and graded afterwards by `throughBoth`), the oak and every mark of every animal
(`senses` in `creature.ts`; the other chapters leave it off and are unchanged). Six
rings of sound and one flash light the picture; the flash that comes by itself keeps
seven seconds and a half between two, well below anything that could trouble a visitor.

**The glade.** `glade.ts` says who is there and where. The seats in the boughs come from
`oak.ts`; the best that this screen can show are given out first, by a list that starts
with the best-known birds, so a phone shows fewer animals and not smaller ones. A bird
that turns left is seen from its best side in a mirror (`yaw`), or the owls would sit
with their backs to the visitor.

**The song.** `songline.ts` writes the score of `engine/songs.ts` into dots, time along
and pitch up, and sends each off as it is played, 1.35 s from the beak to the microphone.

### What Chapter VII is made of

One detection is one bottle of 75 centilitres, and nothing else is scaled. A
species heard seven times or more has a cask that would hold its bottles: its
volume goes with the count, so its length and girth go with the cube root, and
the largest, for 255 detections of the greenfinch, is a barrel of 191 litres.
Below seven the bottles themselves stand on the ledge. The plan is drawn once, in
`cellar.ts`, from `atlas.json`; the brass strips in the floor lie where half,
three quarters and nine tenths of all voices are behind the visitor. The cellar is of
voices only: whoever was photographed and never heard has no bottle in it.

**119 names, not 121, and 115 birds.** The export lists 121 names. Two are one species spelled twice
(*Mésange charbonnière* and *Mesange Charbonniere*), and two are dogs entered as
« 2 Chiens » and « 3 Chiens ». `build-installation-atlas.mjs` puts them together
(`SAME`). Of the 119, foxes, hares, the dogs and the two unidentified animals were
photographed and not heard, which leaves 115 birds, 29 of them heard once.

**Heard once is not a certainty.** For those 29 the readout gives the score
BirdNET gave, from 0.50 to 0.97, because a single record rests on nothing else.
The minute of each is as recorded; all of them fall in the first ten minutes of an
hour, because that is when the recorders were on.

The vault and the hall are one full-screen triangle, traced analytically in
`cellarWalls.ts`: a barrel vault with a rib at every bay, a dome with blind arches,
stone and brick from noise, and depth written out so the casks and animals stand
in it. The candles are the only lamps. Their light is kept in a small texture as a
profile along the vault and round the hall, so a hundred flames cost the walls one
lookup, and an animal is lit by the nearest of them through `creature.lamp()`.
Outside the gate is the land of the opening (`chorusLand.ts`), painted into two
panes that cross-fade when the hour changes; with nobody called it is first light.

**The glasses** (`glassware.ts`) carry two figures. How full one is: the volume of wine
in it is to the fullest as its count is to the greenfinch's 255. How dark the wine is:
the mean hour at which the bird was heard, ranked among the eight, the palest the
earliest. They stand in the order of their counts, and the pitch of a rim goes up as
the wine goes down, as it does on a table. The glass is not a picture of glass: every
pixel of wine follows its ray in at the front of the bowl and out at the back (n = 1.34)
and looks up what it meets there in the two panes the land is painted in, so the house
stands on its head in each of them, and is the house of the hour. What the glasses
throw on the board is laid in the board's own shader. A ring is two sines a little out
of tune (`cellarSound.ts`), and is synthesised like everything else.

The songs are the synthesised ones of `engine/songs.ts`, and the note at the foot
says so. The blind tasting draws on twenty-two voices most people have heard, and
never puts two that sound alike in the same round.

### What Chapter IV is made of

**The boats.** `ark.ts` puts everyone heard on a day aboard its boat: 118 named kinds
over seventeen days, 599 passengers. A species keeps its seat from boat to boat, so its going
and coming can be seen. Small birds sit on the branches of the vine, waders on the rail,
large birds and mammals on deck, woodpeckers on the trunk; swan and eider swim
alongside. A voice BirdNET could not name is counted among the voices and is not
aboard. The hour of a boat is the hour of its day with the most detections. The arms of
the vine are written twice, here and in `scripts/bestiary/boat.mjs`: they must agree.

**The lanterns.** One to a post, in the order the atlas lists them, as bright as the
square root of what it noted that day. The last three boats carry a hare, a fox and a
hare: by then only the cameras were on. Put out by hand, a post takes with it whoever
nobody else noted: on 7 August AU-05 was alone in hearing twenty species.

**The river.** `river.ts` lays the course and draws it once into a small map for the land
shader (`chorusLand.ts`, `RIVER`), and into a strip the flames on the water read their
places from. The water is painted by the shader; what floats on it is drawn a second
time through a lens turned over at the waterline (`mirror.ts`), at half size and with a
third of the marks, and broken up by the same waves as everything else.

**What it costs.** Six boats and some 350 animals are in view at once, about 230,000
dabs with the reflection. `detail` in `FluxScene.sail` is where to turn that down.

### A note on the decline in Chapter IV

The boats empty toward the end. That is the listening effort winding down, not birds
leaving the vineyard: AU-05 falls silent on 7 August, ct47 on the 9th, AU-03 on the
12th, ct48 on the 14th and ct45 on the 16th. The lanterns are there to show it, and the
text says it day by day; on 10 August, with two of them gone, AU-03 hears ten species
more than on the first whole day. Please keep that framing if the copy is edited.

---

## Interaction model

Designed for a wall panel with no cursor, no keyboard and no scroll:

- **Everything is press / drag / release.** There are no hover states anywhere.
- Chapter buttons fire on `pointerdown`, not `click` — on a panel with input lag,
  waiting for the full tap reads as an unresponsive interface.
- Up to six simultaneous touches push and light the particle fields in every
  chapter; a tap that barely moves also spawns an expanding ripple.
- A tap is projected onto the chapter's interaction plane **at the moment it is
  released**, not read from the last frame. A tap released between two frames —
  routine on a mouse, and on the panel whenever the framerate dips — would
  otherwise arrive carrying the world origin, which every chapter that picks in
  world space reads as a tap dead in its own centre.
- **`pointerup` is a release; `pointercancel` and `pointerleave` are not.** They
  end the touch and produce nothing. This is not a detail: a touchscreen fires
  `pointerout` and `pointerleave` for a finger immediately after its `pointerup`,
  because a finger that has stopped touching is no longer over anything. With
  leave wired to the same handler as up, every tap counted twice — the first
  selected, the second, a millisecond later at the same coordinates, read as a
  tap on the same thing and let it go. Nothing could be selected by finger at
  all, and a mouse, which does not leave the canvas when a click ends, showed
  none of it.
- Where something plays on its own — the clock of birds, the river of days — a
  hand **holds it**. The hour turned to stays, and its bird goes on singing, until
  nobody has touched the panel for sixteen seconds; the day tapped stays until it
  is tapped again.
- A chapter with a three-dimensional object in it separates the axes rather than
  overloading one drag: sideways turns, up and down changes the angle you read it
  from, two fingers change how close you stand.
- A flick keeps spinning after release, then the framing eases back toward a
  composed one — so a visitor who spins the camera and walks away leaves the
  piece looking intentional for the next person.
- After 75 s without a touch the piece returns to *Le chœur* on its own.
- Text selection, context menus, pinch-zoom, overscroll and tap highlights are
  all disabled. The first touch requests fullscreen if the kiosk shell has not
  already done it.

- What a hand can do in a chapter is shown, not written about: a dot that taps,
  drags or turns, and a few words (`ui/Hint.tsx`). It comes 1.6 s after a chapter
  opens if nobody has touched it, and again after 12 s alone. The defaults are in
  `ui/chapters.ts`; a scene overrides its own through `Readout.hint`, and `null`
  means there is nothing to say.

### Languages

French is the language the scenes are written in; English and Russian are put on
at the display boundary, in `ui/i18n.ts`, keyed on the French — whole strings,
patterns for the ones with figures in them, and `ui/names.ts` for the animals.
Dates, decimals and Russian plurals are handled there too, so **a sentence changed
in a scene has to be changed there as well**. Anything that slips through is
collected in the exported `untranslated` set.

The first visit takes the browser's language, English if it is none of the three;
a choice made by hand is remembered on the device.

### Type, and the picture beside it

The root size follows the panel (`max(16px, min(1.25vw, 2.22vh), …)`) and every
label is in rem, so nothing is under 11 px at 1280 × 720, and a 4K wall is the
same page three times as large.

The picture stands clear of the type through the lens, not the scene:
`ChapterBase.aside` shifts it right on a wide panel (`filmOffset`), and on a tall
one it is drawn smaller and higher (`setViewOffset`). Both live in the projection,
so picking, labels and point sizes agree with what is seen. Chapters that fill the
frame — the opening, the map, the call — set `yields = false` and look after
themselves.

### On a phone

The piece is made for a panel, but it is also the only way most people will ever
see it, so under 620 px wide — or under 480 px tall, which is a phone held
sideways — the overlay changes shape rather than shrinking:

- The **type becomes a sheet** along the bottom edge: the chapter's name over a
  scrim, and *En savoir plus* opens the note, the figures and the sparkline over
  a near-solid ground. Changing chapter closes it again, including when the idle
  timer returns to the prologue on its own. The panel layout's left column of
  type would otherwise print eight lines of French across the middle of the
  artwork, which on a 390 px screen is the artwork.
- The **chapter list becomes one scrolling rail** across the bottom, faded at
  both ends, scrolled so whatever is playing is centred.
- The masthead drops to a single line — the estate and the survey dates. The
  subtitle and the coordinates are wall-label copy.
- The road of Chapter VI is laid again for the frame: steeper and narrower on a tall
  one, with the photographed animal above the text instead of beside it.
- Chapter VII starts further back from the first casks on a tall screen, keeps the
  gate in the upper half above the type, and in the hall asks for a drag to turn
  it, since only a slice of it fits.
- Overlay anchors — the marker, the names, the hour ticks — are measured
  against the canvas rather than the window, because on a phone the two differ by
  the browser chrome.

Everything else is unchanged: same chapters, same data, same gestures. Drag,
pinch and tap already were the whole vocabulary.

### The look: phosphor trails

Four chapters render through a persistence buffer — the river of days strongly;
the opening, the clock of birds and the call gently. The scene is folded in as
`max(scene, previous × decay)` rather than added, so a moving light leaves a
cooling wake (tinted a step toward the cellar's violet as it dies) and a static
one can never charge the buffer past its own brightness, which is the classic
failure of additive feedback. The buffer is cleared on every chapter change so
no chapter wears its predecessor's wake, and the decay is framerate-corrected.
Chapters opt in through `look.trail`.

### The soundscape

Three synthesised layers, no samples, nothing fetched: a low drone whose
brightness follows the hour; a breath of filtered noise for the room tone of a
summer night; and sparse chimes on a warm pentatonic whose density and register
follow the survey's own hourly histogram — dense through the dawn chorus, a
note a minute overnight. In the opening it is handed the hour on screen
(`ambience.follow`), so what is heard swells with what is seen, and single birds
of that hour sing over it.

Browsers only grant audio from a user gesture, so the piece is silent until the
first touch — which is also correct for a panel that boots unattended. The
commissioning panel (four taps, top-left) carries the one control: *Son* toggles
the soundscape, and remembers its state for the session.

### Service panel

Four taps in the **top-left corner** within a few seconds opens a commissioning
overlay: frame rate, framebuffer size, draw calls, program and texture counts,
and the dataset the build was made from. Tap it to dismiss. This is for whoever
installs the panel — there is no other way to read a frame rate on a machine with
no keyboard.

---

## How it is built

Raw Three.js with hand-written GLSL. React renders the typographic overlay and
nothing else — it subscribes to a single readout callback and re-renders only
when the *text* changes, so the DOM never competes with the frame budget. The
selection marker is written straight to the DOM each frame instead of going
through state.

```
installation.html                 kiosk entry point
scripts/clock.mjs                      the exports' clock -> Moldovan time
scripts/build-installation-atlas.mjs   bakes data.geojson -> atlas.json
scripts/fetch-terrain.mjs              fetches SRTM       -> terrain.json
scripts/extract-overlap-matrix.mjs     reads the deck     -> overlap.json
scripts/build-passages-atlas.mjs       bakes the CT export -> passages.json
scripts/build-status-atlas.mjs         joins the two lists -> status.json
scripts/build-once-atlas.mjs           voices heard once   -> once.json
scripts/sources/                       source snapshots, each with its URL and date
public/installation/                   the sculptures of the bestiary
src/installation/
  main.tsx                        bootstrap (deliberately no StrictMode)
  Installation.tsx                shell: overlay, chapter state, service corner
  engine/
    Engine.ts                     renderer, frame loop, chapters, quality governor
    PostFX.ts                     bloom chain + composite grade (the look)
    Pointer.ts                    multi-touch, taps, ripples, inertia, idle clock
    Scene.ts                      Chapter and Readout contracts
    selection.ts                  the species held across chapters
    glsl.ts                       shared GLSL chunks
    blending.ts                   true additive blending
    palette.ts                    colours and ecological guilds
  scenes/
    ChapterBase.ts                camera rig + touch uniform plumbing
    ChorusScene.ts                the opening: a day, and the flock that is a stork
    chorusLand.ts                 its sky, vines and house, in one shader
    TerroirScene.ts               the estate: where one looks from, and what a touch opens
    estateVoice.ts                the one voice on it
    estate*.ts                    the painting of it, file by file: see Chapter I
    CircadianScene.ts             the clock of birds: what turns, stands and sings
    birdClock.ts                  its posts, plates and wires, and the survey on them
    SpeciesScene.ts               the vine of the species: who is called, and what follows
    vineLayout.ts                 the shapes it grows in
    speciesVine.ts                its wood, leaves, grapes and ground, in shaders
    FluxScene.ts                  the river of days: which boat is in front, and its lanterns
    ark.ts                        who is aboard on which day, and where they sit
    arkLights.ts                  the lanterns, and the flames on the water
    river.ts                      its course, and the map of it for the land
    mirror.ts                     the fleet, seen in the water
    OverlapScene.ts               the two horas: who is called, who comes, whose hour it is
    hora.ts                       who holds whose hand, and the step of the dance
    clearing.ts                   the floors, the road, and the edge of the night
    garland.ts                    what they hold each other by
    PassagesScene.ts              the procession: who is in front, what the camera does
    procession.ts                 the 242 passages and 80 midnights, in line
    road.ts                       the road they come by, and its map for the land
    moonlets.ts                   the small moons, the flash, the viewfinder
    TailScene.ts                  the cellar: where one stands, who is called, what is opened
    cellar.ts                     its plan: who has a cask, how large, and where
    cellarWalls.ts                the vault, the hall, the candlelight, and what is outside
    cellarware.ts                 casks, bottles, candles, and the voices as sparks
    glassware.ts                  the glasses, the wine in them, and the board they stand on
    cellarSound.ts                its room: knock, cork, drip, and the ring of a glass
    tasting.ts                    the blind tasting: which three, and which one sings
    StatusScene.ts                the Red Book: which spread, who wakes, what a finger does
    book.ts                       its pages, cover, bookmarks, lamp and shadows
    paper.ts                      the scissors: outlines into card on a hinge
    popups.ts                     the twelve places that stand up out of it
    lantern.ts                    the last spread: a light behind forty-four holes
    missing.ts                    who the forty-four are, and where the book has them
    silhouettes.ts  ink.ts        the outlines, and the lettering on the pages
    lawn.ts  paperSound.ts        the clearing it lies in, and the sound of a page
    MethodsScene.ts               the glade: where the light stands, who is called, what is noted
    senses.ts                     the line of light, and what is on either side of it
    glade.ts                      who is there, where they sit, and the ground
    oak.ts                        the tree, its leaves, its seats, and the stump
    songline.ts                   a song on its way to the microphone
    CallScene.ts                  the call: who is called, what the sky and the hand do
    nai.ts  naiSound.ts           the flute in the trellis, its light, and its tuning
    callFlocks.ts                 the flocks: in a sky overhead, and in one all the way round
    callSky.ts                    the day laid out as bearings, and what the skies share
  data/
    atlas.ts / atlas.json         the baked detections
    cast.ts                       which sculpture stands for which species
    kinds.ts                      the 126 species of both surveys, and every meeting with them
    place.ts                      a coordinate as a place in the scene; the château's own
    estate.ts                     the map of the estate, traced by hand
    terrain.ts / terrain.json     elevations
    overlap.ts / overlap.json     the camera-trap correlation matrix
    passages.ts / passages.json   the camera-trap records, one row per passage
    status.ts / status.json       the national Red Book and what the surveys found in it
    solar.ts                      sunrise and sunset of a given day
    moon.ts                       the moon's phase on a given night
    once.json                     the 29 voices heard once, and how sure BirdNET was
    senses.json                   what the ear and the eye know of each species
  ui/                             Readout, ChapterNav, Hint, Sparkline, Diagnostics
    i18n.ts  names.ts             English and Russian, keyed on the French
  styles/installation.css         overlay chrome (no Tailwind in this bundle)
```

### Rebuilding the data

Every generated file is committed, so a clone builds and runs with no network
access. None of these need running unless the area of interest or the source
data changes.

```
npm run atlas      # detections   data.geojson (3.4 MB) -> atlas.json   (51 KB)
npm run terrain    # elevation    SRTM via opentopodata -> terrain.json (17 KB)
npm run overlap -- <heatmap.png>   # chapter V matrix   -> overlap.json  (7 KB)
npm run bestiary   # sculpts the animals  species.mjs -> bestiary.bin (6.78 MB)
npm run single-file # the whole piece as one page -> dist/le-choeur.html (after build, which empties dist)
npm run passages   # camera traps 20251110_100018.csv    -> passages.json (14 KB)
npm run status     # conservation  scripts/sources/*.json  -> status.json   (20 KB)
npm run once       # heard once    data.geojson            -> once.json     (1 KB)
npm run senses     # chapter IX    both surveys            -> senses.json   (20 KB)
```

The heatmap for `npm run overlap` is the third embedded image on slide 7 of the
Every1Counts deck; extract it with any PDF tool that can pull raw images.

`npm run terrain` hits a public endpoint at one request per second and takes
about a minute.

**Timestamps.** Everything in the piece is on Moldovan time. The exports are not: the
recorders, and the pictures that came with them, run two hours behind, and
`scripts/clock.mjs` moves them before anything else is counted. So 31 July keeps one
voice and not five, and the last voice of AU-05 falls on 8 August, nine minutes after
midnight.

The birds are the evidence. As written, 178 of 949 records of strictly diurnal birds
would have been made in the dark; two hours later it is 2 of 949, and of 71 nightjars
one is heard in sunshine and not 26. The picture of a fox at “03:25” on 1 August is
flagged as taken by day. It is what comes out if a program takes the local time for that
of Paris and turns it into UTC. Earlier versions of this page took the stamps for local
time.

A few sentences and one list name an hour or a day, and have to be read again if the
data change: `WATCH` and `remark` in `CircadianScene.ts`, `REMARKS` in `FluxScene.ts`.

### Things worth knowing before editing a shader

Three details caused most of the bugs during the build, and all three are easy to
reintroduce:

1. **Blending.** Materials use `ADDITIVE` from `engine/blending.ts`, which is
   `One, One`. Three's built-in `AdditiveBlending` is `SrcAlpha, One`, and since
   every shader here already scales its colour by coverage, that preset squares
   the term — the faint structural passes disappear entirely while the hot cores
   still bloom.
2. **Point sizes** come from `pointSizeFor(worldSize, viewZ)`, a real perspective
   projection using `projectionMatrix[1][1]` and the framebuffer height. A
   hand-tuned constant instead would halve every sprite's relative size the
   moment the piece runs on a denser panel.
3. **Colour space.** The scenes render unclamped linear light into half-float
   buffers; the composite tonemaps, applies the sRGB transfer function by hand
   (`ShaderMaterial` gets no automatic output conversion), and only then grades,
   vignettes and adds grain. Grading before the transfer function makes the
   numbers mean something completely different — a 0.02 shadow lift becomes 25%
   of the visible range instead of 2%.

Three more that cost real time during the build:

4. **Anything that covers the frame must stay under the bloom threshold.** A
   full-frame layer with any brightness at all is a bloom problem — the
   five-level mip chain smears it into soft cells that look exactly like a bug in
   a particle system. The light of Chapter I ends in a shoulder for this reason
   (`finish` in `estateLight.ts`): without the roll-off a whitewashed wall in a low
   sun drives the bright-pass on its own.
5. **Animation timing runs on wall-clock, simulation on the clamped delta.** The
   frame loop clamps delta to 1/20 s so a stall cannot slingshot the motion. The
   chapter dissolve deliberately does *not* use that clamp: driving a 1.4 s
   crossfade off it stretched the transition to twenty seconds on a machine
   rendering at two frames a second — while it was drawing two chapters at once.
6. **Anything that changes per frame has to bypass the readout gate.** React only
   re-renders when the readout object's *identity* changes, which is what keeps
   the DOM out of the frame budget — but it also means anything tied to the camera
   would freeze at the value it held when the chapter was entered. The marker and
   the names are written straight to the DOM from the frame callback instead.

Also: `active`, `filter`, `input`, `output` and `sample` are reserved words in
GLSL ES and will fail to compile. And a backtick inside a shader comment ends the
template literal.

### Performance

The frame loop clamps deltas, pauses on `visibilitychange`, and runs a quality
governor that trades render scale (down to 0.55x) for frame rate when the rolling
frame cost climbs — far less visible on slow camera moves than dropped frames.
The change is made *before* a frame is drawn: resizing a canvas empties it, and
done afterwards every step sent one black frame to the panel.
The kiosk bundle is ~37 KB gzipped on top of Three.js.

---

## Verifying changes

There is no automated visual test. The build was checked by driving the built
page in headless Chromium and reading the frames back — worth repeating after any
shader change, since a shader that fails to compile still renders a black canvas
without throwing:

```js
// npm i --no-save playwright, then launch with:
chromium.launch({
  executablePath: '/opt/pw-browsers/chromium',   // or your local Chromium
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
```

Listen for `console` messages while the page loads: Three logs the full GLSL
compile error, including the offending line, before the canvas goes black. Check
both a landscape and a portrait viewport — the overlay reflows below 8:9 and the
chapter list moves under the readout.
