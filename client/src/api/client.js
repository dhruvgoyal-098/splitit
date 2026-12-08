const TOKEN_KEY = 'splitit_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest(path, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.headers || {}),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`/api${path}`, {
    ...options,
    headers,
  });

  if (options.rawResponse) {
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || `Request failed (${res.status})`);
    }
    return res;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  AUD: 'A$',
  CAD: 'C$',
  SGD: 'S$',
};

export function formatMoney(cents, currency = 'INR') {
  const sym = CURRENCY_SYMBOLS[currency] || `${currency} `;
  const val = (Number(cents || 0) / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sym}${val}`;
}

export function formatSignedMoney(cents, currency = 'INR') {
  const num = Number(cents || 0);
  if (num > 0) return `+${formatMoney(num, currency)}`;
  if (num < 0) return `-${formatMoney(Math.abs(num), currency)}`;
  return formatMoney(0, currency);
}

export function formatDate(val) {
  if (!val) return '';
  const str = String(val);
  const iso = str.includes('T') ? str.slice(0, 10) : str.slice(0, 10);
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export const EXPENSE_CATEGORIES = [
  { id: 'food', label: 'Food & Dining', color: '#f97316' },
  { id: 'travel', label: 'Travel & Transport', color: '#06b6d4' },
  { id: 'accommodation', label: 'Accommodation', color: '#8b5cf6' },
  { id: 'groceries', label: 'Groceries', color: '#10b981' },
  { id: 'utilities', label: 'Rent & Utilities', color: '#3b82f6' },
  { id: 'entertainment', label: 'Entertainment', color: '#ec4899' },
  { id: 'shopping', label: 'Shopping', color: '#f59e0b' },
  { id: 'other', label: 'Other', color: '#64748b' },
];

export const SPLIT_TYPE_LABELS = {
  equal: 'Equal Split',
  exact: 'Exact Amounts',
  percentage: 'Percentage (%)',
  shares: 'Shares / Ratio',
  itemized: 'Itemized Receipt',
};

export function getCategoryMeta(catId) {
  return EXPENSE_CATEGORIES.find((c) => c.id === catId) || EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}
