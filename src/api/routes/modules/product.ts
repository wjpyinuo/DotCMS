/**
 * 产品属性 & SKU & 自定义模型路由
 * 路径相对于 /api
 */
import { Router } from 'express';
import { authGuard, requirePermission } from '../../middleware/auth.js';
import * as productAttr from '../../controllers/productAttr.controller.js';
import * as sku from '../../controllers/sku.controller.js';
import * as customModel from '../../controllers/customModel.controller.js';

const router = Router();

// ---- 产品属性 ----
router.get('/product-attributes', productAttr.list);
router.post('/product-attributes', authGuard, requirePermission('product:manage'), productAttr.create);
router.put('/product-attributes/:id', authGuard, requirePermission('product:manage'), productAttr.update);
router.delete('/product-attributes/:id', authGuard, requirePermission('product:manage'), productAttr.remove);

// ---- 产品SKU ----
router.get('/products/:articleId/skus', sku.list);
router.put('/products/:articleId/skus', authGuard, requirePermission('product:manage'), sku.batchUpdate);
router.put('/products/skus/:id/stock', authGuard, requirePermission('product:manage'), sku.updateStock);
router.delete('/products/skus/:id', authGuard, requirePermission('product:manage'), sku.remove);

// ---- 自定义内容模型 ----
router.get('/content-models', authGuard, requirePermission('model:manage'), customModel.listModels);
router.post('/content-models', authGuard, requirePermission('model:manage'), customModel.createModel);
router.put('/content-models/:id', authGuard, requirePermission('model:manage'), customModel.updateModel);
router.delete('/content-models/:id', authGuard, requirePermission('model:manage'), customModel.removeModel);
router.get('/content-models/:modelId/fields', authGuard, requirePermission('model:manage'), customModel.listFields);
router.post('/content-models/:modelId/fields', authGuard, requirePermission('model:manage'), customModel.createField);
router.put('/content-models/:modelId/fields/batch', authGuard, requirePermission('model:manage'), customModel.batchUpdateFields);
router.delete('/content-models/fields/:id', authGuard, requirePermission('model:manage'), customModel.removeField);
router.get('/content-models/:modelId/entries', authGuard, customModel.listEntries);
router.post('/content-models/:modelId/entries', authGuard, customModel.createEntry);
router.put('/content-entries/:id', authGuard, customModel.updateEntry);
router.delete('/content-entries/:id', authGuard, customModel.removeEntry);

export default router;
