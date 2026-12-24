# -*- coding: utf-8 -*-
"""Self-serve funnel, STAGING ONLY. Run after the site build: python3 src/build.py && python3 src/funnel/make.py

Writes /try/ + /es/probar/ (demo, estimate, sign-up) and /my-trial/ + /es/mi-prueba/ (customer page + simulator).
These pages are noindex, are not in the sitemap or linked from the site, and their CSP forbids connections and
form posts, so they cannot send, charge or activate anything. Do not merge to main without authorization.
"""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import build as B
from calls import CALLS

OUT = os.path.join(B.ROOT, 'assets', 'try')
E, rel = B.E, B.rel
CSP = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; media-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'"
CROSS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5a5f68" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg>'

for en, es in (('try', 'probar'), ('my-trial', 'mi-prueba')):
    B.SLUG_ES[en] = es; B.SLUG_EN[es] = en

C = {
'en': dict(t='Hear Contesta AI answer a call', d='Listen to a sample call for your trade, run your own numbers and see if it fits.', t2='My trial | Contesta AI', d2='Status of your Contesta AI trial.',
  bar='Test page. Nothing is sent, charged or activated.', cta='See if it fits',
  h1=['Hear it answer.', 'Then decide.'], lead='Pick your trade and the caller\'s language. In a minute and a half you\'ll know how it would treat your customers.',
  dis='A scripted example read by synthetic voices, with a fictional business and caller. It is not a recording of a customer, and your receptionist\'s voice may sound different.',
  mail_h='You get the job, not a voicemail.', does='What it does today', dont='What it doesn\'t do today',
  do=['Answers in English or Spanish and switches mid-call', 'Reads phone numbers back before saving them', 'Marks what can\'t wait as urgent', 'Takes the appointment request; your office confirms the time', 'Says it\'s an AI when someone asks'],
  no=['Transfer a live call to you', 'Book on your calendar', 'Send summaries by text message', 'Give prices (on purpose)'],
  roi_h=['Does it pay for itself?', 'Use your own numbers.'], roi_p='Move whatever doesn\'t look right. If it isn\'t worth it, it says so.',
  fit_h='See if it fits your business.', privacy='Privacy', nojs='This page needs JavaScript to play the sample call.'),
'es': dict(t='Escuche a Contesta AI contestar una llamada', d='Escuche una llamada de ejemplo de su oficio, haga cuentas con sus números y vea si le sirve.', t2='Mi prueba | Contesta AI', d2='Estado de su prueba de Contesta AI.',
  bar='Página de prueba. No se envía, cobra ni activa nada.', cta='Ver si me sirve',
  h1=['Escúchela contestar.', 'Después decida.'], lead='Elija su oficio y el idioma del cliente. En minuto y medio sabrá cómo trataría a sus clientes.',
  dis='Es un ejemplo con guion, leído por voces sintéticas, con un negocio y un cliente ficticios. No es la grabación de un cliente, y la voz de su recepcionista puede sonar distinta.',
  mail_h='Le llega el trabajo, no un mensaje de voz.', does='Lo que hace hoy', dont='Lo que hoy no hace',
  do=['Contesta en inglés o español y cambia a mitad de llamada', 'Repite los teléfonos antes de guardarlos', 'Marca como urgente lo que no puede esperar', 'Toma la solicitud de cita; su oficina confirma la hora', 'Dice que es una inteligencia artificial si le preguntan'],
  no=['Pasarle una llamada en vivo', 'Agendar en su calendario', 'Mandar resúmenes por mensaje de texto', 'Dar precios (a propósito)'],
  roi_h=['¿Se paga sola?', 'Use sus propios números.'], roi_p='Mueva lo que no le cuadre. Si no le conviene, se lo dice.',
  fit_h='Vea si le sirve a su negocio.', privacy='Privacidad', nojs='Esta página necesita JavaScript para reproducir la llamada de ejemplo.'),
}

def both(k, tag='span', cls=''):
    f = lambda l: C[l][k] if isinstance(C[l][k], str) else None
    return ''.join(f'<{tag}{f" class={cls!r}" if cls else ""} data-l="{l}">{E(f(l))}</{tag}>' for l in ('en', 'es'))

def two(k):
    return ''.join(f'<span data-l="{l}">{E(C[l][k][0])}<br><span style="color:#80858d">{E(C[l][k][1])}</span></span>' for l in ('en', 'es'))

def items(k, icon):
    return ''.join(f'<ul data-l="{l}">' + ''.join(f'<li>{icon}<span>{E(x)}</span></li>' for x in C[l][k]) + '</ul>' for l in ('en', 'es'))

def page(path, main, scripts):
    q = f'?v={B.TODAY}'
    for lang in ('en', 'es'):
        head = B.real_head(path, lang=lang)
        head = re.sub(r'<link rel="(?:canonical|alternate)"[^>]*>\n?', '', head)
        head = head.replace('<meta name="viewport"', f'<meta http-equiv="Content-Security-Policy" content="{CSP}">\n<meta name="robots" content="noindex, nofollow">\n<meta name="viewport"', 1)
        head = head.replace('</head>', f'<link rel="stylesheet" href="{B.BASE}/assets/try/funnel.css{q}">\n</head>', 1)
        nav = f'''<a class="skip" href="#top">Skip to content</a>
<nav class="top" aria-label="Main"><div class="wrap">
 <a class="brand" href="{rel(B.url('en', 'try'))}" data-l="en">{B.MARK}Contesta AI</a><a class="brand" href="{rel(B.url('es', 'try'))}" data-l="es">{B.MARK}Contesta AI</a>
 <button class="langlink langbtn" type="button" aria-label="Switch language / Cambiar idioma"><span data-l="en">Español</span><span data-l="es">English</span></button>
 {"".join(f'<a class="btn sig" data-l="{l}" href="{rel(B.url(l, "try"))}#fit">{E(C[l]["cta"])}</a>' for l in ("en", "es"))}
</div></nav>
'''
        foot = f'''<footer><div class="wrap"><div class="legal" style="border:0;padding:0"><span>{''.join(f'<span data-l="{l}">© {B.datetime.date.today().year} {E(B.S[l]["rights"])}</span>' for l in ('en', 'es'))}</span>{''.join(f'<a data-l="{l}" href="{rel(B.url(l, "privacy"))}">{C[l]["privacy"]}</a>' for l in ('en', 'es'))}</div></div></footer>
<div class="stagebar" role="note">{both('bar')}</div>
'''
        js = ''.join(f'<script src="{B.BASE}/assets/{s}{q}" defer></script>\n' for s in scripts)
        B.out_file(path if lang == 'en' else B.to_es(path), head + nav + main + foot + js + '</body>\n</html>\n')

def data():
    times = json.load(open(os.path.join(HERE, 'timings.json')))
    out = []
    for c in CALLS:
        t = times[c['id']]; assert len(t) == len(c['lines']), c['id']
        out.append({'id': c['id'], 'trade': c['trade'], 'caller': c['caller'], 'biz': c['biz'], 'tested': c['tested'], 'seconds': round(t[-1][1] + .4, 1),
                    'lines': [{'who': l[0], 'lang': l[1], 'text': l[2], 't': m} for l, m in zip(c['lines'], t)], 'note': c['note']})
    return 'window.FunnelCalls=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n'

def main():
    os.makedirs(OUT, exist_ok=True)
    B.META['/try/'] = {l: (C[l]['t'], C[l]['d']) for l in C}
    B.META['/my-trial/'] = {l: (C[l]['t2'], C[l]['d2']) for l in C}
    src = lambda f: open(os.path.join(HERE, f), encoding='utf-8').read()
    put = lambda f, s: open(os.path.join(OUT, f), 'w', encoding='utf-8').write(s)
    for f in ('core.js', 'text.js', 'funnel.css'): put(f, src(f))
    put('app.js', src('app.js').replace('BASE/', B.BASE + '/').replace('VERSION', B.TODAY)); put('calls.js', data())
    js = ['site.js', 'try/core.js', 'try/text.js', 'try/calls.js', 'try/app.js']
    status = ' '.join(f'data-{l}="{rel(B.url(l, "my-trial"))}"' for l in ('en', 'es'))
    start = ' '.join(f'data-{l}="{rel(B.url(l, "try"))}#fit"' for l in ('en', 'es'))
    page('/try/', f'''<main id="top">
<section class="hero try"><div class="wrap">
 <div><h1>{two('h1')}</h1>{both('lead', 'p', 'lead')}
  <div id="picker"></div><div class="disclose">{both('dis', 'p', 'fnote')}</div><noscript><p>{C['en']['nojs']} {C['es']['nojs']}</p></noscript></div>
 <div class="stage"><div class="device" id="player"></div></div>
</div></section>
<section class="stone"><div class="wrap two-col">
 <div><h2>{both('mail_h')}</h2><div id="callmail"></div></div>
 <div class="can"><div><h3>{both('does')}</h3>{items('do', B.CHECK)}</div><div><h3>{both('dont')}</h3>{items('no', CROSS)}</div>
  <div>{''.join(f'<a class="btn sig" data-l="{l}" href="#fit">{E(C[l]["cta"])}</a>' for l in ('en', 'es'))}</div></div>
</div></section>
<section id="roi"><div class="wrap">
 <div class="head2"><h2>{two('roi_h')}</h2>{both('roi_p', 'p', 'lead')}</div>
 <div class="calc" id="estimate"></div>
</div></section>
<section class="stone" id="fit"><div class="wrap"><div class="fbox"><h2>{both('fit_h')}</h2><div id="signup" {status}></div></div></div></section>
</main>
''', js)
    page('/my-trial/', f'''<main id="top"><section class="stone" style="padding-top:120px"><div class="wrap"><div id="trial" {start}></div><div id="lab"></div></div></section></main>
''', js)
    print('funnel built (staging)')

if __name__ == '__main__':
    main()
