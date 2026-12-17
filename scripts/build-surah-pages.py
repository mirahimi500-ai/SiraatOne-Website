# S1_SEO_SURAH_PAGES_V1 (2026-12-17): builds the static, search-friendly Quran pages from the
# checked data in assets/data (chapters.json + sura/N.json: Quran Foundation Uthmani text and
# Saheeh International, validated by scripts/fetch-quran.ps1). Nothing is typed by hand.
#   surah/index.html                         all 114 surahs
#   surah/<name>/index.html                  one page per surah (Arabic + English inside the page)
#   ayatul-kursi/index.html                  Al-Baqarah 2:255
#   last-two-ayahs-of-al-baqarah/index.html  Al-Baqarah 2:285-286
# and rewrites the surah lines of sitemap.xml. Run from the website folder:  py scripts/build-surah-pages.py
# Virtues: only Sahih hadith with the exact reference (Sahih al-Bukhari / Sahih Muslim).
import datetime, html, json, os, re, sys

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..'))
SITE = 'https://www.siraatone.com'
TODAY = datetime.date.today().isoformat()
CSSV, JSV = '20261217t', '20261217'
AR_DIGITS = str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩')
esc = lambda s: html.escape(s, quote=True)

def load(p):
    with open(os.path.join(ROOT, p), encoding='utf-8') as f:
        return json.load(f)

CH = load('assets/data/chapters.json')['chapters']
SURA = {}
total = 0
for c in CH:
    d = load('assets/data/sura/%d.json' % c['id'])
    assert d['n'] == c['id'] and len(d['ar']) == len(d['en']) == c['verses'], c['id']
    assert all(re.search('[\u0600-\u06FF]', a) for a in d['ar']) and all(e.strip() for e in d['en']), c['id']
    SURA[c['id']] = d
    total += c['verses']
assert len(CH) == 114 and total == 6236, (len(CH), total)
BISMILLAH = SURA[1]['ar'][0]   # Al-Fatihah 1:1, exactly as in the data

def slug(c):  # keep in step with surahSlug() in assets/js/reader.js
    if c['id'] == 36:
        return 'yasin'
    s = re.sub(r"[’'`]", '', c['name_simple'].lower())
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')

SLUG = {c['id']: slug(c) for c in CH}
assert len(set(SLUG.values())) == 114

def plain(s):
    return re.sub('[^a-z]', '', s.lower())

def title_name(c):
    if c['id'] == 36:
        return 'Yasin (Ya-Sin)'
    if plain(c['meaning']) == plain(c['name_simple']):
        return c['name_simple']
    return '%s (%s)' % (c['name_simple'], c['meaning'])

def place(c):
    return 'Makki' if c['place'] == 'makkah' else 'Madani'

def ordinal(n):
    return '%d%s' % (n, 'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th'))

VIRTUE = {  # (text, reference) - Sahih only, exact references
    'kursi': [
        ('The Prophet ﷺ called Ayat al-Kursi the greatest ayah in the Book of Allah.', 'Sahih Muslim 810'),
        ('The Prophet ﷺ confirmed that whoever recites Ayat al-Kursi when going to bed will have a guardian '
         'from Allah through the night, and no devil will come near him until morning.', 'Sahih al-Bukhari 2311'),
    ],
    'baqarah-end': [
        ('The Prophet ﷺ said that whoever recites the last two ayahs of Surah Al-Baqarah at night, '
         'they will be sufficient for him.', 'Sahih al-Bukhari 5009; Sahih Muslim 807'),
    ],
    18: [
        ('The Prophet ﷺ said that whoever memorises the first ten ayahs of Surah Al-Kahf will be '
         'protected from the Dajjal.', 'Sahih Muslim 809'),
    ],
}

def tpl_head_script():  # the site's own theme/language start-up script, copied from the Quran page
    s = open(os.path.join(ROOT, 'read', 'index.html'), encoding='utf-8').read()
    i = s.find('<script>try{')
    assert i >= 0, 'theme script not found in read/index.html'
    return s[i:s.find('</script>', i) + 9]

THEME = tpl_head_script()

def page(prefix, url, title, desc, crumbs, body):
    crumb_ld = {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': SITE + u}
                            for i, (n, u) in enumerate(crumbs)],
    }
    crumb_html = ' › '.join(
        ('<a href="%s">%s</a>' % (esc(prefix + u.lstrip('/')) if u != '/' else esc(prefix or './'), esc(n)))
        if k < len(crumbs) - 1 else '<span>%s</span>' % esc(n) for k, (n, u) in enumerate(crumbs))
    p = esc(prefix)
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{SITE}{url}">
<meta name="theme-color" content="#2E7D32">
<link rel="icon" href="{p}assets/img/logo.png">
<link rel="manifest" href="{p}manifest.webmanifest">
<link rel="apple-touch-icon" href="{p}assets/img/icon-180.png">
<meta property="og:type" content="article">
<meta property="og:site_name" content="SiraatOne">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{SITE}{url}">
<meta property="og:image" content="{SITE}/assets/img/og.png">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{json.dumps(crumb_ld, ensure_ascii=False)}</script>
{THEME}
<link rel="stylesheet" href="{p}assets/css/style.css?v={CSSV}">
</head>
<body class="s1ui fx">
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap">
    <div class="bar">
      <a class="logo" href="{p or './'}"><img src="{p}assets/img/logo.png" alt="" width="36" height="36">SiraatOne</a>
      <div class="bar-actions">
        <button id="theme-toggle" class="icon-btn" type="button" aria-label="Switch theme">☾</button>
        <button id="menu-btn" class="icon-btn menu-btn" type="button" aria-controls="site-nav" aria-expanded="false" aria-label="Menu">☰</button>
      </div>
    </div>
    <nav id="site-nav" class="nav" aria-label="Main">
      <a href="{p or './'}">Home</a>
      <a href="{p}read/">Quran</a>
      <a href="{p}prayer/">Prayer Times</a>
      <a href="{p}quran/">Quran app</a>
      <a href="{p}azan/">Azan app</a>
      <a href="{p}support/">Support</a>
      <a href="{p}privacy/">Privacy</a>
      <a href="{p}terms/">Terms &amp; Credits</a>
      <a href="{p}delete-account/">Delete account</a>
    </nav>
  </div>
</header>

<main id="main" class="wrap srp">
<nav class="srp-crumbs" aria-label="Breadcrumb">{crumb_html}</nav>
{body}
</main>

<script src="{p}assets/js/i18n.js?v=20261201" defer></script>
<script src="{p}assets/js/site.js?v={JSV}" defer></script>
<script src="{p}assets/js/lib.js?v=20261127s" defer></script>
<!-- Cloudflare Web Analytics (no cookies; see Privacy Policy) --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{{"token": "08e433ad07454343bf9d6a63c6a650de"}}'></script><!-- End Cloudflare Web Analytics -->
</body>
</html>
'''

def virtue_box(key):
    if key not in VIRTUE:
        return ''
    items = ''.join('<p>%s <cite>(%s)</cite></p>' % (esc(t), esc(r)) for t, r in VIRTUE[key])
    return '<section class="srp-virtue" aria-label="Virtue"><h2>Virtue</h2>%s</section>\n' % items

def ayah_items(n, numbers):
    d = SURA[n]
    out = []
    for k in numbers:
        out.append('<li id="a%d"><p class="srp-ar" lang="ar" dir="rtl">%s <span class="srp-num">%s</span></p>'
                   '<p class="srp-en">%s</p><span class="srp-ref">%d:%d</span></li>'
                   % (k, esc(d['ar'][k - 1]), str(k).translate(AR_DIGITS), esc(d['en'][k - 1]), n, k))
    return '<ol class="srp-list" translate="no">\n' + '\n'.join(out) + '\n</ol>\n'

CREDIT = ('<p class="srp-credit">Arabic: Uthmani text (Quran Foundation). English: Saheeh International. '
          'Ayah numbers follow the Hafs ʿan ʿĀṣim count.</p>\n')

def write(rel, content):
    p = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8', newline='\n') as f:
        f.write(content)

urls = ['/surah/']
# ---- one page per surah
for c in CH:
    n, s = c['id'], SLUG[c['id']]
    url = '/surah/%s/' % s
    urls.append(url)
    tn = title_name(c)
    title = 'Surah %s – Arabic & English | SiraatOne' % tn
    desc = ('Read Surah %s, the %s surah of the Quran: %d ayahs, %s. Full Uthmani Arabic text with the '
            'English translation (Saheeh International). Free, no ads.' % (tn, ordinal(n), c['verses'], place(c)))
    meta = '%s surah · %d ayahs · %s' % (ordinal(n), c['verses'], place(c))
    if plain(c['meaning']) != plain(c['name_simple']):
        meta = '“%s” · %s' % (c['meaning'], meta)
    prev_c = CH[n - 2] if n > 1 else None
    next_c = CH[n] if n < 114 else None
    extra = ''
    if n == 2:
        extra = ('<p class="srp-also">Also: <a href="../../ayatul-kursi/">Ayatul Kursi (2:255)</a> · '
                 '<a href="../../last-two-ayahs-of-al-baqarah/">The last two ayahs (2:285–286)</a></p>\n')
    body = (
        '<header class="srp-head">\n'
        '<p class="srp-name-ar" lang="ar" dir="rtl">سورة %s</p>\n<h1>Surah %s</h1>\n<p class="srp-meta">%s</p>\n'
        '<p class="srp-actions"><a class="btn btn-primary" href="../../sura/?n=%d">Open in the reader</a></p>\n'
        '</header>\n' % (esc(c['name_arabic']), esc(tn), esc(meta), n)
        + extra + virtue_box(n)
        + ('' if n in (1, 9) else '<p class="srp-bism" lang="ar" dir="rtl" translate="no">%s</p>\n' % esc(BISMILLAH))
        + ayah_items(n, range(1, c['verses'] + 1)) + CREDIT
        + '<nav class="srp-pn" aria-label="More surahs">%s<a class="btn btn-ghost" href="../">All surahs</a>%s</nav>'
        % ('<a class="btn btn-ghost" href="../%s/">← %s</a>' % (SLUG[n - 1], esc(prev_c['name_simple'])) if prev_c else '<span></span>',
           '<a class="btn btn-ghost" href="../%s/">%s →</a>' % (SLUG[n + 1], esc(next_c['name_simple'])) if next_c else '<span></span>')
    )
    write('surah/%s/index.html' % s, page('../../', url, title, desc,
          [('Home', '/'), ('Surahs', '/surah/'), ('Surah ' + tn, url)], body))

# ---- all surahs
grid = '\n'.join('<li><a href="%s/"><span class="no">%d</span><span><b>%s</b><small>%s · %d ayahs</small></span>'
                 '<span class="srp-g-ar" lang="ar" dir="rtl">%s</span></a></li>'
                 % (SLUG[c['id']], c['id'], esc(c['name_simple']),
                    esc(c['meaning'] if plain(c['meaning']) != plain(c['name_simple']) else place(c)), c['verses'],
                    esc(c['name_arabic'])) for c in CH)
write('surah/index.html', page('../', '/surah/', 'All 114 Surahs of the Quran – Arabic & English | SiraatOne',
      'Read all 114 surahs of the Holy Quran with the Uthmani Arabic text and English translation. Free, no ads.',
      [('Home', '/'), ('Surahs', '/surah/')],
      '<header class="srp-head"><h1>The 114 Surahs of the Quran</h1><p class="srp-meta">Arabic text with English translation</p>'
      '<p class="srp-actions"><a class="btn btn-ghost" href="../ayatul-kursi/">Ayatul Kursi</a>'
      '<a class="btn btn-ghost" href="../last-two-ayahs-of-al-baqarah/">Last two ayahs of Al-Baqarah</a></p></header>\n'
      '<ul class="srp-grid">\n%s\n</ul>\n' % grid))

# ---- famous passages
def passage(rel, url, title, desc, h1, sub, key, numbers, anchor):
    body = (
        '<header class="srp-head">\n<h1>%s</h1>\n<p class="srp-meta">%s</p>\n'
        '<p class="srp-actions"><a class="btn btn-primary" href="../surah/al-baqarah/#a%d">Read in Surah Al-Baqarah</a></p>\n'
        '</header>\n' % (esc(h1), esc(sub), anchor)
        + virtue_box(key) + ayah_items(2, numbers) + CREDIT
        + '<nav class="srp-pn" aria-label="More"><a class="btn btn-ghost" href="../surah/al-baqarah/">Surah Al-Baqarah</a>'
          '<a class="btn btn-ghost" href="../surah/">All surahs</a></nav>')
    write(rel, page('../', url, title, desc, [('Home', '/'), ('Surahs', '/surah/'), (h1, url)], body))
    urls.append(url)

passage('ayatul-kursi/index.html', '/ayatul-kursi/', 'Ayatul Kursi (Al-Baqarah 2:255) – Arabic, English & Virtue | SiraatOne',
        'Ayatul Kursi, the Throne Verse (Surah Al-Baqarah 2:255): Uthmani Arabic text, English translation '
        '(Saheeh International) and its virtue from Sahih al-Bukhari and Sahih Muslim.',
        'Ayatul Kursi', 'The Throne Verse · Surah Al-Baqarah 2:255', 'kursi', [255], 255)
passage('last-two-ayahs-of-al-baqarah/index.html', '/last-two-ayahs-of-al-baqarah/',
        'Last Two Ayahs of Surah Al-Baqarah (2:285–286) – Arabic & English | SiraatOne',
        'The last two ayahs of Surah Al-Baqarah (2:285–286): Uthmani Arabic text, English translation '
        '(Saheeh International) and their virtue from Sahih al-Bukhari and Sahih Muslim.',
        'Last Two Ayahs of Surah Al-Baqarah', 'Surah Al-Baqarah 2:285–286', 'baqarah-end', [285, 286], 285)

# ---- sitemap: the old /sura/?n= lines are replaced by the new pages
sp = os.path.join(ROOT, 'sitemap.xml')
sm = open(sp, encoding='utf-8').read()
lines = [l for l in sm.splitlines() if '/sura/?n=' not in l and not any(
    '<loc>%s%s</loc>' % (SITE, u) in l for u in urls)]
end = lines.index('</urlset>')
new = ['  <url><loc>%s%s</loc><lastmod>%s</lastmod></url>' % (SITE, u, TODAY) for u in urls]
with open(sp, 'w', encoding='utf-8', newline='\n') as f:
    f.write('\n'.join(lines[:end] + new + lines[end:]) + '\n')
print('built %d surah pages, the surah list, 2 passage pages; sitemap now %d pages'
      % (114, open(sp, encoding='utf-8').read().count('<url>')))
