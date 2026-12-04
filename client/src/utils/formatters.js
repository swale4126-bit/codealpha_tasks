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
    case 'paid':
      return { label: 'Paid', variant: 'success' };
    case 'collected':
      return { label: 'Cash Collected (COD)', variant: 'success' };
    case 'partially_refunded':
      return { label: 'Partially Refunded', variant: 'warning' };
    case 'authorized':
      return { label: 'Authorized', variant: 'brand' };
    case 'refunded':
      return { label: 'Refunded', variant: 'neutral' };
    case 'voided':
      return { label: 'Voided', variant: 'neutral' };
    case 'failed':
      return { label: 'Cancelled / Void', variant: 'danger' };
    default:
      return {
        label: method === 'cash_on_delivery' ? 'Pay on Delivery (COD)' : 'Pending',
        variant: 'warning',
      };
  }
}

export function getFulfillmentStatusMeta(status) {
  switch (status) {
    case 'fulfilled':
      return { label: 'Fulfilled', variant: 'success' };
    case 'partially_fulfilled':
      return { label: 'Partial Shipment', variant: 'brand' };
    case 'returned':
      return { label: 'Returned', variant: 'neutral' };
    case 'partially_returned':
      return { label: 'Partial Return', variant: 'warning' };
    case 'cancelled':
      return { label: 'Cancelled', variant: 'danger' };
    default:
      return { label: 'Unfulfilled', variant: 'warning' };
  }
}

export function getReturnStatusMeta(status) {
  switch (status) {
    case 'requested':
      return { label: 'Return Requested', variant: 'warning' };
    case 'approved':
      return { label: 'Return Approved', variant: 'brand' };
    case 'received':
      return { label: 'Return Received', variant: 'brand' };
    case 'refunded':
      return { label: 'Return Refunded', variant: 'success' };
    case 'rejected':
      return { label: 'Return Rejected', variant: 'danger' };
    default:
      return { label: 'None', variant: 'neutral' };
  }
}
