// 数据验证中间件
import { validationResult, body, param, query } from 'express-validator';

/**
 * 处理验证结果
 */
export function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      code: 400,
      message: errors.array().map(e => e.msg).join('; '),
    });
  }
  next();
}

// ========== 常用验证规则 ==========

// 用户
export const userRules = {
  create: [
    body('username').trim().isLength({ min: 2, max: 30 }).withMessage('用户名2-30个字符'),
    body('email').isEmail().normalizeEmail().withMessage('邮箱格式不正确'),
    body('password').isLength({ min: 6, max: 50 }).withMessage('密码6-50个字符'),
  ],
  login: [
    body('username').trim().notEmpty().withMessage('请输入用户名'),
    body('password').notEmpty().withMessage('请输入密码'),
  ],
  update: [
    body('email').optional().isEmail().normalizeEmail().withMessage('邮箱格式不正确'),
    body('nickname').optional().trim().isLength({ max: 50 }).withMessage('昵称最多50个字符'),
  ],
};

// 文章
export const articleRules = {
  create: [
    body('title').trim().isLength({ min: 1, max: 200 }).withMessage('标题1-200个字符'),
    body('slug').optional().trim().matches(/^[a-z0-9\-]+$/).withMessage('slug只能包含小写字母、数字和连字符'),
    body('content').optional(),
    body('status').optional().isInt({ min: 0, max: 2 }).withMessage('状态值无效'),
  ],
  update: [
    body('title').optional().trim().isLength({ min: 1, max: 200 }).withMessage('标题1-200个字符'),
  ],
};

// 分类
export const categoryRules = {
  create: [
    body('name').trim().isLength({ min: 1, max: 50 }).withMessage('分类名1-50个字符'),
    body('slug').trim().matches(/^[a-z0-9\-]+$/).withMessage('slug只能包含小写字母、数字和连字符'),
  ],
};

// 页面
export const pageRules = {
  create: [
    body('title').trim().isLength({ min: 1, max: 200 }).withMessage('标题1-200个字符'),
    body('slug').trim().matches(/^[a-z0-9\-]+$/).withMessage('slug只能包含小写字母、数字和连字符'),
  ],
};

// 分页
export const paginationRules = [
  query('page').optional().isInt({ min: 1 }).withMessage('页码必须为正整数'),
  query('pageSize').optional().isInt({ min: 1, max: 100 }).withMessage('每页数量1-100'),
];

// ID 参数
export const idParam = [
  param('id').notEmpty().withMessage('缺少ID参数'),
];

export { body, param, query, validationResult };
