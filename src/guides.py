# -*- coding: utf-8 -*-
"""Educational guides. Body is trusted HTML. {join} and {other} are replaced by build.py.
Every price or carrier code below was read on the linked page on the date in 'checked'. Re-check before changing 'checked'."""

def code(tpl):
    """A dial code whose NUMBER part is filled in by the number box (site.js)."""
    return f'<code class="dial" data-code="{tpl}">{tpl}</code>'

L = lambda href, text: f'<a href="{href}" rel="nofollow noopener" target="_blank">{text}</a>'
VZ = 'https://www.verizon.com/support/call-forwarding-faqs/'
VZ2 = 'https://www.verizon.com/articles/call-forwarding-everything-you-need-to-know/'
TM = 'https://www.t-mobile.com/support/plans-features/self-service-short-codes'
ATTW = 'https://www.att.com/support/article/wireless/KM1011513/'
ATTP = 'https://www.att.com/es-us/support/article/email-support/KM1000459'
G800 = 'https://support.800.com/en-us/hc/articles/47188674381325-call-forwarding-codes-by-mobile-carrier'
BLS = 'https://www.bls.gov/ooh/office-and-administrative-support/receptionists.htm'
RUBY = 'https://www.ruby.com/plans-and-pricing/'
RUBYB = 'https://www.ruby.com/bilingual-answering-service/'
HERO = 'https://www.answerhero.com/pricing-plans/'
SMITH = 'https://smith.ai/pricing/ai-receptionist'
ROSIE = 'https://heyrosie.com/pricing'
FORUM = 'https://forum.heatinghelp.com/discussion/205499/starting-a-small-hvac-business-how-would-you-handle-the-phones'

GUIDES = [
{
 'key': 'forward', 'checked': '2026-12-24',
 'slug': {'en': 'forward-missed-calls', 'es': 'desviar-llamadas'},
 'name': {'en': 'Forward missed calls: codes by carrier', 'es': 'Desviar llamadas perdidas: códigos por compañía'},
 'title': {'en': 'Forward Calls You Can\'t Answer: Codes by Carrier', 'es': 'Desviar llamadas que no contesta: códigos por compañía'},
 'desc': {'en': 'Codes to forward only the calls you miss on Verizon, T-Mobile and AT&T, how to test them, how to turn them off, and what to do if voicemail picks up first.',
          'es': 'Códigos para desviar solo las llamadas que no contesta en Verizon, T-Mobile y AT&T, cómo probarlos, cómo quitarlos y qué hacer si entra antes el buzón.'},
 'h1': {'en': 'How to forward only the calls you can\'t answer', 'es': 'Cómo desviar solo las llamadas que no alcanza a contestar'},
 'lead': {'en': 'Your phone rings as usual. If you are on a roof or on another call, the call goes to a person or line you choose. It is a setting from your phone company, and you don\'t need to buy anything to use it.',
          'es': 'Su teléfono suena como siempre. Si usted está en un techo o en otra llamada, esa llamada pasa a la persona o línea que usted elija. Es una función de su compañía telefónica y no tiene que comprar nada para usarla.'},
 'body': {
 'en': f'''
<h2>Codes by carrier</h2>
<p>Type the 10-digit number that should receive the calls and the codes below fill in. Then dial the code from the business phone and press call.</p>
<label class="numbox">Number that will receive the calls<input type="tel" class="fwdnum" inputmode="tel" autocomplete="off" placeholder="210 555 0100"></label>
<div class="tablewrap"><table>
<thead><tr><th scope="col">Phone</th><th scope="col">If you don't answer</th><th scope="col">If you're on another call</th><th scope="col">Turn it off</th></tr></thead>
<tbody>
<tr><th scope="row">Verizon (cell)</th><td>{code('*71NUMBER')}</td><td>Same code</td><td><code>*73</code></td></tr>
<tr><th scope="row">T-Mobile</th><td>{code('**61*1NUMBER#')}</td><td>{code('**67*1NUMBER#')}</td><td><code>##61#</code> and <code>##67#</code></td></tr>
<tr><th scope="row">AT&amp;T (cell) *</th><td>{code('**61*NUMBER#')}</td><td>{code('**67*NUMBER#')}</td><td><code>##61#</code> and <code>##67#</code></td></tr>
<tr><th scope="row">AT&amp;T Phone (home or office line)</th><td>{code('*92NUMBER#')}</td><td>{code('*90NUMBER#')}</td><td><code>*93#</code> and <code>*91#</code></td></tr>
</tbody></table></div>
<p class="src">Sources: {L(VZ,'Verizon FAQ')}, {L(VZ2,'Verizon guide')}, {L(TM,'T-Mobile short codes')}, {L(ATTP,'AT&amp;T Phone star codes (in Spanish)')}. Checked December 24, 2026.</p>
<p><b>* About AT&amp;T cell phones:</b> AT&amp;T's {L(ATTW,'wireless forwarding page')} says forwarding is changed from the phone, but it does not publish these codes. The ones above are the standard codes {L(G800,'listed by 800.com')} for AT&amp;T. If they don't work, look in your Android phone's call settings under "Call forwarding", or call AT&amp;T.</p>
<p><b>Another carrier?</b> Ask for "conditional call forwarding" or "no answer transfer". Not every plan has it.</p>

<h2>Test it in two minutes</h2>
<ol>
<li>Dial the code and wait for the tone or confirmation message.</li>
<li>From a different phone, call your business number and let it ring. The call should reach the number you chose.</li>
<li>Call again while you are talking on the business phone.</li>
<li>Write down the code to turn it off and keep it handy.</li>
</ol>

<h2>If something goes wrong</h2>
<ul>
<li><b>Voicemail picks up first.</b> Forwarding and voicemail compete for the same call. On T-Mobile you can set how long the phone rings, up to 30 seconds. For example, for 15 seconds: {code('**61*1NUMBER**15#')}. With other carriers, ask them to adjust it.</li>
<li><b>You want everything back to normal on T-Mobile.</b> <code>##004#</code> returns forwarding to its original settings.</li>
<li><b>Callers hear a busy tone.</b> Verizon says the forwarding number was probably entered wrong. Turn it off and set it again.</li>
<li><b>Every call is forwarded.</b> You used the code for all calls (<code>*72</code> on Verizon), or the iPhone's Call Forwarding switch, which is for all calls.</li>
</ul>

<h2>Before you turn it on</h2>
<ul>
<li>Forwarded calls can use minutes from your plan. Verizon counts them as if you had answered. AT&amp;T bills their length, although some of its plans don't count them.</li>
<li>Verizon and AT&amp;T don't forward to international numbers.</li>
<li>Verizon forwards calls only. Text messages stay on your phone.</li>
</ul>

<h2>Where to send those calls</h2>
<p><b>Free:</b> a partner, a relative or an employee who can write down the name, number, address and problem. If nobody can, keep voicemail and record a greeting in both languages. For example:</p>
<blockquote><p>"Thanks for calling [business]. We're on a job right now. Leave your name, number, address and what's going on, and we'll call you back today before [time]. <span lang="es">Para español: deje su nombre, número, dirección y qué necesita, y le devolvemos la llamada hoy antes de las [hora].</span>"</p></blockquote>
<p>Promise a time only if you can keep it.</p>
<p><b>Paid:</b> an answering service with people, or an AI receptionist. We compare real prices in <a href="{{other}}">what a bilingual answering service costs</a>.</p>
<p>Contesta AI is one of those options: an AI receptionist in English and Spanish that you reach with this same kind of forwarding. It is in early access, and we test it with you before you forward a single call. <a href="{{join}}">Request a free trial</a>.</p>
''',
 'es': f'''
<h2>Códigos por compañía</h2>
<p>Escriba el número de 10 dígitos que va a recibir las llamadas y los códigos de abajo se completan solos. Después marque el código desde el teléfono del negocio y oprima llamar.</p>
<label class="numbox">Número que recibirá las llamadas<input type="tel" class="fwdnum" inputmode="tel" autocomplete="off" placeholder="210 555 0100"></label>
<div class="tablewrap"><table>
<thead><tr><th scope="col">Teléfono</th><th scope="col">Si usted no contesta</th><th scope="col">Si está en otra llamada</th><th scope="col">Para quitarlo</th></tr></thead>
<tbody>
<tr><th scope="row">Verizon (celular)</th><td>{code('*71NUMERO')}</td><td>El mismo código</td><td><code>*73</code></td></tr>
<tr><th scope="row">T-Mobile</th><td>{code('**61*1NUMERO#')}</td><td>{code('**67*1NUMERO#')}</td><td><code>##61#</code> y <code>##67#</code></td></tr>
<tr><th scope="row">AT&amp;T (celular) *</th><td>{code('**61*NUMERO#')}</td><td>{code('**67*NUMERO#')}</td><td><code>##61#</code> y <code>##67#</code></td></tr>
<tr><th scope="row">AT&amp;T Phone (línea de casa u oficina)</th><td>{code('*92NUMERO#')}</td><td>{code('*90NUMERO#')}</td><td><code>*93#</code> y <code>*91#</code></td></tr>
</tbody></table></div>
<p class="src">Fuentes: {L(VZ,'preguntas de Verizon (en inglés)')}, {L(VZ2,'guía de Verizon (en inglés)')}, {L(TM,'códigos de T-Mobile (en inglés)')}, {L(ATTP,'códigos de AT&amp;T Phone')}. Revisado el 24 de diciembre de 2026.</p>
<p><b>* Sobre los celulares de AT&amp;T:</b> la {L(ATTW,'página de AT&amp;T para celulares')} dice que el desvío se cambia desde el teléfono, pero no publica estos códigos. Los de arriba son los códigos estándar que {L(G800,'800.com indica')} para AT&amp;T. Si no le funcionan, busque "Desvío de llamadas" en los ajustes de llamadas de su Android o llame a AT&amp;T.</p>
<p><b>¿Tiene otra compañía?</b> Pida "desvío condicional" o, en inglés, "conditional call forwarding". No todos los planes lo tienen.</p>

<h2>Pruébelo en dos minutos</h2>
<ol>
<li>Marque el código y espere el tono o el mensaje de confirmación.</li>
<li>Desde otro teléfono, llame al número del negocio y déjelo sonar. La llamada debe llegar al número que usted eligió.</li>
<li>Llame otra vez mientras usted habla por el teléfono del negocio.</li>
<li>Anote el código para quitarlo y téngalo a la mano.</li>
</ol>

<h2>Si algo no funciona</h2>
<ul>
<li><b>Entra antes el buzón de voz.</b> El desvío y el buzón compiten por la misma llamada. En T-Mobile puede elegir cuánto suena el teléfono, hasta 30 segundos. Por ejemplo, para 15 segundos: {code('**61*1NUMERO**15#')}. En otras compañías, pida que se lo ajusten.</li>
<li><b>Quiere dejar todo como estaba en T-Mobile.</b> <code>##004#</code> devuelve el desvío a su configuración original.</li>
<li><b>Quien llama oye tono de ocupado.</b> Verizon explica que probablemente el número de destino quedó mal marcado. Quítelo y póngalo otra vez.</li>
<li><b>Se desvían todas las llamadas.</b> Usó el código para todas (<code>*72</code> en Verizon) o el botón "Desvío de llamadas" del iPhone, que es para todas.</li>
</ul>

<h2>Antes de activarlo</h2>
<ul>
<li>Las llamadas desviadas pueden gastar minutos de su plan. Verizon las cuenta como si usted hubiera contestado. AT&amp;T cobra su duración, aunque algunos de sus planes no las cuentan.</li>
<li>Verizon y AT&amp;T no desvían a números internacionales.</li>
<li>Verizon solo desvía llamadas. Los mensajes de texto se quedan en su teléfono.</li>
</ul>

<h2>A dónde mandar esas llamadas</h2>
<p><b>Gratis:</b> a un socio, un familiar o un empleado que pueda anotar nombre, número, dirección y problema. Si no hay nadie, deje el buzón y grabe un saludo en los dos idiomas. Por ejemplo:</p>
<blockquote><p>"Gracias por llamar a [negocio]. Ahora estamos en un trabajo. Deje su nombre, número, dirección y qué necesita, y le devolvemos la llamada hoy antes de las [hora]. <span lang="en">For English: leave your name, number, address and what's going on, and we'll call you back today before [time].</span>"</p></blockquote>
<p>Prometa una hora solo si la puede cumplir.</p>
<p><b>De pago:</b> un servicio con personas o una recepcionista con inteligencia artificial. Comparamos precios reales en <a href="{{other}}">cuánto cuesta una recepcionista bilingüe</a>.</p>
<p>Contesta AI es una de esas opciones: una recepcionista con IA en inglés y español que recibe las llamadas con este mismo tipo de desvío. Está en acceso anticipado y la probamos con usted antes de que desvíe una sola llamada. <a href="{{join}}">Solicite una prueba gratis</a>.</p>
'''}
},
{
 'key': 'cost', 'checked': '2026-12-24',
 'slug': {'en': 'bilingual-answering-service-cost', 'es': 'costo-recepcionista-bilingue'},
 'name': {'en': 'What a bilingual answering service costs', 'es': 'Cuánto cuesta una recepcionista bilingüe'},
 'title': {'en': 'Bilingual Answering Service Cost: 2026 Price Comparison', 'es': 'Cuánto cuesta una recepcionista bilingüe en 2026'},
 'desc': {'en': 'Published December 2026 prices for answering calls in English and Spanish: hiring, live services and AI, with the same 100-call month worked out for each.',
          'es': 'Precios publicados en diciembre de 2026 para contestar en inglés y español: empleado, servicio con personas o IA, con el mismo mes de 100 llamadas calculado.'},
 'h1': {'en': 'What does a bilingual answering service cost?', 'es': '¿Cuánto cuesta una recepcionista bilingüe?'},
 'lead': {'en': 'From about $50 a month for AI to more than $3,000 for a full-time employee. We compared the prices each company publishes, including options cheaper than ours.',
          'es': 'Desde unos $50 al mes con inteligencia artificial hasta más de $3,000 con un empleado de tiempo completo. Comparamos los precios que publica cada empresa, incluidas opciones más baratas que la nuestra.'},
 'body': {
 'en': f'''
<h2>Same month, five options</h2>
<p>To compare fairly we used one example: 100 calls a month of 3 minutes each, or 300 minutes. That is an assumption, so check your own call log before deciding.</p>
<div class="tablewrap"><table>
<thead><tr><th scope="col">Option</th><th scope="col">Who answers</th><th scope="col">Spanish</th><th scope="col">Our example month</th></tr></thead>
<tbody>
<tr><th scope="row">Full-time receptionist</th><td>A person, about 40 hours a week</td><td>If you hire someone bilingual</td><td>About $3,170, before payroll taxes and benefits</td></tr>
<tr><th scope="row">Ruby</th><td>People, 24/7</td><td>Included</td><td>$1,725 to $1,770 (500-minute plan)</td></tr>
<tr><th scope="row">AnswerHero</th><td>People</td><td>Included</td><td>$346.50 (250-minute plan at $279, plus 50 minutes at $1.35)</td></tr>
<tr><th scope="row">Smith.ai AI Receptionist</th><td>AI, can pass calls to a person</td><td>Offered; its price page doesn't say in which plans</td><td>$212.50 (75-call plan at $150, plus 25 calls at $2.50)</td></tr>
<tr><th scope="row">Rosie</th><td>AI</td><td>Included</td><td>$149 (1,000-minute plan). The $49 plan includes 250 minutes</td></tr>
<tr><th scope="row">Contesta AI (us)</th><td>AI, early access</td><td>Included, switches mid-call</td><td>$197 (400 minutes included), founders price</td></tr>
</tbody></table></div>
<p class="src">Sources: {L(BLS,'U.S. Bureau of Labor Statistics')} (median $38,010 a year, May 2025), {L(RUBY,'Ruby prices')} and {L(RUBYB,'Ruby in Spanish')}, {L(HERO,'AnswerHero')}, {L(SMITH,'Smith.ai')}, {L(ROSIE,'Rosie')}. Checked December 24, 2026. Prices change, so confirm on each site. Ruby's page shows two prices per plan, so we give the range.</p>

<h2>Which one fits you</h2>
<ul>
<li><b>Few calls, and you like setting things up yourself:</b> a low-cost AI service such as Rosie is the cheapest on this list, and it has a 7-day trial.</li>
<li><b>Delicate calls, or customers who won't talk to an AI:</b> pay for people. In {L(FORUM,'this HVAC owners\' discussion')}, one says they would call another company if they realized an AI had answered.</li>
<li><b>You also need someone to run the office:</b> hire. A phone service won't do invoices or receive materials.</li>
<li><b>Your callers mix English and Spanish and you want it set up for you:</b> that is what we built Contesta AI for. We are new, so ask us to test it with your real call situations before you decide.</li>
</ul>

<h2>Six questions before you sign anything</h2>
<ol>
<li>Do you charge per minute or per call? Are spam calls and wrong numbers counted?</li>
<li>How much is each extra minute, and do you warn me before charging it?</li>
<li>Is Spanish included at every hour, or only when a bilingual person is available?</li>
<li>What happens if the caller switches language in the middle of the call?</li>
<li>What exactly do I get after each call, and in which language?</li>
<li>Can I cancel any month, and how much notice do I have to give?</li>
</ol>
<p>Our answers: per minute; $0.30 per extra minute and only if you approved it with a limit, with alerts at 75% and 90%; Spanish on every call; the receptionist switches with the caller; you get the call details by email, with a summary that is currently written in Spanish; month to month.</p>

<h2>Try before you pay</h2>
<p>With any service, make at least three test calls: one in English, one in Spanish and one that mixes both. Dictate a phone number and an address, and check that they reach you correctly.</p>
<p>To send a service only the calls you miss, see <a href="{{other}}">the forwarding codes for Verizon, T-Mobile and AT&amp;T</a>. And if you want to see ours, <a href="{{join}}">request a free trial</a>: 30 days or 150 minutes from activation, whichever comes first, with no card.</p>
''',
 'es': f'''
<h2>El mismo mes, con cada opción</h2>
<p>Para comparar parejo usamos un solo ejemplo: 100 llamadas al mes de 3 minutos cada una, o sea 300 minutos. Es una suposición, así que revise su propio registro de llamadas antes de decidir.</p>
<div class="tablewrap"><table>
<thead><tr><th scope="col">Opción</th><th scope="col">Quién contesta</th><th scope="col">Español</th><th scope="col">Nuestro mes de ejemplo</th></tr></thead>
<tbody>
<tr><th scope="row">Recepcionista de tiempo completo</th><td>Una persona, unas 40 horas por semana</td><td>Si contrata a alguien bilingüe</td><td>Unos $3,170, sin impuestos de nómina ni beneficios</td></tr>
<tr><th scope="row">Ruby</th><td>Personas, 24/7</td><td>Incluido</td><td>$1,725 a $1,770 (plan de 500 minutos)</td></tr>
<tr><th scope="row">AnswerHero</th><td>Personas</td><td>Incluido</td><td>$346.50 (plan de 250 minutos a $279, más 50 minutos a $1.35)</td></tr>
<tr><th scope="row">Smith.ai con IA</th><td>IA, puede pasar llamadas a una persona</td><td>Lo ofrece; su página de precios no dice en qué planes</td><td>$212.50 (plan de 75 llamadas a $150, más 25 llamadas a $2.50)</td></tr>
<tr><th scope="row">Rosie</th><td>IA</td><td>Incluido</td><td>$149 (plan de 1,000 minutos). El de $49 trae 250 minutos</td></tr>
<tr><th scope="row">Contesta AI (nosotros)</th><td>IA, en acceso anticipado</td><td>Incluido, cambia a mitad de llamada</td><td>$197 (incluye 400 minutos), precio fundadores</td></tr>
</tbody></table></div>
<p class="src">Fuentes (en inglés): {L(BLS,'Oficina de Estadísticas Laborales de EE. UU.')} (mediana de $38,010 al año, mayo de 2025), {L(RUBY,'precios de Ruby')} y {L(RUBYB,'Ruby en español')}, {L(HERO,'AnswerHero')}, {L(SMITH,'Smith.ai')}, {L(ROSIE,'Rosie')}. Revisado el 24 de diciembre de 2026. Los precios cambian: confirme en cada sitio. La página de Ruby muestra dos precios por plan, por eso damos el rango.</p>

<h2>Cuál le conviene</h2>
<ul>
<li><b>Recibe pocas llamadas y le gusta configurar las cosas usted mismo:</b> un servicio económico con IA, como Rosie, es lo más barato de esta lista y tiene 7 días de prueba.</li>
<li><b>Llamadas delicadas, o clientes que no quieren hablar con una IA:</b> pague por personas. En {L(FORUM,'esta conversación entre dueños de HVAC')} (en inglés), uno dice que llamaría a otra empresa si notara que contestó una IA.</li>
<li><b>También necesita a alguien que lleve la oficina:</b> contrate. Un servicio telefónico no hace facturas ni recibe materiales.</li>
<li><b>Sus clientes mezclan inglés y español y quiere que se lo configuren:</b> para eso hicimos Contesta AI. Somos nuevos, así que pídanos probarla con situaciones reales de su negocio antes de decidir.</li>
</ul>

<h2>Seis preguntas antes de firmar</h2>
<ol>
<li>¿Cobran por minuto o por llamada? ¿Cuentan el spam y los números equivocados?</li>
<li>¿Cuánto cuesta cada minuto extra y me avisan antes de cobrarlo?</li>
<li>¿El español está incluido a toda hora o solo cuando hay una persona bilingüe disponible?</li>
<li>¿Qué pasa si la persona cambia de idioma a mitad de la llamada?</li>
<li>¿Qué recibo exactamente después de cada llamada y en qué idioma?</li>
<li>¿Puedo cancelar cualquier mes y con cuánto aviso?</li>
</ol>
<p>Nuestras respuestas: por minuto; $0.30 por minuto extra y solo si usted lo aprobó con un límite, con avisos al 75 % y al 90 %; español en todas las llamadas; la recepcionista cambia de idioma con el cliente; usted recibe un resumen ordenado por email; mes a mes.</p>

<h2>Pruebe antes de pagar</h2>
<p>Con cualquier servicio, haga al menos tres llamadas de prueba: una en inglés, una en español y una mezclando los dos. Dicte un teléfono y una dirección y revise que le lleguen bien.</p>
<p>Para mandarle a un servicio solo las llamadas que no contesta, vea <a href="{{other}}">los códigos de desvío de Verizon, T-Mobile y AT&amp;T</a>. Y si quiere conocer la nuestra, <a href="{{join}}">solicite una prueba gratis</a>: 30 días o 150 minutos desde la activación, lo que ocurra primero, sin tarjeta.</p>
'''}
},
]
