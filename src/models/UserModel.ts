/**
 * User Model
 */
import bcrypt from 'bcryptjs';
import { BaseModel } from './BaseModel.js';
import prisma from '../database/prisma/client.js';
import { AppError } from '../core/app-error.js';

export class UserModel extends BaseModel {
  constructor() {
    super('user', '用户');
  }

  /**
   * 登录验证
   */
  async authenticate(username, password) {
    const user = await prisma.user.findFirst({
      where: { OR: [{ username }, { email: username }] },
      include: { role: true },
    });

    if (!user) throw AppError.unauthorized('用户名或密码错误');
    if (user.status === 0) throw AppError.forbidden('账号已被禁用');

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) throw AppError.unauthorized('用户名或密码错误');

    return user;
  }

  /**
   * 创建用户（带密码加密）
   */
  async createUser(data) {
    const { password, ...rest } = data;

    // 检查重名
    const exists = await prisma.user.findFirst({
      where: {
        OR: [
          { username: rest.username },
          ...(rest.email ? [{ email: rest.email }] : []),
        ],
      },
    });
    if (exists) throw AppError.conflict('用户名或邮箱已存在');

    const hashedPassword = await bcrypt.hash(password, 12);
    return this.create({ ...rest, password: hashedPassword });
  }

  /**
   * 修改密码
   */
  async changePassword(userId, oldPassword, newPassword) {
    const user = await this.findOrFail(userId);

    const valid = await bcrypt.compare(oldPassword, user.password);
    if (!valid) throw AppError.badRequest('原密码错误');

    const hashed = await bcrypt.hash(newPassword, 12);
    return this.update(userId, { password: hashed });
  }

  /**
   * 更新登录信息
   */
  async updateLoginInfo(userId, ip) {
    return prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: new Date(), lastLoginIp: ip },
    });
  }

  /**
   * 带事务删除用户（级联处理关联数据）
   */
  async deleteWithRelations(id, transferToUserId = null) {
    return this.transaction([
      prisma.favorite.deleteMany({ where: { userId: id } }),
      prisma.pointsLog.deleteMany({ where: { userId: id } }),
      prisma.message.deleteMany({ where: { userId: id } }),
      prisma.operationLog.deleteMany({ where: { userId: id } }),
      prisma.lotteryDraw.deleteMany({ where: { userId: id } }),
      prisma.lotteryRecord.deleteMany({ where: { userId: id } }),
      prisma.comment.updateMany({ where: { userId: id }, data: { userId: null } }),
      prisma.inquiry.updateMany({ where: { userId: id }, data: { userId: null } }),
      prisma.article.updateMany({
        where: { authorId: id },
        data: { authorId: transferToUserId || id },
      }),
      prisma.user.delete({ where: { id } }),
    ]);
  }

  /**
   * 获取默认角色
   */
  async getDefaultRole() {
    let role = await prisma.role.findFirst({ where: { name: '普通会员' } });
    if (!role) {
      role = await prisma.role.create({
        data: { name: '普通会员', permissions: '[]' },
      });
    }
    return role;
  }
}

export const userModel = new UserModel();
