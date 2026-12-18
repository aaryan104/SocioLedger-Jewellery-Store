export const pick = (obj, keys, fallback = '') => {
  for (const key of keys) {
    if (obj?.[key] !== null && obj?.[key] !== undefined && obj?.[key] !== '') {
      return obj[key];
    }
  }
  return fallback;
};

export const idOf = (p) => String(pick(p, ['id', 'uuid', 'design_no'], 'unknown'));
export const nameOf = (p) => pick(p, ['item_name', 'name', 'design_name'], '—');
export const imageOf = (p) => pick(p, ['photo', 'icon_photo_url', 'image', 'image_url'], '');
export const iconOf = (p) => pick(p, ['icon_photo_url', 'photo'], '');
export const groupOf = (p) => pick(p, ['item_group_name', 'category_name', 'group_name'], '');
export const cadOf = (p) => pick(p, ['stl_file_url'], '');
export const priceOf = (p) => pick(p, ['selling_price', 'sale_price', 'price', 'mrp', 'amount'], null);

export const formatINR = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);

export const computeUnitPrice = (p, siteSettings = {}) => {
  const apiPrice = priceOf(p);
  if (apiPrice != null && Number(apiPrice) > 0) return Number(apiPrice);
  const goldRate = parseFloat(siteSettings?.gold_rate_per_gram) || 0;
  const makingPct = parseFloat(siteSettings?.making_charge_percent) || 0;
  const netWt = parseFloat(p?.net_weight) || 0;
  if (goldRate > 0 && netWt > 0) {
    return Math.round(netWt * goldRate * (1 + makingPct / 100));
  }
  return null;
};

export const priceLabel = (p, siteSettings = {}) => {
  const val = computeUnitPrice(p, siteSettings);
  if (val == null) return 'Price on request';
  return formatINR(val);
};

export const formatWeight = (val, unit = 'g') => {
  if (val === null || val === undefined || val === '') return '—';
  return `${val} ${unit}`;
};

export const formatDate = (val) => {
  if (!val) return '—';
  const normalized = String(val).includes('T') ? String(val) : String(val).replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};

export const formatPhone = (company) => {
  if (!company?.company_contact_number) return '';
  const code = company.country_phone_code
    ? `+${String(company.country_phone_code).replace(/^\+/, '')} `
    : '';
  return `${code}${company.company_contact_number}`;
};

export const socialLinksOf = (company) =>
  [
    ['WhatsApp', company?.whatsapp_url],
    ['Instagram', company?.instagram_url],
    ['Facebook', company?.facebook_url],
    ['LinkedIn', company?.linkedin_url],
    ['YouTube', company?.youtube_url],
  ].filter(([, url]) => Boolean(url));

export const KNOWN_PRODUCT_KEYS = new Set([
  'id',
  'design_no',
  'photo',
  'icon_photo_url',
  'stl_file_url',
  'gross_weight',
  'less_weight',
  'carat_weight',
  'net_weight',
  'created_at',
  'item_name',
  'item_group_name',
  'selling_price',
  'sale_price',
  'price',
  'mrp',
  'amount',
]);
