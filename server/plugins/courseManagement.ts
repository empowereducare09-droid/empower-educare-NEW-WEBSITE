import type { FastifyInstance } from 'fastify';
import {
  createDrizzleCourseRepository,
  type CourseManagementRepository,
} from '../courses/courseRepository.js';
import {
  createMediaStorageProvider,
  type MediaStorageProvider,
} from '../courses/storageProvider.js';

/**
 * EMPOWER EDUCARE — PHASE 2 COURSE MANAGEMENT & CMS PLUGIN
 *
 * Decorates `app.courseManagement` with the PostgreSQL-backed
 * `CourseManagementRepository` and provider-independent `MediaStorageProvider`.
 */

export interface CourseManagementServices {
  readonly repo: CourseManagementRepository | null;
  readonly storage: MediaStorageProvider;
}

export interface CourseManagementPluginOptions {
  readonly courseRepository?: CourseManagementRepository | null;
  readonly mediaStorageProvider?: MediaStorageProvider;
}

declare module 'fastify' {
  interface FastifyInstance {
    readonly courseManagement: CourseManagementServices;
  }
}

async function courseManagementPluginImpl(
  app: FastifyInstance,
  options: CourseManagementPluginOptions
): Promise<void> {
  const repo: CourseManagementRepository | null =
    options.courseRepository !== undefined
      ? options.courseRepository
      : app.db.orm
        ? createDrizzleCourseRepository(app.db.orm)
        : null;

  const storage = options.mediaStorageProvider ?? createMediaStorageProvider();

  app.decorate('courseManagement', Object.freeze({ repo, storage }));
}

(courseManagementPluginImpl as unknown as Record<symbol, boolean>)[
  Symbol.for('skip-override')
] = true;

export const courseManagementPlugin = courseManagementPluginImpl;
