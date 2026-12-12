const fs = require('fs');
const path = require('path');

/**
 * Base Accounting Adapter interface (Adapter Pattern).
 * Implement `fetchNewPayments(sinceDate)` for any external accounting system.
 */
class AccountingAdapter {
  constructor(config = {}) {
    this.config = config;
  }

  async fetchNewPayments() {
    return [];
  }
}

/**
 * Generic REST API Adapter: fetches payments JSON from an external accounting endpoint.
 */
class GenericRestAccountingAdapter extends AccountingAdapter {
  async fetchNewPayments(sinceDate) {
    const { apiUrl, apiKey } = this.config;
    if (!apiUrl) return [];

    const url = new URL(apiUrl);
    if (sinceDate) {
      url.searchParams.set('since', new Date(sinceDate).toISOString());
    }

    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}`, 'x-api-key': apiKey } : {}),
      },
    });

    if (!res.ok) {
      throw new Error(`فشل الاتصال بالنظام المحاسبي: HTTP ${res.status}`);
    }

    const payload = await res.json();
    const list = Array.isArray(payload) ? payload : payload.payments || payload.data || [];
    return list.map((item) => ({
      username: item.username || item.parentUsername,
      amount: item.amount,
      paymentDate: item.paymentDate || item.date || new Date().toISOString(),
      receiptNumber: item.receiptNumber || item.receiptNo,
      referenceNumber: item.referenceNumber || item.id || item.receiptNumber,
      paymentMethod: item.paymentMethod || 'تحويل بنكي',
      notes: item.notes || 'مزامنة من النظام المحاسبي',
    }));
  }
}

/**
 * Shared File Adapter: reads JSON payment batches from a shared folder path.
 */
class SharedFileAccountingAdapter extends AccountingAdapter {
  async fetchNewPayments() {
    const { sharedFilePath } = this.config;
    if (!sharedFilePath) return [];
    const resolved = path.resolve(sharedFilePath);
    if (!fs.existsSync(resolved)) return [];
    const raw = fs.readFileSync(resolved, 'utf8');
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : data.payments || [];
  }
}

function createAccountingAdapter(type = 'REST', config = {}) {
  if (type === 'FILE') return new SharedFileAccountingAdapter(config);
  return new GenericRestAccountingAdapter(config);
}

module.exports = {
  AccountingAdapter,
  GenericRestAccountingAdapter,
  SharedFileAccountingAdapter,
  createAccountingAdapter,
};
