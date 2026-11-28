import type {
  AdminUserStatus,
  AuditOutcome,
  SessionLifecycleStatus,
} from '../types';

export { formatDateTime } from './formatDateTime';

export function formatRoleLabel(roleKey: string): string {
  return roleKey
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

export function getUserStatusBadgeClass(status: AdminUserStatus): string {
  switch (status) {
    case 'active':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'pending':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'suspended':
      return 'border-orange-200 bg-orange-50 text-orange-800';
    case 'disabled':
      return 'border-slate-300 bg-slate-100 text-slate-700';
  }
}

export function getSessionStatusBadgeClass(
  status: SessionLifecycleStatus
): string {
  switch (status) {
    case 'active':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'expired':
      return 'border-slate-300 bg-slate-100 text-slate-700';
    case 'revoked':
      return 'border-red-200 bg-red-50 text-red-800';
  }
}

export function getAuditOutcomeBadgeClass(outcome: AuditOutcome): string {
  switch (outcome) {
    case 'success':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'failure':
      return 'border-red-200 bg-red-50 text-red-800';
    case 'denied':
      return 'border-amber-200 bg-amber-50 text-amber-800';
  }
}
