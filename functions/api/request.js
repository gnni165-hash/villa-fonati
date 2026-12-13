// Public endpoint: the adoption form on the website posts here.
import { json, clean, today, insertAdoption, notify } from '../../lib/shared.js';

const PLANS = { 2: { tier: 'Silver' }, 5: { tier: 'Gold' } };

export async function onRequestPost({ request, env, waitUntil }) {
  let b;
  try {
    b = await request.json();
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  // Honeypot: real visitors never fill this hidden field.
  if (clean(b.website)) return json({ ok: true });

  const years = Number(b.years);
  if (!PLANS[years]) return json({ ok: false, error: 'years' }, 400);
  const firstName = clean(b.firstName, 80);
  const lastName = clean(b.lastName, 80);
  const email = clean(b.email, 160).toLowerCase();
  const phone = clean(b.phone, 40);
  if (!firstName || !lastName || !phone || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ ok: false, error: 'missing' }, 400);
  }
  if (b.consent !== true) return json({ ok: false, error: 'consent' }, 400);

  const settings = await env.DB.prepare("SELECT data FROM settings WHERE key = 'main'").first();
  const price = (settings && Number(JSON.parse(settings.data).price)) || 400;
  const plaqueName = clean(b.plaqueName, 40);
  const bestTime = clean(b.bestTime, 20);
  const gift = b.gift === true;

  const rec = await insertAdoption(env.DB, {
    source: 'sito',
    status: 'richiesta',
    firstName,
    lastName,
    email,
    phone,
    plaqueName,
    certName: plaqueName,
    years,
    tier: PLANS[years].tier,
    startDate: today(),
    amount: years * price,
    payStatus: 'da_pagare',
    paid: 0,
    country: '',
    shipName: `${firstName} ${lastName}`,
    shipped: {},
    bestTime,
    gift,
    certSent: false,
    plaqueHung: false,
    notes: `Richiesta dal sito. Orario preferito: ${bestTime || '—'} (ora del cliente).${gift ? ' È un regalo.' : ''}`,
  });

  waitUntil(notify(env, rec).catch((e) => console.log('notify failed', e)));
  return json({ ok: true });
}

