export interface TwilioSendOutcome {
  configured: boolean;
  deliveryStatus: 'SENT' | 'NOT_CONFIGURED' | 'FAILED';
  providerMessageSid: string | null;
  providerNote: string;
}

export function isTwilioConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_WHATSAPP_FROM,
  );
}

/**
 * Honest Twilio WhatsApp integration wrapper.
 * Never claims a message was sent or delivered without confirmed provider API response.
 */
export async function sendWhatsAppMessage(
  toPhone: string,
  body: string,
): Promise<TwilioSendOutcome> {
  if (!isTwilioConfigured()) {
    return {
      configured: false,
      deliveryStatus: 'NOT_CONFIGURED',
      providerMessageSid: null,
      providerNote:
        'Twilio WhatsApp credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM) are not configured. Record logged internally without claiming external delivery.',
    };
  }

  const accountSid = process.env.TWILIO_ACCOUNT_SID!;
  const authToken = process.env.TWILIO_AUTH_TOKEN!;
  const from = process.env.TWILIO_WHATSAPP_FROM!;
  const formattedTo = toPhone.startsWith('whatsapp:') ? toPhone : `whatsapp:${toPhone}`;
  const formattedFrom = from.startsWith('whatsapp:') ? from : `whatsapp:${from}`;

  try {
    const auth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
    const form = new URLSearchParams({
      From: formattedFrom,
      To: formattedTo,
      Body: body,
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        signal: controller.signal,
      },
    );
    clearTimeout(timer);

    const json = (await resp.json()) as { sid?: string; message?: string; status?: string };
    if (!resp.ok || !json.sid) {
      return {
        configured: true,
        deliveryStatus: 'FAILED',
        providerMessageSid: null,
        providerNote: json.message || `Twilio returned HTTP ${resp.status}`,
      };
    }

    return {
      configured: true,
      deliveryStatus: 'SENT',
      providerMessageSid: json.sid,
      providerNote: `Accepted by Twilio (${json.status || 'queued'}). Final delivery requires webhook callback.`,
    };
  } catch (err) {
    return {
      configured: true,
      deliveryStatus: 'FAILED',
      providerMessageSid: null,
      providerNote: err instanceof Error ? err.message : 'Twilio request failed.',
    };
  }
}
