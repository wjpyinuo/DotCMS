/**
 * Secrets Loader — 从外部 Secrets Manager 加载密钥
 *
 * 支持：
 *   - AWS Secrets Manager（通过 AWS SDK）
 *   - HashiCorp Vault（通过 HTTP API）
 *   - 环境变量（默认，无需配置）
 *
 * 使用方式：在 env.ts 校验之前调用
 *   import { loadSecrets } from './config/secrets'
 *   await loadSecrets()
 *
 * 环境变量：
 *   SECRETS_PROVIDER=aws|vault|env (默认 env)
 *
 *   AWS:
 *     SECRETS_AWS_REGION=ap-southeast-1
 *     SECRETS_AWS_NAMES=dotcms/jwt,dotcms/db  (逗号分隔的 Secret 名称)
 *
 *   Vault:
 *     SECRETS_VAULT_ADDR=https://vault.example.com
 *     SECRETS_VAULT_TOKEN=hvs.xxx  (或通过 VAULT_TOKEN 环境变量)
 *     SECRETS_VAULT_PATH=secret/data/dotcms
 */
import { AppError, errorMessage } from '../utils/errors'
import { logger } from '../utils/logger'

interface SecretsConfig {
  provider: 'env' | 'aws' | 'vault'
  aws?: { region: string; names: string[] }
  vault?: { addr: string; token: string; path: string }
}

/**
 * 解析 Secrets 配置
 */
function parseConfig(): SecretsConfig {
  const provider = (process.env.SECRETS_PROVIDER || 'env') as SecretsConfig['provider']

  if (provider === 'aws') {
    return {
      provider: 'aws',
      aws: {
        region: process.env.SECRETS_AWS_REGION || 'us-east-1',
        names: (process.env.SECRETS_AWS_NAMES || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      },
    }
  }

  if (provider === 'vault') {
    const addr = process.env.SECRETS_VAULT_ADDR
    const token = process.env.SECRETS_VAULT_TOKEN || process.env.VAULT_TOKEN
    const path = process.env.SECRETS_VAULT_PATH || 'secret/data/dotcms'

    if (!addr || !token) {
      throw AppError.internal('Vault secrets 配置缺失：需要 SECRETS_VAULT_ADDR 和 SECRETS_VAULT_TOKEN')
    }

    return { provider: 'vault', vault: { addr, token, path } }
  }

  return { provider: 'env' }
}

/**
 * 从 AWS Secrets Manager 加载
 */
async function loadFromAws(config: SecretsConfig['aws']): Promise<Record<string, string>> {
  if (!config || config.names.length === 0) {
    logger.warn('[Secrets] AWS provider 配置了但 SECRETS_AWS_NAMES 为空')
    return {}
  }

  const { SecretsManagerClient, GetSecretValueCommand } = await import('@aws-sdk/client-secrets-manager')
  const client = new SecretsManagerClient({ region: config.region })
  const result: Record<string, string> = {}

  for (const name of config.names) {
    try {
      const response = await client.send(new GetSecretValueCommand({ SecretId: name }))
      if (response.SecretString) {
        // 支持 JSON 格式的 secret（如 { "JWT_SECRET": "xxx", "ENCRYPTION_KEY": "yyy" }）
        try {
          const parsed = JSON.parse(response.SecretString)
          Object.assign(result, parsed)
        } catch {
          // 非 JSON 格式，用 secret 名作为 key
          const key = name.replace(/[^a-zA-Z0-9_]/g, '_').toUpperCase()
          result[key] = response.SecretString
        }
      }
      logger.info(`[Secrets] AWS 已加载: ${name}`)
    } catch (err) {
      logger.error(`[Secrets] AWS 加载失败 ${name}: ${errorMessage(err)}`)
    }
  }

  return result
}

/**
 * 从 HashiCorp Vault 加载
 */
async function loadFromVault(config: SecretsConfig['vault']): Promise<Record<string, string>> {
  if (!config) return {}

  const url = `${config.addr}/v1/${config.path}`
  try {
    const res = await fetch(url, {
      headers: { 'X-Vault-Token': config.token },
      signal: AbortSignal.timeout(10_000),
    })

    if (!res.ok) {
      throw AppError.internal(`Vault 请求失败: ${res.status}`)
    }

    const body = (await res.json()) as { data?: { data?: Record<string, string> } }
    const secrets = body.data?.data || {}

    logger.info(`[Secrets] Vault 已加载: ${Object.keys(secrets).length} 个密钥`)
    return secrets
  } catch (err) {
    logger.error(`[Secrets] Vault 加载失败: ${errorMessage(err)}`)
    return {}
  }
}

/**
 * 加载 Secrets 并注入 process.env
 *
 * 已有值的环境变量不会被覆盖（本地开发优先）
 */
export async function loadSecrets(): Promise<void> {
  const config = parseConfig()

  if (config.provider === 'env') {
    logger.debug('[Secrets] 使用环境变量（无外部 Secrets Manager）')
    return
  }

  let secrets: Record<string, string> = {}

  if (config.provider === 'aws') {
    secrets = await loadFromAws(config.aws)
  } else if (config.provider === 'vault') {
    secrets = await loadFromVault(config.vault)
  }

  // 注入到 process.env（不覆盖已有值）
  let injected = 0
  for (const [key, value] of Object.entries(secrets)) {
    if (!process.env[key]) {
      process.env[key] = String(value)
      injected++
    }
  }

  logger.info(`[Secrets] ${config.provider} provider: 已注入 ${injected}/${Object.keys(secrets).length} 个密钥`)
}
