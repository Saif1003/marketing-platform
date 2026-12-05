import { locales, translated } from './locales.js';

const words = {
  copyright: ['© 2026 زدني. جميع الحقوق محفوظة.', '© 2026 Zidni Platform. All rights reserved.'],
  acceptTerms: ['أوافق على الشروط والأحكام.', 'I agree to the terms of service.'], terms_required: ['وافق على الشروط للمتابعة.', 'Accept the terms to continue.'],
  verify: ['تأكيد البريد الإلكتروني', 'Verify email address'], verification_required: ['أكّد بريدك الإلكتروني قبل تسجيل الدخول.', 'Verify your email address before signing in.'],
  resendVerification: ['إرسال رابط التأكيد', 'Send verification link'],
  verificationSent: ['إذا كان الحساب بحاجة إلى تأكيد، فسيصلك رابط بالبريد. تحقق من صندوق الوارد والرسائل غير المرغوب فيها.', 'If the account needs verification, check your inbox and spam folder for a link.'],
  verification_invalid: ['رابط التأكيد منتهي الصلاحية أو سبق استخدامه.', 'This verification link has expired or was already used.'],
  verifiedEmail: ['تم تأكيد البريد. يمكنك تسجيل الدخول الآن.', 'Email address verified. You can now sign in.'],
  failureReason: ['سبب تعذر التنفيذ', 'Fulfillment issue'], INVALID_TARGET: ['رابط غير صالح', 'Invalid link'], PRIVATE_TARGET: ['الحساب خاص', 'Private account'],
  administration: ['الإدارة', 'Administration'], manualBank: ['تحويل مصرفي يدوي', 'Manual bank transfer'],
  proof: ['رابط صورة إيصال التحويل', 'Transfer receipt image URL'], proof_invalid: ['أدخل رابط الإيصال من خدمة رفع الإيصالات المعتمدة.', 'Enter a receipt URL from the approved receipt host.'],
  manualSubmitted: ['أُرسل طلب الشحن لمراجعة الإدارة.', 'Your deposit was sent for approval.'],
  mailResetNotice: ['إذا كان الحساب موجوداً، سيصلك رابط الاستعادة بالبريد الإلكتروني.', 'If the account exists, you will receive a recovery link by email.'],
  language: ['اللغة', 'Language'], blog: ['المدونة', 'Blog'], contact: ['اتصل بنا', 'Contact'], reviews: ['تقييمات العملاء', 'Customer reviews'],
  reviewWrite: ['أضف تقييماً', 'Write a review'], reviewSaved: ['نُشر تقييمك.', 'Your review was published.'], rating: ['التقييم', 'Rating'],
  reviewPublic: ['يُعرض التقييم والتعليق للزوار. اترك بياناتك الشخصية خارج التعليق.', 'The rating and comment are public. Keep personal data out of the comment.'],
  noReviews: ['لا توجد تقييمات منشورة بعد.', 'No published reviews yet.'], review_exists: ['سبق نشر تقييم لهذا الطلب.', 'This order already has a review.'],
  fulfillmentTime: ['استغرق التنفيذ', 'Fulfillment took'], canceled: ['ملغى', 'Canceled'], partial: ['منفذ جزئياً', 'Partially fulfilled'],
  delivered: ['الكمية المنفذة', 'Delivered quantity'], refunded: ['المبلغ المسترد', 'Refunded amount'], refundEntry: ['استرداد طلب', 'Order refund'],
  perThousand: ['لكل 1000 وحدة', 'per 1,000 units'], paymentMethod: ['طريقة الدفع', 'Payment method'], checkout: ['المتابعة إلى الدفع', 'Continue to checkout'],
  provider_unavailable: ['تنفيذ هذه الخدمة غير متاح حالياً.', 'Fulfillment is currently unavailable for this service.'],
  payment_unavailable: ['تعذّر الاتصال ببوابة الدفع. حاول مجدداً.', 'The payment gateway is unavailable. Try again.'],
  home: ['نظرة عامة', 'Overview'], catalog: ['كتالوج الخدمات', 'Service catalog'], order: ['طلب جديد', 'New order'], orders: ['طلباتي', 'My orders'],
  wallet: ['المحفظة', 'Wallet'], trials: ['التجارب المجانية', 'Free trials'], support: ['الدعم الفني', 'Support'],
  settings: ['أمان الحساب', 'Account security'], terms: ['الشروط', 'Terms'], privacy: ['الخصوصية', 'Privacy'], refunds: ['الاسترداد', 'Refunds'],
  guides: ['أدلة الاستخدام', 'Guides'], main: ['مساحة العمل', 'Workspace'], tools: ['الأدوات والدعم', 'Tools & support'],
  brand: ['زدني', 'Zidni'], workspace: ['منصة التسويق الرقمي', 'Digital marketing platform'], login: ['تسجيل الدخول', 'Sign in'],
  signup: ['إنشاء حساب', 'Create account'], logout: ['تسجيل الخروج', 'Sign out'], menu: ['القائمة', 'Menu'], close: ['إغلاق', 'Close'],
  demo: ['وضع المحاكاة المحلية', 'Local demo mode'], demoNotice: ['الدفع وتنفيذ الخدمات محاكاة محلية.', 'Payments and fulfillment are simulated locally.'],
  local: ['تشغيل محلي', 'Local instance'], greeting: ['أهلاً بك في زدني', 'Welcome to Zidni'], hello: ['أهلاً،', 'Hello,'],
  intro: ['تابع طلباتك وأدر رصيدك واستعرض خدمات التسويق من مكان واحد.', 'Track orders, manage your balance, and browse marketing services in one place.'],
  heroLabel: ['التسويق الرقمي', 'Digital marketing'], hero: ['أدر حملاتك من مكان واحد', 'Manage campaigns in one place'],
  viewCatalog: ['استعرض الخدمات', 'Browse services'], balance: ['الرصيد المتاح', 'Available balance'], allOrders: ['إجمالي الطلبات', 'Total orders'],
  activeOrders: ['الطلبات النشطة', 'Active orders'], completedOrders: ['الطلبات المكتملة', 'Completed orders'], recent: ['أحدث الطلبات', 'Recent orders'],
  popular: ['خدمات مختارة', 'Featured services'], viewAll: ['عرض الكل', 'View all'], emptyOrders: ['لا توجد طلبات بعد', 'No orders yet'],
  emptyOrdersText: ['ستظهر هنا طلباتك وحالات تنفيذها.', 'Your orders and their progress will appear here.'], emptyLedger: ['لا توجد حركات في المحفظة بعد.', 'No wallet activity yet.'],
  emptyTickets: ['لا توجد تذاكر دعم بعد.', 'No support tickets yet.'], service: ['الخدمة', 'Service'], all: ['الكل', 'All'], creative: ['خدمات إبداعية', 'Creative services'],
  instagram: ['إنستغرام', 'Instagram'], tiktok: ['تيك توك', 'TikTok'], youtube: ['يوتيوب', 'YouTube'], facebook: ['فيسبوك', 'Facebook'], telegram: ['تيليجرام', 'Telegram'], x: ['منصة X', 'X'],
  search: ['ابحث عن خدمة', 'Search services'], noServices: ['لا توجد خدمات تطابق البحث.', 'No matching services.'], choose: ['اختر الخدمة', 'Choose service'],
  perUnit: ['لكل وحدة', 'per unit'], from: ['يبدأ من', 'From'], min: ['الحد الأدنى', 'Minimum'], max: ['الحد الأعلى', 'Maximum'],
  quantity: ['الكمية', 'Quantity'], target: ['الرابط العام', 'Public link'], targetHint: ['استخدم رابط HTTPS عاماً من دون كلمة مرور أو معاملات تتبّع.', 'Use a public HTTPS link without passwords or tracking parameters.'],
  total: ['التكلفة الإجمالية', 'Total cost'], submitOrder: ['تأكيد الطلب', 'Place order'], ordered: ['تم تسجيل الطلب.', 'Order placed.'],
  trialLabel: ['تجربة مجانية', 'Free trial'], trialDesc: ['يمكن لكل حساب إرسال طلب تجريبي مجاني واحد من الخدمات المتاحة.', 'Each account can submit one free trial from the available services.'],
  trialMode: ['طلب تجريبي', 'Trial order'], pending: ['قيد الانتظار', 'Pending'], in_progress: ['قيد التنفيذ', 'In progress'], completed: ['مكتمل', 'Completed'], open: ['مفتوحة', 'Open'],
  created: ['تاريخ الإنشاء', 'Created'], status: ['الحالة', 'Status'], id: ['الرقم المرجعي', 'Reference'], addFunds: ['إضافة رصيد', 'Add funds'],
  ledger: ['حركات المحفظة', 'Wallet activity'], amount: ['المبلغ بالدولار الأمريكي', 'Amount in US dollars'], topup: ['شحن الرصيد', 'Balance top-up'],
  charge: ['خصم طلب', 'Order debit'], confirmDemo: ['تأكيد الشحن التجريبي', 'Confirm demo top-up'], funded: ['تمت إضافة الرصيد التجريبي.', 'Demo funds added.'],
  paymentPending: ['تم إنشاء طلب الشحن. يُحدث الرصيد بعد تأكيد الدفع.', 'Payment intent created. Balance updates on payment confirmation.'],
  newTicket: ['فتح تذكرة', 'Open ticket'], tickets: ['تذاكر الدعم', 'Support tickets'], subject: ['الموضوع', 'Subject'], message: ['الرسالة', 'Message'],
  optionalOrder: ['الطلب المرتبط (اختياري)', 'Related order (optional)'], none: ['بدون طلب', 'No order'], submitTicket: ['إرسال التذكرة', 'Submit ticket'],
  ticketSent: ['تم إنشاء تذكرة الدعم.', 'Support ticket created.'], noSensitive: ['تجنب مشاركة كلمات المرور أو بيانات الدفع.', 'Keep passwords and payment details out of messages.'],
  assistant: ['مساعد زدني', 'Zidni assistant'], question: ['كيف يمكنني مساعدتك؟', 'How can I help?'], ask: ['إرسال', 'Send'],
  botFallback: ['أستطيع المساعدة في أسئلة الرصيد والطلبات والتجارب. لمراجعة حالة خاصة، أرسل تذكرة تتضمن رقم الطلب.', 'I can help with balances, orders, and trials. For a specific issue, open a ticket with the order reference.'],
  faq: ['الأسئلة الشائعة', 'Frequently asked questions'], faqWallet: ['كيف أضيف رصيداً؟', 'How do I add funds?'], answerWallet: ['افتح المحفظة واختر إضافة رصيد. يظهر المبلغ بعد تأكيد الدفع.', 'Open Wallet and choose Add funds. Your balance updates after payment confirmation.'],
  faqOrders: ['أين أتابع حالة طلبي؟', 'Where do I track my order?'], answerOrders: ['افتح طلباتي ثم اختر الطلب لعرض حالته ورقمه المرجعي.', 'Open My orders and select an order to see its status and reference.'],
  faqTrial: ['كيف أطلب تجربة مجانية؟', 'How do I start a free trial?'], answerTrial: ['افتح التجارب المجانية واختر إحدى الخدمات المتاحة، ثم أدخل الرابط العام.', 'Open Free trials, choose an eligible service, and enter the public link.'],
  name: ['الاسم', 'Name'], email: ['البريد الإلكتروني', 'Email address'], password: ['كلمة المرور', 'Password'],
  passwordHint: ['استخدم 12 حرفاً على الأقل.', 'Use at least 12 characters.'], forgot: ['استعادة كلمة المرور', 'Recover password'],
  requestReset: ['طلب رابط الاستعادة', 'Request recovery link'], resetNotice: ['إذا كان الحساب موجوداً، يُنشأ رابط الاستعادة. في التشغيل المحلي يستخرجه مشغّل الخادم من الطرفية.', 'If the account exists, a recovery link is generated. In local mode, the server operator retrieves it in the terminal.'],
  confirmReset: ['تحديث كلمة المرور', 'Update password'], resetDone: ['تم تحديث كلمة المرور. سجّل الدخول من جديد.', 'Password updated. Sign in again.'],
  loginNotice: ['سجّل الدخول أو أنشئ حساباً للمتابعة.', 'Sign in or create an account to continue.'],
  otp: ['رمز التحقق من ستة أرقام', 'Six-digit authentication code'], otpSetup: ['إعداد التحقق الثنائي', 'Set up two-factor authentication'],
  otpEnable: ['تفعيل التحقق الثنائي', 'Enable two-factor authentication'], otpOn: ['التحقق الثنائي مفعّل.', 'Two-factor authentication is enabled.'],
  otpInstructions: ['أدخل هذا المفتاح في تطبيق المصادقة، ثم أدخل الرمز الناتج لتأكيد الإعداد.', 'Enter this key in your authenticator app, then enter the generated code to finish setup.'],
  guest: ['زائر', 'Guest'], view: ['التفاصيل', 'Details'], loading: ['جارٍ تحميل البيانات…', 'Loading…'], error: ['تعذّر إتمام العملية. حاول مجدداً.', 'The action could not be completed. Try again.'],
  unauthorized: ['سجّل الدخول للمتابعة.', 'Sign in to continue.'], rate_limited: ['تم بلوغ حد المحاولات. حاول لاحقاً.', 'Too many attempts. Try again later.'],
  balance_low: ['رصيدك غير كافٍ. يمكنك شحن المحفظة ثم إعادة المحاولة.', 'Your balance is too low. Add funds and try again.'],
  target_invalid: ['أدخل رابط HTTPS عاماً صالحاً.', 'Enter a valid public HTTPS link.'], quantity_invalid: ['أدخل كمية ضمن حدود الخدمة.', 'Enter a quantity within the service limits.'],
  signup_invalid: ['تحقق من الاسم والبريد وطول كلمة المرور.', 'Check your name, email, and password length.'], email_exists: ['البريد مسجل بالفعل.', 'This email is already registered.'],
  login_invalid: ['البريد أو كلمة المرور غير صحيحة.', 'The email or password is incorrect.'], otp_required: ['أدخل رمز تطبيق المصادقة.', 'Enter your authenticator code.'],
  otp_invalid: ['الرمز غير صالح أو استُخدم مسبقاً.', 'The code is invalid or was already used.'], otp_setup_invalid: ['انتهت مهلة الإعداد. اطلب مفتاحاً جديداً.', 'Setup expired. Request a new key.'],
  amount_invalid: ['أدخل مبلغاً من 5 إلى 1000 دولار.', 'Enter an amount from $5 to $1,000.'], trial_used: ['استخدم هذا الحساب تجربته المجانية.', 'This account has already used its free trial.'],
  reset_invalid: ['رابط الاستعادة غير صالح أو منتهي.', 'The recovery link is invalid or expired.'], order_missing: ['الطلب غير متاح.', 'That order is unavailable.'],
  ip_invalid: ['أدخل عنوان IPv4 أو IPv6 صالحاً.', 'Enter a valid IPv4 or IPv6 address.'],
};

const shapes = {
  whatsapp: '<path d="M20.6 11.7a8.8 8.8 0 0 1-13 7.8L3 20.8l1.3-4.5a8.8 8.8 0 1 1 16.3-4.6Z"/><path fill="currentColor" stroke="none" d="M8.3 7.4c.4-.4 1-.4 1.3.2l.9 1.8c.2.4-.3.9-.7 1.3.8 1.5 2 2.6 3.7 3.2l.9-1.1c.2-.2.4-.3.8-.1l1.8.8c.4.2.4.5.3.9-.4 1.3-1.6 1.9-3 1.6-2.7-.6-6.5-3.4-7-6.3-.2-1 .2-1.8 1-2.3Z"/>',
  telegram: '<path fill="currentColor" stroke="none" d="M21.4 3.6 18 20c-.2.9-.8 1.1-1.5.7l-5-3.7-2.4 2.3.4-5.2 8.9-8-11 6.8-4.7-1.5c-1-.3-1-1 .2-1.5l17.2-6.6c.8-.3 1.5-.1 1.3.3Z"/>',
  envelope: '<rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="m4 7 8 6 8-6"/>',
  brand: '<path d="M2 20Q13 19 18 7l-4-1 8-4-1 10-3-3Q12 20 2 20Z" fill="currentColor" stroke="none"/>',
  home: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  catalog: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 5v5"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  orders: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 9h6m-6 4h6m-6 4h3"/>',
  wallet: '<path d="M19 8V5H6a2 2 0 0 0 0 4h15v11H6a2 2 0 0 1-2-2V7m17 6h-5a1.5 1.5 0 1 0 0 3h5"/>',
  trials: '<rect x="4" y="10" width="16" height="4" rx="1"/><path d="M6 14v6h12v-6m-6-4v10m0-10S6 10 7 6s5 1 5 4c0-3 4-7 5-4s-5 4-5 4"/>',
  support: '<path d="M4 13v-1a8 8 0 0 1 16 0v1m-1 4c0 3-3 4-6 4"/><rect x="3" y="12" width="4" height="6" rx="2"/><rect x="17" y="12" width="4" height="6" rx="2"/>',
  settings: '<path d="m12 3 8 4v5c0 4-3 7-8 9-5-2-8-5-8-9V7l8-4Z"/><path d="m8 12 3 3 5-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18m-9-9c-5 5-5 13 0 18 5-5 5-13 0-18Z"/>',
  spark: '<path d="m12 2 2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8L12 2Z"/>',
  chart: '<path d="M3 4v17h18m-15-5 4-4 4 2 6-8m-4 0h4v4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
};

const $ = id => document.getElementById(id);
const dialog = $('dialog');
const savedLocale = localStorage.getItem('madar-lang');
const state = { lang: Object.hasOwn(locales, savedLocale) ? savedLocale : 'ar', page: 'home', services: [], methods: [], user: null,
  orders: [], stats: {}, balance: 0, ledger: [], tickets: [], group: 'all', query: '', selected: '', trial: false, demo: false };
const t = key => translated(key, state.lang) ?? words[key]?.[state.lang === 'ar' ? 0 : 1] ?? key;
const bi = (ar, en) => state.lang === 'ar' ? ar : en;
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name] || ''}</svg>`;
const money = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 }).format((cents ?? 0) / 100);
const date = value => new Intl.DateTimeFormat(state.lang === 'ar' ? 'ar-IQ' : state.lang, { dateStyle: 'medium', timeZone: 'Asia/Baghdad' }).format(value);
const serviceName = service => translated(service.id, state.lang) ?? service[state.lang] ?? service.en;
const titleOf = id => { const service = state.services.find(item => item.id === id); return service ? serviceName(service) : id; };
const costFor = (service, quantity) => service.precise && Number.isSafeInteger(quantity) ?
  Number((BigInt(quantity) * BigInt(Math.round(service.ratePer1000 * 100)) + 500n) / 1000n) / 100 : Math.round(quantity * service.ratePer1000 / 1000);
let visibleCards=60;
const pages = ['home', 'catalog', 'order', 'orders', 'wallet', 'trials', 'support', 'settings', 'terms', 'privacy', 'refunds', 'guides', 'faq', 'contact', 'blog', 'reviews'];
const directPages = { '/services': 'catalog', '/free-trials': 'trials', '/terms': 'terms', '/privacy': 'privacy', '/privacy-policy': 'privacy', '/refund-policy': 'refunds', '/return': 'refunds',
  '/faq': 'faq', '/contact': 'contact', '/blog': 'blog', '/reviews': 'reviews' };
const directAuth = { '/sign-in': 'login', '/sign-up': 'signup', '/reset-password': 'forgot', '/verify-email': 'verify-request' };

function button(label, action, style = 'primary', symbol = '', value = '') {
  return `<button type="button" class="button ${style}" data-action="${action}"${value ? ` data-value="${escape(value)}"` : ''}>${symbol ? icon(symbol) : ''}${escape(t(label))}</button>`;
}
function link(label, href, style = 'secondary', symbol = '') {
  return `<a href="#${href}" class="button ${style}">${symbol ? icon(symbol) : ''}${escape(t(label))}</a>`;
}
function submit(label, symbol = '') { return `<button class="button primary" type="submit">${symbol ? icon(symbol) : ''}${escape(t(label))}</button>`; }
function field(label, control, hint = '') { return `<label class="field"><span>${escape(t(label))}</span>${control}${hint ? `<small>${escape(t(hint))}</small>` : ''}</label>`; }
function input(name, type, attributes = '') { return `<input name="${name}" type="${type}" ${attributes}>`; }
function form(name, body) { return `<form class="form" data-form="${name}">${body}<p class="form-error" role="alert" hidden></p></form>`; }
function section(title, content, action = '', extra = '') { return `<section class="panel ${extra}"><div class="panel-head"><h2>${escape(t(title))}</h2>${action}</div><div class="panel-body">${content}</div></section>`; }
function pageTitle(title, description = '', action = '') { return `<div class="page-title"><div><h1>${escape(title)}</h1>${description ? `<p>${escape(description)}</p>` : ''}</div>${action}</div>`; }
function empty(symbol, heading, description = '', action = '') {
  return `<div class="empty"><span class="tile">${icon(symbol)}</span><strong>${escape(t(heading))}</strong>${description ? `<p>${escape(t(description))}</p>` : ''}${action}</div>`;
}
function badge(status) { return `<span class="badge ${escape(status)}">${escape(t(status))}</span>`; }

let renewing;
function renewSession() {
  renewing ??= request('/refresh', 'POST', {}, {}, false).finally(() => { renewing = null; });
  return renewing;
}

async function request(path, method = 'GET', data, headers = {}, retry = true) {
  const options = { method, headers: { ...headers } };
  if (data !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }
  const response = await fetch(`/api${path}`, options);
  const result = await response.json();
  if (state.operational && retry && response.status === 401 && result.error === 'unauthorized' && state.user) {
    await renewSession();
    return request(path, method, data, headers, false);
  }
  if (!response.ok) throw new Error(result.error);
  return result;
}

function shell() {
  document.documentElement.lang = state.lang;
  document.documentElement.dir = ['ar', 'ckb'].includes(state.lang) ? 'rtl' : 'ltr';
  document.title = `${t('brand')} | ${t(state.page)}`;
  const group = (name, keys) => `<div class="nav-group"><p class="nav-heading">${t(name)}</p>${keys.map(key =>
    `<a class="nav-link" href="#${key}" ${state.page === key ? 'aria-current="page"' : ''}>${icon(key === 'order' ? 'plus' : key)}<span>${t(key)}</span></a>`).join('')}</div>`;
  $('sidebar').setAttribute('aria-label', t('menu'));
  $('sidebar').innerHTML = `<a href="#home" class="brand"><span class="brand-mark">${icon('brand')}</span><span><strong>${t('brand')}</strong></span></a><nav>${group('main', ['home', 'catalog', 'order', 'orders', 'wallet', 'trials'])}${group('tools', ['support', 'settings'])}${state.operational && state.user?.role === 'ADMIN' ? `<a class="nav-link" href="/admin/deposits">${icon('settings')}${t('administration')}</a>` : ''}</nav>${state.operational ? '' : `<div class="sidebar-note">${icon('settings')}<span>${t(state.demo ? 'demo' : 'local')}</span></div>`}`;
  $('topbar').innerHTML = `<div class="topbar-path">${button('menu', 'menu', 'quiet icon-button mobile-menu', 'menu')}<span class="home-icon">${icon('home')}</span><strong>${t(state.page)}</strong></div><div class="topbar-actions"><label class="language-picker">${icon('globe')}<select id="language" aria-label="${t('language')}">${Object.entries(locales).map(([code, label]) => `<option value="${code}" lang="${code}" ${code === state.lang ? 'selected' : ''}>${label}</option>`).join('')}</select></label>${state.user ? `<span class="avatar hide-mobile" aria-hidden="true">${escape([...state.user.name][0])}</span>${button('logout', 'logout', 'secondary')}` : `${button('login', 'login', 'secondary')}${button('signup', 'signup', 'primary hide-mobile')}`}</div>`;
  const policies = { terms: '/terms', privacy: '/privacy-policy', refunds: '/return' };
  $('footer').innerHTML = `<span>${t('copyright')}</span><nav aria-label="${t('guides')}">${['terms', 'privacy', 'refunds', 'faq', 'contact', 'blog', 'reviews'].map(key => `<a href="${policies[key] ?? `#${key}`}">${t(key)}</a>`).join('')}</nav>`;
}

function serviceTile(service) { return `<span class="tile ${service.group === 'tiktok' ? 'blue' : service.group === 'creative' ? 'amber' : ''}" aria-hidden="true">${escape(service.icon)}</span>`; }
function recordList(records, action, name, metadata, right) {
  return records.map(record => `<div class="record"><div class="grow"><strong>${escape(name(record))}</strong><small>${escape(metadata(record))}</small></div>${right(record)}${action ? button('view', action, 'quiet', '', record.id) : ''}</div>`).join('');
}
function ordersList(records, interactive = true) {
  return records.length ? recordList(records, interactive ? 'order-detail' : '', order => titleOf(order.service),
    order => `${date(order.created)} · ${money(order.cost)}`, order => badge(order.status)) :
    empty('orders', 'emptyOrders', 'emptyOrdersText', link('order', 'order', 'secondary', 'plus'));
}

function dashboard() {
  return `${pageTitle(state.user ? `${t('hello')} ${state.user.name}` : t('greeting'), t('intro'))}
    <section class="hero"><div class="hero-content"><div class="hero-kicker">${icon('spark')}${t('heroLabel')}</div><h2>${t('hero')}</h2><div class="actions">${link('order', 'order', 'white', 'plus')}${link('viewCatalog', 'catalog', 'outline', 'catalog')}</div></div><div class="hero-art zidni-art" aria-hidden="true"><strong>${t('brand')}</strong><svg viewBox="0 0 240 140" fill="none"><path d="M6 130Q123 131 187 37L165 33 224 7 222 67 202 49Q119 139 6 130Z" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="2"/><path d="M9 130 98 116 147 87 187 37 202 49 147 87 98 116 76 126 M187 37 224 7 202 49" stroke="currentColor"/><g fill="currentColor"><circle cx="98" cy="116" r="3"/><circle cx="147" cy="87" r="4"/><circle cx="187" cy="37" r="4"/></g></svg></div></section>
    <div class="stats" id="stats">${statCards()}</div><div class="dashboard-grid">
    ${section('recent', `<div id="recent-list">${ordersList(state.orders.slice(0, 3))}</div>`, link('viewAll', 'orders', 'quiet'))}
    ${section('popular', state.services.slice(0, 3).map(service => `<div class="service-mini">${serviceTile(service)}<div class="grow"><strong>${escape(serviceName(service))}</strong><small>${t('from')} ${salePrice(service,service.min)}</small></div>${button('choose', 'select-service', 'quiet', '', service.id)}</div>`).join('') || `<p class="subtle">${t('loading')}</p>`, link('viewAll', 'catalog', 'quiet'))}</div>`;
}

function statCards() {
  return [['balance', 'wallet', '', money(state.balance)], ['allOrders', 'orders', 'blue', state.stats.total ?? 0],
    ['activeOrders', 'clock', 'amber', state.stats.active ?? 0], ['completedOrders', 'check', 'green', state.stats.completed ?? 0]]
    .map(([key, symbol, color, value]) => `<article class="stat"><div class="stat-top"><span class="tile ${color}">${icon(symbol)}</span>${t(key)}</div><strong dir="ltr">${value}</strong></article>`).join('');
}

function salePrice(service, quantity) {
  const current = money(quantity===1000 ? service.ratePer1000 : costFor(service,quantity));
  if (!service.is_discounted) return `<bdi>${current}</bdi>`;
  const original = money(costFor({...service,ratePer1000:service.original_price_per_1000*100},quantity));
  return `<span class="sale-price"><del dir="ltr">${original}</del><strong dir="ltr">${current}</strong><span class="sale-badge">${state.lang==='ar' ? 'خصم' : '−'} ${service.discount_percentage}%</span></span>`;
}

function cards(trials) {
  const query = state.query.trim().toLowerCase();
  const list = state.services.filter(service => trials ? service.trial : (state.group === 'all' || service.group === state.group) &&
    (!query || `${serviceName(service)} ${service.ar} ${service.en}`.toLowerCase().includes(query)));
  return list.length ? list.slice(0,visibleCards).map(service => `<article class="card service-card">${serviceTile(service)}<h2>${escape(serviceName(service))}</h2><p>${trials ? t('trialLabel') : `${salePrice(service,service.pricingUnit)} ${t(service.pricingUnit === 1000 ? 'perThousand' : 'perUnit')} · ${t('min')} ${service.min.toLocaleString(state.lang)} · ${t('max')} ${service.max.toLocaleString(state.lang)}`}</p><div class="actions">${button(trials ? 'trialMode' : 'order', trials ? 'select-trial' : 'select-service', 'secondary', 'plus', service.id)}</div></article>`).join('') + (list.length>visibleCards ? button(state.lang==='ar' ? 'عرض المزيد' : 'Show more','more-services','secondary') : '') : `<p class="subtle">${t('noServices')}</p>`;
}

function catalog(trials = false) {
  const groups=[...new Set(['all',...state.services.map(s=>s.group)])];
  const filters=groups.length>15 ? `<label class="field">${state.lang==='ar'?'الفئة':'Category'}<select id="catalog-group">${groups.map(g=>`<option value="${escape(g)}" ${g===state.group?'selected':''}>${escape(g==='all'?t('all'):g)}</option>`).join('')}</select></label>` : `<div class="filters">${groups.map(g=>button(g,'group',g===state.group?'secondary active':'secondary','',g)).join('')}</div>`;
  return `${pageTitle(t(trials ? 'trials' : 'catalog'), trials ? t('trialDesc') : '')}${trials ? '' : `<input type="search" id="service-search" class="search" value="${escape(state.query)}" placeholder="${t('search')}" aria-label="${t('search')}">${filters}`}<div class="cards" id="service-cards">${cards(trials)}</div>`;
}

function guestPanel() { return section('login', `<p class="subtle">${t('loginNotice')}</p><div class="actions">${button('login', 'login')}${button('signup', 'signup', 'secondary')}</div>`, '', 'form-layout'); }

function newOrder() {
  const available = state.services.filter(service => !state.trial || service.trial);
  if (!available.length) return `<p class="notice">${t('loading')}</p>`;
  const service = available.find(item => item.id === state.selected) ?? available[0];
  state.selected = service.id;
  const options = available.map(item => `<option value="${escape(item.id)}" ${item.id === service.id ? 'selected' : ''}>${escape(serviceName(item))}</option>`).join('');
  return `${pageTitle(t(state.trial ? 'trialMode' : 'order'))}${section('service', form('order',
    `${field('service', `<select name="service" required>${options}</select>`)}${field('target', input('target', 'url', 'dir="ltr" placeholder="https://…" required maxlength="2048"'), 'targetHint')}
    ${state.trial ? `<p class="notice">${t('trialDesc')}</p>` : field('quantity', input('quantity', 'number', `required min="${service.min}" max="${service.max}" value="${service.min}" step="1"`) + '<small id="quantity-limits"></small>')}
    <div class="total-box"><span>${t('total')}</span><strong id="estimate" dir="ltr">${money(state.trial ? 0 : costFor(service, service.min))}</strong></div><div class="actions">${submit('submitOrder', 'plus')}${state.trial ? link('catalog', 'catalog') : ''}</div>`), '', 'form-layout')}`;
}

function wallet() {
  const plus = state.user ? button('addFunds', 'topup', 'primary', 'plus') : '';
  return `${pageTitle(t('wallet'), '', plus)}${state.user ? `<div class="stats"><article class="stat"><div class="stat-top"><span class="tile">${icon('wallet')}</span>${t('balance')}</div><strong id="wallet-balance" dir="ltr">${money(state.balance)}</strong></article></div>${section('ledger', `<div id="wallet-ledger">${walletLedger()}</div>`)}` : guestPanel()}`;
}

function walletLedger() {
  const names = { order: 'charge', topup: 'topup', refund: 'refundEntry' };
  return state.ledger.length ? recordList(state.ledger, '', record => t(names[record.kind]), record => date(record.created),
    record => `<strong dir="ltr">${record.amount > 0 ? '+' : ''}${money(record.amount)}</strong>`) : empty('wallet', 'emptyLedger');
}

function faqContent() {
  return [['faqWallet', 'answerWallet'], ['faqOrders', 'answerOrders'], ['faqTrial', 'answerTrial']].map(([question, answer]) => `<details class="faq"><summary>${t(question)}</summary><p>${t(answer)}</p></details>`).join('');
}

function support(page = 'support') {
  const channels = '<nav class="actions support-channels" aria-label="'+t('contact')+'">'+[
    ['whatsapp','https://wa.me/9647852486616',state.lang==='ar'?'واتساب':'WhatsApp'],
    ['telegram','https://t.me/Dosry',state.lang==='ar'?'تيليغرام':'Telegram'],
    ['envelope','mailto:hmlwhnwd@gmail.com',state.lang==='ar'?'البريد الإلكتروني':'Email']
  ].map(([symbol,url,label])=>`<a class="button secondary" href="${url}" aria-label="${label}" title="${label}">${icon(symbol)}</a>`).join('')+'</nav>';
  return `${pageTitle(t(page), '', button('newTicket', 'ticket', 'primary', 'plus'))}${channels}<div class="dashboard-grid"><div>${section('tickets', state.tickets.length ? recordList(state.tickets, 'ticket-detail', ticket => ticket.subject, ticket => date(ticket.created), ticket => badge(ticket.status)) : empty('support', 'emptyTickets'))}${section('faq', faqContent(), '', 'stack')}</div>${section('assistant', form('chat', `${field('question', input('question', 'text', 'required maxlength="300"'))}<p class="subtle">${t('noSensitive')}</p><p class="notice" id="chat-reply" aria-live="polite" hidden></p><div class="actions">${submit('ask')}<span id="chat-ticket" hidden>${button('newTicket', 'chat-ticket', 'secondary')}</span></div>`))}</div>`;
}

async function fillReviews() {
  const panel = $('reviews-list');
  const { reviews } = await request('/reviews');
  if (!panel?.isConnected) return;
  const duration = new Intl.NumberFormat(state.lang, { style: 'unit', unit: 'second', unitDisplay: 'long' });
  panel.innerHTML = reviews.length ? reviews.map(review => `<article class="review"><div class="actions"><strong>${escape(titleOf(review.service))}</strong><span class="badge" aria-label="${escape(t('rating'))} ${review.rating}/5">★ ${review.rating}/5</span></div><p>${escape(review.message)}</p><small class="subtle">${date(review.created)}${review.duration === null ? '' : ` · ${t('fulfillmentTime')} ${duration.format(Math.round(review.duration / 1000))}`}</small></article>`).join('') : `<p class="subtle">${t('noReviews')}</p>`;
}

const articles = {
  terms: [
    ['الحساب والخدمات', 'Accounts and services', 'تقدّم زدني خدمات تسويق رقمي وتزويد خدمات للحسابات الرقمية. بإنشاء حساب بعد الموافقة على الشروط، فإنك تقبل هذه الشروط. قدّم روابط عامة لديك إذن باستخدامها والتزم بشروط الشبكة المعنية.', 'Zidni offers digital marketing and account-related services. Creating an account after accepting these terms constitutes agreement to them. Submit public links you have permission to use and follow the relevant network’s terms.'],
    ['مسؤولية استخدام الحساب', 'Account responsibility', 'أنت مسؤول عن الالتزام بقواعد الشبكة الاجتماعية. في الحدود التي يسمح بها القانون، لا تتحمل زدني مسؤولية حظر أو إغلاق تفرضه الشبكة نتيجة مخالفتك لقواعدها. تبقى حقوقك الإلزامية بموجب القانون سارية.', 'You are responsible for following the network’s rules. To the extent permitted by law, Zidni is not responsible for restrictions or account closures a network imposes for your breach of its rules. Your mandatory legal rights still apply.'],
    ['التسعير والتنفيذ', 'Pricing and fulfillment', 'تعرض المنصة تكلفة الطلب قبل التأكيد وتحتسبها بالدولار الأمريكي. يُحاكى تنفيذ الطلبات في وضع التجربة المحلية.', 'Order prices are shown in US dollars before confirmation. Local demo mode simulates fulfillment.'],
    ['العلامات التجارية', 'Trademarks', 'زدني منصة تسويقية مستقلة، وغير تابعة أو معتمدة رسمياً من Instagram أو TikTok أو X أو Telegram أو Meta أو أي شبكة اجتماعية أخرى. العلامات التجارية ملك لأصحابها.', 'Zidni is an independent marketing platform. Instagram, TikTok, X, Telegram, Meta, and other social networks do not affiliate with or endorse it. All trademarks belong to their respective owners.'],
  ],
  privacy: [
    ['البيانات المجموعة', 'Data we collect', 'نجمع البريد والاسم وعنوان IP ومعلومات المتصفح ونوع الجهاز عند توفرها، وسجل الطلبات والمحفظة وتذاكر الدعم. نستخدمها لإدارة الحساب والتحقق منه وتنفيذ الطلبات وتسوية المعاملات ومنع إساءة الاستخدام.', 'We collect your email and name, IP address, browser and device information where available, and order, wallet, and support records. We use them to operate and verify accounts, fulfill orders, settle transactions, and prevent abuse.'],
    ['حماية البيانات وتبادلها', 'Data protection and sharing', 'لا نبيع بياناتك. نشارك الحد اللازم مع معالجي الدفع والتنفيذ، ومع الجهات التي تعالج خدمات التشغيل التي طلبتها مثل البريد والتخزين. قد نكشف بيانات عند وجوب ذلك قانوناً. يمكنك طلب الوصول أو التصحيح من صفحة التواصل، مع مراعاة التزامات الاحتفاظ بالسجلات.', 'We do not sell your data. We share only what is necessary with payment and fulfillment processors and with processors operating requested features such as email and storage. We may disclose information when legally required. Contact us to request access or correction, subject to record retention obligations.'],
    ['بيانات لا تحتاجها المنصة', 'Sensitive information', 'تتطلب الطلبات رابطاً عاماً فقط. تجنّب إرسال كلمات مرور الشبكات الاجتماعية أو أرقام البطاقات في التذاكر والمحادثة.', 'Orders require a public link. Keep social media passwords and card numbers out of tickets and chat.'],
  ],
  refunds: [
    ['استخدام الرصيد', 'Using wallet funds', 'يُستخدم الرصيد المشحون لشراء الخدمات داخل المنصة. تطبّق حقوق الإلغاء والاسترداد الإلزامية التي يمنحها القانون.', 'Wallet deposits are for purchasing services on the platform. Mandatory cancellation and refund rights under applicable law apply.'],
    ['رصيد المحاكاة', 'Demo balance', 'الرصيد التجريبي لا يمثل أموالاً حقيقية ولا يمكن سحبه.', 'Demo balance has no cash value and cannot be withdrawn.'],
    ['مراجعة حركة أو طلب', 'Review a transaction or order', 'استخدم تذكرة دعم لمراجعة طلب أو حركة في المحفظة، وأرفق الرقم المرجعي.', 'To request a review of an order or wallet transaction, open a support ticket with its reference.'],
    ['الفشل والإلغاء والتنفيذ الجزئي', 'Failed, canceled, and partial orders', 'عند فشل التنفيذ أو إلغائه لدى المزود، تعيد المنصة قيمة الكمية غير المنفذة إلى محفظتك تلقائياً. لا ينطبق الاسترداد التلقائي إذا أكّد المزود أن الطلب فشل أو أُلغي بسبب رابط خاطئ أو حساب خاص. يمكنك طلب مراجعة القرار من الدعم.', 'When fulfillment fails or the provider cancels it, your wallet automatically receives the value of undelivered units. Automatic refunds do not apply if the provider confirms that an incorrect link or private account caused the failure or cancellation. You can request a review through support.'],
  ],
  guides: [
    ['إرسال طلب', 'Place an order', 'استعرض الكتالوج، ثم اختر خدمة وأدخل رابطاً عاماً والكمية. راجع التكلفة قبل الضغط على تأكيد الطلب.', 'Browse the catalog, choose a service, and enter a public link and quantity. Review the total before confirming.'],
    ['تتبّع التنفيذ', 'Track progress', 'تعرض صفحة طلباتي الحالة والرقم المرجعي لكل طلب. تُحدّث حالة الطلب تلقائياً أثناء فتح الصفحة.', 'My orders shows the status and reference for each order. Statuses refresh automatically while the page is open.'],
  ],
  blog: [
    ['اختيار هدف الحملة', 'Choosing a campaign goal', 'حدد هدفاً قابلاً للقياس قبل البدء، مثل الوصول إلى جمهور جديد أو زيادة زيارات صفحة معينة. استخدم بيانات القناة الحالية للمقارنة بعد الحملة.', 'Choose a measurable goal before running a campaign, such as reaching a new audience or increasing visits to a specific page. Save the channel baseline for later comparison.'],
    ['مراجعة نتائج الحملة', 'Reviewing campaign results', 'قارن النتائج بالهدف الأولي وحدد الفترة الزمنية التي تقيسها. افصل مؤشرات الوصول عن مؤشرات الاستجابة لفهم أداء المحتوى.', 'Compare results to the original goal and document the measurement window. Track reach and response separately to understand content performance.'],
  ],
};

function render() {
  shell();
  const renderers = {
    home: dashboard, catalog, trials: () => catalog(true), order: newOrder, wallet, support,
    contact: () => support('contact'), faq: () => `${pageTitle(t('faq'))}${section('support', faqContent(), link('contact', 'contact'))}`,
    reviews: () => `${pageTitle(t('reviews'))}<div class="panel panel-body" id="reviews-list" aria-live="polite">${t('loading')}</div>`,
    orders: () => `${pageTitle(t('orders'), '', link('order', 'order', 'primary', 'plus'))}${state.user ? section('allOrders', `<div id="orders-list">${ordersList(state.orders)}</div>`) : guestPanel()}`,
    settings: () => `${pageTitle(t('settings'))}${state.user ? section('otpSetup', state.user.otp ? `<p class="notice">${t('otpOn')}</p>` : `<div id="otp-panel">${button('otpSetup', 'otp-setup', 'primary', 'settings')}</div>`, '', 'form-layout') : guestPanel()}`,
  };
  $('main').innerHTML = renderers[state.page]?.() ?? `${pageTitle(t(state.page))}<article class="panel panel-body copy">${(articles[state.page] || []).map(([arTitle, enTitle, ar, en]) => `<h2>${bi(arTitle, enTitle)}</h2><p>${bi(ar, en)}</p>`).join('')}</article>`;
  if (state.page === 'order') estimate();
  if (state.page === 'reviews') fillReviews().catch(showError);
}

function estimate(reset = false) {
  const formElement = document.querySelector('[data-form="order"]');
  if (!formElement) return;
  const service = state.services.find(item => item.id === formElement.elements.service.value);
  if (!service || state.trial) return;
  const quantity = formElement.elements.quantity;
  quantity.min = service.min;
  quantity.max = service.max;
  if (reset) quantity.value = service.min;
  $('quantity-limits').textContent = `${t('min')} ${service.min.toLocaleString('en-US')} · ${t('max')} ${service.max.toLocaleString('en-US')}`;
  $('estimate').textContent = money(costFor(service, Number(quantity.value)));
}

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 4500);
}
function showError(error) { toast(t(words[error.message] ? error.message : 'error')); }
function modal(title, body) {
  dialog.innerHTML = `<div class="panel-head"><h2 id="dialog-title">${t(title)}</h2>${button('close', 'close', 'quiet', 'close')}</div><div class="panel-body">${body}</div>`;
  if (!dialog.open) dialog.showModal();
}

function auth(mode) {
  const email = field('email', input('email', 'email', 'dir="ltr" autocomplete="email" required maxlength="254"'));
  const password = field('password', input('password', 'password', `autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" minlength="12" maxlength="128" required`), mode === 'login' ? '' : 'passwordHint');
  const name = field('name', input('name', 'text', 'autocomplete="name" minlength="2" maxlength="80" required'));
  const otp = `<div id="login-otp" hidden>${field('otp', input('otp', 'text', 'inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr"'))}</div>`;
  if (mode === 'forgot') return modal('forgot', form('forgot', `${email}<div class="actions">${submit('requestReset')}${button('login', 'login', 'secondary')}</div>`));
  if (mode === 'verify-request') return modal('verify', form(mode, `${email}<div class="actions">${submit('resendVerification')}${button('login','login','secondary')}</div>`));
  const actions = mode === 'login' ? `${button('signup', 'signup', 'secondary')}${button('forgot', 'forgot', 'quiet')}${state.production ? button('resendVerification','verify-request','quiet') : ''}` : button('login', 'login', 'secondary');
  const consent=mode==='signup' ? `<div class="consent"><label><input type="checkbox" name="acceptTerms" required> ${t('acceptTerms')}</label> <a href="/terms" target="_blank" rel="noopener">${t('terms')}</a></div>` : '';
  modal(mode, form(mode, `${mode === 'signup' ? name : ''}${email}${password}${consent}${mode === 'login' ? otp : ''}<div class="actions">${submit(mode)}${actions}</div>`));
}

function topup() {
  if (!state.demo && !state.methods.length) return modal('addFunds', `<p class="notice">${t('payment_unavailable')}</p>`);
  const methods = state.methods.map(({ method, label, manual }) => `<option value="${escape(method)}">${escape(manual ? t('manualBank') : label)}</option>`).join('');
  modal('addFunds', form('topup', `${state.demo ? `<p class="notice">${t('demoNotice')}</p>` : field('paymentMethod', `<select name="method" required>${methods}</select>`)}${field('amount', input('amount', 'number', 'dir="ltr" required min="5" max="1000" step="0.01" value="10"'))}<div id="proof-field" hidden>${field('proof', input('proof', 'url', 'dir="ltr" maxlength="2000"'))}</div><div class="actions">${submit(state.demo ? 'confirmDemo' : 'checkout')}</div>`));
  if (!state.demo) paymentMethodChanged(dialog.querySelector('form'));
}

function paymentMethodChanged(formElement) {
  const manual = formElement.elements.method.value === 'MANUAL_BANK';
  const method = state.methods.find(item=>item.method===formElement.elements.method.value);
  $('proof-field').hidden = !manual;
  formElement.elements.proof.required = manual;
  formElement.elements.proof.disabled = !manual;
  formElement.elements.amount.step = manual ? '0.0001' : '0.01';
  formElement.elements.amount.min = (method?.minimum ?? 500)/100;
  formElement.querySelector('[type=submit]').textContent = t(manual ? 'addFunds' : 'checkout');
}

function ticket(message = '') {
  if (!state.user) return auth('login');
  const items = state.orders.map(order => `<option value="${escape(order.id)}">${escape(titleOf(order.service))} · ${escape(order.id.slice(0, 8))}</option>`).join('');
  modal('newTicket', form('ticket', `${field('subject', input('subject', 'text', 'required minlength="3" maxlength="120"'))}${field('optionalOrder', `<select name="orderId"><option value="">${t('none')}</option>${items}</select>`)}${field('message', `<textarea name="message" required minlength="5" maxlength="2000">${escape(message)}</textarea>`, 'noSensitive')}<div class="actions">${submit('submitTicket')}</div>`));
}

function details(rows) { return `<dl class="details">${rows.map(([label, value]) => `<div><dt>${t(label)}</dt><dd><bdi>${escape(value)}</bdi></dd></div>`).join('')}</dl>`; }

async function refreshAccount() {
  if (!state.user) return;
  const userId = state.user.id;
  const [walletData, orderData, ticketData] = await Promise.all([request('/wallet'), request('/orders'), request('/tickets')]);
  if (state.user?.id !== userId) return;
  Object.assign(state, { balance: walletData.balance, ledger: walletData.ledger, orders: orderData.orders, stats: orderData.stats, tickets: ticketData.tickets });
}

async function refreshSession() {
  let session = await request('/session');
  if (session.refresh) {
    try { await renewSession(); session = await request('/session'); } catch { /* A revoked session can be ignored. */ }
  }
  state.user = session.user;
  Object.assign(state, { balance: 0, ledger: [], orders: [], stats: {}, tickets: [] });
  await refreshAccount();
}

function navigate() {
  const hash = location.hash.slice(1);
  const reset = /^reset=([a-f0-9]{64})$/.exec(hash);
  const verify = /^verify=([a-f0-9]{64})$/.exec(hash);
  state.page = pages.includes(hash) ? hash : directPages[location.pathname] ?? 'home';
  if (state.page !== 'order') state.trial = false;
  $('sidebar').classList.remove('open');
  render();
  $('main').focus();
  if (reset) {
    history.replaceState(null, '', '#home');
    modal('confirmReset', form('reset', `<input type="hidden" name="token" value="${escape(reset[1])}">${field('password', input('password', 'password', 'minlength="12" maxlength="128" required autocomplete="new-password"'), 'passwordHint')}<div class="actions">${submit('confirmReset')}</div>`));
  } else if (verify) {
    history.replaceState(null, '', '#home');
    modal('verify',form('verify-confirm',`<input type="hidden" name="token" value="${escape(verify[1])}"><div class="actions">${submit('verify')}${button('resendVerification','verify-request','secondary')}</div>`));
  } else if (!hash && directAuth[location.pathname]) auth(directAuth[location.pathname]);
}

let lastQuestion = '';
document.addEventListener('click', async event => {
  const buttonElement = event.target.closest('[data-action]');
  if (!buttonElement) {
    if (event.target === dialog) dialog.close();
    if (!event.target.closest('#sidebar')) $('sidebar').classList.remove('open');
    return;
  }
  const { action, value } = buttonElement.dataset;
  try {
    if (['login', 'signup', 'forgot', 'verify-request'].includes(action)) return auth(action);
    if (action === 'close') return dialog.close();
    if (action === 'menu') return $('sidebar').classList.toggle('open');
    if (action === 'logout') {
      await request('/logout', 'POST', {});
      pendingOrder = null;
      await refreshSession();
      return render();
    }
    if (action === 'more-services') { visibleCards+=60; $('service-cards').innerHTML=cards(state.page==='trials'); return; }
    if (action === 'group') {
      visibleCards=60;
      state.group = value;
      for (const filter of document.querySelectorAll('.filters button')) filter.classList.toggle('active', filter.dataset.value === value);
      $('service-cards').innerHTML = cards(false);
      return;
    }
    if (['select-service', 'select-trial'].includes(action)) {
      state.selected = value;
      state.trial = action === 'select-trial';
      if (location.hash === '#order') return navigate();
      location.hash = 'order';
      return;
    }
    if (action === 'topup') return topup();
    if (action === 'ticket') return ticket();
    if (action === 'chat-ticket') return ticket(lastQuestion);
    if (action === 'order-detail') {
      const item = await request(`/orders/${encodeURIComponent(value)}`);
      const rows = [['id', item.id], ['service', titleOf(item.service)], ['target', item.target], ['quantity', item.quantity], ['total', money(item.cost)], ['status', t(item.status)], ['created', date(item.created)]];
      if (item.delivered !== null) rows.push(['delivered', item.delivered], ['refunded', money(item.refunded)]);
      if (item.failureReason) rows.push(['failureReason', t(item.failureReason)]);
      return modal('orders', details(rows) + (item.status === 'completed' && !item.reviewed ? `<p class="actions">${button('reviewWrite', 'review', 'secondary', '', item.id)}</p>` : ''));
    }
    if (action === 'review') return modal('reviewWrite', form('review', `<input type="hidden" name="orderId" value="${escape(value)}"><p class="notice">${t('reviewPublic')}</p>${field('rating', '<select name="rating" required><option>5</option><option>4</option><option>3</option><option>2</option><option>1</option></select>')}${field('message', '<textarea name="message" required minlength="5" maxlength="400"></textarea>')}<div class="actions">${submit('reviewWrite')}</div>`));
    if (action === 'ticket-detail') {
      const item = state.tickets.find(record => record.id === value);
      if (item) modal('tickets', details([['id', item.id], ['subject', item.subject], ['message', item.message], ['optionalOrder', item.order_id ?? t('none')], ['status', t(item.status)]]));
      return;
    }
    if (action === 'otp-setup') {
      const { secret } = await request('/otp/setup', 'POST', {});
      const panel = $('otp-panel');
      if (panel) panel.innerHTML = form('otp', `<p class="subtle">${t('otpInstructions')}</p><pre class="code" dir="ltr">${escape(secret)}</pre>${field('otp', input('otp', 'text', 'dir="ltr" required minlength="6" maxlength="6" inputmode="numeric" autocomplete="one-time-code"'))}<div class="actions">${submit('otpEnable')}</div>`);
    }
  } catch (error) { showError(error); }
});

let pendingOrder = null;
document.addEventListener('submit', async event => {
  const element = event.target.closest('[data-form]');
  if (!element) return;
  event.preventDefault();
  const kind = element.dataset.form;
  const submitButton = element.querySelector('[type="submit"]');
  const errorText = element.querySelector('.form-error');
  const data = Object.fromEntries(new FormData(element));
  errorText.hidden = true;
  submitButton.disabled = true;
  try {
    if (kind === 'login' || kind === 'signup') {
      if (kind==='signup') data.acceptTerms=data.acceptTerms==='on';
      const { verificationRequired } = await request(`/${kind}`, 'POST', data);
      if (verificationRequired) return modal('verify',`<p class="notice">${t('verificationSent')}</p><p class="actions">${button('resendVerification','verify-request','secondary')}</p>`);
      await refreshSession();
      dialog.close();
      if (state.page !== 'order') render(); else shell();
    } else if (kind==='verify-request') {
      await request('/verification/request','POST',data);
      modal('verify',`<p class="notice">${t('verificationSent')}</p>`);
    } else if (kind==='verify-confirm') {
      await request('/verification/confirm','POST',data);
      auth('login');
      toast(t('verifiedEmail'));
    } else if (kind === 'forgot') {
      await request('/reset/request', 'POST', data);
      modal('forgot', `<p class="notice">${t(state.operational ? 'mailResetNotice' : 'resetNotice')}</p>`);
    } else if (kind === 'reset') {
      await request('/reset/confirm', 'POST', data);
      await refreshSession();
      render();
      auth('login');
      toast(t('resetDone'));
    } else if (kind === 'order') {
      if (!state.user) return auth('login');
      data.trial = state.trial;
      if (!data.trial) data.quantity = Number(data.quantity);
      const payload = JSON.stringify(data);
      if (pendingOrder?.payload !== payload) pendingOrder = { payload, key: crypto.randomUUID() };
      await request('/orders', 'POST', data, { 'Idempotency-Key': pendingOrder.key });
      pendingOrder = null;
      await refreshAccount();
      toast(t('ordered'));
      location.hash = 'orders';
    } else if (kind === 'topup') {
      const manual = data.method === 'MANUAL_BANK';
      let payment = element.dataset.intent ? { id: element.dataset.intent } : null;
      if (!payment) {
        payment = await request('/payments', 'POST', manual ? { amountUsd: data.amount, method: data.method, proof: data.proof } :
          { amount: Math.round(Number(data.amount) * 100), method: data.method });
        if (manual) {
          dialog.close();
          toast(t('manualSubmitted'));
          return;
        }
        element.dataset.intent = payment.id;
        element.elements.amount.readOnly = true;
        if (element.elements.method) element.elements.method.disabled = true;
      }
      if (!state.demo) {
        const { checkout } = await request('/payments/checkout', 'POST', { id: payment.id });
        return location.assign(checkout);
      }
      await request('/demo/confirm', 'POST', { id: payment.id });
      await refreshAccount();
      dialog.close();
      render();
      toast(t(state.demo ? 'funded' : 'paymentPending'));
    } else if (kind === 'ticket') {
      await request('/tickets', 'POST', data);
      await refreshAccount();
      dialog.close();
      render();
      toast(t('ticketSent'));
    } else if (kind === 'review') {
      await request('/reviews', 'POST', { orderId: data.orderId, rating: Number(data.rating), message: data.message });
      await refreshAccount();
      dialog.close();
      render();
      toast(t('reviewSaved'));
    } else if (kind === 'chat') {
      const reply = $('chat-reply');
      const message = data.question.toLowerCase();
      const topic = /رصيد|محفظ|شحن|balanc|wallet|fund|bakiye|saldo|باڵانس|solde|guthaben/.test(message) ? 'answerWallet' :
        /تجرب|trial|deneme|teste|تاقیکردنەوە|prueba|essai|test/.test(message) ? 'answerTrial' :
        /طلب|order|sipariş|pedido|داواکاری|commande|bestell/.test(message) ? 'answerOrders' : 'botFallback';
      reply.textContent = t(topic);
      reply.hidden = false;
      lastQuestion = data.question;
      $('chat-ticket').hidden = topic !== 'botFallback';
      element.reset();
    } else if (kind === 'otp') {
      await request('/otp/enable', 'POST', data);
      await refreshSession();
      render();
    }
  } catch (error) {
    if (error.message === 'otp_required' || error.message === 'otp_invalid') {
      const otpPanel = $('login-otp');
      if (otpPanel) { otpPanel.hidden = false; otpPanel.querySelector('input').focus(); }
    }
    errorText.textContent = t(words[error.message] ? error.message : 'error');
    errorText.hidden = false;
  } finally { submitButton.disabled = false; }
});

document.addEventListener('input', event => {
  if (event.target.id === 'service-search') {
    visibleCards=60;
    state.query = event.target.value;
    $('service-cards').innerHTML = cards(false);
  }
  if (event.target.name === 'quantity' && event.target.closest('[data-form="order"]')) estimate();
});
document.addEventListener('change', event => {
  if (event.target.id === 'catalog-group') { state.group=event.target.value; visibleCards=60; $('service-cards').innerHTML=cards(false); return; }
  if (event.target.id === 'language') {
    state.lang = event.target.value;
    localStorage.setItem('madar-lang', state.lang);
    render();
    $('language').focus();
  }
  if (event.target.name === 'service' && event.target.closest('[data-form="order"]')) {
    state.selected = event.target.value;
    estimate(true);
  }
  if (event.target.name === 'method' && event.target.closest('[data-form="topup"]')) paymentMethodChanged(event.target.form);
});

addEventListener('hashchange', navigate);
try {
  const catalogData = await request('/services');
  state.services = catalogData.services;
  state.demo = catalogData.demo;
  state.methods = catalogData.methods ?? [];
  state.operational = catalogData.operational === true;
  state.production = catalogData.production === true;
  await refreshSession();
} catch (error) { showError(error); }
navigate();

setInterval(async () => {
  let expired=false;
  for (const service of state.services) {
    if (service.is_discounted && service.discount_ends_at && Date.parse(service.discount_ends_at)<=Date.now()) {
      service.is_discounted=false;
      service.ratePer1000=service.original_price_per_1000*100;
      expired=true;
    }
  }
  if (expired) {
    if (state.page==='order') estimate();
    else if (['home','catalog'].includes(state.page)) render();
  }
  if (!state.user || !['home', 'orders', 'wallet'].includes(state.page) || document.hidden || dialog.open) return;
  const userId = state.user.id;
  const page = state.page;
  try {
    const [results, walletData] = await Promise.all([
      page === 'wallet' ? null : request('/orders'),
      page === 'orders' ? null : request('/wallet'),
    ]);
    if (state.user?.id !== userId || state.page !== page) return;
    const walletChanged = walletData && (state.balance !== walletData.balance || JSON.stringify(state.ledger) !== JSON.stringify(walletData.ledger));
    if (walletChanged) Object.assign(state, { balance: walletData.balance, ledger: walletData.ledger });
    if (page === 'wallet') {
      if (walletChanged && $('wallet-balance')) {
        $('wallet-balance').textContent = money(state.balance);
        $('wallet-ledger').innerHTML = walletLedger();
      }
      return;
    }
    const previous = JSON.stringify(state.orders);
    state.orders = results.orders;
    state.stats = results.stats;
    const ordersChanged = JSON.stringify(state.orders) !== previous;
    if ($('stats') && (ordersChanged || walletChanged)) $('stats').innerHTML = statCards();
    for (const [id, size] of [['recent-list', 3], ['orders-list', 100]]) {
      const list = $(id);
      if (ordersChanged && list && !list.contains(document.activeElement)) list.innerHTML = ordersList(state.orders.slice(0, size));
    }
  } catch { /* The next scheduled refresh can retry. */ }
}, 4000);
