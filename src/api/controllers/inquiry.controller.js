// 询价控制器
import prisma from '../../database/prisma/client.js';
import { success, paginate } from '../../utils/response.js';


/**
 * 提交询价（前台）
 */
export async function create(req, res, next) {
  try {
    const { name, phone, email, company, content, articleId, attachments = [] } = req.body;

    if (!name || !content) {
      return res.status(400).json({ code: 400, message: '联系人和询价内容必填' });
    }

    // 获取关联产品标题
    let articleTitle = '';
    if (articleId) {
      const article = await prisma.article.findUnique({
        where: { id: articleId },
        select: { title: true },
      });
      articleTitle = article?.title || '';
    }

    const inquiry = await prisma.inquiry.create({
      data: {
        name,
        phone: phone || '',
        email: email || '',
        company: company || '',
        content,
        articleId: articleId || '',
        articleTitle,
        attachments: JSON.stringify(attachments),
        ip: req.ip,
        userId: req.user?.id,
      },
    });

    // TODO: 发送邮件通知管理员

    res.status(201).json(success(inquiry, '询价提交成功，我们会尽快联系您'));
  } catch (err) { next(err); }
}

/**
 * 询价列表（后台）
 */
export async function list(req, res, next) {
  try {
    const { page = 1, pageSize = 20, status, keyword } = req.query;
    const where = {};
    if (status !== undefined) where.status = Number(status);
    if (keyword) {
      where.OR = [
        { name: { contains: keyword } },
        { phone: { contains: keyword } },
        { company: { contains: keyword } },
        { content: { contains: keyword } },
      ];
    }

    const [list, total] = await Promise.all([
      prisma.inquiry.findMany({
        where,
        include: { user: { select: { id: true, nickname: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.inquiry.count({ where }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 询价详情
 */
export async function detail(req, res, next) {
  try {
    const { id } = req.params;
    const inquiry = await prisma.inquiry.findUnique({ where: { id } });
    if (!inquiry) return res.status(404).json({ code: 404, message: '询价不存在' });

    // 标记已读
    if (inquiry.status === 0) {
      await prisma.inquiry.update({ where: { id }, data: { status: 1 } });
    }

    res.json(success(inquiry));
  } catch (err) { next(err); }
}

/**
 * 回复询价
 */
export async function reply(req, res, next) {
  try {
    const { id } = req.params;
    const { reply: replyContent } = req.body;

    const inquiry = await prisma.inquiry.update({
      where: { id },
      data: {
        reply: replyContent,
        status: 2,
      },
    });

    // TODO: 发送邮件通知客户

    res.json(success(inquiry, '回复成功'));
  } catch (err) { next(err); }
}

/**
 * 删除询价
 */
export async function remove(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.inquiry.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}

/**
 * 我的询价（前台用户）
 */
export async function myInquiries(req, res, next) {
  try {
    const { page = 1, pageSize = 20 } = req.query;
    const where = { userId: req.user.id };

    const [list, total] = await Promise.all([
      prisma.inquiry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.inquiry.count({ where }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}
