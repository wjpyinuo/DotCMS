// 自定义内容模型控制器
import prisma from '../../database/prisma/client.js';
import { success, paginate } from '../../utils/response.js';


import { AppError } from '../../core/app-error.js';
// ========== 内容模型 ==========

export async function listModels(req, res, next) {
  try {
    const models = await prisma.contentModel.findMany({
      include: {
        fields: { orderBy: { sortOrder: 'asc' } },
        _count: { select: { entries: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(success(models));
  } catch (err) { next(err); }
}

export async function createModel(req, res, next) {
  try {
    const { name, slug, description = '', icon = 'document' } = req.body;
    const model = await prisma.contentModel.create({
      data: { name, slug, description, icon },
    });
    res.status(201).json(success(model, '模型创建成功'));
  } catch (err) { next(err); }
}

export async function updateModel(req, res, next) {
  try {
    const { id } = req.params;
    const { name, slug, description, icon } = req.body;
    const data = {};
    if (name !== undefined) data.name = name;
    if (slug !== undefined) data.slug = slug;
    if (description !== undefined) data.description = description;
    if (icon !== undefined) data.icon = icon;

    const model = await prisma.contentModel.update({ where: { id }, data });
    res.json(success(model, '更新成功'));
  } catch (err) { next(err); }
}

export async function removeModel(req, res, next) {
  try {
    const { id } = req.params;
    const model = await prisma.contentModel.findUnique({ where: { id } });
    if (model?.isSystem) {
      throw AppError.badRequest('系统模型不能删除');
    }
    await prisma.contentModel.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}

// ========== 自定义字段 ==========

export async function listFields(req, res, next) {
  try {
    const { modelId } = req.params;
    const fields = await prisma.customField.findMany({
      where: { modelId },
      orderBy: { sortOrder: 'asc' },
    });
    res.json(success(fields));
  } catch (err) { next(err); }
}

export async function createField(req, res, next) {
  try {
    const { modelId } = req.params;
    const { name, label, type = 'text', options = [], default: defaultValue = '', required = false, placeholder = '', group = 'default', sortOrder = 0 } = req.body;

    const field = await prisma.customField.create({
      data: {
        modelId,
        name,
        label,
        type,
        options: JSON.stringify(options),
        default: defaultValue,
        required: Boolean(required),
        placeholder,
        group,
        sortOrder: Number(sortOrder),
      },
    });

    res.status(201).json(success(field, '字段创建成功'));
  } catch (err) { next(err); }
}

export async function batchUpdateFields(req, res, next) {
  try {
    const { modelId } = req.params;
    const { fields } = req.body; // [{name, label, type, options, ...}]

    // 删除旧字段
    await prisma.customField.deleteMany({ where: { modelId } });

    // 创建新字段
    const created = [];
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i];
      const result = await prisma.customField.create({
        data: {
          modelId,
          name: f.name,
          label: f.label,
          type: f.type || 'text',
          options: JSON.stringify(f.options || []),
          default: f.default || '',
          required: Boolean(f.required),
          placeholder: f.placeholder || '',
          group: f.group || 'default',
          sortOrder: i,
        },
      });
      created.push(result);
    }

    res.json(success(created, '字段更新成功'));
  } catch (err) { next(err); }
}

export async function removeField(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.customField.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}

// ========== 内容条目 ==========

export async function listEntries(req, res, next) {
  try {
    const { modelId } = req.params;
    const { page = 1, pageSize = 20, keyword, status } = req.query;
    const where = { modelId };
    if (keyword) where.title = { contains: keyword };
    if (status !== undefined) where.status = Number(status);

    const [list, total] = await Promise.all([
      prisma.contentEntry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.contentEntry.count({ where }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

export async function createEntry(req, res, next) {
  try {
    const { modelId } = req.params;
    const { title, slug = '', data = {}, status = 1, sortOrder = 0 } = req.body;

    const entry = await prisma.contentEntry.create({
      data: {
        modelId,
        title,
        slug,
        data: JSON.stringify(data),
        status: Number(status),
        sortOrder: Number(sortOrder),
        authorId: req.user?.id || '',
      },
    });

    res.status(201).json(success(entry, '创建成功'));
  } catch (err) { next(err); }
}

export async function updateEntry(req, res, next) {
  try {
    const { id } = req.params;
    const { title, slug, data, status, sortOrder } = req.body;
    const updateData = {};
    if (title !== undefined) updateData.title = title;
    if (slug !== undefined) updateData.slug = slug;
    if (data !== undefined) updateData.data = JSON.stringify(data);
    if (status !== undefined) updateData.status = Number(status);
    if (sortOrder !== undefined) updateData.sortOrder = Number(sortOrder);

    const entry = await prisma.contentEntry.update({ where: { id }, data: updateData });
    res.json(success(entry, '更新成功'));
  } catch (err) { next(err); }
}

export async function removeEntry(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.contentEntry.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}
