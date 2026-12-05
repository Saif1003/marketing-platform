export function costFor(quantity, ratePer1000) {
  return Math.round(quantity * ratePer1000 / 1000);
}

function endpoint(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('Integration endpoints must be HTTPS URLs without credentials, queries, or fragments.');
  }
  return url.href.replace(/\/$/, '');
}

async function remote(url, key, { method = 'GET', body, requestId } = {}) {
  const response = await fetch(url, {
    method, redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}), ...(requestId ? { 'Idempotency-Key': requestId } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(`Integration request returned HTTP ${response.status}`);
  return response.json();
}

export function createIntegrations(config) {
  const providers = new Map(Object.entries(config.providers ?? {}).map(([name, options]) => {
    const base = endpoint(options.url);
    if (!options.key) throw new Error(`A credential is required for provider ${name}.`);
    return [name, {
      async services() {
        const response = await fetch(base,{ method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
          body:new URLSearchParams({ key:options.key,action:'services' }) });
        if (!response.ok) throw new Error('Provider catalog unavailable');
        return response.json();
      },
      submit(order) {
        const service = order.provider_service_id ?? options.services?.[order.service];
        return remote(`${base}/orders`, options.key, { method: 'POST', requestId: order.id,
          body: { service, target: order.target, quantity: order.quantity } });
      },
      status(externalId) { return remote(`${base}/orders/${encodeURIComponent(externalId)}`, options.key); },
      statuses(ids) { return remote(`${base}/orders/status`, options.key, { method: 'POST', body: { ids } }); },
      balance() { return remote(`${base}/balance`, options.key); },
    }];
  }));
  const serviceRoutes = new Map();
  for (const [name, options] of Object.entries(config.providers ?? {})) {
    for (const service of Object.keys(options.services ?? {})) {
      if (serviceRoutes.has(service)) throw new Error(`Service ${service} is assigned to multiple providers.`);
      serviceRoutes.set(service, name);
    }
  }
  const methods = new Map(Object.entries(config.payments ?? {}).map(([method, options]) => {
    const base = endpoint(options.url);
    const checkoutOrigin = new URL(endpoint(options.checkoutOrigin)).origin;
    if (!options.key) throw new Error(`A credential is required for payment method ${method}.`);
    return [method, {
      label: typeof options.label === 'string' ? options.label : method,
      webhookSecret: options.webhookSecret,
      environment: options.environment,
      async checkout(payment) {
        const result = await remote(`${base}/checkout`, options.key, { method: 'POST', requestId: payment.id,
          body: { paymentId: payment.id, amount: payment.amount, currency: 'USD' } });
        const url = new URL(result.url);
        if (url.origin !== checkoutOrigin || url.username || url.password) throw new Error('Unexpected checkout origin.');
        return url.href;
      },
    }];
  }));
  let deliverReset;
  let deliverVerification;
  if (config.mail) {
    const url = endpoint(config.mail.url);
    if (!config.mail.key) throw new Error('A credential is required for the mail integration.');
    deliverReset = ({ email, link }) => remote(url, config.mail.key, { method: 'POST', body: { email, link } });
    if (config.mail.verificationUrl) {
      const verificationUrl=endpoint(config.mail.verificationUrl);
      deliverVerification=({ email,link })=>remote(verificationUrl,config.mail.key,{ method:'POST',body:{ email,link } });
    }
  }
  return { providers, serviceRoutes, methods, deliverReset, deliverVerification };
}
