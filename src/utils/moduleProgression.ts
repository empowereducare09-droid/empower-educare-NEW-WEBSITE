/**
 * Client-side deterministic Sequential Module Progression evaluator
 * mirroring `/server/exams/moduleProgression.ts` for Dev Preview Mode parity.
 */

export interface ClientProgressionModuleInput {
  readonly id: string;
  readonly moduleNumber: number;
  readonly title: string;
  readonly isPublished: boolean;
}

export interface ClientProgressionAssignmentInput {
  readonly id: string;
  readonly moduleId: string | null;
  readonly isPublished: boolean;
}

export interface ClientProgressionSubmissionInput {
  readonly assignmentId: string;
  readonly status: 'SUBMITTED' | 'UNDER_REVIEW' | 'GRADED' | 'RESUBMIT_REQUIRED';
}

export interface ClientProgressionAssessmentInput {
  readonly id: string;
  readonly assessmentType: 'MODULE_MCQ' | 'FINAL_EXAM';
  readonly moduleNumber: number | null;
  readonly isPublished: boolean;
}

export interface ClientProgressionAttemptInput {
  readonly assessmentId: string;
  readonly passed: boolean;
  readonly submittedAt: string | null;
}

export interface ClientModuleProgressionStatus {
  readonly moduleNumber: number;
  readonly moduleId: string | null;
  readonly title: string;
  readonly hasPracticalAssignment: boolean;
  readonly practicalSubmitted: boolean;
  readonly hasModuleTest: boolean;
  readonly moduleTestPassed: boolean;
  readonly stageComplete: boolean;
  readonly locked: boolean;
  readonly lockReason: string | null;
}

export interface ClientCourseProgressionSummary {
  readonly hasStructuredProgression: boolean;
  readonly modulesByNumber: ReadonlyMap<number, ClientModuleProgressionStatus>;
  readonly finalExamLocked: boolean;
  readonly finalExamLockReason: string | null;
  isModuleLocked(moduleNumber: number): {
    readonly locked: boolean;
    readonly lockReason: string | null;
    readonly practicalSubmitted: boolean;
    readonly moduleTestPassed: boolean;
  };
  isAssessmentLocked(assessment: {
    readonly assessmentType: 'MODULE_MCQ' | 'FINAL_EXAM';
    readonly moduleNumber: number | null;
  }): {
    readonly locked: boolean;
    readonly lockReason: string | null;
    readonly prerequisitesMet: boolean;
  };
}

export function evaluateCourseModuleProgressionClient(input: {
  readonly modules: readonly ClientProgressionModuleInput[];
  readonly assignments: readonly ClientProgressionAssignmentInput[];
  readonly submissions: readonly ClientProgressionSubmissionInput[];
  readonly assessments: readonly ClientProgressionAssessmentInput[];
  readonly attempts: readonly ClientProgressionAttemptInput[];
}): ClientCourseProgressionSummary {
  const pubModules = input.modules.filter((m) => m.isPublished);
  const pubModuleById = new Map(pubModules.map((m) => [m.id, m]));
  const pubModuleByNumber = new Map(pubModules.map((m) => [m.moduleNumber, m]));

  const pubAssignments = input.assignments.filter((a) => a.isPublished);
  const submissionsByAssignmentId = new Map(
    input.submissions.map((s) => [s.assignmentId, s])
  );

  const pubModuleMcqs = input.assessments.filter(
    (a) =>
      a.isPublished &&
      a.assessmentType === 'MODULE_MCQ' &&
      a.moduleNumber !== null
  );

  const moduleNumbersSet = new Set<number>();
  for (const mod of pubModules) moduleNumbersSet.add(mod.moduleNumber);
  for (const asn of pubAssignments) {
    if (asn.moduleId) {
      const mod = pubModuleById.get(asn.moduleId);
      if (mod) moduleNumbersSet.add(mod.moduleNumber);
    }
  }
  for (const mcq of pubModuleMcqs) {
    if (mcq.moduleNumber !== null) moduleNumbersSet.add(mcq.moduleNumber);
  }

  const orderedNumbers = [...moduleNumbersSet].sort((a, b) => a - b);
  const hasStructuredProgression = orderedNumbers.length > 0;

  const passedAssessmentIds = new Set<string>();
  for (const att of input.attempts) {
    if (att.submittedAt !== null && att.passed) {
      passedAssessmentIds.add(att.assessmentId);
    }
  }

  const modulesByNumber = new Map<number, ClientModuleProgressionStatus>();
  let firstIncompleteBlockingModule: ClientModuleProgressionStatus | null = null;

  for (const modNum of orderedNumbers) {
    const mod = pubModuleByNumber.get(modNum) ?? null;
    const modAssignments = mod
      ? pubAssignments.filter((a) => a.moduleId === mod.id)
      : [];
    const hasPracticalAssignment = modAssignments.length > 0;
    const practicalSubmitted = hasPracticalAssignment
      ? modAssignments.every((asn) => {
          const sub = submissionsByAssignmentId.get(asn.id);
          return Boolean(sub && sub.status !== 'RESUBMIT_REQUIRED');
        })
      : true;

    const modMcqs = pubModuleMcqs.filter((a) => a.moduleNumber === modNum);
    const hasModuleTest = modMcqs.length > 0;
    const moduleTestPassed = hasModuleTest
      ? modMcqs.every((a) => passedAssessmentIds.has(a.id))
      : true;

    const stageComplete = practicalSubmitted && moduleTestPassed;
    const locked = firstIncompleteBlockingModule !== null;
    let lockReason: string | null = null;

    if (firstIncompleteBlockingModule) {
      const missingParts: string[] = [];
      if (
        firstIncompleteBlockingModule.hasPracticalAssignment &&
        !firstIncompleteBlockingModule.practicalSubmitted
      ) {
        missingParts.push('submit the Practical Assignment');
      }
      if (
        firstIncompleteBlockingModule.hasModuleTest &&
        !firstIncompleteBlockingModule.moduleTestPassed
      ) {
        missingParts.push('pass the Module MCQ (>=33%)');
      }
      const requirementText =
        missingParts.length > 0
          ? missingParts.join(' and ')
          : 'complete all requirements';
      lockReason = `Locked until Module ${firstIncompleteBlockingModule.moduleNumber} is completed (${requirementText}).`;
    }

    const status: ClientModuleProgressionStatus = {
      moduleNumber: modNum,
      moduleId: mod?.id ?? null,
      title: mod?.title ?? `Module ${modNum}`,
      hasPracticalAssignment,
      practicalSubmitted,
      hasModuleTest,
      moduleTestPassed,
      stageComplete,
      locked,
      lockReason,
    };
    modulesByNumber.set(modNum, status);

    if (!stageComplete && !firstIncompleteBlockingModule) {
      firstIncompleteBlockingModule = status;
    }
  }

  const finalExamLocked =
    hasStructuredProgression && firstIncompleteBlockingModule !== null;
  let finalExamLockReason: string | null = null;
  if (finalExamLocked && firstIncompleteBlockingModule) {
    const missingParts: string[] = [];
    if (
      firstIncompleteBlockingModule.hasPracticalAssignment &&
      !firstIncompleteBlockingModule.practicalSubmitted
    ) {
      missingParts.push('Practical Assignment submission');
    }
    if (
      firstIncompleteBlockingModule.hasModuleTest &&
      !firstIncompleteBlockingModule.moduleTestPassed
    ) {
      missingParts.push('Module MCQ pass (>=33%)');
    }
    finalExamLockReason = `Final Exam is locked until all module stages are completed. Pending in Module ${firstIncompleteBlockingModule.moduleNumber}: ${missingParts.join(' & ') || 'stage completion'}.`;
  }

  return {
    hasStructuredProgression,
    modulesByNumber,
    finalExamLocked,
    finalExamLockReason,
    isModuleLocked(moduleNumber: number) {
      const found = modulesByNumber.get(moduleNumber);
      if (!found) {
        return {
          locked: false,
          lockReason: null,
          practicalSubmitted: true,
          moduleTestPassed: true,
        };
      }
      return {
        locked: found.locked,
        lockReason: found.lockReason,
        practicalSubmitted: found.practicalSubmitted,
        moduleTestPassed: found.moduleTestPassed,
      };
    },
    isAssessmentLocked(assessment) {
      if (!hasStructuredProgression) {
        return {
          locked: false,
          lockReason: null,
          prerequisitesMet: true,
        };
      }
      if (assessment.assessmentType === 'FINAL_EXAM') {
        return {
          locked: finalExamLocked,
          lockReason: finalExamLockReason,
          prerequisitesMet: !finalExamLocked,
        };
      }
      if (assessment.moduleNumber !== null) {
        const modStatus = modulesByNumber.get(assessment.moduleNumber);
        if (modStatus?.locked) {
          return {
            locked: true,
            lockReason: modStatus.lockReason,
            prerequisitesMet: false,
          };
        }
      }
      return {
        locked: false,
        lockReason: null,
        prerequisitesMet: true,
      };
    },
  };
}
