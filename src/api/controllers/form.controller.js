// 表单构建器控制器
import prisma from '../../database/prisma/client.js';
import { success, paginate } from '../../utils/response.js';


/**
 * 获取所有表单（后台）
 */
export async function list(req, res, next) {
  try {
    const forms = await prisma.form.findMany({
      include: { _count: { select: { submissions: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(success(forms));
  } catch (err) { next(err); }
}

/**
 * 获取表单详情
 */
export async function detail(req, res, next) {
  try {
    const { id } = req.params;
    const form = await prisma.form.findFirst({
      where: { OR: [{ id }, { slug: id }] },
      include: { _count: { select: { submissions: true } } },
    });
    if (!form) return res.status(404).json({ code: 404, message: '表单不存在' });
    res.json(success(form));
  } catch (err) { next(err); }
}

/**
 * 创建表单
 */
export async function create(req, res, next) {
  try {
    const { name, slug, description = '', fields = [], settings = {} } = req.body;

    const form = await prisma.form.create({
      data: {
        name,
        slug: slug || name.toLowerCase().replace(/\s+/g, '-'),
        description,
        fields: JSON.stringify(fields),
        settings: JSON.stringify(settings),
      },
    });

    res.status(201).json(success(form, '创建成功'));
  } catch (err) { next(err); }
}

/**
 * 更新表单
 */
export async function update(req, res, next) {
  try {
    const { id } = req.params;
    const { name, slug, description, fields, settings, isActive } = req.body;
    const data = {};
    if (name !== undefined) data.name = name;
    if (slug !== undefined) data.slug = slug;
    if (description !== undefined) data.description = description;
    if (fields !== undefined) data.fields = JSON.stringify(fields);
    if (settings !== undefined) data.settings = JSON.stringify(settings);
    if (isActive !== undefined) data.isActive = Boolean(isActive);

    const form = await prisma.form.update({ where: { id }, data });
    res.json(success(form, '更新成功'));
  } catch (err) { next(err); }
}

/**
 * 删除表单
 */
export async function remove(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.form.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}

/**
 * 提交表单（前台）
 */
export async function submit(req, res, next) {
  try {
    const { slug } = req.params;
    const data = req.body;

    const form = await prisma.form.findUnique({ where: { slug } });
    if (!form) return res.status(404).json({ code: 404, message: '表单不存在' });
    if (!form.isActive) return res.status(400).json({ code: 400, message: '表单已关闭' });

    // 验证必填字段
    let fields, settings;
    try {
      fields = JSON.parse(form.fields);
      settings = JSON.parse(form.settings);
    } catch {
      return res.status(500).json({ code: 500, message: '表单配置异常' });
    }
    const errors = [];

    for (const field of fields) {
      if (field.required && (!data[field.name] || !data[field.name].toString().trim())) {
        errors.push(`${field.label}不能为空`);
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({ code: 400, message: errors.join('; ') });
    }

    const submission = await prisma.formSubmission.create({
      data: {
        formId: form.id,
        data: JSON.stringify(data),
        ip: req.ip,
      },
    });

    // TODO: 发送邮件通知

    const successMsg = settings.successMessage || '提交成功，感谢您的反馈！';
    res.status(201).json(success(submission, successMsg));
  } catch (err) { next(err); }
}

/**
 * 获取表单提交记录
 */
export async function submissions(req, res, next) {
  try {
    const { id } = req.params;
    const { page = 1, pageSize = 20, status } = req.query;
    const where = { formId: id };
    if (status !== undefined) where.status = Number(status);

    const [list, total] = await Promise.all([
      prisma.formSubmission.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.formSubmission.count({ where }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 标记提交已读
 */
export async function markRead(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.formSubmission.update({
      where: { id },
      data: { status: 1 },
    });
    res.json(success(null, '已标记已读'));
  } catch (err) { next(err); }
}

/**
 * 导出提交数据为 JSON
 */
export async function exportSubmissions(req, res, next) {
  try {
    const { id } = req.params;
    const submissions = await prisma.formSubmission.findMany({
      where: { formId: id },
      orderBy: { createdAt: 'desc' },
    });

    const data = submissions.map(s => ({
      ...JSON.parse(s.data),
      提交时间: s.createdAt.toISOString(),
      IP: s.ip,
    }));

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename=form-${id}-export.json`);
    res.json(data);
  } catch (err) { next(err); }
}
