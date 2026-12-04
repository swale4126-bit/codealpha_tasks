export function formatCurrency(amount, currencyCode = 'USD', locale = 'en-US') {
  const num = Number(amount || 0);
  try {
    return new Intl.NumberFormat(locale || 'en-US', {
      style: 'currency',
      currency: currencyCode || 'USD',
    }).format(num);
  } catch {
    return `${currencyCode || 'USD'} ${num.toFixed(2)}`;
  }
}

export function formatDate(dateString, locale = 'en-US') {
  if (!dateString) return '';
  try {
    return new Intl.DateTimeFormat(locale || 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(dateString));
  } catch {
    return new Date(dateString).toLocaleDateString();
  }
}

export function formatDateTime(dateString, locale = 'en-US') {
  if (!dateString) return '';
  try {
    return new Intl.DateTimeFormat(locale || 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(dateString));
  } catch {
    return new Date(dateString).toLocaleString();
  }
}

export function getDiscountPercent(price, compareAtPrice) {
  const p = Number(price);
  const c = Number(compareAtPrice);
  if (!c || c <= p) return 0;
  return Math.round(((c - p) / c) * 100);
}

export function extractApiError(error, fallback = 'Something went wrong. Please try again.') {
  const data = error?.response?.data;
  if (data?.errors && Array.isArray(data.errors) && data.errors.length > 0) {
    return data.errors.map((e) => e.message).join('. ');
  }
  return data?.message || error?.message || fallback;
}

export function getPaymentStatusMeta(payment) {
  const status = payment?.paymentStatus || 'pending';
  const method = payment?.paymentMethod;

  switch (status) {
    case 'simulated_paid':
      return { label: 'Paid (Simulated)', variant: 'success' };
    case 'refunded':
      return { label: 'Refunded', variant: 'neutral' };
    case 'failed':
      return { label: 'Cancelled / Void', variant: 'danger' };
    default:
      return {
        label: method === 'cash_on_delivery' ? 'Pay on Delivery (COD)' : 'Pending',
        variant: 'warning',
      };
  }
}
