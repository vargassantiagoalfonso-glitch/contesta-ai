import Stripe from 'stripe';
import { cuerpoCrudo, limpio, Rechazo, secreto } from './util.js';

const MAX = 512 * 1024;
const cripto = Stripe.createSubtleCryptoProvider();
const idDe = v => (typeof v === 'string' ? v : v?.id);

/** Verifica Stripe-Signature con el SDK oficial (cuerpo crudo, tolerancia de 5 min). */
export async function deStripe(request, env) {
  const secretoFirma = secreto(env, 'STRIPE_WEBHOOK_SECRET');
  const firma = request.headers.get('stripe-signature');
  if (!firma) throw new Rechazo(401, 'sin_firma');
  const crudo = await cuerpoCrudo(request, MAX);
  let ev;
  try { ev = await Stripe.webhooks.constructEventAsync(crudo, firma, secretoFirma, undefined, cripto); }
  catch { throw new Rechazo(401, 'firma_invalida'); }

  // Un evento de prueba nunca entra en producción, ni al revés.
  if (ev.livemode !== (env.STRIPE_LIVEMODE === 'true')) throw new Rechazo(400, 'modo_equivocado');
  const preparar = TIPOS[ev.type];
  const o = ev.data?.object;
  if (!preparar || !o?.id) return { ignorado: limpio(ev.type, 60) };
  const r = preparar(o);
  if (!r) return { ignorado: ev.type };
  // La clave es el objeto de negocio: dos eventos distintos sobre la misma factura cuentan una sola vez.
  return {
    clave: `stripe:${ev.type}:${r.clave || o.id}`,
    id: ev.id,
    datos: { id: ev.id, type: ev.type, livemode: ev.livemode, created: ev.created, data: { object: { id: o.id, ...r.objeto } } },
  };
}

const TIPOS = {
  'checkout.session.completed': o => o.mode === 'subscription' && {
    objeto: {
      mode: o.mode, customer: idDe(o.customer), subscription: idDe(o.subscription),
      customer_details: { name: o.customer_details?.name, email: o.customer_details?.email, phone: o.customer_details?.phone },
      collected_information: { business_name: o.collected_information?.business_name || o.customer_details?.business_name },
      custom_fields: (o.custom_fields || []).map(f => ({
        key: f.key,
        text: f.text ? { value: f.text.value } : undefined,
        dropdown: f.dropdown ? { value: f.dropdown.value } : undefined,
      })),
    },
  },
  'invoice.paid': o => o.amount_paid > 0 && { objeto: factura(o) },
  'invoice.payment_failed': o => ({ clave: `${o.id}:${o.attempt_count ?? 0}`, objeto: factura(o) }),
  'customer.subscription.deleted': o => ({ objeto: { customer: idDe(o.customer), status: o.status, ended_at: o.ended_at } }),
};

/**
 * Las versiones de la API desde 2025 quitaron `line.price`, `line.subscription` e `invoice.charge`.
 * Se entrega siempre la misma forma, que es la que ya entiende el Apps Script.
 */
function factura(o) {
  const lineas = (o.lines?.data || []).map(l => {
    const padre = l.parent?.subscription_item_details;
    return {
      amount: l.amount, description: limpio(l.description, 200),
      subscription: idDe(l.subscription) || padre?.subscription || undefined,
      price: l.price?.recurring || padre ? { recurring: true } : undefined,
    };
  });
  return {
    customer: idDe(o.customer), customer_name: o.customer_name, customer_email: o.customer_email,
    amount_paid: o.amount_paid, amount_due: o.amount_due, currency: o.currency, attempt_count: o.attempt_count,
    created: o.created, status_transitions: { paid_at: o.status_transitions?.paid_at },
    charge: idDe(o.charge), lines: { data: lineas, has_more: !!o.lines?.has_more },
  };
}
