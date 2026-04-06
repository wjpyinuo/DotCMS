// 收藏控制器
import prisma from '../../database/prisma/client.js';
import { success, paginate } from '../../utils/response.js';


import { AppError } from '../../core/app-error.js';
/**
 * 收藏/取消收藏
 */
export async function toggle(req, res, next) {
  try {
    const { articleId } = req.body;
    const userId = req.user.id;

    const existing = await prisma.favorite.findUnique({
      where: { userId_articleId: { userId, articleId } },
    });

    if (existing) {
      await prisma.favorite.delete({ where: { id: existing.id } });
      res.json(success({ favorited: false }, '已取消收藏'));
    } else {
      await prisma.favorite.create({ data: { userId, articleId } });
      res.json(success({ favorited: true }, '收藏成功'));
    }
  } catch (err) { next(err); }
}

/**
 * 我的收藏列表
 */
export async function myFavorites(req, res, next) {
  try {
    const { page = 1, pageSize = 20 } = req.query;
    const where = { userId: req.user.id };

    const [list, total] = await Promise.all([
      prisma.favorite.findMany({
        where,
        include: {
          article: {
            select: { id: true, title: true, slug: true, cover: true, excerpt: true, createdAt: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.favorite.count({ where }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 检查是否已收藏
 */
export async function check(req, res, next) {
  try {
    const { articleId } = req.params;
    if (!req.user) return res.json(success({ favorited: false }));

    const existing = await prisma.favorite.findUnique({
      where: { userId_articleId: { userId: req.user.id, articleId } },
    });

    res.json(success({ favorited: !!existing }));
  } catch (err) { next(err); }
}
