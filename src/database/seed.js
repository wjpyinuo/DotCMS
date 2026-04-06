// 初始种子数据
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function seed() {
  console.log('🌱 写入种子数据...');

  // 默认角色
  const adminRole = await prisma.role.upsert({
    where: { name: '超级管理员' },
    update: {},
    create: {
      name: '超级管理员',
      description: '系统管理员，拥有全部权限',
      permissions: '["*"]',
      isSystem: true,
    },
  });

  await prisma.role.upsert({
    where: { name: '普通会员' },
    update: {},
    create: {
      name: '普通会员',
      description: '前台注册会员',
      permissions: '[]',
    },
  });

  // 默认管理员账号
  const adminExists = await prisma.user.findFirst({ where: { username: 'admin' } });
  if (!adminExists) {
    await prisma.user.create({
      data: {
        username: 'admin',
        email: 'admin@qidot.dev',
        password: await bcrypt.hash('admin123', 12),
        nickname: '管理员',
        status: 1,
        roleId: adminRole.id,
      },
    });
    console.log('   管理员账号已创建（默认密码：admin123，部署后请立即修改！）');
  }

  // 默认导航
  const headerNav = await prisma.navigation.findFirst({ where: { location: 'header' } });
  if (!headerNav) {
    await prisma.navigation.create({
      data: {
        name: '顶部导航',
        location: 'header',
        items: JSON.stringify([
          { label: '首页', url: '/', target: '_self' },
          { label: '文章', url: '/articles', target: '_self' },
          { label: '产品', url: '/products', target: '_self' },
          { label: '关于我们', url: '/pages/about', target: '_self' },
          { label: '联系我们', url: '/pages/contact', target: '_self' },
        ]),
      },
    });
  }

  const footerNav = await prisma.navigation.findFirst({ where: { location: 'footer' } });
  if (!footerNav) {
    await prisma.navigation.create({
      data: {
        name: '底部导航',
        location: 'footer',
        items: JSON.stringify([
          { label: '首页', url: '/', target: '_self' },
          { label: '隐私政策', url: '/pages/privacy', target: '_self' },
          { label: '服务条款', url: '/pages/terms', target: '_self' },
        ]),
      },
    });
  }

  // 默认系统配置
  const configs = [
    ['site.name', '奇点全站', 'general'],
    ['site.url', 'http://localhost:3000', 'general'],
    ['site.logo', '', 'general'],
    ['site.icp', '', 'general'],
    ['site.copyright', '© 2026 奇点全站 All Rights Reserved', 'general'],
    ['theme.active', 'default', 'theme'],
    ['member.enable_register', '1', 'member'],
    ['member.default_role', 'member', 'member'],
  ];

  for (const [key, value, group] of configs) {
    await prisma.systemConfig.upsert({
      where: { key },
      update: {},
      create: { key, value, group },
    });
  }

  // 示例文章
  const articleCount = await prisma.article.count();
  if (articleCount === 0) {
    const admin = await prisma.user.findFirst({ where: { username: 'admin' } });
    const category = await prisma.category.create({
      data: { name: '未分类', slug: 'uncategorized', type: 'article' },
    });

    await prisma.article.create({
      data: {
        title: '欢迎使用奇点全站 CMS',
        slug: 'welcome',
        excerpt: '这是您的第一篇文章，编辑或删除后开始创作吧！',
        content: '<h2>欢迎使用奇点全站 WebBuilder CMS</h2><p>这是一套企业级智能建站系统，支持：</p><ul><li>📝 内容管理（文章/页面/分类/标签）</li><li>🛍️ 产品系统（多级分类/SKU/属性筛选）</li><li>👤 会员系统（注册登录/等级积分）</li><li>🎨 模板系统（行业模板热切换）</li><li>🔒 安全模块（AES加密/域名绑定）</li></ul><p>登录后台开始管理您的网站吧！</p>',
        status: 1,
        isTop: true,
        categoryId: category.id,
        authorId: admin.id,
      },
    });

    // 示例页面
    await prisma.page.create({
      data: {
        title: '关于我们',
        slug: 'about',
        content: '<h2>关于我们</h2><p>这里可以填写公司介绍、团队信息等内容。</p>',
        status: 1,
        authorId: admin.id,
      },
    });

    await prisma.page.create({
      data: {
        title: '联系我们',
        slug: 'contact',
        content: '<h2>联系我们</h2><p>电话：400-xxx-xxxx</p><p>邮箱：contact@example.com</p><p>地址：xxx</p>',
        status: 1,
        authorId: admin.id,
      },
    });
  }

  console.log('✅ 种子数据写入完成');
}

seed()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
