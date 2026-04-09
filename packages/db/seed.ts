/**
 * 种子数据 — 初始化系统默认数据
 *
 * S4: 新增权限表种子数据
 */
import bcrypt from 'bcrypt'
import prisma from './index.js'

// 默认权限定义（与路由 requirePermission() 调用严格对齐）
const DEFAULT_PERMISSIONS: Array<{ resource: string; action: string; label: string }> = [
  // 文章
  { resource: 'article', action: 'create', label: '文章-创建' },
  { resource: 'article', action: 'read', label: '文章-查看' },
  { resource: 'article', action: 'update', label: '文章-编辑' },
  { resource: 'article', action: 'delete', label: '文章-删除' },
  // 页面
  { resource: 'page', action: 'create', label: '页面-创建' },
  { resource: 'page', action: 'update', label: '页面-编辑' },
  { resource: 'page', action: 'delete', label: '页面-删除' },
  // 分类
  { resource: 'category', action: 'create', label: '分类-创建' },
  { resource: 'category', action: 'read', label: '分类-查看' },
  { resource: 'category', action: 'update', label: '分类-编辑' },
  { resource: 'category', action: 'delete', label: '分类-删除' },
  // 标签
  { resource: 'tag', action: 'create', label: '标签-创建' },
  { resource: 'tag', action: 'delete', label: '标签-删除' },
  // 媒体
  { resource: 'media', action: 'delete', label: '媒体-删除' },
  // 评论（manage = CRUD 全权限）
  { resource: 'comment', action: 'manage', label: '评论-管理' },
  // 用户
  { resource: 'user', action: 'create', label: '用户-创建' },
  { resource: 'user', action: 'read', label: '用户-查看' },
  { resource: 'user', action: 'update', label: '用户-编辑' },
  { resource: 'user', action: 'delete', label: '用户-删除' },
  // 角色
  { resource: 'role', action: 'write', label: '角色-编辑' },
  { resource: 'role', action: 'delete', label: '角色-删除' },
  // 系统
  { resource: 'config', action: 'manage', label: '系统配置-管理' },
  { resource: 'log', action: 'view', label: '日志-查看' },
  { resource: 'navigation', action: 'manage', label: '导航-管理' },
  { resource: 'link', action: 'manage', label: '友链-管理' },
  { resource: 'form', action: 'manage', label: '表单-管理' },
  { resource: 'inquiry', action: 'manage', label: '询盘-管理' },
  { resource: 'seo', action: 'manage', label: 'SEO-管理' },
  // 产品
  { resource: 'product', action: 'manage', label: '产品-管理' },
  // 扩展功能
  { resource: 'customer-service', action: 'manage', label: '客服-管理' },
  { resource: 'lottery', action: 'manage', label: '抽奖-管理' },
  { resource: 'model', action: 'manage', label: '自定义模型-管理' },
  { resource: 'plugin', action: 'manage', label: '插件-管理' },
  { resource: 'import-export', action: 'manage', label: '导入导出' },
  { resource: 'translation', action: 'manage', label: '翻译-管理' },
  { resource: 'revision', action: 'manage', label: '版本管理' },
  { resource: 'dashboard', action: 'read', label: '仪表盘-查看' },
]

async function seedPermissions() {
  console.log('🔐 初始化权限...')

  // 写入权限定义
  for (const perm of DEFAULT_PERMISSIONS) {
    await prisma.permission.upsert({
      where: { resource_action: { resource: perm.resource, action: perm.action } },
      update: { label: perm.label },
      create: perm,
    })
  }

  // 获取所有权限 ID
  const allPerms = await prisma.permission.findMany()
  const permMap = new Map(allPerms.map(p => [`${p.resource}:${p.action}`, p.id]))

  // 超级管理员：全部权限
  const superAdmin = await prisma.role.findUnique({ where: { slug: 'super-admin' } })
  if (superAdmin) {
    for (const perm of allPerms) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: superAdmin.id, permissionId: perm.id } },
        update: {},
        create: { roleId: superAdmin.id, permissionId: perm.id },
      })
    }
  }

  // 编辑：文章/页面/分类/标签/媒体/评论的 CRUD
  const editor = await prisma.role.findUnique({ where: { slug: 'editor' } })
  if (editor) {
    const editorResources = ['article', 'page', 'category', 'tag', 'media', 'comment']
    const editorPerms = allPerms.filter(p => editorResources.includes(p.resource))
    for (const perm of editorPerms) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: editor.id, permissionId: perm.id } },
        update: {},
        create: { roleId: editor.id, permissionId: perm.id },
      })
    }
  }

  console.log(`   已初始化 ${allPerms.length} 个权限`)
}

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

  // S4: 权限种子
  await seedPermissions()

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
