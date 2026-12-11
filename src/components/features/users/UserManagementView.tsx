'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Lock,
  Unlock,
  Trash2,
  X,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { UserAccount, PaginationMeta } from '@/types/admin';
import { adminApi } from '@/lib/api';
import TablePagination from '@/components/common/TablePagination';

interface UserManagementViewProps {
  users?: UserAccount[];
  onToggleBlock: (userId: string, isBlocked: boolean, reason?: string) => Promise<void>;
  onDeleteUser: (userId: string, reason?: string) => Promise<void>;
  isLoading?: boolean;
  onSelectUser?: (user: UserAccount) => void;
}

export default function UserManagementView({
  onToggleBlock,
  onDeleteUser,
  onSelectUser,
}: UserManagementViewProps) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'BLOCKED' | 'DELETED'>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [counts, setCounts] = useState({ all: 0, active: 0, blocked: 0, deleted: 0 });
  const [loading, setLoading] = useState(true);

  const [blockTarget, setBlockTarget] = useState<UserAccount | null>(null);
  const [blockReason, setBlockReason] = useState('Suspicious velocity or disputed transaction activity.');
  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);
  const [deleteReason, setDeleteReason] = useState('Account removed by administrator.');
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getUsersPaginated({
        status: filter,
        search: debouncedSearch,
        page,
        limit: pageSize,
      });
      setUsers(res.data);
      setPagination(res.pagination);
      if (res.counts) setCounts(res.counts);
    } finally {
      setLoading(false);
    }
  }, [filter, debouncedSearch, page, pageSize]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleBlockAction = async (isBlocked: boolean) => {
    if (!blockTarget) return;
    setIsUpdating(true);
    await onToggleBlock(blockTarget.id, isBlocked, isBlocked ? blockReason : undefined);
    setIsUpdating(false);
    setBlockTarget(null);
    await fetchUsers();
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setIsUpdating(true);
    await onDeleteUser(deleteTarget.id, deleteReason);
    setIsUpdating(false);
    setDeleteTarget(null);
    await fetchUsers();
  };

  const getTabCount = (tab: 'ALL' | 'ACTIVE' | 'BLOCKED' | 'DELETED') => {
    if (tab === 'ALL') return counts.all;
    if (tab === 'ACTIVE') return counts.active;
    if (tab === 'BLOCKED') return counts.blocked;
    return counts.deleted;
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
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
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(['ALL', 'ACTIVE', 'BLOCKED', 'DELETED'] as const).map((tab) => {
            const isActive = filter === tab;
            const label =
              tab === 'ALL'
                ? 'All users'
                : tab === 'ACTIVE'
                  ? 'Active users'
                  : tab === 'BLOCKED'
                    ? 'Blocked users'
                    : 'Deleted users';

            return (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setFilter(tab);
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
                <span>{label}</span>
                <span
                  style={{
                    fontSize: 11,
                    background: isActive ? '#dbeafe' : '#f1f5f9',
                    padding: '1px 6px',
                    borderRadius: 10,
                  }}
                >
                  {getTabCount(tab)}
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ position: 'relative', width: 260 }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
            />
            <input
              type="text"
              placeholder="Search username, phone, email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: '100%', height: 38, paddingLeft: 34, fontSize: 13 }}
            />
          </div>
          <button
            type="button"
            onClick={fetchUsers}
            disabled={loading}
            className="btn-outline"
            style={{ height: 38, padding: '0 12px', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Users Table */}
      <div className="card-standard" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="table-modern" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Contact</th>
                <th>NGN Balance</th>
                <th>Virtual Account</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>
                    Loading users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 48, color: '#64748b' }}>
                    No users found matching your filter.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const fullName = [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || u.email;
                  const isDeleted = u.is_deleted || u.status === 'deleted';
                  return (
                    <tr
                      key={u.id}
                      style={{ cursor: 'pointer' }}
                      onClick={() => onSelectUser?.(u)}
                    >
                      <td>
                        <div style={{ fontWeight: 600, color: '#0f172a', fontSize: 13.5 }}>{fullName}</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>@{u.username}</div>
                      </td>
                      <td>
                        <div style={{ fontSize: 13, color: '#334155' }}>{u.email}</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>{u.phone}</div>
                      </td>
                      <td style={{ fontWeight: 700, color: '#0f172a', fontSize: 13.5 }}>
                        ₦{Number(u.balance_ngn || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td>
                        {u.virtual_account?.account_number ? (
                          <div>
                            <div style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 600, color: '#0f172a' }}>
                              {u.virtual_account.account_number}
                            </div>
                            <div style={{ fontSize: 11.5, color: '#64748b' }}>{u.virtual_account.bank_name}</div>
                          </div>
                        ) : (
                          <span style={{ fontSize: 12, color: '#94a3b8' }}>—</span>
                        )}
                      </td>
                      <td>
                        {isDeleted ? (
                          <span className="badge badge-danger">Deleted</span>
                        ) : u.is_blocked ? (
                          <span className="badge badge-danger">Blocked</span>
                        ) : u.status === 'active' ? (
                          <span className="badge badge-verified">Active</span>
                        ) : (
                          <span className="badge badge-pending">{u.status || 'Pending'}</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {!isDeleted && (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <button
                              type="button"
                              className={u.is_blocked ? 'btn-outline' : 'btn-outline'}
                              style={{
                                fontSize: 12,
                                padding: '5px 10px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                color: u.is_blocked ? '#16a34a' : '#b45309',
                                borderColor: u.is_blocked ? '#bbf7d0' : '#fde68a',
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setBlockTarget(u);
                              }}
                            >
                              {u.is_blocked ? <Unlock size={13} /> : <Lock size={13} />}
                              <span>{u.is_blocked ? 'Unblock' : 'Block'}</span>
                            </button>

                            <button
                              type="button"
                              className="btn-danger"
                              style={{
                                fontSize: 12,
                                padding: '5px 10px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget(u);
                              }}
                            >
                              <Trash2 size={13} />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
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

      {/* Block / Unblock Modal */}
      {blockTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
            padding: 20,
          }}
        >
          <div className="card-standard animate-fade-in" style={{ width: '100%', maxWidth: 430, padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, color: '#0f172a', margin: 0 }}>
                {blockTarget.is_blocked ? 'Unblock User Account' : 'Block User Account'}
              </h3>
              <button type="button" onClick={() => setBlockTarget(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 14px' }}>
              {blockTarget.is_blocked
                ? `Restore account access for ${blockTarget.email}?`
                : `Immediately restrict ${blockTarget.email} and revoke active mobile/web sessions.`}
            </p>
            {!blockTarget.is_blocked && (
              <textarea
                rows={3}
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="Reason for blocking..."
                style={{ width: '100%', fontSize: 13, marginBottom: 14 }}
              />
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn-outline" onClick={() => setBlockTarget(null)} disabled={isUpdating}>
                Cancel
              </button>
              <button
                type="button"
                className={blockTarget.is_blocked ? 'btn-success' : 'btn-danger'}
                disabled={isUpdating}
                onClick={() => handleBlockAction(!blockTarget.is_blocked)}
              >
                {isUpdating ? 'Updating...' : blockTarget.is_blocked ? 'Confirm Unblock' : 'Confirm Block'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Soft-Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
            padding: 20,
          }}
        >
          <div className="card-standard animate-fade-in" style={{ width: '100%', maxWidth: 440, padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <AlertTriangle size={20} color="#dc2626" />
              <h3 style={{ fontSize: 16, fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Delete User Account
              </h3>
            </div>
            <p style={{ fontSize: 13, color: '#475569', lineHeight: 1.5, margin: '0 0 14px' }}>
              Are you sure you want to delete <strong>{deleteTarget.email}</strong>? Their account will be marked deleted, all active sessions will be revoked immediately, and their virtual account and push tokens will be deactivated. Financial transaction records are preserved for audit compliance.
            </p>
            <textarea
              rows={2}
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Reason for deletion..."
              style={{ width: '100%', fontSize: 13, marginBottom: 16 }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn-outline" onClick={() => setDeleteTarget(null)} disabled={isUpdating}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-danger"
                disabled={isUpdating}
                onClick={handleDeleteConfirm}
              >
                {isUpdating ? 'Deleting...' : 'Delete User'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
