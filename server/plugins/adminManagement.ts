import type { FastifyInstance } from 'fastify';
import {
  createDrizzleAdminRepository,
  type AdminManagementRepository,
} from '../admin/adminRepository.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — ADMIN MANAGEMENT PLUGIN (PHASE A1.5)
 *
 * Decorates `app.adminManagement` with the PostgreSQL-backed `AdminManagementRepository`
 * on the shared `app.db` Drizzle instance (or an injected repository in deterministic tests).
 */

export interface AdminManagementServices {
  readonly repo: AdminManagementRepository | null;
}

export interface AdminManagementPluginOptions {
  readonly adminRepository?: AdminManagementRepository | null;
}

declare module 'fastify' {
  interface FastifyInstance {
    readonly adminManagement: AdminManagementServices;
  }
}

async function adminManagementPluginImpl(
  app: FastifyInstance,
  options: AdminManagementPluginOptions
): Promise<void> {
  const repo: AdminManagementRepository | null =
    options.adminRepository !== undefined
      ? options.adminRepository
      : app.db.orm
        ? createDrizzleAdminRepository(app.db.orm)
        : null;

  app.decorate('adminManagement', Object.freeze({ repo }));
}

(adminManagementPluginImpl as unknown as Record<symbol, boolean>)[
  Symbol.for('skip-override')
] = true;

export const adminManagementPlugin = adminManagementPluginImpl;
