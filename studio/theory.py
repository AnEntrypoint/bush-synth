#!/usr/bin/env python3
"""studio/theory.py: music theory -> the plain token grammar.

resolve_song(song) -> a NEW song dict where every note track's clips are spelled in the plain grammar
render.py plays (f1 f1! f1~ f3+ab3+c4 - .). Drum tracks and plain bars pass through untouched.
Cheat sheet: studio/theory.md.  Self-test: python3 studio/theory.py <song.yml> [track]
"""
import re, copy, math, random, bisect

class TheoryError(ValueError):
    pass

NAMES = ['c', 'db', 'd', 'eb', 'e', 'f', 'gb', 'g', 'ab', 'a', 'bb', 'b']
LETTER = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}
ACC = {'#': 1, '♯': 1, 'b': -1, '♭': -1}
MAJOR = [0, 2, 4, 5, 7, 9, 11]
MINOR = [0, 2, 3, 5, 7, 8, 10]
EXT = {9: 14, 11: 17, 13: 21}

# mode name -> (scale semitones, heptatonic parent used by roman numerals; None = the scale itself)
MODES = {
    'major': (MAJOR, None), 'ionian': (MAJOR, None),
    'minor': (MINOR, None), 'natural minor': (MINOR, None), 'aeolian': (MINOR, None),
    'dorian': ([0, 2, 3, 5, 7, 9, 10], None), 'phrygian': ([0, 1, 3, 5, 7, 8, 10], None),
    'lydian': ([0, 2, 4, 6, 7, 9, 11], None), 'mixolydian': ([0, 2, 4, 5, 7, 9, 10], None),
    'locrian': ([0, 1, 3, 5, 6, 8, 10], None),
    'harmonic minor': ([0, 2, 3, 5, 7, 8, 11], None), 'melodic minor': ([0, 2, 3, 5, 7, 9, 11], None),
    'phrygian dominant': ([0, 1, 4, 5, 7, 8, 10], None), 'freygish': ([0, 1, 4, 5, 7, 8, 10], None),
    'hungarian minor': ([0, 2, 3, 6, 7, 8, 11], None), 'gypsy minor': ([0, 2, 3, 6, 7, 8, 11], None),
    'hungarian major': ([0, 3, 4, 6, 7, 9, 10], None),
    'double harmonic': ([0, 1, 4, 5, 7, 8, 11], None), 'double harmonic major': ([0, 1, 4, 5, 7, 8, 11], None),
    'byzantine': ([0, 1, 4, 5, 7, 8, 11], None), 'arabic': ([0, 1, 4, 5, 7, 8, 11], None),
    'lydian dominant': ([0, 2, 4, 6, 7, 9, 10], None), 'acoustic': ([0, 2, 4, 6, 7, 9, 10], None),
    'ukrainian dorian': ([0, 2, 3, 6, 7, 9, 10], None), 'dorian #4': ([0, 2, 3, 6, 7, 9, 10], None),
    'dorian b2': ([0, 1, 3, 5, 7, 9, 10], None), 'lydian augmented': ([0, 2, 4, 6, 8, 9, 11], None),
    'super locrian': ([0, 1, 3, 4, 6, 8, 10], None), 'altered': ([0, 1, 3, 4, 6, 8, 10], None),
    'neapolitan minor': ([0, 1, 3, 5, 7, 8, 11], None), 'neapolitan major': ([0, 1, 3, 5, 7, 9, 11], None),
    'persian': ([0, 1, 4, 5, 6, 8, 11], None), 'enigmatic': ([0, 1, 4, 6, 8, 10, 11], None),
    'major pentatonic': ([0, 2, 4, 7, 9], MAJOR), 'pentatonic': ([0, 2, 4, 7, 9], MAJOR),
    'minor pentatonic': ([0, 3, 5, 7, 10], MINOR),
    'blues': ([0, 3, 5, 6, 7, 10], MINOR), 'minor blues': ([0, 3, 5, 6, 7, 10], MINOR),
    'major blues': ([0, 2, 3, 4, 7, 9], MAJOR),
    'hirajoshi': ([0, 2, 3, 7, 8], MINOR), 'insen': ([0, 1, 5, 7, 10], [0, 1, 3, 5, 7, 8, 10]),
    'egyptian': ([0, 2, 5, 7, 10], [0, 2, 3, 5, 7, 9, 10]), 'whole tone': ([0, 2, 4, 6, 8, 10], [0, 2, 4, 6, 7, 9, 10]),
}

class Key:
    def __init__(self, text):
        self.text = text
        m = re.match(r'\s*([A-Ga-g])([#b♯♭]?)\s*(.*)', str(text or 'C major'))
        if not m: raise TheoryError(f"key {text!r}: no tonic (write e.g. 'F minor', 'C# dorian')")
        self.tonic = (LETTER[m.group(1).lower()] + ACC.get(m.group(2), 0)) % 12
        rest = re.split(r'[(/,;]', m.group(3).lower())[0]
        rest = re.sub(r'\b(scale|mode|key)\b', ' ', rest.replace('-', ' ')).strip()
        rest = re.sub(r'\s+', ' ', rest) or 'major'
        name = next((k for k in sorted(MODES, key=len, reverse=True) if rest == k or rest.startswith(k + ' ')), None)
        if name is None: raise TheoryError(f"key {text!r}: unknown mode {rest!r}; known: {', '.join(sorted(MODES))}")
        self.mode = name; self.scale, parent = MODES[name]; self.parent = parent or self.scale
        if len(self.parent) != 7: raise TheoryError(f"key {text!r}: no 7-note parent")

    def degree(self, n, acc=0):           # ^n: the mode's nth note above the tonic (wraps by octave);
        if acc: return MAJOR[(n - 1) % 7] + 12 * ((n - 1) // 7) + acc   # ^b3 / ^#4: from the MAJOR scale, like bVI
        L = len(self.scale); return self.scale[(n - 1) % L] + 12 * ((n - 1) // L)

def nname(m):
    m = int(m)
    if not 0 <= m <= 127: raise TheoryError(f"note {m} out of MIDI range")
    return f"{NAMES[m % 12]}{m // 12 - 1}"

PLAIN = re.compile(r'[a-g][#b]?-?\d[!~?]*')
ROMAN = re.compile(r'([b#♭♯]*)(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)(?![a-z])?')
ROMAN_IDX = {'i': 0, 'ii': 1, 'iii': 2, 'iv': 3, 'v': 4, 'vi': 5, 'vii': 6}
QUAL = [  # longest first
    ('mmaj7', 'mmaj7'), ('mM7', 'mmaj7'), ('minmaj7', 'mmaj7'), ('m7b5', 'hdim'),
    ('maj13', 'maj13'), ('maj11', 'maj11'), ('maj9', 'maj9'), ('maj7', 'maj7'), ('ma7', 'maj7'), ('M7', 'maj7'),
    ('Δ7', 'maj7'), ('Δ', 'maj7'), ('maj', 'majq'), ('min', 'min'),
    ('dim7', 'dim7'), ('°7', 'dim7'), ('o7', 'dim7'), ('ø7', 'hdim'), ('ø', 'hdim'),
    ('dim', 'dim'), ('°', 'dim'), ('o', 'dim'), ('aug', 'aug'), ('+', 'aug'),
    ('sus2', 'sus2'), ('sus4', 'sus4'), ('sus', 'sus4'),
    ('add13', 'a21'), ('add11', 'a17'), ('add9', 'a14'), ('add6', 'a9'), ('add4', 'a5'), ('add2', 'a2'),
    ('6/9', '69'), ('69', '69'), ('no3', 'no3'), ('no5', 'no5'),
    ('b13', 'x20'), ('#11', 'x18'), ('#9', 'x15'), ('b9', 'x13'), ('b5', 'f6'), ('#5', 'f8'),
    ('13', 'e13'), ('11', 'e11'), ('9', 'e9'), ('7', 'e7'), ('6', 'a9'), ('m', 'min'),
]

def quality(s, minor=False):
    """suffix -> (sorted intervals, {chord tone 1/3/5/7/9/11/13: interval})"""
    third, fifth, sev, ext, omit, sus, ext_n = (3 if minor else 4), 7, None, set(), set(), None, 0
    s0, s = s, s.replace('(', '').replace(')', '').replace(',', '')
    while s:
        hit = next(((p, a) for p, a in QUAL if s.startswith(p)), None)
        if not hit: raise TheoryError(f"unknown chord quality {s0!r} (at {s!r})")
        p, a = hit; s = s[len(p):]
        if a == 'min': third = 3
        elif a == 'mmaj7': third, sev = 3, 11
        elif a == 'majq': sev = 11
        elif a.startswith('maj'): sev = 11; ext_n = max(ext_n, int(a[3:]))
        elif a == 'dim': third, fifth = 3, 6
        elif a == 'dim7': third, fifth, sev = 3, 6, 9
        elif a == 'hdim': third, fifth, sev = 3, 6, 10
        elif a == 'aug': fifth = 8
        elif a == 'sus2': sus = 2
        elif a == 'sus4': sus = 5
        elif a == '69': ext |= {9, 14}
        elif a == 'no3': omit.add(3)
        elif a == 'no5': omit.add(5)
        elif a[0] == 'a': ext.add(int(a[1:]))
        elif a[0] == 'f': fifth = int(a[1:])
        elif a[0] == 'x':
            v = int(a[1:]); ext.add(v); ext.discard({13: 14, 15: 14, 18: 17, 20: 21}[v]); ext_n = max(ext_n, 7)
        elif a[0] == 'e':
            n = int(a[1:]); ext_n = max(ext_n, n)
    if ext_n >= 7 and sev is None: sev = 10
    alt = {v for v in ext if v in (13, 15, 18, 20)}
    for n in (9, 11, 13):
        if ext_n >= n and not any(abs(a - EXT[n]) == 1 for a in alt):
            if n == 11 and ext_n == 13 and third == 4: continue   # dominant/major 13 skips the clashing 11
            ext.add(EXT[n])
    tones = {1: 0, 5: fifth}
    if sus: tones[3] = sus
    else: tones[3] = third
    if sev is not None: tones[7] = sev
    for v in ext:
        d = {14: 9, 13: 9, 15: 9, 17: 11, 18: 11, 21: 13, 20: 13, 9: 6, 2: 2, 5: 4}.get(v)
        if d in (9, 11, 13): tones[d] = v
    if 3 in omit: tones.pop(3, None)
    if 5 in omit: tones.pop(5, None)
    ivs = sorted(set(tones.values()) | ext)
    return ivs, tones

class Chord:
    def __init__(self, root_pc, ivs, tones, deg_idx, bass=None, inv=0):
        self.root_pc, self.ivs, self.tones, self.deg_idx, self.bass, self.inv = root_pc, ivs, tones, deg_idx, bass, inv

def _bare_roman(tok, key):
    m = ROMAN.fullmatch(tok)
    if not m: return None
    acc, num = m.groups(); i = ROMAN_IDX[num.lower()]; a = sum(ACC[c] for c in acc)
    return ((key.tonic + (MAJOR[i] + a if acc else key.parent[i])) % 12, num.islower(), i)

def parse_chord(body, key):
    """roman (i, bVI, V7/V, iiø7) or symbol (Fm9, Dbmaj7/Ab) -> Chord, or None if not a chord"""
    inv = 0
    m = re.fullmatch(r'(.*?):(\d)', body)
    if m: body, inv = m.group(1), int(m.group(2))
    head, bass = body, None
    if '/' in body and not body.endswith('6/9'):
        head, bass = body.rsplit('/', 1)
    m = re.fullmatch(r'([A-G])([#b♯♭]?)(.*)', head)
    if m:
        root = (LETTER[m.group(1).lower()] + ACC.get(m.group(2), 0)) % 12; minor = False; rest = m.group(3)
        di = min(range(7), key=lambda j: ((root - key.tonic - key.parent[j]) % 12, j)) if key else 0
    else:
        m = ROMAN.match(head)
        if not m or not key: return None
        acc, num = m.groups(); rest = head[m.end():]; di = ROMAN_IDX[num.lower()]; a = sum(ACC[c] for c in acc)
        minor = num.islower()
        if bass and _bare_roman(bass, key):      # secondary: V/V, vii°7/ii
            troot, tminor, _ = _bare_roman(bass, key); bass = None
            root = (troot + (MINOR if tminor else MAJOR)[di] + a) % 12
            di = min(range(7), key=lambda j: ((root - key.tonic - key.parent[j]) % 12, j))
        else:
            root = (key.tonic + (MAJOR[di] + a if acc else key.parent[di])) % 12
        if minor and rest[:1] in ('°', 'o', 'ø') or rest.startswith('dim'): minor = False
        if minor and rest.startswith(('maj7', 'M7', 'Δ')): rest = 'mmaj7' + rest[len('maj7') if rest.startswith('maj7') else len('M7') if rest.startswith('M7') else 1:]
    ivs, tones = quality(rest, minor)
    bpc = None
    if bass is not None:
        if re.fullmatch(r'\d+', bass):
            if int(bass) not in tones: raise TheoryError(f"slash /{bass}: the chord has no {bass}")
            bpc = ('tone', tones[int(bass)])
        else:
            mb = re.fullmatch(r'([A-G])([#b♯♭]?)', bass)
            if not mb: raise TheoryError(f"bad slash bass /{bass}")
            pc = (LETTER[mb.group(1).lower()] + ACC.get(mb.group(2), 0)) % 12
            tone = next((iv for iv in ivs if (root + iv) % 12 == pc), None)
            bpc = ('tone', tone) if tone is not None else ('pc', pc)
    return Chord(root, ivs, tones, di, bpc, inv)

# ---------------------------------------------------------------- voicing
def _close(ch, octave):
    r = 12 * (octave + 1) + ch.root_pc
    notes = sorted({r + iv % 12 for iv in ch.ivs})
    if ch.bass and ch.bass[0] == 'tone':
        tp = (r + ch.bass[1]) % 12
        for _ in range(len(notes)):
            if notes[0] % 12 == tp: break
            notes = notes[1:] + [notes[0] + 12]
    for _ in range(ch.inv): notes = notes[1:] + [notes[0] + 12]
    return notes

def voice(ch, octave, voicing, prev=None):
    notes = _close(ch, octave); r = 12 * (octave + 1) + ch.root_pc
    if voicing in ('close', None): out = notes
    elif voicing == 'open': out = sorted(n + (12 if i % 2 else 0) for i, n in enumerate(notes))
    elif voicing == 'drop2':
        out = list(notes)
        if len(out) >= 3: out[-2] -= 12
        out = sorted(out)
    elif voicing == 'spread':
        rest = [n for n in notes if n != notes[0]]
        out = sorted([notes[0] - 12] + [n + (12 if i % 2 else 0) for i, n in enumerate(rest)])
    elif voicing == 'shell':
        top = ch.tones.get(7, ch.tones.get(6, ch.tones.get(5, 7)))
        out = sorted({r, r + top, r + ch.tones.get(3, 4) + 12})
    elif voicing == 'lead':
        if prev is None: out = notes
        else:
            fixed = bool(ch.inv or ch.bass)
            invs = [notes] if fixed else [notes[i:] + [n + 12 for n in notes[:i]] for i in range(len(notes))]
            centre = sum(notes) / len(notes); best = None
            for v in invs:
                for sh in (0, -12, 12, -24, 24):
                    c = [n + sh for n in v]
                    cost = sum(min(abs(a - b) for b in prev) for a in c) + sum(min(abs(a - b) for b in c) for a in prev)
                    cost += 0.35 * abs(sum(c) / len(c) - centre)
                    if best is None or cost < best[0] - 1e-9: best = (cost, c)
            out = best[1]
    else:
        raise TheoryError(f"unknown voicing {voicing!r} (close open drop2 spread shell lead)")
    if ch.bass and ch.bass[0] == 'pc':
        b = out[0] - ((out[0] - ch.bass[1]) % 12 or 12)
        if b % 12 not in {n % 12 for n in out} or True: out = [b] + out
    return out

# ---------------------------------------------------------------- tokens
SUFFIX = re.compile(r"(.*?)((?:@-?\d|[!~',])*)$")

def split_suffix(tok):
    body, suf = SUFFIX.fullmatch(tok).groups()
    octv = None; shift = 0; mark = ''
    for p in re.findall(r"@-?\d|[!~',]", suf):
        if p[0] == '@': octv = int(p[1:])
        elif p == "'": shift += 12
        elif p == ',': shift -= 12
        elif p not in mark: mark += p
    return body, octv, shift, mark

class Ctx:
    def __init__(self, song, track, section):
        self.track, self.section = track.get('id', '?'), section
        kt = track.get('key') or song.get('key')
        self._key, self._kerr = None, None
        try: self._key = Key(kt or 'C major')
        except TheoryError as e: self._kerr = e
        self.octave = int(track.get('octave', 4)); self.transpose = int(track.get('transpose', 0))
        self.voicing = track.get('voicing', 'close'); self.prev = None
    @property
    def key(self):
        if self._kerr: raise self._kerr
        return self._key
    def err(self, tok, why, bar=None):
        where = f"track {self.track!r}, section {self.section!r}" + (f", bar {bar + 1}" if bar is not None else '')
        return TheoryError(f"theory: {where}: token {tok!r}: {why}")

def spell(notes, mark, tr):
    out = []
    for n in notes:
        s = nname(n + tr)
        if s not in out: out.append(s)
    return '+'.join(out) + mark

def bar_token(tok, c, voicing=None, octave=None):
    """one plain-bar token -> plain token (theory tokens resolved; plain ones returned as given)"""
    if tok in ('.', '-') or tok.rstrip('!~') in ('x', 'X', 'o'): return tok   # fx gesture hits pass through
    if all(PLAIN.fullmatch(p) for p in tok.split('+')) and PLAIN.fullmatch(tok.split('+')[-1]): return tok
    body, octv, shift, mark = split_suffix(tok)
    o = octv if octv is not None else (octave if octave is not None else c.octave)
    notes = theory_notes(body, c, o, voicing or c.voicing)
    if notes is None:
        parts = body.split('+')
        if len(parts) < 2: raise TheoryError(f"not a note, degree (^5) or chord (iv7, Fm9)")
        notes = []
        for p in parts:
            if PLAIN.fullmatch(p): notes.append(_plain_midi(p)); continue
            sub = theory_notes(p, c, o, voicing or c.voicing)
            if sub is None: raise TheoryError(f"part {p!r} is not a note, degree or chord")
            notes += sub
    return spell([n + shift for n in notes], mark, c.transpose)

def _plain_midi(p):
    m = re.fullmatch(r'([a-g])([#b]?)(-?\d)', p.rstrip('!~'))
    return 12 * (int(m.group(3)) + 1) + LETTER[m.group(1)] + ACC.get(m.group(2), 0)

def theory_notes(body, c, octave, voicing):
    m = re.fullmatch(r'\^([b#♭♯]*)(\d+)', body)
    if m:
        n = int(m.group(2))
        if n < 1: raise TheoryError("degrees start at ^1")
        k = c.key; return [12 * (octave + 1) + k.tonic + k.degree(n, sum(ACC[a] for a in m.group(1)))]
    if PLAIN.fullmatch(body): return [_plain_midi(body)]
    ch = parse_chord(body, c.key if (ROMAN.match(body) and not re.match(r'[A-G]', body)) else c._key)
    if ch is None: return None
    v = voice(ch, octave, voicing, c.prev); c.prev = v
    return v

# ---------------------------------------------------------------- generator clips
def gen_clip(clip, c, song, nbars):
    over = clip.get('over')
    if isinstance(over, list): over = ' '.join(over)
    over = re.sub(r'\$(\w+)', lambda m: _lookup(song, 'progressions', m.group(1), c), str(over))
    per = float(clip.get('per', 1)); octave = int(clip.get('octave', c.octave))
    voicing = clip.get('voicing', c.voicing); arp = clip.get('arp'); once = bool(clip.get('once'))
    if per <= 0: raise c.err(per, "per must be > 0")
    if 'key' in clip:
        c._key, c._kerr = Key(clip['key']), None
    spans, ends, t = [], [], 0.0
    for tok in over.split():
        m = re.fullmatch(r'(.*?)\*(\d+(?:\.\d+)?)', tok)
        body, mul = (m.group(1), float(m.group(2))) if m else (tok, 1.0)
        b, octv, shift, mark = split_suffix(body)
        if b == '.': ch = None
        else:
            try: ch = parse_chord(b, c.key if not re.match(r'[A-G]', b) else c._key)
            except TheoryError as e: raise c.err(tok, f"in over: {e}")
            if ch is None: raise c.err(tok, "in over: not a chord (roman i..VII or symbol like Fm9)")
        t += per * mul; spans.append((ch, (octv if octv is not None else octave), shift)); ends.append(t)
    if not spans: raise c.err(over, "empty progression")
    L = ends[-1]
    play = clip.get('play', 'c')
    plays = play if isinstance(play, list) else [play]
    plays = [re.sub(r'^\$(\w+)$', lambda m: _lookup(song, 'grooves', m.group(1), c), str(p).strip()) for p in plays]
    total = math.ceil(L - 1e-9) if once else (nbars or math.ceil(L - 1e-9))
    voiced, bars = {}, []
    state = {'span': None, 'n': 0}
    for b in range(total):
        toks = plays[b % len(plays)].split(); out = []
        for k, tok in enumerate(toks):
            p = b + k / len(toks)
            if once and p >= L - 1e-9: out.append('.'); continue
            cyc, q = divmod(p, L); i = min(bisect.bisect_right(ends, q + 1e-9), len(spans) - 1)
            sid = (int(cyc), i)
            if state['span'] != sid:
                state['span'], state['n'] = sid, 0
            ch, o, sh = spans[i]
            if tok in ('.', '-'): out.append(tok); continue
            if ch is None: out.append('.'); continue
            if sid not in voiced:
                voiced[sid] = [n + sh for n in voice(ch, o, voicing, c.prev)]; c.prev = voiced[sid]
            try: out.append(play_token(tok, ch, voiced[sid], o + sh // 12, c, arp, state, (b, k)))
            except TheoryError as e: raise c.err(tok, str(e), b)
        bars.append(' '.join(out))
    return {'once': bars} if once else bars

def _lookup(song, table, name, c):
    v = (song.get(table) or {}).get(name)
    if v is None: raise c.err('$' + name, f"no {table}: {{ {name}: ... }} at the song's top level")
    return ' '.join(v) if isinstance(v, list) else str(v)

def chord_tone(ref, ch, octave, c):
    r = 12 * (octave + 1) + ch.root_pc
    if ref in ('x', '1'): return [r]
    if ref == '8': return [r + 12]
    m = re.fullmatch(r's([b#]*)(\d+)', ref)
    if m:
        n = int(m.group(2)); sc = c.key.scale; L = len(sc)
        rel = (ch.root_pc - c.key.tonic) % 12
        idx = max(j for j in range(L) if sc[j] <= rel)
        a = idx + n - 1; step = sc[a % L] + 12 * (a // L) - sc[idx]
        return [r + step + sum(ACC[x] for x in m.group(1))]
    if re.fullmatch(r'\d+', ref):
        n = int(ref)
        if n in ch.tones: return [r + ch.tones[n] + (12 if n >= 9 and ch.tones[n] < 12 else 0)]
        if n in (2, 3, 4, 5, 6, 7, 9, 11, 13):     # missing tone: the key's note that many steps up
            p = c.key.parent; d = n - 1
            return [r + p[(ch.deg_idx + d) % 7] + 12 * ((ch.deg_idx + d) // 7) - p[ch.deg_idx]]
    raise TheoryError(f"unknown play token (c x 1 3 5 7 9 11 13 8 s1..s7 a, ^n, chords, plain notes)")

def play_token(tok, ch, voiced, octave, c, arp, state, pos):
    body, octv, shift, mark = split_suffix(tok)
    o = octv if octv is not None else octave
    if octv is not None: shift += 12 * (octv - octave)
    notes = []
    for part in body.split('+'):
        if part == 'c': notes += voiced
        elif part == 'a' or (part == 'x' and arp):
            notes += arp_note(ch, voiced, octave, c, arp or 'up', state, pos)
        elif part.startswith('^') or PLAIN.fullmatch(part):
            notes += theory_notes(part, c, o, c.voicing)
        elif re.fullmatch(r'x|\d+|s[b#]*\d+', part):
            notes += chord_tone(part, ch, octave, c)
        else:
            sub = theory_notes(part, c, o, c.voicing)
            if sub is None: raise TheoryError("unknown play token")
            notes += sub
    return spell([n + shift for n in notes], mark, c.transpose)

def arp_note(ch, voiced, octave, c, arp, state, pos):
    i = state['n']; state['n'] += 1; v = sorted(voiced); L = len(v)
    if arp == 'up': return [v[i % L]]
    if arp == 'down': return [v[::-1][i % L]]
    if arp == 'updown':
        seq = v + v[-2:0:-1] if L > 2 else v; return [seq[i % len(seq)]]
    if arp == 'random':
        rng = random.Random(f"{c.track}|{c.section}|{pos[0]}|{pos[1]}"); return [rng.choice(v)]
    order = str(arp).replace(',', ' ').split()
    if len(order) == 1 and order[0].isdigit(): order = list(order[0])
    ref = order[i % len(order)]
    return [v[(int(ref[1:]) - 1) % L]] if re.fullmatch(r'v\d+', ref) else chord_tone(ref, ch, octave, c)

# ---------------------------------------------------------------- song
def resolve_clip(clip, c, song, nbars):
    if isinstance(clip, dict) and 'over' in clip: return gen_clip(clip, c, song, nbars)
    def bar(s, bi):
        if s is None: return None
        toks = str(s).split(); out = []
        for tok in toks:
            try: out.append(bar_token(tok, c))
            except TheoryError as e:
                if str(e).startswith('theory:'): raise
                raise c.err(tok, str(e), bi)
        return str(s) if out == toks else ' '.join(out)
    if isinstance(clip, str): return bar(clip, 0)
    if isinstance(clip, dict) and 'once' in clip:
        return dict(clip, once=[bar(s, i) for i, s in enumerate(clip['once'])])
    if isinstance(clip, list): return [bar(s, i) for i, s in enumerate(clip)]
    return clip

def resolve_song(song):
    if not isinstance(song, dict): return song
    out = copy.deepcopy(song)
    nb = {s.get('name'): s.get('bars') for s in (out.get('sections') or []) if isinstance(s, dict)}
    for tr in out.get('tracks') or []:
        if tr.get('kind', 'drum') != 'note' or not isinstance(tr.get('clips'), dict): continue
        if str(tr.get('inst', '')).startswith('fx.'): continue   # one-gesture fx tracks keep their own hits
        for sec, clip in list(tr['clips'].items()):
            c = Ctx(out, tr, sec)
            tr['clips'][sec] = resolve_clip(clip, c, out, nb.get(sec))
    return out

if __name__ == '__main__':
    import sys, yaml
    s = resolve_song(yaml.safe_load(open(sys.argv[1])))
    for tr in s.get('tracks') or []:
        if len(sys.argv) > 2 and tr.get('id') not in sys.argv[2].split(','): continue
        if tr.get('kind') != 'note': continue
        print(f"== {tr.get('id')}")
        for sec, clip in (tr.get('clips') or {}).items(): print(f"  {sec}: {clip}")
