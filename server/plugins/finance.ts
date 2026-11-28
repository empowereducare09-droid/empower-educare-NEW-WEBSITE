import type { FastifyInstance } from 'fastify';
import {
  createDrizzleFinanceRepository,
  type FinanceRepository,
} from '../finance/financeRepository.js';

export interface FinanceServices {
  readonly repo: FinanceRepository | null;
}

export interface FinancePluginOptions {
  readonly financeRepository?: FinanceRepository | null;
}

declare module 'fastify' {
  interface FastifyInstance {
    readonly finance: FinanceServices;
  }
}

async function financePluginImpl(
  app: FastifyInstance,
  options: FinancePluginOptions
): Promise<void> {
  const repo: FinanceRepository | null =
    options.financeRepository !== undefined
      ? options.financeRepository
      : app.db.orm
        ? createDrizzleFinanceRepository(app.db.orm)
        : null;

  app.decorate('finance', Object.freeze({ repo }));
}

(financePluginImpl as unknown as Record<symbol, boolean>)[Symbol.for('skip-override')] = true;

export const financePlugin = financePluginImpl;
