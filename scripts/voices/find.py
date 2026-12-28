"""
Looks for freely licensed recordings of every bird in the archive and fetches a few of
each: xeno-canto's by way of Wikimedia Commons, then iNaturalist's by way of GBIF.

    python scripts/voices/find.py <work>

Files land in <work>/files, what is known of them in <work>/sources.json. One request at a
time, and as long a pause as a server asks for; stop it whenever you like and run it again.
"""

import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
WORK = sys.argv[1]
FILES = os.path.join(WORK, 'files')
AGENT = {'User-Agent': 'bird-voices-lookup/1.0 (one request at a time)'}
# Nothing non-commercial and nothing that may not be cut.
FREE = re.compile(r'^(CC0|Public domain|CC BY(-SA)? \d)', re.I)
INAT = {'publicdomain/zero/1.0': 'CC0 1.0', 'licenses/by/4.0': 'CC BY 4.0'}
INAT_DATASET = '50c9509d-22c7-4a22-a47d-8c48425ef4a7'
OF_EACH = 4
# Where GBIF files a bird under another name.
ALSO = {'Ixobrychus minutus': 'Botaurus minutus', 'Phylloscopus sibilatrix': 'Rhadina sibilatrix'}
LARGEST = 14e6


def get(url):
    while True:
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60) as r:
                if int(r.headers.get('content-length') or 0) > LARGEST:
                    return None
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503):
                raise
            wait = int(e.headers.get('retry-after') or 60)
            print(f'  asked to wait {wait} s', flush=True)
            time.sleep(wait + 1)


def ask(base, **query):
    time.sleep(1)
    return json.loads(get(base + '?' + urllib.parse.urlencode(query, doseq=True)))


def plain(text):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', text or ''))).strip()


def commons(sci):
    """Files that came to Commons from xeno-canto, those of a handy length first."""
    r = ask(
        'https://commons.wikimedia.org/w/api.php', action='query', format='json', formatversion=2,
        generator='search', gsrsearch=f'filetype:audio "{sci}"', gsrnamespace=6, gsrlimit=50,
        prop='imageinfo', iiprop='url|size|extmetadata', iiextmetadatafilter='LicenseShortName|Artist',
    )
    found = {}
    for p in r.get('query', {}).get('pages', []):
        number = re.search(r'XC ?(\d+)', p['title'])
        if sci not in p['title'] or 'oundscape' in p['title'] or not number or 'imageinfo' not in p:
            continue
        info = p['imageinfo'][0]
        about = {k: plain(v['value']) for k, v in info.get('extmetadata', {}).items()}
        if not FREE.match(about.get('LicenseShortName', '')):
            continue
        length = float(info.get('duration') or 999)
        found[number[1]] = (abs(length - 30), {
            'key': 'x' + number[1], 'url': info['url'].split('?')[0], 'from': 'xeno-canto',
            'by': about.get('Artist', ''), 'licence': about['LicenseShortName'], 'page': info['descriptionurl'],
        })
    return [f for _, f in sorted(found.values(), key=lambda x: x[0])]


def inaturalist(sci):
    """Sounds of research-grade observations: Europeans first, one from each person, spring first."""
    keys = set()
    for name in (sci, ALSO.get(sci)):
        if name:
            m = ask('https://api.gbif.org/v1/species/match', name=name, kingdom='Animalia', **{'class': 'Aves'})
            keys |= {m.get('usageKey'), m.get('acceptedUsageKey')} - {None}
    found = {}
    for where in ({'continent': 'EUROPE'}, {}):
        if len(found) >= 2 * OF_EACH:
            break
        for licence in ('CC0_1_0', 'CC_BY_4_0'):
            r = ask('https://api.gbif.org/v1/occurrence/search', mediaType='Sound', datasetKey=INAT_DATASET,
                    taxonKey=sorted(keys), license=licence, limit=60, **where)
            for o in r['results']:
                for m in o.get('media', []):
                    name = next((v for k, v in INAT.items() if k in str(m.get('license'))), None)
                    number = re.search(r'/sounds/(\d+)\.', m.get('identifier', ''))
                    if m.get('type') != 'Sound' or not name or not number:
                        continue
                    spring = 0 if o.get('month') in (3, 4, 5, 6) else 1
                    found.setdefault(number[1], (bool(not where), spring, -(o.get('year') or 0), {
                        'key': 'i' + number[1], 'url': m['identifier'].split('?')[0], 'from': 'iNaturalist',
                        'by': plain(m.get('creator') or m.get('rightsHolder') or o.get('recordedBy')),
                        'licence': name, 'page': o.get('references') or m.get('references'),
                    }))
    first, again, met = [], [], set()
    for *_, f in sorted(found.values(), key=lambda x: x[:3]):
        (again if f['by'] in met else first).append(f)
        met.add(f['by'])
    return first + again


def main():
    os.makedirs(FILES, exist_ok=True)
    listing = os.path.join(WORK, 'sources.json')
    sources = json.load(open(listing)) if os.path.exists(listing) else {}
    species = json.load(open(os.path.join(ROOT, 'public', 'installation.json')))['species']
    for s in species:
        if s['kind'] != 'bird' or s['voice'] == 'none':
            continue
        for look in (commons, inaturalist):
            for f in look(s['sci'])[:OF_EACH]:
                name = f"{s['id']:03d}-{f['key']}{os.path.splitext(f['url'])[1]}"
                path = os.path.join(FILES, name)
                if name in sources or not f['by']:
                    continue
                body = get(f['url'])
                if body is None:
                    continue
                with open(path, 'wb') as out:
                    out.write(body)
                sources[name] = {k: f[k] for k in ('from', 'by', 'licence', 'page')} | {'file': path}
                with open(listing, 'w') as out:
                    json.dump(sources, out, ensure_ascii=False, indent=1)
                print(name, s['sci'], f['from'], f['licence'], flush=True)


if __name__ == '__main__':
    main()
