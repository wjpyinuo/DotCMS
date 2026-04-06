/**
 * Qidot CMS — 文章版本控制器
 */

import prisma from '../../database/prisma/client';
import { AppError } from '../../core/app-error';
import { success, paginate } from '../../utils/response';
import { hooks, HookEvents } from '../../core/events';
import { logger } from '../../utils/logger';
import type { Request, Response } from 'express';

/**
 * 创建修订版本
 */
export async function createRevision(
  articleId: string,
  authorId: string,
  changeNote = '',
): Promise<void> {
  const article = await prisma.article.findUnique({ where: { id: articleId } });
  if (!article) throw AppError.notFound('文章不存在');

  const lastRevision = await prisma.articleRevision.findFirst({
    where: { articleId },
    orderBy: { version: 'desc' },
    select: { version: true },
  });

  const nextVersion = (lastRevision?.version ?? 0) + 1;

  const revision = await prisma.articleRevision.create({
    data: {
      articleId, version: nextVersion, title: article.title, content: article.content,
      excerpt: article.excerpt, cover: article.cover, seoTitle: article.seoTitle,
      seoKeywords: article.seoKeywords, seoDesc: article.seoDesc, status: article.status,
      changeNote, authorId,
    },
  });

  await hooks.trigger(HookEvents.ARTICLE_REVISION_SAVE, { articleId, revisionId: revision.id, version: nextVersion });
  logger.debug(`[Revisions] 文章 ${articleId} 创建版本 v${nextVersion}`);
}

/**
 * 获取文章修订历史
 */
export async function listRevisions(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const page = Number(req.query.page) || 1;
  const pageSize = Math.min(Number(req.query.pageSize) || 20, 100);

  const [items, total] = await Promise.all([
    prisma.articleRevision.findMany({
      where: { articleId: id },
      orderBy: { version: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.articleRevision.count({ where: { articleId: id } }),
  ]);

  res.json(paginate(items, total, page, pageSize));
}

/**
 * 获取单个版本详情
 */
export async function getRevision(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const version = Number(req.params.version);

  const revision = await prisma.articleRevision.findUnique({
    where: { articleId_version: { articleId: id, version } },
  });

  if (!revision) throw AppError.notFound('版本不存在');
  res.json(success(revision));
}

/**
 * 回滚到指定版本
 */
export async function restoreRevision(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const version = Number(req.params.version);
  const userId = (req as any).user?.id;
  if (!userId) throw AppError.unauthorized();

  const revision = await prisma.articleRevision.findUnique({
    where: { articleId_version: { articleId: id, version } },
  });
  if (!revision) throw AppError.notFound('目标版本不存在');

  await createRevision(id, userId, '回滚前自动备份');

  await prisma.article.update({
    where: { id },
    data: {
      title: revision.title, content: revision.content, excerpt: revision.excerpt,
      cover: revision.cover, seoTitle: revision.seoTitle, seoKeywords: revision.seoKeywords,
      seoDesc: revision.seoDesc,
    },
  });

  const lastRev = await prisma.articleRevision.findFirst({
    where: { articleId: id },
    orderBy: { version: 'desc' },
    select: { version: true },
  });

  const newRevision = await prisma.articleRevision.create({
    data: {
      articleId: id, version: (lastRev?.version ?? 0) + 1,
      title: revision.title, content: revision.content, excerpt: revision.excerpt,
      cover: revision.cover, seoTitle: revision.seoTitle, seoKeywords: revision.seoKeywords,
      seoDesc: revision.seoDesc, status: revision.status,
      changeNote: `回滚到 v${version}`, authorId: userId,
    },
  });

  await hooks.trigger(HookEvents.ARTICLE_REVISION_REVERT, {
    articleId: id, fromVersion: newRevision.version - 1, toVersion: version, operatorId: userId,
  });

  logger.info(`[Revisions] 文章 ${id} 已回滚到 v${version}`);
  res.json(success({ restoredTo: version, newVersion: newRevision.version }, '回滚成功'));
}

/**
 * 对比两个版本的差异
 */
export async function diffRevisions(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const v1 = Number(req.query.v1);
  const v2 = Number(req.query.v2);

  if (!v1 || !v2) throw AppError.badRequest('请提供 v1 和 v2 版本号');

  const [revision1, revision2] = await Promise.all([
    prisma.articleRevision.findUnique({ where: { articleId_version: { articleId: id, version: v1 } } }),
    prisma.articleRevision.findUnique({ where: { articleId_version: { articleId: id, version: v2 } } }),
  ]);

  if (!revision1 || !revision2) throw AppError.notFound('版本不存在');

  const diff: Record<string, { old: string; new: string; changed: boolean }> = {};
  const fields = ['title', 'excerpt', 'content', 'cover', 'seoTitle', 'seoKeywords', 'seoDesc'] as const;

  for (const field of fields) {
    const oldVal = revision1[field] ?? '';
    const newVal = revision2[field] ?? '';
    diff[field] = { old: oldVal, new: newVal, changed: oldVal !== newVal };
  }

  res.json(success({
    v1: { version: v1, createdAt: revision1.createdAt },
    v2: { version: v2, createdAt: revision2.createdAt },
    diff,
  }));
}

/**
 * 清理旧版本
 */
export async function cleanupRevisions(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const keep = Math.min(Number(req.query.keep) || 20, 100);

  const revisions = await prisma.articleRevision.findMany({
    where: { articleId: id },
    orderBy: { version: 'desc' },
    select: { id: true },
  });

  if (revisions.length <= keep) {
    res.json(success({ removed: 0, kept: revisions.length }));
    return;
  }

  const toRemove = revisions.slice(keep).map((r: { id: string }) => r.id);
  const { count } = await prisma.articleRevision.deleteMany({
    where: { id: { in: toRemove } },
  });

  logger.info(`[Revisions] 文章 ${id} 清理了 ${count} 个旧版本`);
  res.json(success({ removed: count, kept: revisions.length - count }));
}
