/**
 * Qidot CMS — 多语言翻译控制器
 */

import prisma from '../../database/prisma/client';
import { AppError } from '../../core/app-error';
import { success } from '../../utils/response';
import { hooks, HookEvents } from '../../core/events';
import { logger } from '../../utils/logger';
import type { Request, Response } from 'express';

const SUPPORTED_LOCALES = ['zh-CN', 'en', 'ja', 'ko', 'fr', 'de', 'es', 'pt', 'ru', 'ar'] as const;
type Locale = typeof SUPPORTED_LOCALES[number];

function validateLocale(locale: string): asserts locale is Locale {
  if (!(SUPPORTED_LOCALES as readonly string[]).includes(locale)) {
    throw AppError.badRequest(`不支持的语言: ${locale}`, { supported: SUPPORTED_LOCALES });
  }
}

// ===== 文章翻译 =====

export async function getArticleTranslation(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const locale = req.params.locale as string;
  validateLocale(locale);

  const translation = await prisma.articleTranslation.findUnique({
    where: { articleId_locale: { articleId: id, locale } },
  });

  if (!translation) {
    const article = await prisma.article.findUnique({
      where: { id },
      select: { title: true, excerpt: true, content: true, seoTitle: true, seoKeywords: true, seoDesc: true },
    });
    if (!article) throw AppError.notFound('文章不存在');
    res.json(success({ locale, isFallback: true, fallbackLocale: 'zh-CN', ...article }));
    return;
  }

  res.json(success({ ...translation, isFallback: false }));
}

export async function listArticleTranslations(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;

  const translations = await prisma.articleTranslation.findMany({
    where: { articleId: id },
    orderBy: { locale: 'asc' },
  });

  const existing = new Set(translations.map((t: { locale: string }) => t.locale));
  const missing = SUPPORTED_LOCALES.filter(l => !existing.has(l));

  res.json(success({ translations, missing: [...missing], supported: [...SUPPORTED_LOCALES] }));
}

export async function upsertArticleTranslation(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const locale = req.params.locale as string;
  const userId = (req as any).user?.id;
  validateLocale(locale);
  if (!userId) throw AppError.unauthorized();

  const article = await prisma.article.findUnique({ where: { id }, select: { id: true } });
  if (!article) throw AppError.notFound('文章不存在');

  const { title, excerpt, content, seoTitle, seoKeywords, seoDesc } = req.body as Record<string, string | undefined>;

  const translation = await prisma.articleTranslation.upsert({
    where: { articleId_locale: { articleId: id, locale } },
    update: {
      title: title ?? undefined, excerpt: excerpt ?? undefined, content: content ?? undefined,
      seoTitle: seoTitle ?? undefined, seoKeywords: seoKeywords ?? undefined, seoDesc: seoDesc ?? undefined,
      updatedAt: new Date(),
    },
    create: {
      articleId: id, locale,
      title: title ?? '', excerpt: excerpt ?? '', content: content ?? '',
      seoTitle: seoTitle ?? '', seoKeywords: seoKeywords ?? '', seoDesc: seoDesc ?? '',
    },
  });

  await hooks.trigger(HookEvents.ARTICLE_TRANSLATION_UPDATE, { articleId: id, locale, translationId: translation.id });
  logger.info(`[i18n] 文章 ${id} ${locale} 翻译已更新`);
  res.json(success(translation, '翻译已保存'));
}

export async function deleteArticleTranslation(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const locale = req.params.locale as string;
  validateLocale(locale);

  await prisma.articleTranslation.delete({ where: { articleId_locale: { articleId: id, locale } } });
  res.json(success(null, '翻译已删除'));
}

// ===== 页面翻译 =====

export async function getPageTranslation(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const locale = req.params.locale as string;
  validateLocale(locale);

  const translation = await prisma.pageTranslation.findUnique({
    where: { pageId_locale: { pageId: id, locale } },
  });

  if (!translation) {
    const page = await prisma.page.findUnique({
      where: { id },
      select: { title: true, content: true, seoTitle: true, seoKeywords: true, seoDesc: true },
    });
    if (!page) throw AppError.notFound('页面不存在');
    res.json(success({ locale, isFallback: true, fallbackLocale: 'zh-CN', ...page }));
    return;
  }

  res.json(success({ ...translation, isFallback: false }));
}

export async function upsertPageTranslation(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const locale = req.params.locale as string;
  validateLocale(locale);

  const page = await prisma.page.findUnique({ where: { id }, select: { id: true } });
  if (!page) throw AppError.notFound('页面不存在');

  const { title, content, seoTitle, seoKeywords, seoDesc } = req.body as Record<string, string | undefined>;

  const translation = await prisma.pageTranslation.upsert({
    where: { pageId_locale: { pageId: id, locale } },
    update: {
      title: title ?? undefined, content: content ?? undefined,
      seoTitle: seoTitle ?? undefined, seoKeywords: seoKeywords ?? undefined, seoDesc: seoDesc ?? undefined,
      updatedAt: new Date(),
    },
    create: {
      pageId: id, locale,
      title: title ?? '', content: content ?? '',
      seoTitle: seoTitle ?? '', seoKeywords: seoKeywords ?? '', seoDesc: seoDesc ?? '',
    },
  });

  await hooks.trigger(HookEvents.PAGE_TRANSLATION_UPDATE, { pageId: id, locale });
  res.json(success(translation, '翻译已保存'));
}

export function getSupportedLocales(_req: Request, res: Response): void {
  res.json(success([...SUPPORTED_LOCALES]));
}
