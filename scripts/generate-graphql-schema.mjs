#!/usr/bin/env node
/**
 * Prisma Schema → GraphQL SDL 代码生成器
 *
 * 从 Prisma schema 文件自动生成 GraphQL 类型定义，
 * 消除手动维护 SDL 的负担。
 *
 * 用法:
 *   node scripts/generate-graphql-schema.mjs
 *   pnpm generate:gql
 *
 * 工作流:
 *   1. 修改 packages/db/prisma/schema/*.prisma
 *   2. 运行 node scripts/generate-graphql-schema.mjs
 *   3. 生成 apps/api/src/graphql/schema.generated.ts
 *   4. 如需自定义，在 schema.ts 中 import + extend
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PROJECT_ROOT = path.resolve(__dirname, '..')
const SCHEMA_DIR = path.resolve(PROJECT_ROOT, 'packages/db/prisma/schema')
const OUTPUT_PATH = path.resolve(PROJECT_ROOT, 'apps/api/src/graphql/schema.generated.ts')

// ========== Prisma → GraphQL 类型映射 ==========
const TYPE_MAP = {
  String: 'String',
  Int: 'Int',
  Float: 'Float',
  Boolean: 'Boolean',
  DateTime: 'DateTime',
  Json: 'JSON',
  BigInt: 'String', // BigInt → String (JS number 精度限制)
  Decimal: 'Float',
  Bytes: 'String',
}

// ========== 忽略的模型（系统内部） ==========
const IGNORED_MODELS = new Set(['Tenant'])

// ========== 解析 Prisma Schema ==========
function parsePrismaSchema(content) {
  const models = []

  // 匹配 model 块
  const modelRegex = /model\s+(\w+)\s*\{([^}]+)\}/g
  let match

  while ((match = modelRegex.exec(content)) !== null) {
    const name = match[1]
    if (IGNORED_MODELS.has(name)) continue

    const body = match[2]
    const fields = []
    const relations = []

    for (const line of body.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('@@')) continue

      // 解析字段: name Type? @attribute
      const fieldMatch = trimmed.match(/^(\w+)\s+(\w+)(\??)(.*)?$/)
      if (!fieldMatch) continue

      const [, fieldName, fieldType, optional, attrs] = fieldMatch

      // 跳过密码等敏感字段
      if (attrs?.includes('@omit')) continue
      if (fieldName === 'password' || fieldName === 'twoFactorSecret') continue

      // 判断是否为关系
      const isRelation = attrs?.includes('@relation')
      const isEnum = !TYPE_MAP[fieldType] && !isRelation
      const isArray = attrs?.includes('[]')

      if (isRelation) {
        relations.push({
          name: fieldName,
          type: fieldType,
          isArray,
          isOptional: optional === '?',
        })
      } else {
        fields.push({
          name: fieldName,
          type: TYPE_MAP[fieldType] || (isEnum ? fieldType : 'String'),
          isOptional: optional === '?',
          isArray,
          isEnum,
          hasDefault: attrs?.includes('@default'),
        })
      }
    }

    models.push({ name, fields, relations })
  }

  // 解析 enum
  const enums = []
  const enumRegex = /enum\s+(\w+)\s*\{([^}]+)\}/g
  while ((match = enumRegex.exec(content)) !== null) {
    const name = match[1]
    const values = match[2].split('\n').map(l => l.trim()).filter(Boolean)
    enums.push({ name, values })
  }

  return { models, enums }
}

// ========== 生成 GraphQL SDL ==========
function generateGraphQL(models, enums) {
  const lines = []

  lines.push('/**')
  lines.push(' * ⚠️  AUTO-GENERATED — DO NOT EDIT MANUALLY')
  lines.push(' * 由 scripts/generate-graphql-schema.mjs 从 Prisma Schema 自动生成')
  lines.push(' * 生成时间: ' + new Date().toISOString())
  lines.push(' */')
  lines.push("import { buildSchema } from 'graphql'")
  lines.push('')

  // 生成标量声明
  lines.push('export const generatedSchema = buildSchema(`')
  lines.push('  scalar DateTime')
  lines.push('  scalar JSON')
  lines.push('')

  // 生成 Enum 类型
  for (const e of enums) {
    lines.push(`  enum ${e.name} {`)
    for (const v of e.values) {
      lines.push(`    ${v}`)
    }
    lines.push('  }')
    lines.push('')
  }

  // 生成实体类型
  for (const model of models) {
    lines.push(`  type ${model.name} {`)
    for (const f of model.fields) {
      const nullSuffix = f.isOptional ? '' : '!'
      const listSuffix = f.isArray ? '!' : ''
      lines.push(`    ${f.name}: ${f.type}${nullSuffix}${f.isArray ? `[${f.type}!]!` : ''}`)
    }
    for (const r of model.relations) {
      const nullSuffix = r.isOptional ? '' : '!'
      if (r.isArray) {
        lines.push(`    ${r.name}: [${r.type}!]!`)
      } else {
        lines.push(`    ${r.name}: ${r.type}${nullSuffix}`)
      }
    }
    lines.push('  }')
    lines.push('')
  }

  // 生成通用连接类型
  lines.push('  type Pagination { page: Int!, pageSize: Int!, total: Int!, totalPages: Int! }')
  lines.push('')

  // 生成 Query 类型（每个模型一个列表 + 详情）
  lines.push('  type Query {')
  for (const model of models) {
    const queryName = model.name.charAt(0).toLowerCase() + model.name.slice(1)
    lines.push(`    ${queryName}s(page: Int = 1, pageSize: Int = 20): ${model.name}Connection!`)
    lines.push(`    ${queryName}(id: String!): ${model.name}`)
  }
  lines.push('  }')
  lines.push('')

  // 生成连接类型
  for (const model of models) {
    lines.push(`  type ${model.name}Connection { items: [${model.name}!]!, pagination: Pagination! }`)
  }

  lines.push('`)')
  lines.push('')

  return lines.join('\n')
}

// ========== 主流程 ==========
function main() {
  console.log('🔧 Generating GraphQL schema from Prisma...')

  // 读取所有 Prisma schema 文件
  const schemaFiles = fs.readdirSync(SCHEMA_DIR).filter(f => f.endsWith('.prisma'))
  let allContent = ''

  for (const file of schemaFiles) {
    allContent += fs.readFileSync(path.join(SCHEMA_DIR, file), 'utf-8') + '\n'
  }

  // 解析
  const { models, enums } = parsePrismaSchema(allContent)
  console.log(`  Found ${models.length} models, ${enums.length} enums`)

  // 生成
  const graphql = generateGraphQL(models, enums)

  // 写入
  const outputDir = path.dirname(OUTPUT_PATH)
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true })
  fs.writeFileSync(OUTPUT_PATH, graphql, 'utf-8')

  console.log(`✅ Generated: ${OUTPUT_PATH}`)
  console.log(`   Models: ${models.map(m => m.name).join(', ')}`)
}

main()
