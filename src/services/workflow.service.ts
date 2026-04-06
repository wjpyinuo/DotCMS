/**
 * Qidot CMS — 内容工作流引擎
 * 
 * 支持企业级内容审批流程：
 * 草稿 → 审核中 → 已通过/已拒绝 → 已发布
 */

import prisma from '../database/prisma/client';
import { AppError } from '../core/app-error';
import { eventBus, HookEvents } from '../core/events';
import { logger } from '../utils/logger';

// 工作流状态机定义
const WORKFLOW_TRANSITIONS: Record<string, string[]> = {
  draft:    ['review'],
  review:   ['approved', 'rejected', 'draft'],
  approved: ['published', 'review'],
  rejected: ['draft'],
  published:['archived'],
  archived: ['draft'],
};

interface WorkflowAction {
  entityType: 'article' | 'page';
  entityId: string;
  toStep: string;
  operatorId: string;
  comment?: string;
}

/**
 * 获取实体当前工作流状态
 */
export async function getCurrentStep(
  entityType: 'article' | 'page',
  entityId: string,
): Promise<string> {
  const step = await prisma.workflowStep.findFirst({
    where: { entityType, entityId },
    orderBy: { createdAt: 'desc' },
  });
  return step?.step ?? 'draft';
}

/**
 * 检查状态转换是否合法
 */
function canTransition(fromStep: string, toStep: string): boolean {
  const allowed = WORKFLOW_TRANSITIONS[fromStep];
  return allowed?.includes(toStep) ?? false;
}

/**
 * 执行工作流转换
 */
export async function transitionWorkflow(action: WorkflowAction): Promise<void> {
  const { entityType, entityId, toStep, operatorId, comment } = action;

  const currentStep = await getCurrentStep(entityType, entityId);

  if (!canTransition(currentStep, toStep)) {
    throw AppError.badRequest(
      `不允许从 "${currentStep}" 转换到 "${toStep}"`,
      { currentStep, toStep, allowed: WORKFLOW_TRANSITIONS[currentStep] },
    );
  }

  await prisma.workflowStep.create({
    data: {
      entityType,
      entityId,
      step: toStep,
      operatorId,
      comment: comment ?? '',
    },
  });

  const statusMap: Record<string, number> = {
    draft: 0, review: 0, approved: 0, rejected: 0, published: 1, archived: 2,
  };

  const model = entityType === 'article' ? prisma.article : prisma.page;
  await model.update({
    where: { id: entityId },
    data: { status: statusMap[toStep] ?? 0 },
  });

  const eventMap: Record<string, string> = {
    review: HookEvents.WORKFLOW_SUBMIT,
    approved: HookEvents.WORKFLOW_APPROVE,
    rejected: HookEvents.WORKFLOW_REJECT,
    published: entityType === 'article' ? HookEvents.ARTICLE_PUBLISH : HookEvents.PAGE_PUBLISH,
    archived: entityType === 'article' ? HookEvents.ARTICLE_ARCHIVE : HookEvents.PAGE_ARCHIVE,
  };

  const event = eventMap[toStep];
  if (event) {
    await eventBus.emit(event, { entityType, entityId, fromStep: currentStep, toStep, operatorId });
  }

  logger.info(`[Workflow] ${entityType}:${entityId} ${currentStep} → ${toStep} (by ${operatorId})`);
}

/**
 * 获取实体工作流历史
 */
export async function getWorkflowHistory(
  entityType: 'article' | 'page',
  entityId: string,
) {
  return prisma.workflowStep.findMany({
    where: { entityType, entityId },
    orderBy: { createdAt: 'asc' },
  });
}

/**
 * 获取待审核内容列表
 */
export async function getPendingReview(entityType?: 'article' | 'page') {
  const where: Record<string, unknown> = { step: 'review' };
  if (entityType) where.entityType = entityType;

  return prisma.workflowStep.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}

/**
 * 批量审批
 */
export async function batchApprove(
  items: Array<{ entityType: 'article' | 'page'; entityId: string }>,
  operatorId: string,
  approve: boolean,
): Promise<{ success: number; failed: number }> {
  let success = 0;
  let failed = 0;

  for (const item of items) {
    try {
      await transitionWorkflow({
        ...item,
        toStep: approve ? 'approved' : 'rejected',
        operatorId,
        comment: approve ? '批量通过' : '批量拒绝',
      });
      success++;
    } catch {
      failed++;
    }
  }

  return { success, failed };
}
