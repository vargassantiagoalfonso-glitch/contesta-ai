# -*- coding: utf-8 -*-
"""Builds the static Contesta AI site into the repo root. Run: python3 src/build.py"""
import json, os, shutil, html, datetime
from content import INDUSTRIES, HOME_DEMO
from guides import GUIDES

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
SITE = os.environ.get("SITE", "https://contesta-ai.pages.dev")
BASE = os.environ.get("BASE", "")
# old GitHub Pages host -> new host, keeping path, query and hash
OLD_JS = "<script>if(location.hostname.endsWith('github.io'))location.replace('https://contesta-ai.pages.dev'+location.pathname.replace(/^\\/contesta-ai/,'')+location.search+location.hash)</script>"
TODAY = datetime.date.today().isoformat()
EMAIL = "contestaia.oficial@gmail.com"
E = html.escape
IND = {i['key']: i for i in INDUSTRIES}

SLUG_EN = {'privacidad':'privacy', **{i['slug']['es']: i['slug']['en'] for i in INDUSTRIES + GUIDES}}
SLUG_ES = {v: k for k, v in SLUG_EN.items()}
def url(lang, slug=''):
    """Each page has a stable URL per language (/roofing/ and /es/techos/). Both serve the same
    bilingual page; the switch swaps the language in place and updates the address."""
    if lang == 'es':
        slug = SLUG_ES.get(slug, slug)
        return '/es' + ('/' + slug if slug else '') + '/'
    slug = SLUG_EN.get(slug, slug)
    return ('/' + slug if slug else '') + '/'
def to_en(path):
    if not path.startswith('/es/'): return path
    slug = path[4:].strip('/')
    return url('en', SLUG_EN.get(slug, slug))
def to_es(path):
    slug = path.strip('/')
    return url('es', SLUG_ES.get(slug, slug))
META, LDS, PARTS = {}, {}, {}
def abs_url(path): return SITE + path
def rel(path): return BASE + path

# ---------- icons ----------
CHECK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff4f1f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
ARROW = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
PLAY = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>'
PHONE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ff4f1f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>'
OKIC = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
def ic(path): return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#121417" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>'
IC = {
 'lang': ic('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
 'switch': ic('<path d="M4 7h13l-3-3M20 17H7l3 3"/>'),
 'urgent': ic('<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.01"/>'),
 'cal': ic('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
 'faq': ic('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
 'msg': ic('<path d="M4 4h16v12H8l-4 4z"/><path d="M8 9h8M8 12h5"/>'),
 'spam': ic('<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>'),
 'log': ic('<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7"/>'),
 'sms': ic('<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M10 18h4"/>'),
}
MARK = '<span class="mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>'
FAVICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%2314171b'/%3E%3Cg fill='%23ff4f1f'%3E%3Crect x='14' y='26' width='6' height='12' rx='3'/%3E%3Crect x='24' y='18' width='6' height='28' rx='3'/%3E%3Crect x='34' y='22' width='6' height='20' rx='3'/%3E%3Crect x='44' y='28' width='6' height='8' rx='3'/%3E%3C/g%3E%3C/svg%3E"

# ---------- shared copy ----------
S = {
'en': dict(
  nav=[('how','How it works'),('industries','Industries'),('pricing','Pricing'),('faq','FAQ')],
  cta='Request a trial', other='Español', langbar='¿Prefiere español?', langbar_link='Ver en español',
  skip='Skip to content', menu='Menu',
  demo_line='Simulated call with a fictional business. Real calls use your business name, services and hours.',
  demo_sub='Contesta AI · answering', lang_label='Language',
  footer_tag='Bilingual AI receptionist for local businesses in the U.S.',
  f_product='Product', f_ind='Industries', f_guides='Guides', f_co='Company', privacy='Privacy', contact='Contact',
  rights='Contesta AI. Fictional business names appear in demos only.',
),
'es': dict(
  nav=[('how','Cómo funciona'),('industries','Industrias'),('pricing','Precio'),('faq','Preguntas')],
  cta='Solicitar prueba', other='English', langbar='Prefer English?', langbar_link='View in English',
  skip='Ir al contenido', menu='Menú',
  demo_line='Llamada simulada con un negocio ficticio. Las llamadas reales usan el nombre, servicios y horario de su negocio.',
  demo_sub='Contesta AI · contestando', lang_label='Idioma',
  footer_tag='Recepcionista con IA bilingüe para negocios locales en EE. UU.',
  f_product='Producto', f_ind='Industrias', f_guides='Guías', f_co='Empresa', privacy='Privacidad', contact='Contacto',
  rights='Contesta AI. Los nombres de negocios en las demos son ficticios.',
)}

PRICE = {
'en': dict(kicker='Pricing', h2=['Simple pricing.','Free trial first.'],
  lead='One plan, no setup fee and no contract. Once your receptionist is set up and tested, you try it on your real calls before you pay anything.',
  ribbon='Founders pricing · first 5 businesses', free='30 days or 150 minutes free, from activation', then='Then, only if you decide to stay:',
  per='/ month', items=['400 minutes of calls included every month','English and Spanish included, no add-ons','Set up for you with your services, area and hours','Month to month. Cancel anytime','Extra minutes $0.30, only if you approve them, up to a limit you set'],
  btn='Request my free trial', fine='Early access, subject to availability. No credit card for the trial. Nothing is charged unless you choose to continue.',
  trial_h='How the free trial works', trial=[('1','Request your trial','Fill out the form and tell us about your business. We reply to confirm availability.'),('2','We set it up and test it with you','Your services, service area, hours and what counts as urgent. When it passes the test we activate it, and that\'s when your 30 days or 150 minutes start, whichever comes first.'),('3','You decide','Stay at $197 a month or walk away. There was never a card on file, so nothing is charged.')],
  terms_h='Minutes and billing, in plain words',
  terms=['Minutes are counted by actual call time.','We email you at 75% and again at 90% of your monthly minutes.','Extra minutes are off unless you approve them in writing, with a monthly limit you choose. Each one costs $0.30 and shows up itemized on your invoice. No other fees.','No surprise charges: without your approval no extra minute is ever billed, and nothing at all is billed during the free trial.']),
'es': dict(kicker='Precio', h2=['Precio claro.','Primero, prueba gratis.'],
  lead='Un solo plan, sin costo de instalación y sin contrato. Cuando su recepcionista esté configurada y probada, úsela con sus llamadas reales antes de pagar nada.',
  ribbon='Precio de fundador · primeros 5 negocios', free='30 días o 150 minutos gratis, desde la activación', then='Después, solo si decide quedarse:',
  per='/ mes', items=['400 minutos de llamadas incluidos cada mes','Inglés y español incluidos, sin cargos extra','Lo dejamos configurado con sus servicios, zona y horario','Mes a mes. Cancela cuando quiera','Minuto extra a $0.30, solo si lo aprueba, con el límite que usted fije'],
  btn='Solicitar mi prueba gratis', fine='Acceso anticipado, sujeto a disponibilidad. Sin tarjeta para la prueba. No se cobra nada a menos que decida continuar.',
  trial_h='Cómo funciona la prueba gratis', trial=[('1','Solicite su prueba','Llene el formulario y cuéntenos de su negocio. Le respondemos para confirmar disponibilidad.'),('2','La configuramos y la probamos con usted','Sus servicios, zona de trabajo, horario y qué cuenta como urgente. Cuando pasa la prueba la activamos, y ahí empiezan sus 30 días o 150 minutos, lo que llegue primero.'),('3','Usted decide','Se queda por $197 al mes o lo deja. Nunca hubo una tarjeta registrada, así que no se cobra nada.')],
  terms_h='Minutos y cobros, en palabras simples',
  terms=['Los minutos se cuentan por el tiempo real de llamada.','Le avisamos por email al llegar al 75 % y otra vez al 90 % de sus minutos del mes.','Los minutos extra están desactivados hasta que usted los apruebe por escrito, con un límite mensual que usted elige. Cada uno cuesta $0.30 y aparece detallado en su factura. Sin otros cargos.','Sin cargos sorpresa: sin su aprobación nunca se cobra un minuto extra, y durante la prueba gratis no se cobra absolutamente nada.']),
}

GEN_FAQ = {
'en': [
 ("Is it a real person?","No. It's an AI receptionist, and if a caller asks, it says so. It never pretends to be a person."),
 ("How does it know which language to use?","It listens to the caller's first words and answers in that language. No menus and no \"press 2 for Spanish\". If the caller switches, it switches too and keeps everything already said."),
 ("Does it understand Spanglish and different accents?","Yes. It handles callers who mix English and Spanish, and we test it with Mexican, Puerto Rican and Dominican Spanish."),
 ("Do I need a new phone number?","No. You keep your number and forward calls to your Contesta line, either all calls or only the ones you can't answer."),
 ("Can it book jobs directly on my calendar?","Not yet. Today it takes the appointment request with the day and morning or afternoon, and your office confirms the exact time."),
 ("Can it transfer urgent calls to my cell?","Not yet. Today it marks urgent calls as priority, and if a caller asks for a person it explains that you'll call back and takes the message."),
 ("Does it give prices?","No. It never quotes prices. It collects the details you need to quote the job yourself."),
 ("What happens after 400 minutes?","We email you at 75% and 90% of your minutes. Extra minutes ($0.30 each) are only billed if you approved them beforehand, up to the limit you set."),
 ("Is it only for roofers, plumbers and HVAC?","No. Those trades have their own pages, but it works for any business that gets phone calls: salons, law and immigration offices, real estate, landscaping, cleaning, auto shops, restaurants and more. We write its script with your services, hours and the questions your callers ask."),
],
'es': [
 ("¿Es una persona real?","No. Es una recepcionista con inteligencia artificial y, si el cliente pregunta, lo dice. Nunca finge ser una persona."),
 ("¿Cómo sabe en qué idioma contestar?","Escucha las primeras palabras del cliente y responde en ese idioma. Sin menús ni \"marque 2 para español\". Si el cliente cambia de idioma, cambia también y conserva todo lo que ya se dijo."),
 ("¿Entiende Spanglish y distintos acentos?","Sí. Atiende a clientes que mezclan inglés y español, y lo probamos con español de México, Puerto Rico y República Dominicana."),
 ("¿Necesito un número nuevo?","No. Conserva su número y desvía las llamadas a su línea de Contesta: todas, o solo las que no alcanza a contestar."),
 ("¿Puede agendar trabajos directo en mi calendario?","Todavía no. Hoy toma la solicitud de cita con el día y si es en la mañana o en la tarde, y su oficina confirma la hora exacta."),
 ("¿Puede pasarme las llamadas urgentes a mi celular?","Todavía no. Hoy marca las llamadas urgentes como prioridad y, si alguien pide hablar con una persona, explica que usted le devolverá la llamada y toma el recado."),
 ("¿Da precios?","No. Nunca da precios. Junta los datos que usted necesita para cotizar el trabajo."),
 ("¿Qué pasa después de los 400 minutos?","Le avisamos por email al 75 % y al 90 % de sus minutos. Los minutos extra ($0.30 cada uno) solo se cobran si usted los aprobó antes, hasta el límite que fijó."),
 ("¿Es solo para techos, plomería y aire acondicionado?","No. Esos oficios tienen su propia página, pero funciona para cualquier negocio que recibe llamadas: salones, abogados e inmigración, bienes raíces, jardinería, limpieza, talleres, restaurantes y más. Escribimos su guion con sus servicios, su horario y las preguntas que hacen sus clientes."),
]}

FORM = {
'en': dict(kicker='Early access', h2='Request your free trial.', lead='Tell us a bit about your business. We reply within one business day to confirm availability, and we test your setup with you before activating it.',
  points=['No credit card, no contract','We do the setup for you','English or Spanish, whichever you prefer'],
  name='Your name', biz='Business name', phone='Phone', email='Email', how='How should we contact you?', hows=[('phone','Phone call'),('email','Email')], need='(phone or email)', consent='I agree that Contesta AI may contact me about my trial by the method I chose. No marketing lists, and you can ask us to stop at any time.', trade='Trade', state='State', pref='Preferred language', msg='Anything we should know? (optional)',
  trades=['Roofing','Plumbing','HVAC','Remodeling, painting, drywall or concrete','Electrical','Cleaning','Auto repair','Landscaping or pest control','Salon or barbershop','Law or immigration office','Real estate or property management','Restaurant or catering','Tax, insurance or notary','Other'],
  langs=['English','Spanish'], send='Request my free trial', note='We only use your details to contact you about Contesta AI.', choose='Choose one'),
'es': dict(kicker='Acceso anticipado', h2='Solicite su prueba gratis.', lead='Cuéntenos un poco de su negocio. Le respondemos en menos de un día hábil para confirmar disponibilidad, y probamos la configuración con usted antes de activarla.',
  points=['Sin tarjeta y sin contrato','Nosotros hacemos la configuración','En español o en inglés, como prefiera'],
  name='Su nombre', biz='Nombre del negocio', phone='Teléfono', email='Email', how='¿Cómo prefiere que le contactemos?', hows=[('phone','Llamada'),('email','Email')], need='(teléfono o email)', consent='Acepto que Contesta AI me contacte sobre mi prueba por el medio que elegí. No usamos listas de marketing y puede pedirnos que paremos cuando quiera.', trade='Tipo de negocio', state='Estado', pref='Idioma preferido', msg='¿Algo que debamos saber? (opcional)',
  trades=['Techos','Plomería','Aire acondicionado (HVAC)','Remodelación, pintura, drywall o concreto','Electricidad','Limpieza','Taller mecánico','Jardinería o control de plagas','Salón o barbería','Abogados o inmigración','Bienes raíces o administración de propiedades','Restaurante o catering','Impuestos, seguros o notaría','Otro'],
  langs=['Español','Inglés'], send='Solicitar mi prueba gratis', note='Solo usamos sus datos para contactarle sobre Contesta AI.', choose='Elija una opción'),
}

HOME = {
'en': dict(
  title='Contesta AI | Bilingual AI Receptionist for Local Businesses',
  desc='AI receptionist that answers calls in English or Spanish, switches language mid-call and takes the details. For local businesses. Request a free trial.',
  kicker='Bilingual AI receptionist for local businesses', h1=['Every call answered.','In English or Spanish.'],
  lead="Contesta AI is built to answer 24/7. It detects the caller's language from the first words and switches mid-call if they do. You get the job details, not a voicemail.",
  cta2='Watch a sample call', assure=['No credit card','No contract','Early access, subject to availability'],
  strip=['Built to answer 24/7','English · Español · Spanglish','Screens out spam calls','Never quotes prices','Says it\'s an AI if asked'],
  how_k='How it works', how_h=['We set it up.','We test it together.'], how_lead='No tech work on your side. You keep your number and your routine.',
  steps=[('We set it up','We write your receptionist\'s script with your services, service area, hours and what counts as an emergency.','Setup'),('Test it, then forward your calls','We test it with you before activating it. Then send all calls, or only the ones you miss, to your Contesta line. Your customers dial the same number as always.','Test and activation'),('Get the job details','Each call is saved with the caller\'s name, number, address, the reason for the call and how urgent it is.','Every call')],
  feat_k='What it does today', feat_h=['Built for bilingual calls.','Clear about what\'s next.'], feat_lead='This is what our demo agent does today, tested on voice calls and test conversations. Anything still in progress is marked.',
  feats=[('lang','Detects the language by itself','English or Spanish from the caller\'s first words. No menus.',''),('switch','Switches mid-call','Understands Spanglish and keeps every detail when the caller changes language.',''),('urgent','Knows what can\'t wait','Asks the right questions and marks leaks, floods, no-cool and no-heat calls as urgent.',''),('cal','Takes appointment requests','Even callers who only ask for a price get offered a visit, without pressure. Changes and cancellations too. Your office confirms the time.',''),('msg','Takes messages for you','Suppliers, invoices, jobs in progress. If someone asks for a person, it says you\'ll call back and takes the message.',''),('faq','Answers the basics','Hours, service area and services, using only your real information. It never quotes prices.',''),('spam','Screens out spam','Marketing, SEO and loan pitches get a polite goodbye, not your time.',''),('log','Every call, organized','Name, number, address, the problem, urgent or not, with a short summary, currently written in Spanish.',''),('sms','Summary in your inbox','That summary arrives by email right after each call, with URGENT in the subject when it can\'t wait. By text message, coming soon.','')],
  ind_k='Industries', ind_h=['For any business','that can\'t afford to miss a call.'], ind_lead='These trades have their own page with sample calls from fictional businesses. The same receptionist adapts to any business: we write its script with your services, hours and the questions your callers ask.',
  also='Also for', more='See how it works',
  all_k='All kinds of businesses', all_h='If people call you, it can answer.',
  all_cta=('Don\'t see your business?','Tell us about it and we\'ll tell you if we can set up your receptionist for it.','Write to us'),
  cmp_k='Compare', cmp_h=['Contesta AI vs.','the usual options.'],
  cmp_cols=['','Contesta AI','In-house receptionist','Human answering service','Voicemail'],
  cmp_rows=[('Monthly cost','$197 with 400 minutes','About $3,170 full-time (U.S. median wage)','Often $300+ for about 30 calls','$0'),('Hours','Built for 24/7','Business hours','24/7','24/7'),('Spanish','Included, automatic','Only if you hire bilingual','Often an extra charge','Caller decides'),('Several calls at once','Yes','No','Yes','No'),('Captures job details','Yes, every call','Yes','Yes','Only if the caller leaves them'),('Contract','Month to month','Employment','Varies','None')],
  cmp_more='See the full price comparison of bilingual answering services',
  cmp_src='Sources: U.S. Bureau of Labor Statistics, receptionist median pay of $18.27/hour (May 2025), times 173 hours. Smith.ai published human receptionist plans (from about $300/month for 30 calls; Spanish line extra). Prices change; check each provider.',
  roi_k='Estimate', roi_h=['What are missed calls','costing you?'], roi_lead='Move the sliders with your own numbers. This is a simple estimate from your inputs, not a promise of results.',
  roi_miss='Calls you miss per week', roi_rate='Missed calls that would become a job', roi_val='Average job value',
  roi_out='Possible revenue per month from calls you\'re missing today', roi_jobs='jobs per month',
  faq_k='FAQ', faq_h=['Straight', 'answers.'], faq_lead='Still have a question? Send it with the form and we\'ll answer within one business day.',
),
'es': dict(
  title='Contesta AI | Recepcionista con IA bilingüe para negocios locales',
  desc='Recepcionista con IA que contesta en inglés o español, cambia de idioma a mitad de llamada y toma los datos. Para negocios locales. Solicite una prueba gratis.',
  kicker='Recepcionista con IA bilingüe para negocios locales', h1=['Cada llamada contestada.','En inglés o en español.'],
  lead='Contesta AI está diseñada para atender 24/7. Detecta el idioma del cliente desde las primeras palabras y cambia a mitad de llamada si el cliente cambia. Usted recibe los datos del trabajo, no un buzón de voz.',
  cta2='Ver una llamada de ejemplo', assure=['Sin tarjeta','Sin contrato','Acceso anticipado, sujeto a disponibilidad'],
  strip=['Diseñada para contestar 24/7','English · Español · Spanglish','Filtra llamadas de spam','Nunca da precios','Dice que es IA si le preguntan'],
  how_k='Cómo funciona', how_h=['La configuramos por usted.','Y la probamos juntos.'], how_lead='Sin trabajo técnico de su parte. Usted conserva su número y su rutina.',
  steps=[('Lo configuramos','Escribimos el guion de su recepcionista con sus servicios, zona de trabajo, horario y qué cuenta como emergencia.','Configuración'),('La probamos y usted desvía sus llamadas','La probamos con usted antes de activarla. Después manda todas las llamadas, o solo las que no contesta, a su línea de Contesta. Sus clientes marcan el mismo número de siempre.','Prueba y activación'),('Recibe los datos del trabajo','Cada llamada queda guardada con el nombre, teléfono y dirección del cliente, el motivo de la llamada y qué tan urgente es.','Cada llamada')],
  feat_k='Lo que hace hoy', feat_h=['Hecha para llamadas bilingües.','Y claros con lo que falta.'], feat_lead='Esto es lo que hace hoy nuestro agente de demostración, probado en llamadas de voz y conversaciones de prueba. Lo que todavía estamos terminando está marcado.',
  feats=[('lang','Detecta el idioma sola','Inglés o español desde las primeras palabras del cliente. Sin menús.',''),('switch','Cambia a mitad de llamada','Entiende Spanglish y conserva cada dato cuando el cliente cambia de idioma.',''),('urgent','Sabe qué no puede esperar','Hace las preguntas correctas y marca como urgentes goteras, inundaciones y equipos sin aire o sin calefacción.',''),('cal','Toma solicitudes de cita','Incluso a quien solo pregunta el precio le ofrece una visita, sin presionar. También cambios y cancelaciones. Su oficina confirma la hora.',''),('msg','Toma sus recados','Proveedores, facturas, trabajos en curso. Si piden hablar con una persona, explica que usted le devuelve la llamada y toma el recado.',''),('faq','Responde lo básico','Horario, zona de servicio y servicios, solo con su información real. Nunca da precios.',''),('spam','Filtra el spam','Marketing, SEO y préstamos reciben un adiós amable, no su tiempo.',''),('log','Cada llamada, ordenada','Nombre, teléfono, dirección, el problema, si es urgente o no, con un resumen corto en español.',''),('sms','Resumen en su email','Ese resumen le llega por email al terminar cada llamada, con URGENTE en el asunto si no puede esperar. Por mensaje de texto, muy pronto.','')],
  ind_k='Industrias', ind_h=['Para cualquier negocio','que no puede perder una llamada.'], ind_lead='Estos oficios tienen su propia página con llamadas de ejemplo de negocios ficticios. La misma recepcionista se adapta a cualquier negocio: escribimos su guion con sus servicios, su horario y las preguntas que hacen sus clientes.',
  also='También para', more='Ver cómo funciona',
  all_k='Todo tipo de negocios', all_h='Si le llaman clientes, ella contesta.',
  all_cta=('¿Su negocio no aparece?','Cuéntenos cómo es y le decimos si podemos configurar su recepcionista para él.','Escríbanos'),
  cmp_k='Compara', cmp_h=['Contesta AI frente a','las opciones de siempre.'],
  cmp_cols=['','Contesta AI','Recepcionista en planta','Servicio de contestador humano','Buzón de voz'],
  cmp_rows=[('Costo mensual','$197 con 400 minutos','Unos $3,170 a tiempo completo (salario medio en EE. UU.)','Con frecuencia $300+ por unas 30 llamadas','$0'),('Horario','Diseñada para 24/7','Horario de oficina','24/7','24/7'),('Español','Incluido, automático','Solo si contrata a alguien bilingüe','Muchas veces con cargo extra','El cliente decide'),('Varias llamadas a la vez','Sí','No','Sí','No'),('Toma los datos del trabajo','Sí, en cada llamada','Sí','Sí','Solo si el cliente los deja'),('Contrato','Mes a mes','Laboral','Varía','Ninguno')],
  cmp_more='Vea la comparación completa de precios de recepcionistas bilingües',
  cmp_src='Fuentes: Oficina de Estadísticas Laborales de EE. UU. (BLS), salario medio de recepcionistas de $18.27/hora (mayo de 2025), por 173 horas. Planes publicados de recepcionistas humanos de Smith.ai (desde unos $300/mes por 30 llamadas; línea en español con cargo extra). Los precios cambian; consulte a cada proveedor.',
  roi_k='Calcula', roi_h=['¿Cuánto le cuestan','las llamadas perdidas?'], roi_lead='Mueva los controles con sus propios números. Es un cálculo simple con sus datos, no una promesa de resultados.',
  roi_miss='Llamadas que pierde por semana', roi_rate='Llamadas perdidas que serían un trabajo', roi_val='Valor promedio de un trabajo',
  roi_out='Ingresos posibles al mes de llamadas que hoy pierde', roi_jobs='trabajos al mes',
  faq_k='Preguntas', faq_h=['Respuestas', 'directas.'], faq_lead='¿Le queda una duda? Envíela con el formulario y le respondemos en menos de un día hábil.',
)}

ALL_BIZ = {
'en': [
 ('Salons and barbershops','Appointment requests, changes and cancellations, hours and services.'),
 ('Law and immigration offices','New client intake: name, phone, type of case and how urgent it is.'),
 ('Real estate and property management','Showing requests, maintenance calls and messages for the agent.'),
 ('Landscaping and pest control','Estimate requests with address, the problem and the best time to visit.'),
 ('Cleaning companies','Quote requests with the type of cleaning, size of the place and preferred day.', 'cleaning'),
 ('Auto repair shops','What the car is doing, make and model, and a request to bring it in.', 'auto-repair'),
 ('Electricians and handymen','Repairs and urgent calls, with the address and what needs fixing.', 'electrical'),
 ('Moving companies','Moving date, origin and destination, so you can send the quote.'),
 ('Restaurants and catering','Hours, location and catering or large-party requests for your team to confirm.'),
 ('Tax, insurance and notary offices','Appointment requests and messages in the season when calls pile up.'),
 ('Painters, pools and locksmiths','Job requests with the address and details, even after hours.'),
 ('Any local business','Every call answered in English or Spanish, with the details written down.'),
],
'es': [
 ('Salones y barberías','Solicitudes de cita, cambios y cancelaciones, horario y servicios.'),
 ('Abogados e inmigración','Datos del cliente nuevo: nombre, teléfono, tipo de caso y qué tan urgente es.'),
 ('Bienes raíces y administración de propiedades','Pedidos para ver una propiedad, llamadas de mantenimiento y recados para el agente.'),
 ('Jardinería y control de plagas','Pedidos de cotización con dirección, el problema y la mejor hora para la visita.'),
 ('Limpieza','Pedidos de cotización con el tipo de limpieza, tamaño del lugar y día preferido.', 'cleaning'),
 ('Talleres mecánicos','Qué le pasa al carro, marca y modelo, y la solicitud para traerlo.', 'auto-repair'),
 ('Electricistas y handymen','Reparaciones y llamadas urgentes, con la dirección y qué hay que arreglar.', 'electrical'),
 ('Mudanzas','Fecha, origen y destino de la mudanza para que usted envíe la cotización.'),
 ('Restaurantes y catering','Horario, ubicación y pedidos de catering o grupos grandes para que su equipo confirme.'),
 ('Impuestos, seguros y notarías','Solicitudes de cita y recados en la temporada en que las llamadas se acumulan.'),
 ('Pintores, piscinas y cerrajeros','Pedidos de trabajo con dirección y detalles, incluso fuera de horario.'),
 ('Cualquier negocio local','Cada llamada contestada en inglés o en español, con los datos anotados.'),
],
}
PAGE_IND = {
'en': dict(home='Home', kick='For {n}', calls_k='The calls it handles', calls_h='It knows what matters in your calls.', intake_h='What it writes down on every call',
  sample_k='Sample call', sample_h='Read a full call.', sample_note='Fictional business. The office confirms appointment times by text.', price_h='One plan for every trade.', price_link='See pricing details',
  guide='How to forward only the calls you miss, carrier by carrier', others='Other industries', faq_h='Questions from {n}'),
'es': dict(home='Inicio', kick='Para {n}', calls_k='Las llamadas que atiende', calls_h='Sabe qué importa en sus llamadas.', intake_h='Lo que anota en cada llamada',
  sample_k='Llamada de ejemplo', sample_h='Lea una llamada completa.', sample_note='Negocio ficticio. La oficina confirma la hora de las citas por mensaje.', price_h='Un solo plan para todos los oficios.', price_link='Ver detalles del precio',
  guide='Cómo desviar solo las llamadas que no contesta, compañía por compañía', others='Otras industrias', faq_h='Preguntas de {n}'),
}
KICK_NAME = {'en':{'roofing':'roofers','plumbing':'plumbers','hvac':'HVAC companies','contractors':'Hispanic-owned contractors','electrical':'electricians','cleaning':'cleaning companies','auto-repair':'auto repair shops'},
             'es':{'roofing':'techadores','plumbing':'plomeros','hvac':'empresas de aire acondicionado','contractors':'contratistas hispanos','electrical':'electricistas','cleaning':'empresas de limpieza','auto-repair':'talleres mecánicos'}}

# ---------- building blocks ----------
def head(lang, title, desc, path, alt_path, ld, og_type='website'):
    path = to_en(path)
    META.setdefault(path, {})[lang] = (title, desc)
    LDS.setdefault(path, {})[lang] = ld
    return ''

def real_head(path, noindex=False, lang='en'):
    """path is the English path; lang is the language this file opens in."""
    m = META[path]; t, d = m[lang]
    paths = {'en': path, 'es': to_es(path)} if not noindex else {'en': path, 'es': path}
    me = paths[lang]
    lds = ''.join('<script type="application/ld+json">' + json.dumps(x, ensure_ascii=False) + '</script>\n' for x in LDS.get(path, {}).get(lang, []))
    meta = json.dumps({l: {'t': v[0], 'd': v[1], 'u': BASE + paths[l]} for l, v in m.items()}, ensure_ascii=False).replace('</', '<\\/')
    alts = '' if noindex else (f'<link rel="canonical" href="{abs_url(me)}">\n<link rel="alternate" hreflang="en" href="{abs_url(paths["en"])}">\n'
            f'<link rel="alternate" hreflang="es" href="{abs_url(paths["es"])}">\n<link rel="alternate" hreflang="x-default" href="{abs_url(paths["en"])}">')
    loc, loc2 = ('es_US', 'en_US') if lang == 'es' else ('en_US', 'es_US')
    # Language: the URL decides (Googlebot sees exactly that). A saved choice from the switch wins for people;
    # with no saved choice, a Spanish browser opening an English URL gets Spanish. ?lang= forces it.
    return f'''<!doctype html>
<html lang="{lang}" class="no-js">
<head>
<meta charset="utf-8">
{OLD_JS}
<meta name="viewport" content="width=device-width,initial-scale=1">
<script>try{{var u=document.documentElement.lang,q=new URLSearchParams(location.search).get('lang'),s=localStorage.getItem('ca_lang'),n=(navigator.language||'').slice(0,2).toLowerCase(),l=q||s||(u==='en'&&n==='es'?'es':u);if(l==='es'||l==='en'){{document.documentElement.lang=l;if(q)localStorage.setItem('ca_lang',q)}}}}catch(e){{}}</script>
<title>{E(t)}</title>
<meta name="description" content="{E(d)}">
{'<meta name="robots" content="noindex">' if noindex else alts}
<meta name="theme-color" content="#14171b">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Contesta AI">
<meta property="og:title" content="{E(t)}">
<meta property="og:description" content="{E(d)}">
<meta property="og:url" content="{abs_url(me)}">
<meta property="og:image" content="{SITE}/assets/og-{lang}.png">
<meta property="og:locale" content="{loc}">
<meta property="og:locale:alternate" content="{loc2}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{FAVICON}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{BASE}/assets/site.css?v={TODAY}">
<script type="application/json" id="pagemeta">{meta}</script>
{lds}</head>
<body>
'''

def nav(lang, alt_path, home_prefix):
    return ''

def real_nav(home_prefix):
    """home_prefix: '' on the home page (same-page anchors), otherwise the home URLs are used."""
    hp = {'en': home_prefix and rel(url('en')), 'es': home_prefix and rel(url('es'))}
    links = ''
    for lang in ('en', 'es'):
        sfx = '-es' if lang == 'es' else ''
        links += ''.join(f'<a data-l="{lang}" href="{hp[lang]}#{a}{sfx}">{E(t)}</a>' for a, t in S[lang]['nav'])
    lb = '<span data-l="en">Español</span><span data-l="es">English</span>'
    cta = f'<a class="btn sig" data-l="en" href="{hp["en"]}#join">{S["en"]["cta"]}</a><a class="btn sig" data-l="es" href="{hp["es"]}#join-es">{S["es"]["cta"]}</a>'
    return f'''<a class="skip" href="#top">Skip to content</a>
<nav class="top" aria-label="Main">
 <div class="wrap">
  <a class="brand" data-l="en" href="{rel(url('en'))}">{MARK}Contesta AI</a><a class="brand" data-l="es" href="{rel(url('es'))}">{MARK}Contesta AI</a>
  <div class="links">{links}</div>
  <button class="langlink langbtn" type="button" aria-label="Switch language / Cambiar idioma">{lb}</button>
  {cta}
  <button class="menu" id="menu" type="button" aria-expanded="false" aria-label="Menu"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#121417" stroke-width="2.4" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
 </div>
 <div class="panel">{links}<button class="langbtn panel-lang" type="button">{lb}</button>{cta}</div>
</nav>
'''

def device(lang, calls):
    s = S[lang]
    data = json.dumps(calls, ensure_ascii=False).replace('</', '<\\/')
    return f'''<div class="stage fade" id="demo">
 <div class="notif" id="notif" role="status"><span class="ic">{OKIC}</span><div><b id="nT"></b><span id="nD"></span></div></div>
 <div class="device">
  <div class="dhead"><span class="avatar">{PHONE}</span><div class="dmeta"><b id="biz"></b><span>{s['demo_sub']}</span></div><span class="timer"><i></i><span id="clock">0:00</span></span></div>
  <div class="wave" id="wave"><div class="wtop"><span>{s['lang_label']}<span class="chip" id="chip">EN</span></span><span class="who" id="who"></span></div><div class="bars" id="bars"></div></div>
  <div class="log" id="log" aria-live="polite"></div>
  <div class="tabs" id="tabs" role="tablist"></div>
 </div>
 <p class="illus">{s['demo_line']}</p>
 <script type="application/json" id="calls">{data}</script>
</div>'''

def call_obj(lang, d, tab=None):
    return {'tab': tab or d['tab'][lang], 'biz': d['biz'], 'done': d['done'][lang], 'm': d['m']}

def faq_block(lang, items, kicker, h2, lead):
    det = ''.join(f'<details><summary>{E(q)}<i></i></summary><p>{E(a)}</p></details>' for q, a in items)
    return f'''<section class="stone" id="faq"><div class="wrap faq-grid">
 <div class="rv"><div class="kicker">{E(kicker)}</div><h2>{h2}</h2><p class="lead">{E(lead)}</p></div>
 <div class="rv d1">{det}</div>
</div></section>
'''

def form_block(lang):
    f = FORM[lang]
    pts = ''.join(f'<li>{CHECK}<span>{E(p)}</span></li>' for p in f['points'])
    trades = ''.join(f'<option>{E(t)}</option>' for t in f['trades'])
    langs = ''.join(f'<option>{E(t)}</option>' for t in f['langs'])
    hows = ''.join(f'<label class="pill"><input type="radio" name="contact_pref" value="{v}"{" checked" if k == 0 else ""}><span>{E(t)}</span></label>' for k, (v, t) in enumerate(f['hows']))
    return f'''<section class="dark join" id="join"><div class="wrap">
 <div class="rv"><div class="kicker">{f['kicker']}</div><h2>{f['h2']}</h2><p class="lead">{f['lead']}</p><ul class="checks">{pts}</ul></div>
 <form id="lead" class="rv d1" novalidate>
  <div class="two"><label>{f['name']} *<input name="name" id="f-name" autocomplete="name" required></label><label>{f['biz']} *<input name="business" id="f-biz" autocomplete="organization" required></label></div>
  <fieldset class="how"><legend>{f['how']} *</legend>{hows}</fieldset>
  <div class="two"><label><span>{f['phone']} <b class="req" data-for="phone">*</b></span><input name="phone" id="f-phone" type="tel" autocomplete="tel"></label><label><span>{f['email']} <b class="req" data-for="email">*</b></span><input name="email" id="f-email" type="email" autocomplete="email"></label></div>
  <div class="two"><label>{f['trade']}<select name="trade" id="f-trade"><option value="">{f['choose']}</option>{trades}</select></label><label>{f['state']}<input name="state" id="f-state" autocomplete="address-level1" placeholder="TX"></label></div>
  <label>{f['pref']}<select name="language" id="f-lang">{langs}</select></label>
  <label>{f['msg']}<textarea name="message" id="f-msg"></textarea></label>
  <input type="text" name="_honey" tabindex="-1" autocomplete="off" style="display:none" aria-hidden="true">
  <input type="text" name="website" tabindex="-1" autocomplete="off" style="display:none" aria-hidden="true">
  <label class="consent"><input type="checkbox" name="consent" id="f-consent" value="yes" required><span>{f['consent']}</span></label>
  <button class="btn sig" type="submit">{f['send']} {ARROW}</button>
  <div class="ok" id="ok" role="status"></div>
  <p class="formnote">{f['note']} <a href="{rel(url(lang, 'privacy' if lang=='en' else 'privacidad'))}">{S[lang]['privacy']}</a></p>
 </form>
</div></section>
'''

def pricing_block(lang, home_prefix=''):
    p = PRICE[lang]
    items = ''.join(f'<li>{CHECK}<span>{E(i)}</span></li>' for i in p['items'])
    trial = ''.join(f'<div><span>{n}</span><span><b>{E(t)}</b><p>{E(d)}</p></span></div>' for n, t, d in p['trial'])
    terms = ''.join(f'<li>{CHECK}<span>{E(t)}</span></li>' for t in p['terms'])
    return f'''<section id="pricing"><div class="wrap">
 <div class="head2 rv"><div><div class="kicker">{p['kicker']}</div><h2>{p['h2'][0]}<br><span style="color:#80858d">{p['h2'][1]}</span></h2></div><p class="lead">{p['lead']}</p></div>
 <div class="price-grid">
  <div class="plan rv">
   <span class="ribbon"><i></i>{p['ribbon']}</span>
   <p class="free">{p['free']}</p>
   <p class="then">{p['then']}</p>
   <div class="amount"><b>$197</b><span>{p['per']}</span></div>
   <ul>{items}</ul>
   <a class="btn sig" href="{home_prefix}#join">{p['btn']} {ARROW}</a>
   <p class="fine">{p['fine']}</p>
  </div>
  <div class="rv d1">
   <h3>{p['trial_h']}</h3>
   <div class="trial">{trial}</div>
   <h3 style="margin-top:34px">{p['terms_h']}</h3>
   <ul class="checks terms">{terms}</ul>
  </div>
 </div>
</div></section>
'''

def footer(lang):
    return ''

def footer_html(lang):
    s = S[lang]
    pre = rel(url(lang))
    prod = ''.join(f'<li><a href="{pre}#{a}">{E(t)}</a></li>' for a, t in s['nav'])
    inds = ''.join(f'<li><a href="{rel(url(lang, i["slug"][lang]))}">{E(i["name"][lang])}</a></li>' for i in INDUSTRIES)
    guides = ''.join(f'<li><a href="{rel(url(lang, g["slug"][lang]))}">{E(g["name"][lang])}</a></li>' for g in GUIDES)
    alt = url('es' if lang == 'en' else 'en')
    return f'''<footer data-l="{lang}"><div class="wrap">
 <div class="cols">
  <div><a class="brand" href="{pre}">{MARK}Contesta AI</a><p>{s['footer_tag']}</p></div>
  <div><b>{s['f_product']}</b><ul>{prod}</ul></div>
  <div><b>{s['f_ind']}</b><ul>{inds}</ul></div>
  <div><b>{s['f_guides']}</b><ul class="gap">{guides}</ul><b>{s['f_co']}</b><ul><li><a href="mailto:{EMAIL}">{s['contact']}</a></li><li><a href="{rel(url(lang, 'privacy' if lang=='en' else 'privacidad'))}">{s['privacy']}</a></li><li><button type="button" class="langbtn flink">{s['other']}</button></li></ul></div>
 </div>
 <div class="legal"><span>© {datetime.date.today().year} {s['rights']}</span><a href="mailto:{EMAIL}">{EMAIL}</a></div>
</div></footer>
'''

def ld_org():
    return {"@context":"https://schema.org","@type":"Organization","name":"Contesta AI","url":SITE+"/","email":EMAIL,"logo":SITE+"/assets/logo.png",
            "description":"Bilingual English/Spanish AI voice receptionist for U.S. local businesses."}
def ld_service(lang, name, desc, path, audience=None):
    d = {"@context":"https://schema.org","@type":"Service","name":name,"serviceType":"AI phone receptionist / answering service","description":desc,
         "url":abs_url(path),"provider":{"@type":"Organization","name":"Contesta AI","url":SITE+"/"},"areaServed":{"@type":"Country","name":"United States"},
         "availableLanguage":["English","Spanish"],"inLanguage":lang,
         "offers":{"@type":"Offer","price":"197","priceCurrency":"USD","description":("Early access, subject to availability. Free trial of 30 days or 150 minutes from activation, no credit card. Then $197/month with 400 minutes; extra minutes $0.30 only if approved." if lang=='en' else "Acceso anticipado, sujeto a disponibilidad. Prueba gratis de 30 días o 150 minutos desde la activación, sin tarjeta. Luego $197/mes con 400 minutos; minuto extra $0.30 solo si se aprueba."),
                   "priceSpecification":{"@type":"UnitPriceSpecification","price":"197","priceCurrency":"USD","unitText":"MONTH"}}}
    if audience: d["audience"] = {"@type":"BusinessAudience","name":audience}
    return d
def ld_faq(items):
    return {"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}} for q, a in items]}
def ld_crumbs(lang, name, path):
    return {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
        {"@type":"ListItem","position":1,"name":PAGE_IND[lang]['home'],"item":abs_url(url(lang))},
        {"@type":"ListItem","position":2,"name":name,"item":abs_url(path)}]}

def write(path, content, lang=None):
    PARTS.setdefault(to_en(path), {})[lang] = content

def out_file(path, content):
    fp = os.path.join(ROOT, path.strip('/'), 'index.html') if path.endswith('/') else os.path.join(ROOT, path.strip('/'))
    os.makedirs(os.path.dirname(fp), exist_ok=True)
    open(fp, 'w', encoding='utf-8').write(content)

import re
def es_ids(h):
    h = re.sub(r' id="([^"]+)"', r' id="\1-es"', h)
    h = re.sub(r'href="([^"#]*)#([\w-]+)"', r'href="\1#\2-es"', h)
    return h

def assemble(path, home_prefix):
    en, es = PARTS[path]['en'], PARTS[path]['es']
    en = en.replace('<main id="main">', '<main data-l="en" id="top">', 1)
    es = es_ids(es.replace('<main id="main">', '<main data-l="es">', 1))
    body = real_nav(home_prefix) + en + es + footer_html('en') + es_ids(footer_html('es'))
    body += f'<script src="{BASE}/assets/site.js?v={TODAY}" defer></script>\n</body>\n</html>\n'
    out_file(path, real_head(path, lang='en') + body)
    out_file(to_es(path), real_head(path, lang='es') + body)

def redirect(old, new):
    target = BASE + new + '?lang=es'
    out_file(old, f'<!doctype html><html lang="es"><head><meta charset="utf-8">{OLD_JS}<title>Contesta AI</title><meta name="robots" content="noindex"><link rel="canonical" href="{abs_url(new)}"><meta http-equiv="refresh" content="0; url={target}"><script>location.replace({json.dumps(target)}+location.hash)</script></head><body><a href="{target}">Contesta AI</a></body></html>\n')

# ---------- pages ----------
def home(lang):
    h = HOME[lang]; path = url(lang); alt = url('es' if lang == 'en' else 'en')
    calls = [call_obj(lang, IND[x['ind']]['demo'][x.get('i', 0)], x['tab'][lang]) for x in HOME_DEMO]
    assure = ''.join(f'<li>{CHECK}{E(a)}</li>' for a in h['assure'])
    strip = ''.join(f'<li>{CHECK}{E(a)}</li>' for a in h['strip'])
    steps = ''.join(f'<div class="step"><div class="n">{k+1}</div><div class="t">{E(t3)}</div><h3>{E(t1)}</h3><p>{E(t2)}</p></div>' for k, (t1, t2, t3) in enumerate(h['steps']))
    feats = ''.join(f'<div class="feat rv{" d1" if k%3==1 else " d2" if k%3==2 else ""}"><div class="ic">{IC[i]}</div><h3>{E(t)}{f" <span class=badge>{E(b)}</span>" if b else ""}</h3><p>{E(d)}</p></div>' for k, (i, t, d, b) in enumerate(h['feats']))
    feat_inds = [i for i in INDUSTRIES if i.get('featured')]
    other_inds = [i for i in INDUSTRIES if not i.get('featured')]
    inds = ''.join(f'<a class="ind rv" href="{rel(url(lang, i["slug"][lang]))}"><b>{E(i["name"][lang])}</b><span>{E(i["card"][lang])}</span><em>{h["more"]} →</em></a>' for i in feat_inds)
    def biz(t):
        n, d = t[0], t[1]
        if len(t) > 2:
            n = f'<a href="{rel(url(lang, IND[t[2]]["slug"][lang]))}">{E(n)} →</a>'
        else:
            n = E(n)
        return f'<li><b>{n}</b><span>{E(d)}</span></li>'
    allbiz = ''.join(biz(t) for t in ALL_BIZ[lang])
    also = ', '.join(f'<a href="{rel(url(lang, i["slug"][lang]))}">{E(i["name"][lang].lower() if lang=="en" else i["name"][lang].lower())}</a>' for i in other_inds)
    rows = ''.join('<tr><th scope="row">' + E(r[0]) + '</th>' + ''.join(f'<td{" class=us" if k==0 else ""}>{E(c)}</td>' for k, c in enumerate(r[1:])) + '</tr>' for r in h['cmp_rows'])
    cols = ''.join(f'<th scope="col"{" class=us" if k==1 else ""}>{E(c)}</th>' for k, c in enumerate(h['cmp_cols']))
    faqs = GEN_FAQ[lang]
    ld = [ld_org(), {"@context":"https://schema.org","@type":"WebSite","name":"Contesta AI","url":SITE+"/","inLanguage":lang},
          ld_service(lang, "Contesta AI", h['desc'], path), ld_faq(faqs)]
    out = head(lang, h['title'], h['desc'], path, alt, ld) + nav(lang, alt, '')
    out += f'''<main id="main">
<section class="hero"><div class="wrap">
 <div>
  <div class="kicker fade">{h['kicker']}</div>
  <h1><span class="rise"><span>{h['h1'][0]}</span></span><span class="rise"><span class="soft">{h['h1'][1]}</span></span></h1>
  <p class="lead fade">{h['lead']}</p>
  <div class="cta fade"><a class="btn sig" href="#join">{PRICE[lang]['btn']} {ARROW}</a><a class="btn line" href="#demo">{PLAY} {h['cta2']}</a></div>
  <ul class="assure fade">{assure}</ul>
 </div>
 {device(lang, calls)}
</div></section>
<div class="strip"><div class="wrap"><ul>{strip}</ul></div></div>
<section id="how"><div class="wrap">
 <div class="head2 rv"><div><div class="kicker">{h['how_k']}</div><h2>{h['how_h'][0]}<br><span style="color:#80858d">{h['how_h'][1]}</span></h2></div><p class="lead">{h['how_lead']}</p></div>
 <div class="steps" data-seq><div class="rail"><i></i></div>{steps}</div>
</div></section>
<section class="stone" id="features"><div class="wrap">
 <div class="head2 rv"><div><div class="kicker">{h['feat_k']}</div><h2>{h['feat_h'][0]}<br><span style="color:#80858d">{h['feat_h'][1]}</span></h2></div><p class="lead">{h['feat_lead']}</p></div>
 <div class="grid3">{feats}</div>
</div></section>
<section id="industries"><div class="wrap">
 <div class="head2 rv"><div><div class="kicker">{h['ind_k']}</div><h2>{h['ind_h'][0]}<br><span style="color:#80858d">{h['ind_h'][1]}</span></h2></div><p class="lead">{h['ind_lead']}</p></div>
 <div class="inds four">{inds}</div>
 <div class="allbiz rv"><div class="kicker">{h['all_k']}</div><h3>{h['all_h']}</h3><ul>{allbiz}</ul>
 <div class="allcta"><div><b>{E(h['all_cta'][0])}</b><span>{E(h['all_cta'][1])}</span></div><a class="btn sig" href="#join">{E(h['all_cta'][2])} {ARROW}</a></div></div>
</div></section>
<section class="stone" id="compare"><div class="wrap">
 <div class="rv" style="margin-bottom:40px"><div class="kicker">{h['cmp_k']}</div><h2>{h['cmp_h'][0]}<br><span style="color:#80858d">{h['cmp_h'][1]}</span></h2></div>
 <div class="tablewrap rv"><table><thead><tr>{cols}</tr></thead><tbody>{rows}</tbody></table></div>
 <p class="src">{h['cmp_src']} <a href="https://www.bls.gov/ooh/office-and-administrative-support/receptionists.htm" rel="nofollow noopener" target="_blank">BLS</a> · <a href="https://smith.ai/pricing" rel="nofollow noopener" target="_blank">Smith.ai</a></p>
 <p class="more"><a href="{guide_url(lang, 'cost')}">{h['cmp_more']} →</a></p>
</div></section>
<section id="roi"><div class="wrap">
 <div class="head2 rv"><div><div class="kicker">{h['roi_k']}</div><h2>{h['roi_h'][0]}<br><span style="color:#80858d">{h['roi_h'][1]}</span></h2></div><p class="lead">{h['roi_lead']}</p></div>
 <div class="calc rv" id="calc">
  <div>
   <label><span class="row">{h['roi_miss']}<output id="oMiss">5</output></span><input type="range" id="cMiss" min="1" max="40" value="5"></label>
   <label><span class="row">{h['roi_rate']}<output id="oRate">25%</output></span><input type="range" id="cRate" min="5" max="70" step="5" value="25"></label>
   <label><span class="row">{h['roi_val']}<output id="oVal">$800</output></span><input type="range" id="cVal" min="150" max="12000" step="50" value="800"></label>
  </div>
  <div class="result"><p>{h['roi_out']}</p><div class="big" id="rRev">$0</div><p><b id="rJobs">0</b> {h['roi_jobs']}</p></div>
 </div>
</div></section>
{pricing_block(lang)}
{faq_block(lang, faqs, h['faq_k'], h['faq_h'][0] + '<br><span style="color:#80858d">' + h['faq_h'][1] + '</span>', h['faq_lead'])}
{form_block(lang)}
</main>
'''
    out += footer(lang)
    write(path, out, lang)

def industry(lang, ind):
    pi = PAGE_IND[lang]; path = url(lang, ind['slug'][lang]); other = 'es' if lang == 'en' else 'en'
    alt = url(other, ind['slug'][other]); home_prefix = rel(url(lang))
    calls = [call_obj(lang, d) for d in ind['demo']]
    callsl = ''.join(f'<div class="{"u" if u else ""}"><b>{E(t)}</b><span>{E(d)}</span></div>' for t, d, u in ind['calls'][lang])
    intake = ''.join(f'<li>{CHECK}{E(x)}</li>' for x in ind['intake'][lang])
    s0 = ind['demo'][0]
    script = ''.join(f'<div class="msg {m[0]}"><small>{"Contesta AI" if m[0]=="a" else ("Caller" if lang=="en" else "Cliente")}</small><span>{E(m[2])}</span></div>' for m in s0['m'])
    faqs = ind['faq'][lang] + GEN_FAQ[lang][:2] + [GEN_FAQ[lang][7]]
    others = ''.join(f'<a class="ind" href="{rel(url(lang, i["slug"][lang]))}"><b>{E(i["name"][lang])}</b><span>{E(i["card"][lang])}</span></a>' for i in INDUSTRIES if i['key'] != ind['key'] and i.get('featured'))
    kn = KICK_NAME[lang][ind['key']]
    ld = [ld_org(), ld_service(lang, ind['title'][lang].split(' | ')[0], ind['desc'][lang], path, kn), ld_faq(faqs), ld_crumbs(lang, ind['name'][lang], path)]
    out = head(lang, ind['title'][lang], ind['desc'][lang], path, alt, ld) + nav(lang, alt, home_prefix)
    p = PRICE[lang]
    out += f'''<main id="main">
<section class="hero"><div class="wrap">
 <div>
  <nav class="crumbs fade" aria-label="Breadcrumb"><a href="{home_prefix}">{pi['home']}</a><span>/</span><span>{E(ind['name'][lang])}</span></nav>
  <div class="kicker fade">{E(pi['kick'].format(n=kn))}</div>
  <h1><span class="rise"><span>{E(ind['h1'][lang][0])}</span></span><span class="rise"><span class="soft">{E(ind['h1'][lang][1])}</span></span></h1>
  <p class="lead fade">{E(ind['lead'][lang])}</p>
  <div class="cta fade"><a class="btn sig" href="#join">{p['btn']} {ARROW}</a><a class="btn line" href="#sample">{PLAY} {HOME[lang]['cta2']}</a></div>
  <ul class="assure fade">{''.join(f'<li>{CHECK}{E(a)}</li>' for a in HOME[lang]['assure'])}</ul>
 </div>
 {device(lang, calls)}
</div></section>
<div class="strip"><div class="wrap"><ul>{''.join(f'<li>{CHECK}{E(a)}</li>' for a in HOME[lang]['strip'])}</ul></div></div>
<section><div class="wrap two-col">
 <div class="rv"><div class="kicker">{pi['calls_k']}</div><h2>{pi['calls_h']}</h2><h3 style="margin-top:34px">{pi['intake_h']}</h3><ul class="intake">{intake}</ul></div>
 <div class="calls rv d1">{callsl}</div>
</div></section>
<section class="stone" id="sample"><div class="wrap two-col">
 <div class="rv"><div class="kicker">{pi['sample_k']}</div><h2>{pi['sample_h']}</h2><p class="lead">{pi['sample_note']}</p>
  <div class="plan" style="margin-top:30px"><span class="ribbon"><i></i>{p['ribbon']}</span><p class="free">{p['free']}</p><p class="then">{p['then']}</p><div class="amount"><b>$197</b><span>{p['per']}</span></div><p class="fine" style="text-align:left">{p['items'][0]}. {p['items'][4]}.</p><a class="btn ink" style="margin-top:18px;width:100%" href="{home_prefix}#pricing">{pi['price_link']} {ARROW}</a></div>
 </div>
 <div class="script rv d1" aria-label="{E(s0['biz'])}">{script}</div>
</div></section>
{faq_block(lang, faqs, PAGE_IND[lang]['faq_h'].format(n=kn), E(pi['faq_h'].format(n=kn)), HOME[lang]['faq_lead'])}
<section><div class="wrap"><div class="kicker rv">{pi['others']}</div><div class="inds rv">{others}</div><p class="more"><a href="{guide_url(lang, 'forward')}">{pi['guide']} →</a></p></div></section>
{form_block(lang)}
</main>
'''
    out += footer(lang)
    write(path, out, lang)

PRIV = {
'en': ('Privacy policy','How Contesta AI handles the information you send us and the calls we answer for our clients.',
 [('What we collect','When you fill out our form we receive your name, business name, phone, email, trade, state, message, how you prefer to be contacted and your consent to be contacted. When we answer calls for a client business, the call audio, transcript and the details the caller gives are processed so we can deliver the message to that business.'),
  ('How we use it','Only to contact you about Contesta AI, to set up and run the service, and to improve the quality of the receptionist. We do not sell your information.'),
  ('Website statistics','We use Cloudflare Web Analytics to count visits and see which pages are useful. It sets no cookies and does not identify you.'),
  ('Who processes it','We use trusted providers to run the service, including our voice AI platform and email provider. They process data only on our behalf.'),
  ('AI disclosure and recording','Calls are answered by an AI receptionist. If a caller asks, it says so. Callers are told at the start that the call is recorded.'),
  ('Your choices','You can ask us to see, correct or delete your information at any time by writing to '+EMAIL+'.'),
  ('Updates','We may update this policy as the service grows. The date below shows the latest version.')]),
'es': ('Política de privacidad','Cómo maneja Contesta AI la información que nos envía y las llamadas que atendemos para nuestros clientes.',
 [('Qué recopilamos','Cuando usted llena nuestro formulario recibimos su nombre, el nombre del negocio, teléfono, email, tipo de negocio, estado, mensaje, cómo prefiere que lo contactemos y su consentimiento para contactarlo. Cuando atendemos llamadas para un negocio cliente, procesamos el audio, la transcripción y los datos que da quien llama, para entregarle el mensaje a ese negocio.'),
  ('Para qué lo usamos','Solo para contactarlo sobre Contesta AI, configurar y operar el servicio, y mejorar la calidad de la recepcionista. No vendemos su información.'),
  ('Estadísticas del sitio','Usamos Cloudflare Web Analytics para contar visitas y ver qué páginas son útiles. No usa cookies y no lo identifica.'),
  ('Quién la procesa','Usamos proveedores de confianza para operar el servicio, como nuestra plataforma de voz con IA y nuestro proveedor de email. Solo procesan datos por encargo nuestro.'),
  ('Aviso de IA y grabación','Las llamadas las atiende una recepcionista con inteligencia artificial. Si quien llama pregunta, lo dice. Al inicio se avisa que la llamada se graba.'),
  ('Sus opciones','Puede pedirnos ver, corregir o borrar su información en cualquier momento escribiendo a '+EMAIL+'.'),
  ('Cambios','Podemos actualizar esta política a medida que crezca el servicio. La fecha de abajo indica la versión más reciente.')]),
}
def privacy(lang):
    t, d, secs = PRIV[lang]; slug = 'privacy' if lang == 'en' else 'privacidad'
    path = url(lang, slug); alt = url('es' if lang == 'en' else 'en', 'privacidad' if lang == 'en' else 'privacy')
    body = ''.join(f'<h2>{E(a)}</h2><p>{E(b)}</p>' for a, b in secs)
    out = head(lang, t + ' | Contesta AI', d, path, alt, [ld_org()]) + nav(lang, alt, rel(url(lang)))
    out += f'<main id="main"><section class="hero"><div class="wrap" style="display:block"><div class="prose"><div class="kicker">Contesta AI</div><h1 style="font-size:clamp(36px,4.6vw,60px)">{E(t)}</h1><p class="lead">{E(d)}</p>{body}<p style="color:var(--mute);font-size:14px">{"Last updated" if lang=="en" else "Última actualización"}: {TODAY}</p></div></div></section></main>\n'
    out += footer(lang)
    write(path, out, lang)

GUIDE_UI = {'en': {'k': 'Guide', 'by': 'Written by Contesta AI. Checked on December 24, 2026.'},
            'es': {'k': 'Guía', 'by': 'Escrita por Contesta AI. Revisada el 24 de diciembre de 2026.'}}
def guide_url(lang, key):
    return rel(url(lang, next(g for g in GUIDES if g['key'] == key)['slug'][lang]))
def label_cells(h):
    """Copies each column title into its cells (data-th) so tables can stack on phones."""
    def table(m):
        t = m.group(0); cols = re.findall(r'<th scope="col">(.*?)</th>', t)
        def row(r):
            k = iter(cols[1:])
            return re.sub(r'<td>', lambda _: f'<td data-th="{next(k)}">', r.group(0))
        return re.sub(r'<tr><th scope="row">.*?</tr>', row, t, flags=re.S)
    return re.sub(r'<table>.*?</table>', table, h, flags=re.S)
def guide(lang, g):
    path = url(lang, g['slug'][lang]); other = 'es' if lang == 'en' else 'en'; alt = url(other, g['slug'][other])
    home_prefix = rel(url(lang)); ui = GUIDE_UI[lang]
    other_key = next(x['key'] for x in GUIDES if x['key'] != g['key'])
    body = g['body'][lang].replace('{join}', '#join').replace('{other}', guide_url(lang, other_key))
    body = label_cells(body)
    article = {"@context":"https://schema.org","@type":"Article","headline":g['h1'][lang],"description":g['desc'][lang],"inLanguage":lang,
               "datePublished":g['checked'],"dateModified":g['checked'],"mainEntityOfPage":abs_url(path),"image":f"{SITE}/assets/og-{lang}.png",
               "author":{"@type":"Organization","name":"Contesta AI","url":SITE+"/"},
               "publisher":{"@type":"Organization","name":"Contesta AI","logo":{"@type":"ImageObject","url":SITE+"/assets/logo.png"}}}
    out = head(lang, g['title'][lang], g['desc'][lang], path, alt, [article, ld_crumbs(lang, g['name'][lang], path)]) + nav(lang, alt, home_prefix)
    out += f'''<main id="main"><section class="hero guide"><div class="wrap" style="display:block"><article class="prose">
<nav class="crumbs" aria-label="Breadcrumb"><a href="{home_prefix}">{PAGE_IND[lang]['home']}</a><span>/</span><span>{E(g['name'][lang])}</span></nav>
<div class="kicker">{ui['k']}</div><h1>{E(g['h1'][lang])}</h1><p class="lead">{E(g['lead'][lang])}</p><p class="by">{ui['by']}</p>
{body}</article></div></section>
{form_block(lang)}</main>
'''
    write(path, out + footer(lang), lang)

def notfound():
    META['/404.html'] = {'en': ('Page not found | Contesta AI', 'This page does not exist.'), 'es': ('Página no encontrada | Contesta AI', 'Esta página no existe.')}
    body = lambda l: (f'<main data-l="{l}"' + (' id="top"' if l == 'en' else '') + '><section class="hero"><div class="wrap" style="display:block"><div class="kicker">404</div>'
        + ('<h1>This line is busy.<br><span class="soft" style="color:#80858d">The page doesn\'t exist.</span></h1>' if l == 'en' else '<h1>Esta línea está ocupada.<br><span class="soft" style="color:#80858d">La página no existe.</span></h1>')
        + f'<div class="cta"><a class="btn sig" href="{rel("/")}">' + ('Go to home' if l == 'en' else 'Ir al inicio') + f' {ARROW}</a></div></div></section></main>\n')
    doc = real_head('/404.html', noindex=True) + real_nav(rel('/')) + body('en') + body('es') + footer_html('en') + footer_html('es')
    doc += f'<script src="{BASE}/assets/site.js?v={TODAY}" defer></script>\n</body>\n</html>\n'
    open(os.path.join(ROOT, '404.html'), 'w', encoding='utf-8').write(doc)

def extras():
    urls = [(url('en'), '1.0')] + [(url('en', i['slug']['en']), '0.9' if i.get('featured') else '0.7') for i in INDUSTRIES] + [(url('en', g['slug']['en']), '0.8') for g in GUIDES] + [(url('en', 'privacy'), '0.2')]
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for p, pr in urls:
        alt = ''.join(f'<xhtml:link rel="alternate" hreflang="{h}" href="{abs_url(q)}"/>' for h, q in (('en', p), ('es', to_es(p)), ('x-default', p)))
        for q in (p, to_es(p)):
            sm.append(f' <url><loc>{abs_url(q)}</loc><lastmod>{TODAY}</lastmod><priority>{pr}</priority>{alt}</url>')
    sm.append('</urlset>')
    open(os.path.join(ROOT, 'sitemap.xml'), 'w').write('\n'.join(sm) + '\n')
    open(os.path.join(ROOT, 'robots.txt'), 'w').write(f'User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n')
    ind_lines = '\n'.join(f'- [{i["name"]["en"]} / {i["name"]["es"]}]({abs_url(url("en", i["slug"]["en"]))}): {i["desc"]["en"]}' for i in INDUSTRIES)
    guide_lines = '\n'.join(f'- [{g["h1"]["en"]} / {g["h1"]["es"]}]({abs_url(url("en", g["slug"]["en"]))}): {g["desc"]["en"]}' for g in GUIDES)
    llms = open(os.path.join(SRC, 'llms.tpl.md')).read().format(SITE=SITE, EMAIL=EMAIL, IND=ind_lines, GUIDES=guide_lines)
    open(os.path.join(ROOT, 'llms.txt'), 'w').write(llms)

def assets():
    a = os.path.join(ROOT, 'assets'); os.makedirs(a, exist_ok=True)
    for f in ('site.css', 'site.js'):
        shutil.copy(os.path.join(SRC, f), os.path.join(a, f))

if __name__ == '__main__':
    assets()
    shutil.rmtree(os.path.join(ROOT, 'es'), ignore_errors=True)
    for lang in ('en', 'es'):
        home(lang); privacy(lang)
        for i in INDUSTRIES: industry(lang, i)
        for g in GUIDES: guide(lang, g)
    assemble(url('en'), '')
    assemble(url('en', 'privacy'), rel('/'))
    for i in INDUSTRIES + GUIDES: assemble(url('en', i['slug']['en']), rel('/'))
    # Spanish pages live at their own stable URLs (/es/...), which are also the old Spanish URLs
    notfound(); extras()
    print('built', SITE)
