import type { FastifyInstance } from 'fastify';
import {
  createDrizzleCrmRepository,
  type CrmAdmissionsRepository,
} from '../crm/crmRepository.js';

export interface CrmAdmissionsServices {
  readonly repo: CrmAdmissionsRepository | null;
}

export interface CrmAdmissionsPluginOptions {
  readonly crmRepository?: CrmAdmissionsRepository | null;
}

declare module 'fastify' {
  interface FastifyInstance {
    readonly crm: CrmAdmissionsServices;
  }
}

async function crmAdmissionsPluginImpl(
  app: FastifyInstance,
  options: CrmAdmissionsPluginOptions
): Promise<void> {
  const repo: CrmAdmissionsRepository | null =
    options.crmRepository !== undefined
      ? options.crmRepository
      : app.db.orm
        ? createDrizzleCrmRepository(app.db.orm)
        : null;

  app.decorate('crm', Object.freeze({ repo }));
}

(crmAdmissionsPluginImpl as unknown as Record<symbol, boolean>)[Symbol.for('skip-override')] =
  true;

export const crmAdmissionsPlugin = crmAdmissionsPluginImpl;
