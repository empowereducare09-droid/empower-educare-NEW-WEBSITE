/**
 * EMPOWER EDUCARE — PARTNER PORTAL ACCESS-CONTROLLED SERVICE
 *
 * Enforces strict partner-scoped boundaries in memory (never persisting auth
 * credentials in browser storage) and ensures partner sessions can only view
 * and mutate their own authorized partner resources while blocking all
 * unauthorized admin or cross-partner operations.
 */

import { isAdminDevPreviewEnabled } from '../admin/devPreview';
import { devPreviewStore } from '../admin/services/devPreviewData';
import type { AuthorizedPartnerEbookDto } from '../data/ebooksCatalog';
import {
  evaluatePartnerCapabilities,
  PARTNER_AUTHORIZED_RESOURCES,
  type PartnerAccountRecord,
  type PartnerAccountStatus,
  type PartnerAuthorizedResource,
  type PartnerCapabilities,
  type PartnerOrderItemType,
  type PartnerOrderRecord,
  type PartnerSupportCategory,
  type PartnerSupportTicketRecord,
} from '../data/partnerPortalData';
import { listPublicCourses } from './courseService';
import type { CourseMasterRecord } from '../types/courseMaster';

export interface PartnerSessionContext {
  readonly role: 'PARTNER';
  readonly partnerId: string;
  readonly partnerCode: string;
  readonly centerName: string;
  readonly signedInAt: string;
}

export interface PartnerWorkspaceSnapshot {
  readonly session: PartnerSessionContext;
  readonly account: PartnerAccountRecord;
  readonly capabilities: PartnerCapabilities;
  readonly authorizedResources: readonly PartnerAuthorizedResource[];
  readonly lockedResourcesCount: number;
  readonly courses: readonly CourseMasterRecord[];
  readonly whiteLabelBooks: readonly AuthorizedPartnerEbookDto[];
  readonly orders: readonly PartnerOrderRecord[];
  readonly supportTickets: readonly PartnerSupportTicketRecord[];
}

export class PartnerPortalError extends Error {
  readonly code: 'UNAUTHORIZED' | 'FORBIDDEN' | 'VALIDATION' | 'NOT_FOUND';

  constructor(
    code: 'UNAUTHORIZED' | 'FORBIDDEN' | 'VALIDATION' | 'NOT_FOUND',
    message: string
  ) {
    super(message);
    this.name = 'PartnerPortalError';
    this.code = code;
  }
}

// Strict in-memory partner session (never stored in localStorage/sessionStorage)
let activePartnerSession: PartnerSessionContext | null = null;

function requireActivePartnerSession(): PartnerSessionContext {
  if (!activePartnerSession || activePartnerSession.role !== 'PARTNER') {
    throw new PartnerPortalError(
      'UNAUTHORIZED',
      'Partner sign-in is required to access the Partner Portal workspace.'
    );
  }
  return activePartnerSession;
}

function assertPartnerScope(targetPartnerId: string): PartnerSessionContext {
  const session = requireActivePartnerSession();
  if (session.partnerId !== targetPartnerId) {
    throw new PartnerPortalError(
      'FORBIDDEN',
      'Access denied: Partner accounts are strictly isolated to their own center records.'
    );
  }
  return session;
}

export const partnerPortalService = {
  isPreviewModeEnabled(): boolean {
    return isAdminDevPreviewEnabled();
  },

  getActiveSession(): PartnerSessionContext | null {
    return activePartnerSession ? { ...activePartnerSession } : null;
  },

  signOut(): void {
    activePartnerSession = null;
  },

  /**
   * Explicit permission boundary guard: Partner sessions are never permitted
   * to invoke administrative or system-wide mutations.
   */
  assertPartnerCannotMutateAdmin(actionDescription = 'admin mutation'): never {
    throw new PartnerPortalError(
      'FORBIDDEN',
      `Permission boundary enforced: Partner role cannot execute ${actionDescription}.`
    );
  },

  listPreviewPartnerAccounts(): ReadonlyArray<{
    readonly id: string;
    readonly partnerCode: string;
    readonly centerName: string;
    readonly city: string;
    readonly status: PartnerAccountStatus;
    readonly registeredEmail: string;
  }> {
    if (!isAdminDevPreviewEnabled()) {
      return [];
    }
    return devPreviewStore.listPreviewPartnerAccountsSummary();
  },

  signInWithCredentials(payload: {
    readonly partnerCode: string;
    readonly registeredEmail: string;
    readonly password: string;
  }): PartnerWorkspaceSnapshot {
    const code = payload.partnerCode.trim().toUpperCase();
    const email = payload.registeredEmail.trim().toLowerCase();
    if (!/^[A-Z0-9-]{4,24}$/.test(code)) {
      throw new PartnerPortalError(
        'VALIDATION',
        'Enter a valid Partner Code (e.g., EE-PTR-VNS-01).'
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new PartnerPortalError('VALIDATION', 'Enter your registered partner email address.');
    }
    if (payload.password.trim().length < 6) {
      throw new PartnerPortalError(
        'VALIDATION',
        'Enter your partner account password (minimum 6 characters).'
      );
    }

    try {
      const account = devPreviewStore.authenticatePartnerPreview(code, email);
      activePartnerSession = {
        role: 'PARTNER',
        partnerId: account.id,
        partnerCode: account.partnerCode,
        centerName: account.centerName,
        signedInAt: new Date().toISOString(),
      };
      return this.loadWorkspace();
    } catch (err) {
      throw new PartnerPortalError(
        'UNAUTHORIZED',
        err instanceof Error ? err.message : 'Unable to verify partner credentials.'
      );
    }
  },

  /**
   * Preview-only account switcher for reviewing all partner lifecycle states
   * (ACTIVE, APPROVED, PENDING_APPROVAL, SUSPENDED, EXPIRED).
   */
  switchPreviewPartnerAccount(partnerId: string): PartnerWorkspaceSnapshot {
    if (!isAdminDevPreviewEnabled()) {
      throw new PartnerPortalError(
        'FORBIDDEN',
        'Preview partner switching is disabled outside Development Preview Mode.'
      );
    }
    try {
      const account = devPreviewStore.getPartnerScopedAccount(partnerId);
      activePartnerSession = {
        role: 'PARTNER',
        partnerId: account.id,
        partnerCode: account.partnerCode,
        centerName: account.centerName,
        signedInAt: new Date().toISOString(),
      };
      return this.loadWorkspace();
    } catch (err) {
      throw new PartnerPortalError(
        'NOT_FOUND',
        err instanceof Error ? err.message : 'Partner account not found.'
      );
    }
  },

  lookupApplicationStatus(partnerCode: string, registeredEmail: string) {
    try {
      return devPreviewStore.lookupPartnerApplicationStatus(partnerCode, registeredEmail);
    } catch (err) {
      throw new PartnerPortalError(
        'NOT_FOUND',
        err instanceof Error ? err.message : 'Application not found.'
      );
    }
  },

  registerNewPartnerApplication(payload: {
    readonly centerName: string;
    readonly directorName: string;
    readonly registeredEmail: string;
    readonly contactPhone: string;
    readonly city: string;
    readonly state: string;
    readonly addressLine: string;
    readonly interestNote?: string;
  }): PartnerWorkspaceSnapshot {
    try {
      const created = devPreviewStore.registerPartnerApplication(payload);
      activePartnerSession = {
        role: 'PARTNER',
        partnerId: created.id,
        partnerCode: created.partnerCode,
        centerName: created.centerName,
        signedInAt: new Date().toISOString(),
      };
      return this.loadWorkspace();
    } catch (err) {
      throw new PartnerPortalError(
        'VALIDATION',
        err instanceof Error ? err.message : 'Unable to register partner application.'
      );
    }
  },

  loadWorkspace(expectedPartnerId?: string): PartnerWorkspaceSnapshot {
    const session = expectedPartnerId
      ? assertPartnerScope(expectedPartnerId)
      : requireActivePartnerSession();

    const account = devPreviewStore.getPartnerScopedAccount(session.partnerId);
    const capabilities = evaluatePartnerCapabilities(account);

    const authorizedResources = PARTNER_AUTHORIZED_RESOURCES.filter((res) => {
      if (!res.requiredStatuses.includes(account.status)) return false;
      if (res.requiresWhiteLabelEntitlement && !account.agreement.whiteLabelEntitled) {
        return false;
      }
      return true;
    });

    const lockedResourcesCount =
      PARTNER_AUTHORIZED_RESOURCES.length - authorizedResources.length;

    const orders = capabilities.canViewHistoricalOrders
      ? devPreviewStore.listPartnerScopedOrders(account.id)
      : [];

    const supportTickets = devPreviewStore.listPartnerScopedSupportTickets(account.id);

    const whiteLabelBooks = capabilities.canAccessWhiteLabelDocx
      ? devPreviewStore.listPartnerScopedWhiteLabelEbooks(account.id)
      : [];

    return {
      session,
      account,
      capabilities,
      authorizedResources,
      lockedResourcesCount,
      courses: listPublicCourses(),
      whiteLabelBooks,
      orders,
      supportTickets,
    };
  },

  updateBranding(
    targetPartnerId: string,
    payload: {
      readonly displayInstituteName: string;
      readonly territoryLine: string;
      readonly centerSupportPhone: string;
      readonly websiteOrContactLine: string;
      readonly accentHex: string;
      readonly logoUrl: string | null;
      readonly coBrandFooterStamp: string;
    }
  ): PartnerWorkspaceSnapshot {
    const session = assertPartnerScope(targetPartnerId);
    try {
      devPreviewStore.updatePartnerScopedBranding(session.partnerId, payload);
      return this.loadWorkspace(session.partnerId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save partner branding.';
      throw new PartnerPortalError(
        msg.toLowerCase().includes('locked') ? 'FORBIDDEN' : 'VALIDATION',
        msg
      );
    }
  },

  placeMaterialOrder(
    targetPartnerId: string,
    payload: {
      readonly itemCode: string;
      readonly title: string;
      readonly itemType: PartnerOrderItemType;
      readonly quantity: number;
      readonly partnerNotes?: string;
    }
  ): { readonly order: PartnerOrderRecord; readonly workspace: PartnerWorkspaceSnapshot } {
    const session = assertPartnerScope(targetPartnerId);
    try {
      const order = devPreviewStore.createPartnerScopedOrder(session.partnerId, payload);
      return {
        order,
        workspace: this.loadWorkspace(session.partnerId),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to submit material order.';
      throw new PartnerPortalError(
        msg.toLowerCase().includes('restricted') || msg.toLowerCase().includes('require')
          ? 'FORBIDDEN'
          : 'VALIDATION',
        msg
      );
    }
  },

  attachWhiteLabelDocx(
    targetPartnerId: string,
    bookId: string,
    payload: { readonly fileName: string; readonly notes?: string }
  ): PartnerWorkspaceSnapshot {
    const session = assertPartnerScope(targetPartnerId);
    try {
      devPreviewStore.attachPartnerScopedDocxTemplate(session.partnerId, bookId, payload);
      return this.loadWorkspace(session.partnerId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to attach .docx template.';
      throw new PartnerPortalError(
        msg.toLowerCase().includes('restricted') ? 'FORBIDDEN' : 'VALIDATION',
        msg
      );
    }
  },

  createSupportRequest(
    targetPartnerId: string,
    payload: {
      readonly category: PartnerSupportCategory;
      readonly subject: string;
      readonly message: string;
    }
  ): {
    readonly ticket: PartnerSupportTicketRecord;
    readonly workspace: PartnerWorkspaceSnapshot;
  } {
    const session = assertPartnerScope(targetPartnerId);
    try {
      const ticket = devPreviewStore.createPartnerScopedSupportTicket(session.partnerId, payload);
      return {
        ticket,
        workspace: this.loadWorkspace(session.partnerId),
      };
    } catch (err) {
      throw new PartnerPortalError(
        'VALIDATION',
        err instanceof Error ? err.message : 'Unable to create support request.'
      );
    }
  },

  replyToSupportRequest(
    targetPartnerId: string,
    ticketId: string,
    message: string
  ): PartnerWorkspaceSnapshot {
    const session = assertPartnerScope(targetPartnerId);
    try {
      devPreviewStore.replyPartnerScopedSupportTicket(session.partnerId, ticketId, message);
      return this.loadWorkspace(session.partnerId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send reply.';
      throw new PartnerPortalError(
        msg.toLowerCase().includes('access denied') ? 'FORBIDDEN' : 'VALIDATION',
        msg
      );
    }
  },
};
