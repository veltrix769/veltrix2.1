/**
 * Swappable Messaging Provider Interface (WhatsApp / SMS).
 */
class MessagingProvider {
  constructor(config = {}) {
    this.config = config;
    this.name = 'base';
  }

  async send({ to, body, channel }) {
    throw new Error('send() not implemented');
  }
}

class MockConsoleProvider extends MessagingProvider {
  constructor(config = {}) {
    super(config);
    this.name = 'mock';
  }

  async send({ to, body, channel }) {
    const msgId = `MOCK-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    console.log(`[MockMessaging:${channel}] To: ${to} | Body: ${body}`);
    return { success: true, providerMsgId: msgId, status: 'SENT' };
  }
}

class WhatsAppBusinessProvider extends MessagingProvider {
  constructor(config = {}) {
    super(config);
    this.name = 'whatsapp_business';
  }

  async send({ to, body }) {
    const { apiUrl, apiToken } = this.config;
    if (!apiUrl || !apiToken) {
      throw new Error('إعدادات WhatsApp Business API غير مكتملة');
    }
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiToken}`,
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { body },
      }),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`WhatsApp API Error: ${res.status} ${txt}`);
    }
    const data = await res.json();
    return { success: true, providerMsgId: data.messages?.[0]?.id || null, status: 'SENT' };
  }
}

class UltraMsgProvider extends MessagingProvider {
  constructor(config = {}) {
    super(config);
    this.name = 'ultramsg';
  }

  async send({ to, body }) {
    const { instanceId, token } = this.config;
    if (!instanceId || !token) {
      throw new Error('إعدادات UltraMsg غير مكتملة');
    }
    const res = await fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, to, body }),
    });
    if (!res.ok) {
      throw new Error(`UltraMsg Error: HTTP ${res.status}`);
    }
    const data = await res.json();
    return { success: true, providerMsgId: String(data.id || ''), status: 'SENT' };
  }
}

class TwilioProvider extends MessagingProvider {
  constructor(config = {}) {
    super(config);
    this.name = 'twilio';
  }

  async send({ to, body, channel }) {
    const { accountSid, authToken, fromNumber } = this.config;
    if (!accountSid || !authToken || !fromNumber) {
      throw new Error('إعدادات Twilio غير مكتملة');
    }
    const formattedTo = channel === 'WHATSAPP' && !to.startsWith('whatsapp:') ? `whatsapp:${to}` : to;
    const formattedFrom =
      channel === 'WHATSAPP' && !fromNumber.startsWith('whatsapp:') ? `whatsapp:${fromNumber}` : fromNumber;

    const params = new URLSearchParams({ To: formattedTo, From: formattedFrom, Body: body });
    const auth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Twilio Error: ${res.status} ${txt}`);
    }
    const data = await res.json();
    return { success: true, providerMsgId: data.sid, status: 'SENT' };
  }
}

function createMessagingProvider(providerName = 'mock', config = {}) {
  switch ((providerName || 'mock').toLowerCase()) {
    case 'whatsapp_business':
      return new WhatsAppBusinessProvider(config);
    case 'ultramsg':
      return new UltraMsgProvider(config);
    case 'twilio':
      return new TwilioProvider(config);
    case 'mock':
    default:
      return new MockConsoleProvider(config);
  }
}

module.exports = {
  MessagingProvider,
  MockConsoleProvider,
  WhatsAppBusinessProvider,
  UltraMsgProvider,
  TwilioProvider,
  createMessagingProvider,
};
