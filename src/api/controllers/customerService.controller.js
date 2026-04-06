// 客服控制器 - 在线客服 + AI自动回复
import prisma from '../../database/prisma/client.js';
import { success, paginate } from '../../utils/response.js';
import { generateReply, getAvailableProviders } from '../../services/ai.service.js';
import { logger } from '../../utils/logger.js';

// 操作日志记录
async function logAction(userId, action, detail, ip) {
  try {
    await prisma.operationLog.create({
      data: { userId, action, module: 'customer_service', detail, ip: ip || '' },
    });
  } catch {}
}

/**
 * 访客发起客服会话（前台）
 */
export async function createSession(req, res, next) {
  try {
    const { visitorName = '', channel = 'web' } = req.body;
    const visitorIp = req.ip || req.headers['x-forwarded-for'] || '';
    const visitorInfo = JSON.stringify({
      userAgent: req.headers['user-agent'] || '',
      referer: req.headers['referer'] || '',
    });

    const session = await prisma.customerServiceSession.create({
      data: {
        visitorName,
        visitorIp,
        visitorInfo,
        userId: req.user?.id || null,
        channel,
        status: 1, // AI处理中
      },
    });

    // 发送系统欢迎消息
    const providers = getAvailableProviders();
    let welcomeMsg = '您好！欢迎来到我们的客服中心，请问有什么可以帮您？';
    if (providers.length === 0) {
      welcomeMsg += '\n\n当前暂无在线客服，请留言，我们会尽快回复您。';
      await prisma.customerServiceSession.update({
        where: { id: session.id },
        data: { status: 0 },
      });
    }

    await prisma.customerServiceMessage.create({
      data: {
        sessionId: session.id,
        sender: 'system',
        content: welcomeMsg,
        msgType: 'system',
      },
    });

    res.status(201).json(success(session, '会话创建成功'));
  } catch (err) { next(err); }
}

/**
 * 发送消息（前台访客）
 */
export async function sendMessage(req, res, next) {
  try {
    const { sessionId } = req.params;
    const { content, msgType = 'text' } = req.body;

    if (!content?.trim()) {
      return res.status(400).json({ code: 400, message: '消息内容不能为空' });
    }

    const session = await prisma.customerServiceSession.findUnique({
      where: { id: sessionId },
    });
    if (!session) return res.status(404).json({ code: 404, message: '会话不存在' });
    if (session.status === 3) return res.status(400).json({ code: 400, message: '会话已结束' });

    // 保存访客消息
    const message = await prisma.customerServiceMessage.create({
      data: {
        sessionId,
        sender: 'visitor',
        content,
        msgType,
      },
    });

    // 如果是 AI 处理中，自动生成回复
    let aiReply = null;
    if (session.status === 1 && session.aiEnabled) {
      try {
        // 获取历史消息作为上下文
        const history = await prisma.customerServiceMessage.findMany({
          where: { sessionId },
          orderBy: { createdAt: 'asc' },
          take: 20,
        });

        const chatMessages = history
          .filter(m => m.sender === 'visitor' || m.sender === 'ai' || m.sender === 'agent')
          .map(m => ({
            role: m.sender === 'visitor' ? 'user' : 'assistant',
            content: m.content,
          }));

        const reply = await generateReply(chatMessages, session.aiProvider);

        aiReply = await prisma.customerServiceMessage.create({
          data: {
            sessionId,
            sender: 'ai',
            content: reply,
          },
        });
      } catch (err) {
        logger.error('AI 回复失败:', err.message);
        aiReply = await prisma.customerServiceMessage.create({
          data: {
            sessionId,
            sender: 'system',
            content: '抱歉，AI 客服暂时无法回复，请稍后再试或输入"转人工"连接人工客服。',
            msgType: 'system',
          },
        });
      }
    }

    // 检查是否需要转人工
    if (content.includes('转人工') && session.status === 1) {
      await prisma.customerServiceSession.update({
        where: { id: sessionId },
        data: { status: 2 },
      });
      const transferMsg = await prisma.customerServiceMessage.create({
        data: {
          sessionId,
          sender: 'system',
          content: '正在为您转接人工客服，请稍候...',
          msgType: 'system',
        },
      });

      // WebSocket 通知管理端有新会话需要人工接入
      try {
        const wsServer = req.app.get('wsServer');
        if (wsServer) {
          wsServer.notifyAdmins({
            type: 'cs_transfer',
            sessionId,
            visitorName: session.visitorName,
            message: transferMsg,
          });
        }
      } catch {}
    }

    // WebSocket 推送新消息到会话
    try {
      const wsServer = req.app.get('wsServer');
      if (wsServer) {
        wsServer.broadcastToSession(sessionId, {
          type: 'cs_message',
          sessionId,
          message,
          aiReply,
        });
      }
    } catch {}

    res.json(success({ message, aiReply }));
  } catch (err) { next(err); }
}

/**
 * 获取会话消息列表（前台/后台）
 */
export async function getMessages(req, res, next) {
  try {
    const { sessionId } = req.params;
    const { page = 1, pageSize = 50 } = req.query;

    const messages = await prisma.customerServiceMessage.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'asc' },
      skip: (Number(page) - 1) * Number(pageSize),
      take: Number(pageSize),
    });

    const total = await prisma.customerServiceMessage.count({
      where: { sessionId },
    });

    res.json(paginate(messages, total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 获取会话列表（后台管理）
 */
export async function listSessions(req, res, next) {
  try {
    const { page = 1, pageSize = 20, status, keyword } = req.query;
    const where = {};
    if (status !== undefined) where.status = Number(status);
    if (keyword) {
      where.OR = [
        { visitorName: { contains: keyword } },
        { visitorIp: { contains: keyword } },
      ];
    }

    const [list, total] = await Promise.all([
      prisma.customerServiceSession.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.customerServiceSession.count({ where }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 获取会话详情（后台）
 */
export async function getSession(req, res, next) {
  try {
    const { id } = req.params;
    const session = await prisma.customerServiceSession.findUnique({
      where: { id },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          take: 100,
        },
      },
    });
    if (!session) return res.status(404).json({ code: 404, message: '会话不存在' });
    res.json(success(session));
  } catch (err) { next(err); }
}

/**
 * 人工客服发送消息（后台）
 */
export async function agentReply(req, res, next) {
  try {
    const { sessionId } = req.params;
    const { content } = req.body;

    if (!content?.trim()) {
      return res.status(400).json({ code: 400, message: '回复内容不能为空' });
    }

    const session = await prisma.customerServiceSession.findUnique({
      where: { id: sessionId },
    });
    if (!session) return res.status(404).json({ code: 404, message: '会话不存在' });

    // 转为人工服务状态
    await prisma.customerServiceSession.update({
      where: { id: sessionId },
      data: {
        status: 2,
        agentId: req.user.id,
      },
    });

    const message = await prisma.customerServiceMessage.create({
      data: {
        sessionId,
        sender: 'agent',
        content,
      },
    });

    // 记录操作日志
    logAction(req.user.id, 'cs_agent_reply', `客服回复会话 ${sessionId}`, req.ip);

    // WebSocket 推送人工回复到访客
    try {
      const wsServer = req.app.get('wsServer');
      if (wsServer) {
        wsServer.broadcastToSession(sessionId, {
          type: 'cs_message',
          sessionId,
          message,
          aiReply: null,
        });
      }
    } catch {}

    res.json(success(message, '回复成功'));
  } catch (err) { next(err); }
}

/**
 * 结束会话
 */
export async function closeSession(req, res, next) {
  try {
    const { id } = req.params;
    const { rating, ratingNote = '' } = req.body;

    const session = await prisma.customerServiceSession.update({
      where: { id },
      data: {
        status: 3,
        closedAt: new Date(),
        rating: rating ? Number(rating) : undefined,
        ratingNote,
      },
    });

    await prisma.customerServiceMessage.create({
      data: {
        sessionId: id,
        sender: 'system',
        content: '会话已结束，感谢您的咨询！',
        msgType: 'system',
      },
    });

    res.json(success(session, '会话已结束'));
  } catch (err) { next(err); }
}

/**
 * 切换 AI 服务商（后台配置）
 */
export async function setAiProvider(req, res, next) {
  try {
    const { sessionId } = req.params;
    const { provider, enabled } = req.body;

    const data = {};
    if (provider) data.aiProvider = provider;
    if (enabled !== undefined) data.aiEnabled = enabled;

    const session = await prisma.customerServiceSession.update({
      where: { id: sessionId },
      data,
    });

    res.json(success(session, '已更新 AI 配置'));
  } catch (err) { next(err); }
}

/**
 * 客服统计（后台）
 */
export async function stats(req, res, next) {
  try {
    const { startDate, endDate } = req.query;
    const where = {};
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const [total, active, waiting, aiHandled, closed] = await Promise.all([
      prisma.customerServiceSession.count({ where }),
      prisma.customerServiceSession.count({ where: { ...where, status: { in: [1, 2] } } }),
      prisma.customerServiceSession.count({ where: { ...where, status: 0 } }),
      prisma.customerServiceSession.count({ where: { ...where, status: 1 } }),
      prisma.customerServiceSession.count({ where: { ...where, status: 3 } }),
    ]);

    // 平均评分
    const avgRating = await prisma.customerServiceSession.aggregate({
      where: { ...where, rating: { not: null } },
      _avg: { rating: true },
    });

    // 今日统计
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayCount = await prisma.customerServiceSession.count({
      where: { createdAt: { gte: today } },
    });

    res.json(success({
      total,
      active,
      waiting,
      aiHandled,
      closed,
      todayCount,
      avgRating: avgRating._avg.rating || 0,
      availableProviders: getAvailableProviders(),
    }));
  } catch (err) { next(err); }
}

/**
 * 获取可用 AI 服务商
 */
export async function providers(req, res, next) {
  try {
    res.json(success(getAvailableProviders()));
  } catch (err) { next(err); }
}
