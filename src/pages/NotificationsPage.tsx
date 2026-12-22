import React, { useEffect, useState } from 'react';
import { QrCode, Send } from 'lucide-react';
import { apiRequest, formatDateTime } from '../api.ts';
import type { NotificationItem, PassengerItem, UserRole } from '../types.ts';
import { StatusText } from '../components/StatusText.tsx';

export const NotificationsPage: React.FC<{ userRole: UserRole; refreshTick: number }> = ({
  userRole,
  refreshTick,
}) => {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [twilioConfigured, setTwilioConfigured] = useState(false);
  const [passengers, setPassengers] = useState<PassengerItem[]>([]);
  const [passengerId, setPassengerId] = useState('');
  const [templateName, setTemplateName] = useState('FLIGHT_DELAY_ALERT');
  const [messageBody, setMessageBody] = useState(
    'Advisory: Your scheduled departure has been updated. Please monitor terminal screens and check in using the reference link below.',
  );
  const [includeQrLink, setIncludeQrLink] = useState(true);
  const [sending, setSending] = useState(false);
  const [qrResult, setQrResult] = useState<{
    bookingReference: string;
    flightNumber: string;
    qrDataUrl: string;
    verifyUrl: string;
    token: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const canSend = userRole === 'ADMIN' || userRole === 'OPERATOR';

  const load = async () => {
    try {
      const [nRes, pRes] = await Promise.all([
        apiRequest<{ twilioConfigured: boolean; notifications: NotificationItem[] }>('/api/notifications'),
        apiRequest<{ passengers: PassengerItem[] }>('/api/passengers'),
      ]);
      setTwilioConfigured(nRes.twilioConfigured);
      setNotifications(nRes.notifications);
      setPassengers(pRes.passengers);
      if (pRes.passengers.length > 0 && !passengerId) {
        setPassengerId(pRes.passengers[0].id);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load notifications.');
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTick]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ notification: NotificationItem }>('/api/notifications/send', {
        method: 'POST',
        body: JSON.stringify({
          passengerId: passengerId || undefined,
          templateName,
          messageBody,
          includeCheckInLink: includeQrLink,
        }),
      });
      setNotifications((prev) => [res.notification, ...prev]);
      setFeedback(`Notification logged with status: ${res.notification.deliveryStatus}.`);
    } finally {
      setSending(false);
    }
  };

  const handleGenerateQr = async () => {
    if (!passengerId) return;
    const res = await apiRequest<{
      bookingReference: string;
      flightNumber: string;
      qrDataUrl: string;
      verifyUrl: string;
      token: string;
    }>(`/api/checkin/generate/${encodeURIComponent(passengerId)}`, { method: 'POST' });
    setQrResult(res);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-[#F8FAFC]">Notifications & QR check-in</h2>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Twilio WhatsApp readiness:{' '}
          <StatusText
            status={twilioConfigured ? 'AVAILABLE' : 'NOT_CONFIGURED'}
            label={twilioConfigured ? 'Configured' : 'Not configured (internal log mode)'}
          />
        </p>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-[#06B6D4]/10 border border-[#06B6D4]/30 text-xs text-[#67E8F9]">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSend}
          className="lg:col-span-7 rounded-xl bg-[#151F30] border border-slate-800/80 p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-[#F8FAFC]">Send passenger notification</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[#94A3B8] mb-1">Passenger</label>
              <select
                disabled={!canSend}
                value={passengerId}
                onChange={(e) => setPassengerId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-[#F8FAFC]"
              >
                {passengers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.bookingReference} · {p.flightNumber})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Template</label>
              <select
                disabled={!canSend}
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-[#F8FAFC]"
              >
                <option value="FLIGHT_DELAY_ALERT">Flight delay alert</option>
                <option value="FLIGHT_CANCELLATION_ALERT">Flight cancellation alert</option>
                <option value="GATE_CHANGE_ALERT">Gate change alert</option>
                <option value="REBOOKING_ADVISORY">Rebooking advisory</option>
                <option value="CHECKIN_LINK">Check-in link</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Message</label>
            <textarea
              disabled={!canSend}
              rows={3}
              required
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              className="w-full p-3 rounded-lg bg-[#101827] border border-slate-700 text-xs text-[#F8FAFC]"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <input
              type="checkbox"
              checked={includeQrLink}
              onChange={(e) => setIncludeQrLink(e.target.checked)}
              className="rounded border-slate-700 bg-[#101827]"
            />
            Attach demonstration QR check-in verification link
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={!canSend || sending}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white disabled:opacity-40"
            >
              <Send className="w-3.5 h-3.5" /> {sending ? 'Submitting…' : 'Dispatch message'}
            </button>
            <button
              type="button"
              disabled={!canSend || !passengerId}
              onClick={handleGenerateQr}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#101827] hover:bg-[#1E2B42] border border-slate-700 text-xs font-medium text-[#CBD5E1] disabled:opacity-40"
            >
              <QrCode className="w-3.5 h-3.5" /> Generate demo QR code
            </button>
          </div>
        </form>

        <div className="lg:col-span-5 rounded-xl bg-[#151F30] border border-slate-800/80 p-5 flex flex-col items-center justify-center text-center">
          {qrResult ? (
            <div className="space-y-3">
              <img
                src={qrResult.qrDataUrl}
                alt={`Demo QR check-in code for ${qrResult.bookingReference}`}
                className="mx-auto w-44 h-44 rounded-lg bg-white p-2"
              />
              <div className="text-xs font-mono text-[#F8FAFC]">
                {qrResult.bookingReference} · {qrResult.flightNumber}
              </div>
              <div className="text-[11px] text-[#64748B] max-w-xs">
                Demonstration QR check-in only — not linked to a live airline departure control system.
              </div>
            </div>
          ) : (
            <div className="text-xs text-[#64748B] max-w-xs">
              Select a passenger and generate a demonstration QR check-in code for booking verification testing.
            </div>
          )}
        </div>
      </div>

      <section className="rounded-xl bg-[#151F30] border border-slate-800/80 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80 text-sm font-semibold text-[#F8FAFC]">
          Notification history ({notifications.length})
        </div>
        {notifications.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#64748B]">
            No messages dispatched yet. Messages are never marked delivered without provider confirmation.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#101827]/80 text-[#94A3B8] border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-medium">Time</th>
                  <th className="py-3 px-4 font-medium">Template</th>
                  <th className="py-3 px-4 font-medium">Recipient</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Provider detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {notifications.map((n) => (
                  <tr key={n.id}>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#94A3B8] whitespace-nowrap">
                      {formatDateTime(n.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-[#F8FAFC]">{n.templateName.replace(/_/g, ' ')}</td>
                    <td className="py-3 px-4 font-mono text-[#CBD5E1]">{n.recipientMasked}</td>
                    <td className="py-3 px-4"><StatusText status={n.deliveryStatus} /></td>
                    <td className="py-3 px-4 text-[#64748B] max-w-md">{n.providerNote}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
