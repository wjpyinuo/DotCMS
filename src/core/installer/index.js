// 安装向导 API
import express from 'express';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { checkInstallation, markInstalled } from './check.js';
import { initDefaultConfigs, setConfigs } from '../config.js';
import { generateToken } from '../security/crypto.js';
import { logger } from '../../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../..');

const router = express.Router();

// 安装向导页面
router.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// 安装前检查
router.get('/check', async (req, res) => {
  const installed = await checkInstallation();
  res.json({
    code: 0,
    data: {
      installed,
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      rootDir: ROOT,
    },
  });
});

// 环境检测
router.get('/env', async (req, res) => {
  const checks = [];

  // Node.js 版本
  const nodeVer = parseInt(process.version.slice(1));
  checks.push({
    name: 'Node.js 版本',
    value: process.version,
    status: nodeVer >= 18 ? 'ok' : 'error',
    message: nodeVer >= 18 ? '满足要求' : '需要 Node.js 18+',
  });

  // 目录权限
  const dirs = ['uploads', 'config', 'logs', 'templates'];
  for (const dir of dirs) {
    const dirPath = path.join(ROOT, dir);
    try {
      const { mkdirSync, writeFileSync, unlinkSync, existsSync } = await import('fs');
      if (!existsSync(dirPath)) mkdirSync(dirPath, { recursive: true });
      const testFile = path.join(dirPath, '.write_test');
      writeFileSync(testFile, 'test');
      unlinkSync(testFile);
      checks.push({ name: `目录 ${dir}/`, value: '可写', status: 'ok', message: '权限正常' });
    } catch (err) {
      checks.push({ name: `目录 ${dir}/`, value: '不可写', status: 'error', message: err.message });
    }
  }

  // 内存
  const totalMem = Math.round(process.memoryUsage().heapTotal / 1024 / 1024);
  checks.push({
    name: '可用内存',
    value: `${totalMem}MB`,
    status: totalMem >= 128 ? 'ok' : 'warning',
    message: totalMem >= 128 ? '充足' : '偏低',
  });

  res.json({ code: 0, data: checks });
});

// 执行安装
router.post('/run', async (req, res) => {
  try {
    const installed = await checkInstallation();
    if (installed) {
      return res.status(400).json({ code: 400, message: '系统已安装，请勿重复安装' });
    }

    const {
      siteName = '我的企业网站',
      siteUrl = '',
      dbType = 'sqlite',
      dbUrl = '',
      adminUser = 'admin',
      adminEmail = '',
      adminPassword = '',
      domains = [],
    } = req.body;

    // 验证必填
    if (!adminPassword || adminPassword.length < 6) {
      return res.status(400).json({ code: 400, message: '管理员密码至少6位' });
    }
    if (!adminUser) {
      return res.status(400).json({ code: 400, message: '管理员用户名不能为空' });
    }

    // 1. 配置数据库
    let databaseUrl = dbUrl;
    if (dbType === 'sqlite' || !databaseUrl) {
      databaseUrl = `file:${path.join(ROOT, 'data', 'webbuilder.db')}`;
      const dataDir = path.join(ROOT, 'data');
      const fs = await import('fs');
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    }

    // 写入 .env
    const fs = await import('fs');
    const jwtSecret = generateToken(32);
    const encKey = generateToken(32);
    const envContent = [
      `DATABASE_URL="${databaseUrl}"`,
      `JWT_SECRET="${jwtSecret}"`,
      `ENCRYPTION_KEY="${encKey}"`,
      `PORT=3000`,
      `NODE_ENV=production`,
      `SITE_URL="${siteUrl}"`,
    ].join('\n');
    fs.writeFileSync(path.join(ROOT, '.env'), envContent);

    // 2. 推送数据库
    try {
      execSync('npx prisma generate --schema=src/database/prisma/schema.prisma', {
        cwd: ROOT,
        stdio: 'pipe',
      });
      execSync('npx prisma db push --schema=src/database/prisma/schema.prisma --accept-data-loss', {
        cwd: ROOT,
        stdio: 'pipe',
        env: { ...process.env, DATABASE_URL: databaseUrl },
      });
    } catch (err) {
      logger.error('数据库初始化失败:', err.message);
      return res.status(500).json({ code: 500, message: '数据库初始化失败: ' + err.message });
    }

    // 3. 创建管理员和默认数据
    const prisma = new PrismaClient({
      datasources: { db: { url: databaseUrl } },
    });

    // 默认角色
    const adminRole = await prisma.role.create({
      data: {
        name: '超级管理员',
        description: '系统默认管理员角色，拥有全部权限',
        permissions: JSON.stringify(['*']),
        isSystem: true,
      },
    });

    const memberRole = await prisma.role.create({
      data: {
        name: '普通会员',
        description: '前台注册用户默认角色',
        permissions: JSON.stringify(['article:read', 'product:read', 'comment:create']),
      },
    });

    const editorRole = await prisma.role.create({
      data: {
        name: '编辑',
        description: '可管理文章和评论',
        permissions: JSON.stringify(['article:*', 'page:*', 'category:*', 'tag:*', 'media:*', 'comment:*']),
      },
    });

    // 管理员账号
    const hashedPassword = await bcrypt.hash(adminPassword, 12);
    const admin = await prisma.user.create({
      data: {
        username: adminUser,
        email: adminEmail || `${adminUser}@example.com`,
        password: hashedPassword,
        nickname: '管理员',
        status: 1,
        roleId: adminRole.id,
      },
    });

    // 默认分类
    await prisma.category.createMany({
      data: [
        { name: '公司新闻', slug: 'news', type: 'article', sortOrder: 1 },
        { name: '行业动态', slug: 'industry', type: 'article', sortOrder: 2 },
        { name: '产品中心', slug: 'products', type: 'product', sortOrder: 3 },
        { name: '帮助中心', slug: 'help', type: 'article', sortOrder: 4 },
      ],
    });

    // 默认页面
    await prisma.page.createMany({
      data: [
        {
          title: '首页',
          slug: 'home',
          content: JSON.stringify({ type: 'page', blocks: [] }),
          isHome: true,
          status: 1,
          authorId: admin.id,
        },
        {
          title: '关于我们',
          slug: 'about',
          content: JSON.stringify({ type: 'page', blocks: [] }),
          status: 1,
          authorId: admin.id,
        },
        {
          title: '联系我们',
          slug: 'contact',
          content: JSON.stringify({ type: 'page', blocks: [] }),
          status: 1,
          authorId: admin.id,
        },
      ],
    });

    // 默认导航
    await prisma.navigation.create({
      data: {
        name: '顶部导航',
        location: 'header',
        items: JSON.stringify([
          { label: '首页', url: '/', target: '_self', children: [] },
          { label: '产品中心', url: '/products', target: '_self', children: [] },
          { label: '新闻动态', url: '/news', target: '_self', children: [] },
          { label: '关于我们', url: '/about', target: '_self', children: [] },
          { label: '联系我们', url: '/contact', target: '_self', children: [] },
        ]),
      },
    });

    await prisma.navigation.create({
      data: {
        name: '底部导航',
        location: 'footer',
        items: JSON.stringify([
          { label: '关于我们', url: '/about', target: '_self', children: [] },
          { label: '联系我们', url: '/contact', target: '_self', children: [] },
          { label: '隐私政策', url: '/privacy', target: '_self', children: [] },
          { label: '服务条款', url: '/terms', target: '_self', children: [] },
        ]),
      },
    });

    // 4. 初始化配置
    await initDefaultConfigs();
    await setConfigs({
      'site.name': siteName,
      'site.url': siteUrl,
      'security.jwt_secret': jwtSecret,
      'security.encryption_key': encKey,
    });

    // 5. 域名绑定
    if (domains && domains.length > 0) {
      for (const domain of domains) {
        await prisma.domainBinding.create({
          data: { domain, isMain: domain === domains[0] },
        });
      }
    }

    await prisma.$disconnect();

    // 6. 写安装标记
    await markInstalled({
      siteName,
      adminUser,
      dbType,
    });

    logger.info(`✅ 系统安装成功 - 管理员: ${adminUser}`);

    res.json({
      code: 0,
      message: '安装成功',
      data: {
        siteName,
        adminUrl: '/admin',
        frontendUrl: '/',
      },
    });
  } catch (err) {
    logger.error('安装失败:', err);
    res.status(500).json({ code: 500, message: '安装失败: ' + err.message });
  }
});

export { router as installerRouter };
