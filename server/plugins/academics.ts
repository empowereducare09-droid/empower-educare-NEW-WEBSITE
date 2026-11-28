import type { FastifyInstance } from 'fastify';
import {
  createDrizzleAcademicsRepository,
  type AcademicsRepository,
} from '../academics/academicsRepository.js';

export interface AcademicsServices {
  readonly repo: AcademicsRepository | null;
}

export interface AcademicsPluginOptions {
  readonly academicsRepository?: AcademicsRepository | null;
}

declare module 'fastify' {
  interface FastifyInstance {
    readonly academics: AcademicsServices;
  }
}

async function academicsPluginImpl(
  app: FastifyInstance,
  options: AcademicsPluginOptions
): Promise<void> {
  const repo: AcademicsRepository | null =
    options.academicsRepository !== undefined
      ? options.academicsRepository
      : app.db.orm
        ? createDrizzleAcademicsRepository(app.db.orm)
        : null;

  app.decorate('academics', Object.freeze({ repo }));
}

(academicsPluginImpl as unknown as Record<symbol, boolean>)[
  Symbol.for('skip-override')
] = true;

export const academicsPlugin = academicsPluginImpl;
