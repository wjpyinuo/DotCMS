/**
 * 请求校验中间件
 * 基于 express-validator，统一参数校验逻辑
 */
import { body, param, query, validationResult } from 'express-validator';
import { AppError } from '../../core/app-error.js';
import type { Request, Response, NextFunction, RequestHandler } from 'express';

/**
 * 校验结果处理 — 不通过则抛出统一错误
 */
export function validate(req: Request, _res: Response, next: NextFunction): void {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw AppError.validation(
      errors.array().map((e) => ({
        field: e.path,
        message: e.msg,
        value: e.value,
      })),
    );
  }
  next();
}

// ---- 通用校验规则 ----

export const paginationRules: RequestHandler[] = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('pageSize').optional().isInt({ min: 1, max: 100 }).toInt(),
];

// ---- 用户相关 ----

export const userRules = {
  create: [
    body('username')
      .trim()
      .notEmpty()
      .withMessage('用户名不能为空')
      .isLength({ min: 3, max: 30 })
      .withMessage('用户名 3-30 个字符')
      .matches(/^[a-zA-Z0-9_-]+$/)
      .withMessage('用户名只能包含字母、数字、下划线、横线'),
    body('password')
      .isLength({ min: 8 })
      .withMessage('密码至少 8 位')
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
      .withMessage('密码必须包含大小写字母和数字'),
    body('email').optional().isEmail().withMessage('邮箱格式不正确'),
  ] as RequestHandler[],
  login: [
    body('username').trim().notEmpty().withMessage('用户名不能为空'),
    body('password').notEmpty().withMessage('密码不能为空'),
  ] as RequestHandler[],
};

// ---- 文章相关 ----

export const articleRules = {
  create: [
    body('title').trim().notEmpty().withMessage('标题不能为空').isLength({ max: 200 }).withMessage('标题最多 200 字'),
    body('content').optional().isLength({ max: 500000 }).withMessage('内容过长'),
    body('status').optional().isIn([0, 1]).withMessage('状态值无效'),
    body('categoryId').optional().isString(),
  ] as RequestHandler[],
};

// ---- 分类相关 ----

export const categoryRules = {
  create: [
    body('name').trim().notEmpty().withMessage('分类名称不能为空'),
    body('slug').optional().trim().matches(/^[a-z0-9-]+$/).withMessage('slug 只能包含小写字母、数字、横线'),
    body('type').optional().isIn(['article', 'product']).withMessage('类型无效'),
  ] as RequestHandler[],
};

// ---- 页面相关 ----

export const pageRules = {
  create: [
    body('title').trim().notEmpty().withMessage('标题不能为空'),
    body('slug').optional().trim().matches(/^[a-z0-9-]+$/).withMessage('slug 只能包含小写字母、数字、横线'),
  ] as RequestHandler[],
};
