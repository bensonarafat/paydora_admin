'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Mail,
  Send,
  CheckCircle2,
  AlertTriangle,
  Smartphone,
  Layers,
  Clock,
  RefreshCw,
} from 'lucide-react';
import {
  AudienceStats,
  BroadcastDraft,
  MobilePlatform,
  PushCampaignLogItem,
} from '@/types/admin';
import { adminApi } from '@/lib/api';
import TablePagination from '@/components/common/TablePagination';

interface BroadcastMailViewProps {
  stats: AudienceStats | null;
  onTriggerKycReminder?: () => Promise<void>;
  isTriggeringKyc?: boolean;
}

export default function BroadcastMailView({
  stats,
}: BroadcastMailViewProps) {
  const [draft, setDraft] = useState<BroadcastDraft>({
    channel: 'PUSH',
    mobilePlatform: 'ALL',
    pushTitle: '⚡ Instant 2% Cashback on All Bill Payments!',
    pushBody:
      'Pay electricity, buy airtime or internet data today and receive instant 2% automated cashback into your wallet.',
    pushDeepLink: '/bills',
    subject: 'Complete your Paydora KYC to unlock higher daily limits',
    preheader: 'Verify your BVN or NIN in under 2 minutes',
    title: 'Unlock Your Paydora Full Financial Tier',
    body: `Hello {{first_name}},\n\nWe noticed your Paydora account verification is still pending. By completing your KYC verification with your BVN or NIN, you will unlock:\n\n• Daily transaction limits up to ₦5,000,000\n• Instant dedicated virtual account deposits\n• Fast bank and peer-to-peer transfers\n\nTap below to verify now securely from your Paydora mobile app.`,
    ctaText: 'Complete Verification Now',
    ctaUrl: 'https://app.paydora.africa/dashboard/kyc',
    targetAudience: 'ALL',
  });

  const [isSending, setIsSending] = useState(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [pushHistory, setPushHistory] = useState<PushCampaignLogItem[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(10);

  const loadPushHistory = useCallback(async () => {
    setIsLoadingHistory(true);
    try {
      const items = await adminApi.getPushHistory(100);
      setPushHistory(items);
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  const paginatedPushHistory = pushHistory.slice(
    (historyPage - 1) * historyPageSize,
    historyPage * historyPageSize,
  );

  useEffect(() => {
    loadPushHistory();
  }, [loadPushHistory]);

  const handleSendBroadcast = async () => {
    if (draft.channel === 'PUSH' && (!draft.pushTitle?.trim() || !draft.pushBody?.trim())) {
      setNotification({ type: 'error', message: 'Please provide both a notification title and message.' });
      return;
    }

    if (draft.channel === 'EMAIL' && (!draft.subject?.trim() || !draft.body?.trim())) {
      setNotification({ type: 'error', message: 'Please provide both an email subject and body.' });
      return;
    }

    if (
      draft.channel === 'BOTH' &&
      (!draft.pushTitle?.trim() || !draft.pushBody?.trim() || !draft.subject?.trim() || !draft.body?.trim())
    ) {
      setNotification({ type: 'error', message: 'Please complete both push notification and email details.' });
      return;
    }

    const channelDesc =
      draft.channel === 'PUSH'
        ? 'mobile push notification'
        : draft.channel === 'BOTH'
        ? 'multi-channel push and email broadcast'
        : 'email broadcast';

    const confirmed = window.confirm(
      `Are you sure you want to dispatch this ${channelDesc} to ${draft.targetAudience} audience? This will queue the job in BullMQ.`,
    );
    if (!confirmed) return;

    setNotification(null);
    setIsSending(true);
    const res = await adminApi.sendBroadcast(draft);
    setIsSending(false);

    if (res.success) {
      setNotification({ type: 'success', message: res.message });
      if (draft.channel === 'PUSH' || draft.channel === 'BOTH') {
        setTimeout(() => loadPushHistory(), 1200);
      }
      setTimeout(() => setNotification(null), 7000);
    } else {
      setNotification({ type: 'error', message: res.message || 'Failed to dispatch broadcast.' });
    }
  };

  const totalUsersCount = stats?.totalUsers ?? 0;
  const mobileDevicesCount = stats?.mobilePushDevices ?? 0;
  const verifiedUsersCount = stats?.verifiedUsers ?? 0;
  const unverifiedUsersCount = stats?.unverifiedUsers ?? 0;
  const pendingKycCount = stats?.pendingKycUsers ?? 0;
  const blockedUsersCount = stats?.blockedUsers ?? 0;

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Audience Stats Bar */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 16,
        }}
      >
        <div className="card-standard">
          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 500 }}>
            Reachable users
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, color: '#0f172a', marginTop: 8 }}>
            {totalUsersCount.toLocaleString()}
          </div>
          <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>
            Registered customer accounts
          </div>
        </div>

        <div className="card-standard">
          <div style={{ fontSize: 13, color: 'var(--primary)', fontWeight: 500 }}>
            Active mobile devices
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, color: '#0f172a', marginTop: 8 }}>
            {mobileDevicesCount.toLocaleString()}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--primary)', marginTop: 4 }}>
            Registered push tokens (FCM / APNs)
          </div>
        </div>

        <div className="card-standard">
          <div style={{ fontSize: 13, color: 'var(--green)', fontWeight: 500 }}>
            Verified accounts
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, color: '#0f172a', marginTop: 8 }}>
            {verifiedUsersCount.toLocaleString()}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--green)', marginTop: 4 }}>
            Fully verified customers
          </div>
        </div>

        <div className="card-standard">
          <div style={{ fontSize: 13, color: 'var(--yellow)', fontWeight: 500 }}>
            Pending KYC
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, color: '#0f172a', marginTop: 8 }}>
            {pendingKycCount.toLocaleString()}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--yellow)', marginTop: 4 }}>
            KYC in review / pending
          </div>
        </div>
      </div>

      {notification && (
        <div
          className="animate-fade-in"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 16px',
            borderRadius: 'var(--r-md)',
            background: notification.type === 'error' ? '#fef2f2' : '#eff6ff',
            border: `1px solid ${notification.type === 'error' ? '#fecaca' : '#bfdbfe'}`,
            color: notification.type === 'error' ? '#b91c1c' : '#1e40af',
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          {notification.type === 'error' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Main Campaign Composer */}
      <div className="card-standard">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid var(--border)',
            paddingBottom: 16,
            marginBottom: 20,
          }}
        >
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: '#0f172a', margin: 0 }}>
              Broadcast & Push Notifications Composer
            </h3>
            <p style={{ fontSize: 12, color: '#64748b', margin: '4px 0 0 0' }}>
              Dispatch instant mobile app push notifications (FCM/APNs) or transactional emails via BullMQ
            </p>
          </div>
        </div>

        {/* Delivery Channel Selector */}
        <div style={{ marginBottom: 24 }}>
          <label style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: 8 }}>
            Broadcast delivery channel
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            {/* Push Option */}
            <div
              onClick={() => setDraft({ ...draft, channel: 'PUSH' })}
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--r-md)',
                border: draft.channel === 'PUSH' ? '2px solid var(--primary)' : '1px solid var(--border)',
                background: draft.channel === 'PUSH' ? '#eff6ff' : '#f8fafc',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                transition: 'all var(--transition)',
              }}
            >
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: draft.channel === 'PUSH' ? 'var(--primary)' : '#e2e8f0',
                  color: draft.channel === 'PUSH' ? '#ffffff' : '#64748b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Smartphone size={18} />
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
                  Mobile app push notification
                </div>
                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                  FCM / APNs to Flutter mobile devices
                </div>
              </div>
            </div>

            {/* Email Option */}
            <div
              onClick={() => setDraft({ ...draft, channel: 'EMAIL' })}
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--r-md)',
                border: draft.channel === 'EMAIL' ? '2px solid var(--primary)' : '1px solid var(--border)',
                background: draft.channel === 'EMAIL' ? '#eff6ff' : '#f8fafc',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                transition: 'all var(--transition)',
              }}
            >
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: draft.channel === 'EMAIL' ? 'var(--primary)' : '#e2e8f0',
                  color: draft.channel === 'EMAIL' ? '#ffffff' : '#64748b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Mail size={18} />
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
                  Email broadcast
                </div>
                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                  HTML emails via Resend transactional engine
                </div>
              </div>
            </div>

            {/* Multi-Channel Option */}
            <div
              onClick={() => setDraft({ ...draft, channel: 'BOTH' })}
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--r-md)',
                border: draft.channel === 'BOTH' ? '2px solid var(--primary)' : '1px solid var(--border)',
                background: draft.channel === 'BOTH' ? '#eff6ff' : '#f8fafc',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                transition: 'all var(--transition)',
              }}
            >
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: draft.channel === 'BOTH' ? 'var(--primary)' : '#e2e8f0',
                  color: draft.channel === 'BOTH' ? '#ffffff' : '#64748b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Layers size={18} />
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
                  Multi-channel (Push + Email)
                </div>
                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                  Simultaneous mobile push & user inbox delivery
                </div>
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Target Audience & Device OS */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: draft.channel === 'PUSH' || draft.channel === 'BOTH' ? '1fr 1fr' : '1fr',
              gap: 12,
            }}
          >
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: 6 }}>
                Target audience segment
              </label>
              <select
                value={draft.targetAudience}
                onChange={(e) => setDraft({ ...draft, targetAudience: e.target.value as any })}
                style={{ width: '100%' }}
              >
                <option value="ALL">All registered users ({totalUsersCount.toLocaleString()})</option>
                <option value="VERIFIED_ONLY">Verified users only ({verifiedUsersCount.toLocaleString()})</option>
                <option value="UNVERIFIED_ONLY">Unverified users only ({unverifiedUsersCount.toLocaleString()})</option>
                <option value="PENDING_KYC">Pending / Under review KYC ({pendingKycCount.toLocaleString()})</option>
                <option value="BLOCKED_USERS">Flagged & blocked accounts ({blockedUsersCount.toLocaleString()})</option>
              </select>
            </div>

            {(draft.channel === 'PUSH' || draft.channel === 'BOTH') && (
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: 6 }}>
                  Target mobile platform
                </label>
                <select
                  value={draft.mobilePlatform || 'ALL'}
                  onChange={(e) => setDraft({ ...draft, mobilePlatform: e.target.value as MobilePlatform })}
                  style={{ width: '100%' }}
                >
                  <option value="ALL">All mobile devices (iOS & Android)</option>
                  <option value="IOS">Apple iOS devices (APNs)</option>
                  <option value="ANDROID">Google Android devices (FCM)</option>
                </select>
              </div>
            )}
          </div>

          {/* Push Notification Fields */}
          {(draft.channel === 'PUSH' || draft.channel === 'BOTH') && (
            <div
              style={{
                padding: '16px',
                borderRadius: 'var(--r-md)',
                background: '#f8fafc',
                border: '1px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Smartphone size={16} color="var(--primary)" />
                <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                  Mobile push notification parameters
                </span>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a' }}>
                    Push notification title
                  </label>
                  <span style={{ fontSize: 11, color: '#64748b' }}>
                    {(draft.pushTitle || '').length} / 65 characters
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={65}
                  placeholder="e.g. ⚡ Instant 2% Cashback on All Bill Payments!"
                  value={draft.pushTitle || ''}
                  onChange={(e) => setDraft({ ...draft, pushTitle: e.target.value })}
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a' }}>
                    Push notification message
                  </label>
                  <span style={{ fontSize: 11, color: '#64748b' }}>
                    {(draft.pushBody || '').length} / 240 characters
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={240}
                  placeholder="Enter the push message that appears on user phone lock screens..."
                  value={draft.pushBody || ''}
                  onChange={(e) => setDraft({ ...draft, pushBody: e.target.value })}
                  style={{ width: '100%', lineHeight: 1.5, resize: 'vertical' }}
                />
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: 6 }}>
                  In-app deep link on tap
                </label>
                <select
                  value={draft.pushDeepLink || '/home'}
                  onChange={(e) => setDraft({ ...draft, pushDeepLink: e.target.value })}
                  style={{ width: '100%' }}
                >
                  <option value="/home">Home dashboard (/home)</option>
                  <option value="/send">Send money & transfers (/send)</option>
                  <option value="/bills">Bill payments & utilities (/bills)</option>
                  <option value="/transactions">Transaction history (/transactions)</option>
                  <option value="/airtime-cash">Airtime to cash (/airtime-cash)</option>
                  <option value="/kyc">KYC verification (/kyc)</option>
                  <option value="/nin-request">NIN services (/nin-request)</option>
                  <option value="/notifications">Notification inbox (/notifications)</option>
                </select>
              </div>
            </div>
          )}

          {/* Email Fields */}
          {(draft.channel === 'EMAIL' || draft.channel === 'BOTH') && (
            <div
              style={{
                padding: '16px',
                borderRadius: 'var(--r-md)',
                background: '#f8fafc',
                border: '1px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Mail size={16} color="var(--primary)" />
                <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                  Email broadcast parameters
                </span>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: 6 }}>
                  Subject line
                </label>
                <input
                  type="text"
                  placeholder="e.g. Important update regarding your Paydora account"
                  value={draft.subject}
                  onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                  style={{ width: '100%' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 6 }}>
                    Preheader (Inbox snippet)
                  </label>
                  <input
                    type="text"
                    placeholder="Short preview text..."
                    value={draft.preheader || ''}
                    onChange={(e) => setDraft({ ...draft, preheader: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 6 }}>
                    Hero heading
                  </label>
                  <input
                    type="text"
                    placeholder="Headline inside email body..."
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#0f172a' }}>
                    Email body content
                  </label>
                  <span style={{ fontSize: 11.5, color: 'var(--primary)' }}>
                    Supports: &#123;&#123;first_name&#125;&#125;, &#123;&#123;email&#125;&#125;
                  </span>
                </div>
                <textarea
                  rows={6}
                  value={draft.body}
                  onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                  style={{ width: '100%', lineHeight: 1.5, resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 6 }}>
                    CTA button text (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Complete Verification Now"
                    value={draft.ctaText || ''}
                    onChange={(e) => setDraft({ ...draft, ctaText: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 6 }}>
                    CTA link URL
                  </label>
                  <input
                    type="text"
                    placeholder="https://app.paydora.africa/..."
                    value={draft.ctaUrl || ''}
                    onChange={(e) => setDraft({ ...draft, ctaUrl: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Submit Dispatch Action */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
            <button
              onClick={handleSendBroadcast}
              disabled={isSending}
              className="btn-primary"
              style={{ padding: '11px 24px', fontSize: 13.5 }}
            >
              <Send size={15} />
              <span>
                {isSending
                  ? 'Queueing broadcast...'
                  : draft.channel === 'PUSH'
                  ? 'Dispatch push notification'
                  : draft.channel === 'BOTH'
                  ? 'Dispatch multi-channel broadcast'
                  : 'Dispatch email broadcast'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Recent Push Campaigns History */}
      <div className="card-standard">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={16} color="var(--primary)" />
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', margin: 0 }}>
              Recent push notification campaigns
            </h3>
          </div>
          <button
            onClick={loadPushHistory}
            disabled={isLoadingHistory}
            className="btn-outline"
            style={{ fontSize: 12, padding: '6px 12px' }}
          >
            <RefreshCw size={13} />
            <span>{isLoadingHistory ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>

        {pushHistory.length === 0 ? (
          <div style={{ padding: '24px 12px', textAlign: 'center', color: '#64748b', fontSize: 13 }}>
            No mobile push notification campaigns have been sent yet.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: '#64748b' }}>
                  <th style={{ padding: '10px 8px' }}>Campaign</th>
                  <th style={{ padding: '10px 8px' }}>Audience / OS</th>
                  <th style={{ padding: '10px 8px' }}>Users</th>
                  <th style={{ padding: '10px 8px' }}>Devices (Sent / Failed)</th>
                  <th style={{ padding: '10px 8px' }}>Status</th>
                  <th style={{ padding: '10px 8px' }}>Sent By & Date</th>
                </tr>
              </thead>
              <tbody>
                {paginatedPushHistory.map((item) => (
                  <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '12px 8px', maxWidth: 320 }}>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>{item.title}</div>
                      <div style={{ color: '#64748b', fontSize: 11.5, marginTop: 2 }}>
                        {item.body.length > 90 ? `${item.body.slice(0, 90)}...` : item.body}
                      </div>
                    </td>
                    <td style={{ padding: '12px 8px' }}>
                      <div style={{ fontWeight: 500, color: '#0f172a' }}>{item.target_audience}</div>
                      <div style={{ color: '#64748b', fontSize: 11 }}>{item.mobile_platform}</div>
                    </td>
                    <td style={{ padding: '12px 8px', fontWeight: 600 }}>
                      {item.targeted_users.toLocaleString()}
                    </td>
                    <td style={{ padding: '12px 8px' }}>
                      <span style={{ color: 'var(--green)', fontWeight: 600 }}>{item.sent_count}</span>
                      {' / '}
                      <span style={{ color: item.failed_count > 0 ? 'var(--red)' : '#64748b' }}>
                        {item.failed_count}
                      </span>
                      <span style={{ color: '#94a3b8', fontSize: 11 }}>
                        {' '}
                        (of {item.targeted_devices})
                      </span>
                    </td>
                    <td style={{ padding: '12px 8px' }}>
                      <span
                        className={`badge ${
                          item.status === 'SENT'
                            ? 'badge-verified'
                            : item.status === 'FAILED'
                            ? 'badge-danger'
                            : 'badge-pending'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td style={{ padding: '12px 8px', color: '#64748b', fontSize: 11.5 }}>
                      <div>{item.admin_email || 'Admin'}</div>
                      <div>{new Date(item.created_at).toLocaleString()}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pushHistory.length > 0 && (
          <div style={{ margin: '12px -24px -24px -24px' }}>
            <TablePagination
              currentPage={historyPage}
              totalItems={pushHistory.length}
              pageSize={historyPageSize}
              onPageChange={setHistoryPage}
              onPageSizeChange={(size) => {
                setHistoryPageSize(size);
                setHistoryPage(1);
              }}
              isLoading={isLoadingHistory}
            />
          </div>
        )}
      </div>
    </div>
  );
}
