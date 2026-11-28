import type { FastifyInstance } from 'fastify';
import {
  createDrizzleCertificatesRepository,
  type CertificatesRepository,
} from '../certificates/certificatesRepository.js';
import {
  createDrizzleExamsRepository,
  type ExamsRepository,
} from '../exams/examsRepository.js';

export interface ExamsServices {
  readonly repo: ExamsRepository | null;
}

export interface CertificatesServices {
  readonly repo: CertificatesRepository | null;
}

export interface ExamsAndCertificatesPluginOptions {
  readonly examsRepository?: ExamsRepository | null;
  readonly certificatesRepository?: CertificatesRepository | null;
}

declare module 'fastify' {
  interface FastifyInstance {
    readonly exams: ExamsServices;
    readonly certificates: CertificatesServices;
  }
}

async function examsAndCertificatesPluginImpl(
  app: FastifyInstance,
  options: ExamsAndCertificatesPluginOptions
): Promise<void> {
  const examsRepo: ExamsRepository | null =
    options.examsRepository !== undefined
      ? options.examsRepository
      : app.db.orm
        ? createDrizzleExamsRepository(app.db.orm)
        : null;

  const certificatesRepo: CertificatesRepository | null =
    options.certificatesRepository !== undefined
      ? options.certificatesRepository
      : app.db.orm
        ? createDrizzleCertificatesRepository(app.db.orm)
        : null;

  app.decorate('exams', Object.freeze({ repo: examsRepo }));
  app.decorate('certificates', Object.freeze({ repo: certificatesRepo }));
}

(examsAndCertificatesPluginImpl as unknown as Record<symbol, boolean>)[
  Symbol.for('skip-override')
] = true;

export const examsAndCertificatesPlugin = examsAndCertificatesPluginImpl;
