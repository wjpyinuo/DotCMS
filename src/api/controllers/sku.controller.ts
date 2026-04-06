// 产品SKU控制器
import prisma from '../../database/prisma/client.js';
import { success } from '../../utils/response.js';


import { AppError } from '../../core/app-error.js';
export async function list(req, res, next) {
  try {
    const { articleId } = req.params;
    const skus = await prisma.productSku.findMany({
      where: { articleId },
      orderBy: { sortOrder: 'asc' },
    });
    res.json(success(skus));
  } catch (err) { next(err); }
}

export async function batchUpdate(req, res, next) {
  try {
    const { articleId } = req.params;
    const { skus } = req.body; // [{name, attributes, price, stock, image, skuCode}]

    // 删除旧的
    await prisma.productSku.deleteMany({ where: { articleId } });

    // 创建新的
    const created = [];
    for (let i = 0; i < skus.length; i++) {
      const sku = skus[i];
      const result = await prisma.productSku.create({
        data: {
          articleId,
          name: sku.name,
          skuCode: sku.skuCode || '',
          attributes: JSON.stringify(sku.attributes || {}),
          price: Number(sku.price) || 0,
          stock: Number(sku.stock) || 0,
          image: sku.image || '',
          isActive: sku.isActive !== false,
          sortOrder: i,
        },
      });
      created.push(result);
    }

    res.json(success(created, 'SKU 更新成功'));
  } catch (err) { next(err); }
}

export async function updateStock(req, res, next) {
  try {
    const { id } = req.params;
    const { stock } = req.body;
    const sku = await prisma.productSku.update({
      where: { id },
      data: { stock: Number(stock) },
    });
    res.json(success(sku, '库存更新成功'));
  } catch (err) { next(err); }
}

export async function remove(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.productSku.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}
