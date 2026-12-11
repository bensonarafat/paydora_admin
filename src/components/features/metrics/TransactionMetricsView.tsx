'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  CheckCircle2,
  XCircle,
  Clock,
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  Coins,
  RefreshCw,
  Smartphone,
  Layers,
  Server,
} from 'lucide-react';
import { adminApi } from '@/lib/api';
import { TransactionMetricsData, formatTransactionDevice } from '@/types/admin';

type RangeKey = '24h' | '7d' | '30d' | 'all';

const CATEGORY_COLORS = ['#2563eb', '#16a34a', '#7c3aed', '#ea580c', '#0891b2', '#db2777', '#ca8a04', '#64748b'];
const DEVICE_COLORS: Record<string, string> = {
  ios: '#0f172a',
  android: '#16a34a',
  web: '#2563eb',
  system: '#7c3aed',
  unknown: '#94a3b8',
};

function formatNgn(val: number): string {
  return `₦${new Intl.NumberFormat('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val || 0)}`;
}

function formatCompactNgn(val: number): string {
  if (val >= 1_000_000_000) return `₦${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `₦${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `₦${(val / 1_000).toFixed(1)}K`;
  return `₦${val.toFixed(0)}`;
}

function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const d = new Date(`${dateStr}T00:00:00Z`);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

function DonutChart({
  slices,
  centerValue,
  centerLabel,
  size = 176,
}: {
  slices: DonutSlice[];
  centerValue: string;
  centerLabel: string;
  size?: number;
}) {
  const total = slices.reduce((acc, s) => acc + s.value, 0);
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#f1f5f9"
          strokeWidth={strokeWidth}
        />
        {total > 0 &&
          slices.map((slice) => {
            if (slice.value <= 0) return null;
            const fraction = slice.value / total;
            const dashLength = fraction * circumference;
            const dashOffset = -cumulative * circumference;
            cumulative += fraction;
            return (
              <circle
                key={slice.label}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${dashLength} ${circumference - dashLength}`}
                strokeDashoffset={dashOffset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                style={{ transition: 'stroke-dasharray 0.35s ease' }}
              />
            );
          })}
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          pointerEvents: 'none',
        }}
      >
        <span style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', lineHeight: 1.1 }}>
          {centerValue}
        </span>
        <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b', marginTop: 3 }}>
          {centerLabel}
        </span>
      </div>
    </div>
  );
}

export default function TransactionMetricsView() {
  const [range, setRange] = useState<RangeKey>('30d');
  const [metrics, setMetrics] = useState<TransactionMetricsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  const fetchMetrics = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi.getTransactionMetrics(range);
      setMetrics(data);
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    fetchMetrics();
  }, [fetchMetrics]);

  const summary = metrics?.summary;
  const dailyTrend = metrics?.dailyTrend || [];
  const byCategory = metrics?.byCategory || [];
  const byProvider = metrics?.byProvider || [];
  const byDevice = metrics?.byDevice || [];

  // Volume Line/Area Chart Geometry
  const chartW = 720;
  const chartH = 220;
  const padL = 56;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const maxVol = Math.max(1, ...dailyTrend.map((d) => d.volumeNgn));
  const maxDayCount = Math.max(1, ...dailyTrend.map((d) => d.successfulCount + d.failedCount + d.pendingCount));

  const volumePoints = dailyTrend.map((d, i) => {
    const x =
      dailyTrend.length <= 1
        ? padL + plotW / 2
        : padL + (i / (dailyTrend.length - 1)) * plotW;
    const y = padT + plotH - (d.volumeNgn / maxVol) * plotH;
    return { x, y, item: d };
  });

  const linePath = volumePoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    volumePoints.length > 0
      ? `${linePath} L ${volumePoints[volumePoints.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${volumePoints[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const totalCatVolume = Math.max(1, byCategory.reduce((s, c) => s + c.volumeNgn, 0));
  const totalDeviceCount = Math.max(1, byDevice.reduce((s, d) => s + d.count, 0));

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Range Selector & Refresh Bar */}
      <div
        className="card-standard"
        style={{
          padding: '14px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {(
            [
              { key: '24h', label: 'Last 24 Hours' },
              { key: '7d', label: 'Last 7 Days' },
              { key: '30d', label: 'Last 30 Days' },
              { key: 'all', label: 'All Time' },
            ] as const
          ).map((opt) => {
            const active = range === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setRange(opt.key)}
                style={{
                  padding: '7px 14px',
                  borderRadius: 'var(--r-full)',
                  fontSize: 12.5,
                  fontWeight: active ? 600 : 500,
                  background: active ? '#2563eb' : '#f8fafc',
                  color: active ? '#ffffff' : '#475569',
                  border: active ? '1px solid #2563eb' : '1px solid #e2e8f0',
                  cursor: 'pointer',
                  transition: 'all var(--transition)',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={fetchMetrics}
          disabled={loading}
          className="btn-outline"
          style={{ fontSize: 12.5, padding: '7px 14px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>{loading ? 'Refreshing...' : 'Refresh Metrics'}</span>
        </button>
      </div>

      {/* Primary KPI Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 16,
        }}
      >
        {/* Total Transactions */}
        <div className="card-standard" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: '#64748b' }}>Total Transactions</span>
            <Activity size={17} color="#2563eb" />
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, color: '#0f172a' }}>
            {(summary?.totalCount ?? 0).toLocaleString()}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
            Total volume: <strong style={{ color: '#0f172a' }}>{formatCompactNgn(summary?.totalVolumeNgn ?? 0)}</strong>
          </div>
        </div>

        {/* Completed / Successful */}
        <div className="card-standard" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: '#64748b' }}>Successful Transactions</span>
            <CheckCircle2 size={17} color="#16a34a" />
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontSize: 26, fontWeight: 800, color: '#16a34a' }}>
              {(summary?.successfulCount ?? 0).toLocaleString()}
            </span>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                background: '#f0fdf4',
                color: '#15803d',
                padding: '2px 8px',
                borderRadius: 999,
              }}
            >
              {summary?.successRate ?? 0}% rate
            </span>
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
            Settled: <strong style={{ color: '#0f172a' }}>{formatNgn(summary?.successfulVolumeNgn ?? 0)}</strong>
          </div>
        </div>

        {/* Failed Transactions */}
        <div className="card-standard" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: '#64748b' }}>Failed Transactions</span>
            <XCircle size={17} color="#dc2626" />
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontSize: 26, fontWeight: 800, color: '#dc2626' }}>
              {(summary?.failedCount ?? 0).toLocaleString()}
            </span>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                background: '#fef2f2',
                color: '#dc2626',
                padding: '2px 8px',
                borderRadius: 999,
              }}
            >
              {summary?.failureRate ?? 0}% rate
            </span>
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
            Failed value: <strong style={{ color: '#0f172a' }}>{formatCompactNgn(summary?.failedVolumeNgn ?? 0)}</strong>
          </div>
        </div>

        {/* Pending */}
        <div className="card-standard" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: '#64748b' }}>Pending / Processing</span>
            <Clock size={17} color="#d97706" />
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, color: '#d97706' }}>
            {(summary?.pendingCount ?? 0).toLocaleString()}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
            In flight: <strong style={{ color: '#0f172a' }}>{formatCompactNgn(summary?.pendingVolumeNgn ?? 0)}</strong>
          </div>
        </div>

        {/* Inflow (Credits) */}
        <div className="card-standard" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: '#64748b' }}>Total Inflow (Credits)</span>
            <ArrowDownLeft size={17} color="#16a34a" />
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#0f172a' }}>
            {formatCompactNgn(summary?.creditVolumeNgn ?? 0)}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
            {(summary?.creditCount ?? 0).toLocaleString()} successful deposits/credits
          </div>
        </div>

        {/* Outflow (Debits) */}
        <div className="card-standard" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: '#64748b' }}>Total Outflow (Debits)</span>
            <ArrowUpRight size={17} color="#2563eb" />
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#0f172a' }}>
            {formatCompactNgn(summary?.debitVolumeNgn ?? 0)}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
            {(summary?.debitCount ?? 0).toLocaleString()} successful payouts/bills
          </div>
        </div>

        {/* Fee & VAT Revenue */}
        <div className="card-standard" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: '#64748b' }}>Fee &amp; VAT Revenue</span>
            <Coins size={17} color="#7c3aed" />
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#0f172a' }}>
            {formatNgn((summary?.totalFeesNgn ?? 0) + (summary?.totalVatNgn ?? 0))}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
            Fees: {formatCompactNgn(summary?.totalFeesNgn ?? 0)} • VAT: {formatCompactNgn(summary?.totalVatNgn ?? 0)}
          </div>
        </div>

        {/* Average Transaction */}
        <div className="card-standard" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: '#64748b' }}>Avg. Successful Tx</span>
            <TrendingUp size={17} color="#0891b2" />
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#0f172a' }}>
            {formatNgn(summary?.avgTransactionNgn ?? 0)}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
            Mean settled ticket size
          </div>
        </div>
      </div>

      {/* Charts Row 1: Daily Volume Area Chart + Status Distribution Donut */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 2fr) minmax(300px, 1fr)',
          gap: 20,
        }}
      >
        {/* Chart 1: Daily Settled Volume Area Chart */}
        <div className="card-standard" style={{ padding: 22 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h3 style={{ fontSize: 15.5, fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Daily Settled Volume Trend (NGN)
              </h3>
              <p style={{ fontSize: 12, color: '#64748b', margin: '3px 0 0' }}>
                Hover any data point to inspect daily inflow, outflow, and fees
              </p>
            </div>
            {hoveredDayIdx !== null && dailyTrend[hoveredDayIdx] && (
              <div
                style={{
                  fontSize: 12,
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  borderRadius: 8,
                  padding: '6px 10px',
                  color: '#1e3a8a',
                }}
              >
                <strong>{formatShortDate(dailyTrend[hoveredDayIdx].date)}</strong>: {formatNgn(dailyTrend[hoveredDayIdx].volumeNgn)} (In {formatCompactNgn(dailyTrend[hoveredDayIdx].inflowNgn)} / Out {formatCompactNgn(dailyTrend[hoveredDayIdx].outflowNgn)})
              </div>
            )}
          </div>

          <div style={{ width: '100%', overflowX: 'auto' }}>
            <svg viewBox={`0 0 ${chartW} ${chartH}`} style={{ width: '100%', height: 'auto', minWidth: 460 }}>
              <defs>
                <linearGradient id="paydoraVolGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563eb" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#2563eb" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Horizontal grid lines & Y axis labels */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + plotH - t * plotH;
                return (
                  <g key={t}>
                    <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#f1f5f9" strokeWidth="1" />
                    <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#94a3b8">
                      {formatCompactNgn(maxVol * t)}
                    </text>
                  </g>
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#paydoraVolGrad)" />}
              {linePath && <path d={linePath} fill="none" stroke="#2563eb" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />}

              {/* Interactive points & X labels */}
              {volumePoints.map((pt, idx) => {
                const showLabel =
                  dailyTrend.length <= 7 ||
                  idx === 0 ||
                  idx === dailyTrend.length - 1 ||
                  idx % Math.ceil(dailyTrend.length / 6) === 0;
                const isHovered = hoveredDayIdx === idx;

                return (
                  <g
                    key={pt.item.date}
                    onMouseEnter={() => setHoveredDayIdx(idx)}
                    onMouseLeave={() => setHoveredDayIdx(null)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x={pt.x - plotW / Math.max(dailyTrend.length * 2, 2)}
                      y={padT}
                      width={plotW / Math.max(dailyTrend.length, 1)}
                      height={plotH}
                      fill="transparent"
                    />
                    {isHovered && (
                      <line
                        x1={pt.x}
                        y1={padT}
                        x2={pt.x}
                        y2={padT + plotH}
                        stroke="#93c5fd"
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 5.5 : 3}
                      fill={isHovered ? '#1d4ed8' : '#2563eb'}
                      stroke="#ffffff"
                      strokeWidth="1.8"
                    />
                    {showLabel && (
                      <text x={pt.x} y={chartH - 10} textAnchor="middle" fontSize="10" fill="#64748b">
                        {formatShortDate(pt.item.date)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Chart 2: Transaction Outcome Donut */}
        <div className="card-standard" style={{ padding: 22, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <h3 style={{ fontSize: 15.5, fontWeight: 700, color: '#0f172a', margin: 0 }}>
              Outcome Distribution
            </h3>
            <p style={{ fontSize: 12, color: '#64748b', margin: '3px 0 0' }}>
              Share of successful, pending, and failed transactions
            </p>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <DonutChart
              slices={[
                { label: 'Successful', value: summary?.successfulCount ?? 0, color: '#16a34a' },
                { label: 'Pending', value: summary?.pendingCount ?? 0, color: '#f59e0b' },
                { label: 'Failed', value: summary?.failedCount ?? 0, color: '#dc2626' },
              ]}
              centerValue={`${summary?.successRate ?? 0}%`}
              centerLabel="Success Rate"
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              { label: 'Successful', count: summary?.successfulCount ?? 0, color: '#16a34a' },
              { label: 'Pending', count: summary?.pendingCount ?? 0, color: '#f59e0b' },
              { label: 'Failed', count: summary?.failedCount ?? 0, color: '#dc2626' },
            ].map((item) => (
              <div key={item.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#334155', fontWeight: 500 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: item.color }} />
                  {item.label}
                </span>
                <strong style={{ color: '#0f172a' }}>{item.count.toLocaleString()}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Chart 3: Daily Transaction Count Stacked Bar Chart (Success vs Pending vs Failed) */}
      <div className="card-standard" style={{ padding: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 style={{ fontSize: 15.5, fontWeight: 700, color: '#0f172a', margin: 0 }}>
              Daily Transaction Count (Successful vs Failed vs Pending)
            </h3>
            <p style={{ fontSize: 12, color: '#64748b', margin: '3px 0 0' }}>
              Daily reliability breakdown across all rails
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 12 }}>
            {hoveredBarIdx !== null && dailyTrend[hoveredBarIdx] ? (
              <span style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '5px 10px', color: '#0f172a' }}>
                <strong>{formatShortDate(dailyTrend[hoveredBarIdx].date)}</strong>: {dailyTrend[hoveredBarIdx].successfulCount} success, {dailyTrend[hoveredBarIdx].pendingCount} pending, {dailyTrend[hoveredBarIdx].failedCount} failed
              </span>
            ) : (
              <>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#334155' }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: '#16a34a' }} /> Successful
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#334155' }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: '#f59e0b' }} /> Pending
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#334155' }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: '#dc2626' }} /> Failed
                </span>
              </>
            )}
          </div>
        </div>

        <div style={{ width: '100%', overflowX: 'auto' }}>
          <svg viewBox={`0 0 ${chartW} 195`} style={{ width: '100%', height: 'auto', minWidth: 460 }}>
            {[0, 0.5, 1].map((t) => {
              const y = 16 + 140 - t * 140;
              return (
                <g key={t}>
                  <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#f1f5f9" strokeWidth="1" />
                  <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#94a3b8">
                    {Math.round(maxDayCount * t)}
                  </text>
                </g>
              );
            })}

            {dailyTrend.map((d, idx) => {
              const slotW = plotW / Math.max(dailyTrend.length, 1);
              const barW = Math.max(6, Math.min(24, slotW * 0.62));
              const x = padL + idx * slotW + (slotW - barW) / 2;

              const hSuccess = (d.successfulCount / maxDayCount) * 140;
              const hPending = (d.pendingCount / maxDayCount) * 140;
              const hFailed = (d.failedCount / maxDayCount) * 140;

              const baseY = 156;
              const ySuccess = baseY - hSuccess;
              const yPending = ySuccess - hPending;
              const yFailed = yPending - hFailed;

              const showLabel =
                dailyTrend.length <= 7 ||
                idx === 0 ||
                idx === dailyTrend.length - 1 ||
                idx % Math.ceil(dailyTrend.length / 6) === 0;

              return (
                <g
                  key={d.date}
                  onMouseEnter={() => setHoveredBarIdx(idx)}
                  onMouseLeave={() => setHoveredBarIdx(null)}
                  style={{ cursor: 'pointer', opacity: hoveredBarIdx === null || hoveredBarIdx === idx ? 1 : 0.55 }}
                >
                  <rect x={padL + idx * slotW} y={16} width={slotW} height={140} fill="transparent" />
                  {hSuccess > 0 && <rect x={x} y={ySuccess} width={barW} height={hSuccess} rx={2} fill="#16a34a" />}
                  {hPending > 0 && <rect x={x} y={yPending} width={barW} height={hPending} rx={2} fill="#f59e0b" />}
                  {hFailed > 0 && <rect x={x} y={yFailed} width={barW} height={hFailed} rx={2} fill="#dc2626" />}
                  {showLabel && (
                    <text x={x + barW / 2} y={180} textAnchor="middle" fontSize="10" fill="#64748b">
                      {formatShortDate(d.date)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Bottom Row: Category Breakdown + Provider Reliability + Device Breakdown */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: 20,
        }}
      >
        {/* By Category */}
        <div className="card-standard" style={{ padding: 22 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Layers size={16} color="#2563eb" />
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', margin: 0 }}>By Category</h3>
          </div>

          {byCategory.length === 0 ? (
            <div style={{ fontSize: 13, color: '#94a3b8', padding: '16px 0' }}>No transaction data in range.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {byCategory.map((cat, idx) => {
                const pct = Math.min(100, Math.round((cat.volumeNgn / totalCatVolume) * 100));
                const color = CATEGORY_COLORS[idx % CATEGORY_COLORS.length];
                return (
                  <div key={cat.category}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 5 }}>
                      <span style={{ fontWeight: 600, color: '#0f172a', textTransform: 'capitalize' }}>
                        {cat.category} ({cat.count.toLocaleString()})
                      </span>
                      <span style={{ fontWeight: 700, color: '#334155' }}>{formatCompactNgn(cat.volumeNgn)}</span>
                    </div>
                    <div style={{ height: 8, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.max(pct, 2)}%`, height: '100%', background: color, borderRadius: 999 }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* By Payment Provider */}
        <div className="card-standard" style={{ padding: 22 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Server size={16} color="#7c3aed" />
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', margin: 0 }}>By Provider Rail</h3>
          </div>

          {byProvider.length === 0 ? (
            <div style={{ fontSize: 13, color: '#94a3b8', padding: '16px 0' }}>No provider metrics in range.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {byProvider.map((prov) => (
                <div
                  key={prov.provider}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: '#f8fafc',
                    border: '1px solid #f1f5f9',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', textTransform: 'uppercase' }}>
                      {prov.provider}
                    </span>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: prov.successRate >= 90 ? '#16a34a' : prov.successRate >= 70 ? '#d97706' : '#dc2626',
                      }}
                    >
                      {prov.successRate}% success
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#64748b' }}>
                    <span>{prov.count.toLocaleString()} txs ({prov.failedCount} failed)</span>
                    <strong style={{ color: '#0f172a' }}>{formatCompactNgn(prov.volumeNgn)}</strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* By Client Device */}
        <div className="card-standard" style={{ padding: 22 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Smartphone size={16} color="#16a34a" />
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', margin: 0 }}>By Client Device</h3>
          </div>

          {byDevice.length === 0 ? (
            <div style={{ fontSize: 13, color: '#94a3b8', padding: '16px 0' }}>No device metrics in range.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {byDevice.map((dev) => {
                const pct = Math.round((dev.count / totalDeviceCount) * 100);
                const color = DEVICE_COLORS[dev.device] || '#64748b';
                return (
                  <div key={dev.device}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 5 }}>
                      <span style={{ fontWeight: 600, color: '#0f172a' }}>
                        {formatTransactionDevice(dev.device)} ({dev.count.toLocaleString()} • {pct}%)
                      </span>
                      <span style={{ fontWeight: 700, color: '#334155' }}>{formatCompactNgn(dev.volumeNgn)}</span>
                    </div>
                    <div style={{ height: 8, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.max(pct, 2)}%`, height: '100%', background: color, borderRadius: 999 }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
