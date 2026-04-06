// 页面控制器
import prisma from '../../database/prisma/client.js';
import { success, paginate } from '../../utils/response.js';


import { AppError } from '../../core/app-error.js';
export async function list(req, res, next) {
  try {
    const { page = 1, pageSize = 20, keyword, status } = req.query;
    const where = {};
    if (keyword) where.title = { contains: keyword };
    if (status !== undefined) where.status = Number(status);

    const [list, total] = await Promise.all([
      prisma.page.findMany({
        where,
        include: { author: { select: { id: true, nickname: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.page.count({ where }),
    ]);
    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

export async function detail(req, res, next) {
  try {
    const { id } = req.params;
    const page = await prisma.page.findFirst({
      where: { OR: [{ id }, { slug: id }] },
      include: { author: { select: { id: true, nickname: true } } },
    });
    if (!page) throw AppError.notFound('页面不存在');
    res.json(success(page));
  } catch (err) { next(err); }
}

export async function create(req, res, next) {
  try {
    const { title, slug, content = '', template = 'default', status = 0, isHome = false, seoTitle = '', seoKeywords = '', seoDesc = '' } = req.body;

    if (isHome) {
      await prisma.page.updateMany({ where: { isHome: true }, data: { isHome: false } });
    }

    const page = await prisma.page.create({
      data: {
        title, slug, content, template,
        status: Number(status), isHome: Boolean(isHome),
        seoTitle, seoKeywords, seoDesc,
        authorId: req.user.id,
      },
    });
    res.status(201).json(success(page, '创建成功'));
  } catch (err) { next(err); }
}

export async function update(req, res, next) {
  try {
    const { id } = req.params;
    const { title, slug, content, template, status, isHome, seoTitle, seoKeywords, seoDesc } = req.body;
    const data = {};
    if (title !== undefined) data.title = title;
    if (slug !== undefined) data.slug = slug;
    if (content !== undefined) data.content = content;
    if (template !== undefined) data.template = template;
    if (status !== undefined) data.status = Number(status);
    if (seoTitle !== undefined) data.seoTitle = seoTitle;
    if (seoKeywords !== undefined) data.seoKeywords = seoKeywords;
    if (seoDesc !== undefined) data.seoDesc = seoDesc;

    if (isHome !== undefined && isHome) {
      await prisma.page.updateMany({ where: { isHome: true }, data: { isHome: false } });
      data.isHome = true;
    }

    const page = await prisma.page.update({ where: { id }, data });
    res.json(success(page, '更新成功'));
  } catch (err) { next(err); }
}

export async function remove(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.page.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}
