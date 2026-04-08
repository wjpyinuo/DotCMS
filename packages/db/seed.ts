/**
 * 种子数据 — 初始化系统默认数据
 */
import bcrypt from 'bcrypt'
import prisma from './index.js'

async function seed() {
  console.log('🌱 写入种子数据...')

  // 角色
  const adminRole = await prisma.role.upsert({
    where: { name: '超级管理员' },
    update: {},
    create: { name: '超级管理员', slug: 'super-admin', permissions: JSON.stringify(['*']), isSystem: true },
  })
  await prisma.role.upsert({
    where: { name: '普通会员' },
    update: {},
    create: { name: '普通会员', slug: 'member', permissions: '[]' },
  })
  await prisma.role.upsert({
    where: { name: '编辑' },
    update: {},
    create: { name: '编辑', slug: 'editor', permissions: JSON.stringify(['article:*', 'page:*', 'category:*', 'tag:*', 'media:*', 'comment:*']) },
  })

  // 管理员
  const exists = await prisma.user.findFirst({ where: { username: 'admin' } })
  if (!exists) {
    await prisma.user.create({
      data: { username: 'admin', password: await bcrypt.hash('admin123', 12), nickname: '管理员', email: 'admin@dotcms.dev', roleId: adminRole.id },
    })
    console.log('   管理员: admin / admin123 ⚠️ 请立即修改密码！')
  }

  // 导航
  if (!(await prisma.navigation.findFirst({ where: { location: 'header' } }))) {
    await prisma.navigation.create({
      data: { name: '顶部导航', location: 'header', items: JSON.stringify([
        { label: '首页', url: '/' }, { label: '文章', url: '/articles' }, { label: '产品', url: '/products' },
        { label: '关于我们', url: '/pages/about' }, { label: '联系我们', url: '/pages/contact' },
      ]) },
    })
  }
  if (!(await prisma.navigation.findFirst({ where: { location: 'footer' } }))) {
    await prisma.navigation.create({
      data: { name: '底部导航', location: 'footer', items: JSON.stringify([
        { label: '首页', url: '/' }, { label: '隐私政策', url: '/pages/privacy' }, { label: '服务条款', url: '/pages/terms' },
      ]) },
    })
  }

  // 配置
  for (const [key, value, group] of [
    ['site.name', 'DotCMS', 'site'], ['site.timezone', 'Asia/Shanghai', 'site'],
    ['theme.active', 'default', 'theme'], ['member.enable_register', '1', 'member'],
    ['seo.title_suffix', ' - DotCMS', 'seo'],
  ]) {
    await prisma.systemConfig.upsert({ where: { key }, update: {}, create: { key, value, group } })
  }

  // 示例数据
  if ((await prisma.article.count()) === 0) {
    const admin = await prisma.user.findFirst({ where: { username: 'admin' } })!
    const cat = await prisma.category.create({ data: { name: '未分类', slug: 'uncategorized', type: 'article' } })
    await prisma.article.create({
      data: { title: '欢迎使用 DotCMS', slug: 'welcome', excerpt: '这是您的第一篇文章', content: '<h2>欢迎</h2><p>开始创作吧！</p>', status: 1, isTop: true, categoryId: cat.id, authorId: admin!.id },
    })
    await prisma.page.createMany({
      data: [
        { title: '关于我们', slug: 'about', content: '<h2>关于我们</h2>', status: 1 },
        { title: '联系我们', slug: 'contact', content: '<h2>联系我们</h2>', status: 1 },
      ],
    })
  }

  console.log('✅ 种子数据写入完成')
}

seed().catch(console.error).finally(() => prisma.$disconnect())
