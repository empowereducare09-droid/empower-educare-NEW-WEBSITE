import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { requireAnyPermission, requirePermission } from '../auth/rbac.js';
import { FinanceRepositoryError } from '../finance/financeRepository.js';
import {
  approveOfficeExpenseSchema,
  bankDepositCreateSchema,
  bankDepositUpdateSchema,
  createFeePlanSchema,
  createOfficeExpenseSchema,
  financeSummaryQuerySchema,
  financeUuidParamSchema,
  idempotencyKeyHeaderSchema,
  issueFeeRefundSchema,
  listBankDepositsQuerySchema,
  listFeePaymentSubmissionsQuerySchema,
  listFeePaymentsQuerySchema,
  listFeePlansQuerySchema,
  listFeeRefundsQuerySchema,
  listOfficeExpensesQuerySchema,
  recordFeePaymentSchema,
  updateFeePlanSchema,
  updateOfficeExpenseSchema,
  verifyFeePaymentSubmissionSchema,
  voidAndReissueReceiptSchema,
} from '../finance/financeValidation.js';

function setNoStore(reply: FastifyReply): void {
  reply.header('Cache-Control', 'no-store');
  reply.header('Pragma', 'no-cache');
}

function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: 400 | 403 | 404 | 409 | 503,
  code: string,
  message: string
) {
  return reply.code(statusCode).send({
    error: { code, message, requestId: request.id },
  });
}

function readIdempotencyKeyHeader(request: FastifyRequest): string | undefined {
  const raw = request.headers['idempotency-key'];
  if (Array.isArray(raw)) return raw[0];
  return typeof raw === 'string' ? raw : undefined;
}

export async function adminFinanceRoutes(app: FastifyInstance): Promise<void> {
  // GET /api/v1/admin/finance/summary
  app.get(
    '/api/v1/admin/finance/summary',
    { preHandler: [requirePermission('finance.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsed = financeSummaryQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid finance summary query parameters.'
        );
      }

      const summary = await repo.getFinanceSummary({
        month: parsed.data.month,
        now: app.auth.now(),
      });
      return reply.code(200).send({ summary });
    }
  );

  // GET /api/v1/admin/finance/fee-plans
  app.get(
    '/api/v1/admin/finance/fee-plans',
    { preHandler: [requirePermission('fees.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsed = listFeePlansQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid fee plans query parameters.'
        );
      }

      const result = await repo.listFeePlans(parsed.data);
      return reply.code(200).send(result);
    }
  );

  // GET /api/v1/admin/finance/fee-plans/:id
  app.get(
    '/api/v1/admin/finance/fee-plans/:id',
    { preHandler: [requirePermission('fees.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsedParams = financeUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid fee plan ID.');
      }

      const feePlan = await repo.getFeePlanById(parsedParams.data.id);
      if (!feePlan) {
        return sendError(request, reply, 404, 'FEE_PLAN_NOT_FOUND', 'Student fee plan not found.');
      }
      return reply.code(200).send({ feePlan });
    }
  );

  // POST /api/v1/admin/finance/fee-plans
  app.post(
    '/api/v1/admin/finance/fee-plans',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('fees.collect'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsedBody = createFeePlanSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid fee plan payload.'
        );
      }

      const now = app.auth.now();
      try {
        const feePlan = await repo.createFeePlan({
          ...parsedBody.data,
          actorUserId: auth.userId,
          now,
          onAudit: async (created, tx) => {
            await app.audit.record(
              {
                action: 'fee.plan_created',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'fee_plan',
                resourceId: created.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  studentCode: created.studentCode,
                  enrollmentCode: created.enrollmentCode,
                  planType: created.planType,
                  grossFeeInr: created.grossFeeInr,
                  discountInr: created.discountInr,
                  netPayableInr: created.netPayableInr,
                  optionalClassroomOpted: created.optionalClassroomOpted,
                  installmentCount: created.installments.length,
                },
              },
              { tx, critical: true }
            );
          },
        });
        return reply.code(201).send({ feePlan });
      } catch (err) {
        if (err instanceof FinanceRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // PATCH /api/v1/admin/finance/fee-plans/:id
  app.patch(
    '/api/v1/admin/finance/fee-plans/:id',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('fees.collect'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsedParams = financeUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid fee plan ID.');
      }

      const parsedBody = updateFeePlanSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid fee plan update payload.'
        );
      }

      const now = app.auth.now();
      try {

        const feePlan = await repo.updateFeePlan({
          feePlanId: parsedParams.data.id,
          patch: parsedBody.data,
          actorUserId: auth.userId,
          now,
          onAudit: async (updated, tx) => {
            await app.audit.record(
              {
                action: 'fee.plan_updated',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'fee_plan',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  studentCode: updated.studentCode,
                  enrollmentCode: updated.enrollmentCode,
                  grossFeeInr: updated.grossFeeInr,
                  discountInr: updated.discountInr,
                  netPayableInr: updated.netPayableInr,
                  balanceDueInr: updated.balanceDueInr,
                  planStatus: updated.status,
                  updatedFields: Object.keys(parsedBody.data).join(','),
                },
              },
              { tx, critical: true }
            );
          },
        });
        return reply.code(200).send({ feePlan });
      } catch (err) {
        if (err instanceof FinanceRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/finance/payments
  app.post(
    '/api/v1/admin/finance/payments',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('fees.collect'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsedKey = idempotencyKeyHeaderSchema.safeParse(readIdempotencyKeyHeader(request));
      if (!parsedKey.success) {
        return sendError(
          request,
          reply,
          400,
          'IDEMPOTENCY_KEY_REQUIRED',
          parsedKey.error.issues[0]?.message ?? 'Valid Idempotency-Key header is required.'
        );
      }

      const parsedBody = recordFeePaymentSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid fee payment payload.'
        );
      }

      const now = app.auth.now();
      try {
        const result = await repo.recordFeePayment({
          idempotencyKey: parsedKey.data,
          feePlanId: parsedBody.data.feePlanId,
          installmentId: parsedBody.data.installmentId ?? null,
          feeComponent: parsedBody.data.feeComponent,
          amountInr: parsedBody.data.amountInr,
          paymentMode: parsedBody.data.paymentMode,
          transactionRef: parsedBody.data.transactionRef,
          bankName: parsedBody.data.bankName ?? null,
          depositDate: parsedBody.data.depositDate ?? null,
          paymentDate: parsedBody.data.paymentDate ?? now,
          remarks: parsedBody.data.remarks,
          actorUserId: auth.userId,
          now,
          onAudit: async (receipt, updatedPlan, tx) => {
            await app.audit.record(
              {
                action: 'fee.payment_recorded',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'fee_payment',
                resourceId: receipt.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  receiptNumber: receipt.receiptNumber,
                  studentCode: receipt.studentCode,
                  feeComponent: receipt.feeComponent,
                  amountInr: receipt.amountInr,
                  paymentMode: receipt.paymentMode,
                  balanceDueInr: updatedPlan.balanceDueInr,
                  planStatus: updatedPlan.status,
                },
              },
              { tx, critical: true }
            );
          },
        });
        return reply.code(result.deduplicated ? 200 : 201).send(result);
      } catch (err) {
        if (err instanceof FinanceRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/finance/receipts
  app.get(
    '/api/v1/admin/finance/receipts',
    { preHandler: [requirePermission('fees.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsed = listFeePaymentsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid receipts query parameters.'
        );
      }

      const result = await repo.listReceipts(parsed.data);
      return reply.code(200).send(result);
    }
  );

  // GET /api/v1/admin/finance/receipts/:id
  app.get(
    '/api/v1/admin/finance/receipts/:id',
    { preHandler: [requirePermission('fees.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsedParams = financeUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid receipt ID.');
      }

      const receipt = await repo.getReceiptById(parsedParams.data.id);
      if (!receipt) {
        return sendError(request, reply, 404, 'RECEIPT_NOT_FOUND', 'Fee receipt not found.');
      }
      return reply.code(200).send({ receipt });
    }
  );

  // POST /api/v1/admin/finance/receipts/:id/void-and-reissue
  app.post(
    '/api/v1/admin/finance/receipts/:id/void-and-reissue',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('fees.collect'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsedParams = financeUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid receipt ID.');
      }

      const parsedBody = voidAndReissueReceiptSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid receipt void-and-reissue payload.'
        );
      }

      const now = app.auth.now();
      try {
        const result = await repo.voidAndReissueReceipt({
          paymentId: parsedParams.data.id,
          correctionReason: parsedBody.data.correctionReason,
          installmentId: parsedBody.data.installmentId,
          feeComponent: parsedBody.data.feeComponent,
          amountInr: parsedBody.data.amountInr,
          paymentMode: parsedBody.data.paymentMode,
          transactionRef: parsedBody.data.transactionRef,
          bankName: parsedBody.data.bankName ?? null,
          depositDate: parsedBody.data.depositDate ?? null,
          paymentDate: parsedBody.data.paymentDate ?? now,
          remarks: parsedBody.data.remarks,
          actorUserId: auth.userId,
          now,
          onAudit: async (voidedReceipt, replacementReceipt, _plan, tx) => {
            await app.audit.record(
              {
                action: 'fee.receipt_voided_reissued',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'fee_payment',
                resourceId: replacementReceipt.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  voidedReceiptNumber: voidedReceipt.receiptNumber,
                  replacementReceiptNumber: replacementReceipt.receiptNumber,
                  studentCode: replacementReceipt.studentCode,
                  previousAmountInr: voidedReceipt.amountInr,
                  amountInr: replacementReceipt.amountInr,
                  paymentMode: replacementReceipt.paymentMode,
                  correctionReasonLength: parsedBody.data.correctionReason.length,
                },
              },
              { tx, critical: true }
            );
          },
        });
        return reply.code(201).send(result);
      } catch (err) {
        if (err instanceof FinanceRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/finance/refunds
  app.get(
    '/api/v1/admin/finance/refunds',
    { preHandler: [requirePermission('fees.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsed = listFeeRefundsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid refunds query parameters.'
        );
      }

      const result = await repo.listRefunds(parsed.data);
      return reply.code(200).send(result);
    }
  );

  // POST /api/v1/admin/finance/refunds
  app.post(
    '/api/v1/admin/finance/refunds',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('fees.refund'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsedBody = issueFeeRefundSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid refund payload.'
        );
      }

      const now = app.auth.now();
      try {
        const result = await repo.issueFeeRefund({
          paymentId: parsedBody.data.paymentId,
          amountInr: parsedBody.data.amountInr,
          reason: parsedBody.data.reason,
          refundMode: parsedBody.data.refundMode,
          refundedAt: parsedBody.data.refundedAt ?? now,
          actorUserId: auth.userId,
          now,
          onAudit: async (refund, receipt, _plan, tx) => {
            await app.audit.record(
              {
                action: 'fee.refund_issued',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'fee_refund',
                resourceId: refund.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  refundNumber: refund.refundNumber,
                  receiptNumber: receipt.receiptNumber,
                  studentCode: refund.studentCode,
                  amountInr: refund.amountInr,
                  refundMode: refund.refundMode,
                },
              },
              { tx, critical: true }
            );
          },
        });
        return reply.code(201).send(result);
      } catch (err) {
        if (err instanceof FinanceRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/finance/expenses
  app.get(
    '/api/v1/admin/finance/expenses',
    { preHandler: [requirePermission('expenses.manage')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsed = listOfficeExpensesQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid office expenses query parameters.'
        );
      }

      const result = await repo.listOfficeExpenses(parsed.data);
      return reply.code(200).send(result);
    }
  );

  // POST /api/v1/admin/finance/expenses
  app.post(
    '/api/v1/admin/finance/expenses',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('expenses.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsedBody = createOfficeExpenseSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid office expense payload.'
        );
      }

      const now = app.auth.now();
      const expense = await repo.createOfficeExpense({
        ...parsedBody.data,
        actorUserId: auth.userId,
        now,
        onAudit: async (created, tx) => {
          await app.audit.record(
            {
              action: 'expense.recorded',
              actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
              resourceType: 'office_expense',
              resourceId: created.id,
              outcome: 'success',
              requestId: request.id,
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'],
              occurredAt: now,
              metadata: {
                expenseNumber: created.expenseNumber,
                category: created.category,
                amountInr: created.amountInr,
                paymentMode: created.paymentMode,
                approvalStatus: created.approvalStatus,
              },
            },
            { tx, critical: true }
          );
        },
      });
      return reply.code(201).send({ expense });
    }
  );

  // POST /api/v1/admin/finance/expenses/:id/approval
  app.post(
    '/api/v1/admin/finance/expenses/:id/approval',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('expenses.approve'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsedParams = financeUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid expense ID.');
      }

      const parsedBody = approveOfficeExpenseSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid expense approval payload.'
        );
      }

      const now = app.auth.now();
      try {
        const expense = await repo.reviewOfficeExpense({
          expenseId: parsedParams.data.id,
          decision: parsedBody.data.decision,
          actorUserId: auth.userId,
          now,
          onAudit: async (updated, previousStatus, tx) => {
            await app.audit.record(
              {
                action: 'expense.approved',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'office_expense',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  expenseNumber: updated.expenseNumber,
                  category: updated.category,
                  amountInr: updated.amountInr,
                  previousStatus,
                  nextStatus: updated.approvalStatus,
                },
              },
              { tx, critical: true }
            );
          },
        });
        return reply.code(200).send({ expense });
      } catch (err) {
        if (err instanceof FinanceRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // PATCH /api/v1/admin/finance/expenses/:id
  app.patch(
    '/api/v1/admin/finance/expenses/:id',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('expenses.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsedParams = financeUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid expense ID.');
      }

      const parsedBody = updateOfficeExpenseSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid office expense update payload.'
        );
      }

      const now = app.auth.now();
      try {
        const expense = await repo.updateOfficeExpense({
          expenseId: parsedParams.data.id,
          patch: parsedBody.data,
          actorUserId: auth.userId,
          now,
          onAudit: async (updated, previousAmountInr, tx) => {
            await app.audit.record(
              {
                action: 'expense.updated',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'office_expense',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  expenseNumber: updated.expenseNumber,
                  category: updated.category,
                  previousAmountInr,
                  amountInr: updated.amountInr,
                  paymentMode: updated.paymentMode,
                  updatedFields: Object.keys(parsedBody.data).join(','),
                },
              },
              { tx, critical: true }
            );
          },
        });
        return reply.code(200).send({ expense });
      } catch (err) {
        if (err instanceof FinanceRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/finance/bank-deposits
  app.get(
    '/api/v1/admin/finance/bank-deposits',
    { preHandler: [requirePermission('finance.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsed = listBankDepositsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid bank deposits query parameters.'
        );
      }

      const result = await repo.listBankDeposits(parsed.data);
      return reply.code(200).send(result);
    }
  );

  // POST /api/v1/admin/finance/bank-deposits
  app.post(
    '/api/v1/admin/finance/bank-deposits',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requireAnyPermission(['fees.collect', 'expenses.manage']),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsedBody = bankDepositCreateSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid bank deposit payload.'
        );
      }

      const now = app.auth.now();
      try {
        const deposit = await repo.createBankDeposit({
          ...parsedBody.data,
          actorUserId: auth.userId,
          now,
          onAudit: async (created, tx) => {
            await app.audit.record(
              {
                action: 'deposit.recorded',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'bank_deposit',
                resourceId: created.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  depositCode: created.depositCode,
                  depositDate: created.depositDate,
                  amountInr: created.amountInr,
                  accountLabelProvided: created.bankAccountName.trim().length > 0,
                  referenceProvided: Boolean(created.slipOrUtrRef),
                },
              },
              { tx, critical: true }
            );
          },
        });
        return reply.code(201).send({ deposit });
      } catch (err) {
        if (err instanceof FinanceRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // PATCH /api/v1/admin/finance/bank-deposits/:id
  app.patch(
    '/api/v1/admin/finance/bank-deposits/:id',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requireAnyPermission(['fees.collect', 'expenses.manage']),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsedParams = financeUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid bank deposit ID.');
      }

      const parsedBody = bankDepositUpdateSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid bank deposit update payload.'
        );
      }

      const now = app.auth.now();
      try {
        const deposit = await repo.updateBankDeposit({
          depositId: parsedParams.data.id,
          patch: parsedBody.data,
          actorUserId: auth.userId,
          now,
          onAudit: async (updated, previousAmountInr, tx) => {
            await app.audit.record(
              {
                action: 'deposit.updated',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'bank_deposit',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  depositCode: updated.depositCode,
                  depositDate: updated.depositDate,
                  previousAmountInr,
                  amountInr: updated.amountInr,
                  updatedFields: Object.keys(parsedBody.data).join(','),
                },
              },
              { tx, critical: true }
            );
          },
        });
        return reply.code(200).send({ deposit });
      } catch (err) {
        if (err instanceof FinanceRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // GET /api/v1/admin/finance/payment-submissions
  app.get(
    '/api/v1/admin/finance/payment-submissions',
    { preHandler: [requirePermission('fees.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsed = listFeePaymentSubmissionsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid payment submissions query parameters.'
        );
      }

      const result = await repo.listPaymentSubmissions(parsed.data);
      return reply.code(200).send(result);
    }
  );

  // POST /api/v1/admin/finance/payment-submissions/:id/verify
  app.post(
    '/api/v1/admin/finance/payment-submissions/:id/verify',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('fees.collect'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.finance.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Finance database is unavailable.'
        );
      }

      const parsedParams = financeUuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid submission ID.');
      }

      const parsedBody = verifyFeePaymentSubmissionSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid verification payload.'
        );
      }

      const now = app.auth.now();
      try {
        const result = await repo.verifyPaymentSubmission({
          submissionId: parsedParams.data.id,
          decision: parsedBody.data.decision,
          feePlanId: parsedBody.data.feePlanId ?? null,
          issueReceipt: parsedBody.data.issueReceipt,
          verificationRemark: parsedBody.data.verificationRemark ?? null,
          actorUserId: auth.userId,
          now,
          onAudit: async (submission, receipt, tx) => {
            await app.audit.record(
              {
                action: 'fee.online_submission_verified',
                actor: {
                  userId: auth.userId,
                  firebaseUid: auth.firebaseUid,
                  roles: auth.roles,
                },
                resourceType: 'fee_payment_submission',
                resourceId: submission.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  submissionRef: submission.submissionRef,
                  paymentMethod: submission.paymentMethod,
                  decision: submission.status,
                  amountInr: submission.amountInr,
                  receiptNumber: receipt?.receiptNumber ?? null,
                },
              },
              { tx, critical: true }
            );
          },
        });
        return reply.code(200).send(result);
      } catch (err) {
        if (err instanceof FinanceRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );
}
