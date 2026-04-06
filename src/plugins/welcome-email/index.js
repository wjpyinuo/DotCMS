/**
 * 欢迎邮件插件
 *
 * 用户注册时发送欢迎邮件
 * 需要配置 SMTP 环境变量
 */
export default {
  async install({ hook, logger }) {
    hook('user.register', 'welcome-email', async (data, ctx) => {
      // 检查 SMTP 配置
      if (!process.env.SMTP_HOST) {
        logger.debug('[WelcomeEmail] SMTP 未配置，跳过发送');
        return data;
      }

      try {
        // 动态导入邮件服务
        const { sendEmail } = await import('../../services/email.service.js');

        await sendEmail({
          to: data.email,
          subject: '欢迎注册！',
          html: `
            <h2>欢迎, ${data.nickname || data.username}!</h2>
            <p>您的账号已创建成功。</p>
            <p>用户名: ${data.username}</p>
            <p>如有任何问题，请随时联系我们。</p>
          `,
        });

        logger.info(`[WelcomeEmail] 欢迎邮件已发送至 ${data.email}`);
      } catch (err) {
        logger.error(`[WelcomeEmail] 发送失败: ${err.message}`);
      }

      return data;
    });

    logger.info('[WelcomeEmail] 插件已加载');
  },
};
