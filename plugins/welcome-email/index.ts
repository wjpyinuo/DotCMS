import type { DotPlugin, PluginContext } from '@dotcms/shared'

const manifest = {
  name: 'welcome-email',
  version: '1.0.0',
  description: '用户注册时发送欢迎邮件',
  engines: { dotcms: '>=4.0.0' },
}

export default {
  manifest,

  async install(ctx: PluginContext) {
    ctx.hook('user.register', 'welcome-email', async (data: any) => {
      if (!process.env.SMTP_HOST) return data

      try {
        const { sendMail } = await import('../../apps/api/src/services/email')
        await sendMail(
          data.email,
          '欢迎注册！',
          `<h2>欢迎 ${data.nickname || data.username}！</h2><p>您的账号已创建成功。</p>`,
        )
        ctx.logger.info(`[WelcomeEmail] 已发送: ${data.email}`)
      } catch (err: any) {
        ctx.logger.error(`[WelcomeEmail] 失败: ${err.message}`)
      }

      return data
    })

    ctx.logger.info('[WelcomeEmail] 已加载')
  },
} satisfies DotPlugin
