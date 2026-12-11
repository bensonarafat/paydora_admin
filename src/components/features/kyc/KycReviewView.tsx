'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Search,
  Eye,
  RefreshCw,
} from 'lucide-react';
import { KycReviewItem, KycStatus, PaginationMeta, formatKycStatus } from '@/types/admin';
import { adminApi } from '@/lib/api';
import TablePagination from '@/components/common/TablePagination';

interface KycReviewViewProps {
  items?: KycReviewItem[];
  isLoading?: boolean;
  onSelectItem?: (item: KycReviewItem) => void;
}

export default function KycReviewView({ onSelectItem }: KycReviewViewProps) {
  const [filter, setFilter] = useState<KycStatus | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [items, setItems] = useState<KycReviewItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [counts, setCounts] = useState({
    all: 0,
    pending: 0,
    under_review: 0,
    verified: 0,
    rejected: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const fetchSubmissions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getKycSubmissionsPaginated({
        status: filter,
        search: debouncedSearch,
        page,
        limit: pageSize,
      });
      setItems(res.data);
      setPagination(res.pagination);
      if (res.counts) {
        setCounts(res.counts);
      }
    } finally {
      setLoading(false);
    }
  }, [filter, debouncedSearch, page, pageSize]);

  useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const getTabCount = (st: KycStatus | 'ALL'): number => {
    if (st === 'ALL') return counts.all;
    if (st === 'pending') return counts.pending;
    if (st === 'under_review') return counts.under_review;
    if (st === 'verified') return counts.verified;
    if (st === 'rejected') return counts.rejected;
    return 0;
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Read-only Info Banner */}
      <div
        className="card-standard"
        style={{
          padding: '12px 18px',
          background: '#f8fafc',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#475569' }}>
          <ShieldCheck size={16} color="#2563eb" />
          <span>
            KYC verification is processed automatically. This view displays all submitted KYC records in <strong>read-only</strong> mode.
          </span>
        </div>
        <button
          type="button"
          onClick={fetchSubmissions}
          disabled={loading}
          className="btn-outline"
          style={{ fontSize: 12.5, padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Top Filter Bar */}
      <div
        className="card-standard"
        style={{
          padding: '16px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {(['ALL', 'pending', 'under_review', 'verified', 'rejected'] as (KycStatus | 'ALL')[]).map((st) => {
            const isActive = filter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setFilter(st);
                  setPage(1);
                }}
                style={{
                  padding: '7px 14px',
                  borderRadius: 'var(--r-full)',
                  fontSize: 12.5,
                  fontWeight: isActive ? 600 : 500,
                  background: isActive ? '#eff6ff' : 'transparent',
                  color: isActive ? 'var(--primary)' : '#64748b',
                  border: isActive ? '1px solid #bfdbfe' : '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer',
                  transition: 'all var(--transition)',
                }}
              >
                <span>{st === 'ALL' ? 'All submissions' : formatKycStatus(st)}</span>
                <span
                  style={{
                    fontSize: 11,
                    background: isActive ? '#dbeafe' : '#f1f5f9',
                    padding: '1px 6px',
                    borderRadius: 10,
                  }}
                >
                  {getTabCount(st)}
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ position: 'relative', width: 280 }}>
          <Search
            size={14}
            style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
          />
          <input
            type="text"
            placeholder="Search name, email, phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: '100%', height: 38, paddingLeft: 34, fontSize: 13 }}
          />
        </div>
      </div>

      {/* Submissions Table */}
      <div className="card-standard" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="table-modern" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th>Applicant</th>
                <th>Contact</th>
                <th>BVN / Document</th>
                <th>Virtual Account</th>
                <th>Status</th>
                <th>Submitted</th>
                <th style={{ textAlign: 'right' }}>Details</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>
                    Loading KYC submissions...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 48, color: '#64748b' }}>
                    No KYC submissions match the current filter.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr
                    key={item.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => onSelectItem?.(item)}
                  >
                    <td>
                      <div style={{ fontWeight: 600, color: '#0f172a', fontSize: 13.5 }}>{item.full_name}</div>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>Tier {item.tier}</div>
                    </td>
                    <td>
                      <div style={{ fontSize: 13, color: '#334155' }}>{item.email || '—'}</div>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>{item.phone || '—'}</div>
                    </td>
                    <td>
                      <div style={{ fontFamily: 'monospace', fontSize: 13, color: '#0f172a' }}>
                        {item.bvn || '—'}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>{item.id_document_type || 'BVN'}</div>
                    </td>
                    <td>
                      {item.virtual_account_number ? (
                        <div>
                          <div style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 600, color: '#0f172a' }}>
                            {item.virtual_account_number}
                          </div>
                          <div style={{ fontSize: 11.5, color: '#64748b' }}>{item.virtual_account_bank || 'Bank'}</div>
                        </div>
                      ) : (
                        <span style={{ fontSize: 12, color: '#94a3b8' }}>Not provisioned</span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          item.status === 'verified'
                            ? 'badge-verified'
                            : item.status === 'rejected'
                              ? 'badge-danger'
                              : 'badge-pending'
                        }`}
                      >
                        {formatKycStatus(item.status)}
                      </span>
                      {item.rejection_reason && (
                        <div
                          style={{
                            fontSize: 11,
                            color: '#dc2626',
                            marginTop: 4,
                            maxWidth: 200,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={item.rejection_reason}
                        >
                          {item.rejection_reason}
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: 12.5, color: '#64748b', whiteSpace: 'nowrap' }}>
                      {formatDate(item.submitted_at)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn-outline"
                        style={{ fontSize: 12, padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectItem?.(item);
                        }}
                      >
                        <Eye size={13} />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={pagination.page}
          totalItems={pagination.total}
          pageSize={pageSize}
          isLoading={loading}
          onPageChange={(nextPage) => setPage(nextPage)}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
        />
      </div>
    </div>
  );
}
