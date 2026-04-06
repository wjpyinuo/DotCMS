// 评论控制器
import prisma from '../../database/prisma/client.js';
import { success, paginate } from '../../utils/response.js';


import { AppError } from '../../core/app-error.js';
/**
 * 获取文章评论（前台，只返回已通过的）
 */
export async function listByArticle(req, res, next) {
  try {
    const { articleId } = req.params;
    const { page = 1, pageSize = 20 } = req.query;

    const where = { articleId, status: 1 };

    const [list, total] = await Promise.all([
      prisma.comment.findMany({
        where,
        include: {
          user: { select: { id: true, nickname: true, avatar: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.comment.count({ where }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 获取所有评论（后台）
 */
export async function listAll(req, res, next) {
  try {
    const { page = 1, pageSize = 20, status, keyword } = req.query;
    const where = {};
    if (status !== undefined) where.status = Number(status);
    if (keyword) where.content = { contains: keyword };

    const [list, total] = await Promise.all([
      prisma.comment.findMany({
        where,
        include: {
          user: { select: { id: true, nickname: true, avatar: true } },
          article: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.comment.count({ where }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 创建评论
 */
export async function create(req, res, next) {
  try {
    const { articleId, content, author, email, parentId } = req.body;

    if (!content || !content.trim()) {
      throw AppError.badRequest('评论内容不能为空');
    }

    const comment = await prisma.comment.create({
      data: {
        articleId,
        content: content.trim(),
        author: req.user?.nickname || author || '匿名',
        email: email || req.user?.email || '',
        ip: req.ip,
        parentId: parentId || null,
        userId: req.user?.id,
        status: 0, // 待审
      },
    });

    res.status(201).json(success(comment, '评论提交成功，等待审核'));
  } catch (err) { next(err); }
}

/**
 * 审核评论
 */
export async function review(req, res, next) {
  try {
    const { id } = req.params;
    const { status } = req.body; // 1=通过 -1=拒绝

    const comment = await prisma.comment.update({
      where: { id },
      data: { status: Number(status) },
    });

    res.json(success(comment, status === 1 ? '已通过' : '已拒绝'));
  } catch (err) { next(err); }
}

/**
 * 删除评论
 */
export async function remove(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.comment.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}

/**
 * 批量审核
 */
export async function batchReview(req, res, next) {
  try {
    const { ids, status } = req.body;
    await prisma.comment.updateMany({
      where: { id: { in: ids } },
      data: { status: Number(status) },
    });
    res.json(success(null, '批量操作成功'));
  } catch (err) { next(err); }
}
