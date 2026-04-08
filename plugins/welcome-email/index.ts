export default {
  async install({ hook, logger }: any) {
    hook('user.register', 'welcome-email', async (data: any) => {
      if (!process.env.SMTP_HOST) return data
      try {
        const { sendMail } = await import('../../apps/api/src/services/email')
        await sendMail(data.email, '欢迎注册！', `<h2>欢迎 ${data.nickname || data.username}！</h2><p>您的账号已创建成功。</p>`)
        logger.info(`[WelcomeEmail] 已发送: ${data.email}`)
      } catch (err: any) { logger.error(`[WelcomeEmail] 失败: ${err.message}`) }
      return data
    })
    logger.info('[WelcomeEmail] 已加载')
  },
}
