/**
 * Qidot CMS — GraphQL API 层
 * 
 * 基于 graphql-http 实现轻量级 GraphQL 端点
 * 支持：文章/分类/页面/会员 查询，与 REST API 共存
 */

import { createHandler } from 'graphql-http/lib/use/express';
import {
  GraphQLSchema,
  GraphQLObjectType,
  GraphQLString,
  GraphQLInt,
  GraphQLList,
  GraphQLBoolean,
  GraphQLFloat,
  GraphQLID,
  GraphQLEnumType,
} from 'graphql';
import prisma from '../../database/prisma/client.js';

// ================================================================
// 枚举类型
// ================================================================

const ArticleStatusEnum = new GraphQLEnumType({
  name: 'ArticleStatus',
  values: {
    DRAFT: { value: 0 },
    PUBLISHED: { value: 1 },
    ARCHIVED: { value: 2 },
  },
});

const SortOrderEnum = new GraphQLEnumType({
  name: 'SortOrder',
  values: {
    ASC: { value: 'asc' },
    DESC: { value: 'desc' },
  },
});

// ================================================================
// 对象类型
// ================================================================

const CategoryType: GraphQLObjectType = new GraphQLObjectType({
  name: 'Category',
  fields: () => ({
    id: { type: GraphQLID },
    name: { type: GraphQLString },
    slug: { type: GraphQLString },
    description: { type: GraphQLString },
    cover: { type: GraphQLString },
    parentId: { type: GraphQLString },
    sortOrder: { type: GraphQLInt },
    createdAt: { type: GraphQLString, resolve: (c: any) => c.createdAt?.toISOString() },
    children: {
      type: new GraphQLList(CategoryType),
      resolve: (parent: any) => prisma.category.findMany({ where: { parentId: parent.id }, orderBy: { sortOrder: 'asc' } }),
    },
    articles: {
      type: new GraphQLList(ArticleType),
      args: { limit: { type: GraphQLInt, defaultValue: 10 } },
      resolve: (parent: any, args: any) => prisma.article.findMany({
        where: { categoryId: parent.id, status: 1 },
        orderBy: { createdAt: 'desc' },
        take: args.limit,
      }),
    },
  }),
});

const TagType = new GraphQLObjectType({
  name: 'Tag',
  fields: () => ({
    id: { type: GraphQLID },
    name: { type: GraphQLString },
    slug: { type: GraphQLString },
  }),
});

const UserType = new GraphQLObjectType({
  name: 'User',
  fields: () => ({
    id: { type: GraphQLID },
    username: { type: GraphQLString },
    nickname: { type: GraphQLString },
    avatar: { type: GraphQLString },
    company: { type: GraphQLString },
    createdAt: { type: GraphQLString, resolve: (u: any) => u.createdAt?.toISOString() },
  }),
});

const ArticleType: GraphQLObjectType = new GraphQLObjectType({
  name: 'Article',
  fields: () => ({
    id: { type: GraphQLID },
    title: { type: GraphQLString },
    slug: { type: GraphQLString },
    excerpt: { type: GraphQLString },
    content: { type: GraphQLString },
    cover: { type: GraphQLString },
    status: { type: ArticleStatusEnum },
    viewCount: { type: GraphQLInt },
    isTop: { type: GraphQLBoolean },
    isRecommend: { type: GraphQLBoolean },
    price: { type: GraphQLFloat },
    seoTitle: { type: GraphQLString },
    seoKeywords: { type: GraphQLString },
    seoDesc: { type: GraphQLString },
    createdAt: { type: GraphQLString, resolve: (a: any) => a.createdAt?.toISOString() },
    updatedAt: { type: GraphQLString, resolve: (a: any) => a.updatedAt?.toISOString() },
    category: {
      type: CategoryType,
      resolve: (parent: any) => parent.categoryId
        ? prisma.category.findUnique({ where: { id: parent.categoryId } })
        : null,
    },
    author: {
      type: UserType,
      resolve: (parent: any) => prisma.user.findUnique({ where: { id: parent.authorId } }),
    },
    tags: {
      type: new GraphQLList(TagType),
      resolve: (parent: any) => prisma.article.findUnique({ where: { id: parent.id } }).then((a: any) => a?.tags ?? []),
    },
  }),
});

const PageType = new GraphQLObjectType({
  name: 'Page',
  fields: () => ({
    id: { type: GraphQLID },
    title: { type: GraphQLString },
    slug: { type: GraphQLString },
    content: { type: GraphQLString },
    template: { type: GraphQLString },
    isHome: { type: GraphQLBoolean },
    seoTitle: { type: GraphQLString },
    createdAt: { type: GraphQLString, resolve: (p: any) => p.createdAt?.toISOString() },
  }),
});

// 分页类型
function paginatedType(itemType: GraphQLObjectType, name: string) {
  return new GraphQLObjectType({
    name,
    fields: () => ({
      items: { type: new GraphQLList(itemType) },
      total: { type: GraphQLInt },
      page: { type: GraphQLInt },
      pageSize: { type: GraphQLInt },
      totalPages: { type: GraphQLInt },
    }),
  });
}

const PaginatedArticles = paginatedType(ArticleType, 'PaginatedArticles');
const PaginatedCategories = paginatedType(CategoryType, 'PaginatedCategories');
const PaginatedPages = paginatedType(PageType, 'PaginatedPages');

// ================================================================
// 查询
// ================================================================

const QueryType = new GraphQLObjectType({
  name: 'Query',
  fields: {
    // 文章
    articles: {
      type: PaginatedArticles,
      args: {
        page: { type: GraphQLInt, defaultValue: 1 },
        pageSize: { type: GraphQLInt, defaultValue: 10 },
        categoryId: { type: GraphQLString },
        tag: { type: GraphQLString },
        status: { type: ArticleStatusEnum, defaultValue: 1 },
        sortBy: { type: GraphQLString, defaultValue: 'createdAt' },
        sortOrder: { type: SortOrderEnum, defaultValue: 'desc' },
      },
      resolve: async (_: any, args: any) => {
        const { page, pageSize, categoryId, tag, status, sortBy, sortOrder } = args;
        const where: any = { status };
        if (categoryId) where.categoryId = categoryId;
        if (tag) where.tags = { some: { slug: tag } };

        const [items, total] = await Promise.all([
          prisma.article.findMany({
            where, include: { category: true },
            orderBy: { [sortBy]: sortOrder },
            skip: (page - 1) * pageSize, take: Math.min(pageSize, 50),
          }),
          prisma.article.count({ where }),
        ]);

        return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
      },
    },

    article: {
      type: ArticleType,
      args: { id: { type: GraphQLID }, slug: { type: GraphQLString } },
      resolve: (_: any, args: any) => {
        if (args.id) return prisma.article.findUnique({ where: { id: args.id }, include: { category: true } });
        if (args.slug) return prisma.article.findUnique({ where: { slug: args.slug }, include: { category: true } });
        return null;
      },
    },

    // 分类
    categories: {
      type: PaginatedCategories,
      args: {
        page: { type: GraphQLInt, defaultValue: 1 },
        pageSize: { type: GraphQLInt, defaultValue: 50 },
        type: { type: GraphQLString },
      },
      resolve: async (_: any, args: any) => {
        const where: any = {};
        if (args.type) where.type = args.type;
        const [items, total] = await Promise.all([
          prisma.category.findMany({
            where, orderBy: { sortOrder: 'asc' },
            skip: (args.page - 1) * args.pageSize, take: args.pageSize,
          }),
          prisma.category.count({ where }),
        ]);
        return { items, total, page: args.page, pageSize: args.pageSize, totalPages: Math.ceil(total / args.pageSize) };
      },
    },

    category: {
      type: CategoryType,
      args: { id: { type: GraphQLID }, slug: { type: GraphQLString } },
      resolve: (_: any, args: any) => {
        if (args.id) return prisma.category.findUnique({ where: { id: args.id } });
        if (args.slug) return prisma.category.findUnique({ where: { slug: args.slug } });
        return null;
      },
    },

    // 页面
    pages: {
      type: PaginatedPages,
      args: {
        page: { type: GraphQLInt, defaultValue: 1 },
        pageSize: { type: GraphQLInt, defaultValue: 20 },
      },
      resolve: async (_: any, args: any) => {
        const [items, total] = await Promise.all([
          prisma.page.findMany({
            where: { status: 1 }, orderBy: { createdAt: 'desc' },
            skip: (args.page - 1) * args.pageSize, take: args.pageSize,
          }),
          prisma.page.count({ where: { status: 1 } }),
        ]);
        return { items, total, page: args.page, pageSize: args.pageSize, totalPages: Math.ceil(total / args.pageSize) };
      },
    },

    page: {
      type: PageType,
      args: { id: { type: GraphQLID }, slug: { type: GraphQLString } },
      resolve: (_: any, args: any) => {
        if (args.id) return prisma.page.findUnique({ where: { id: args.id } });
        if (args.slug) return prisma.page.findUnique({ where: { slug: args.slug } });
        return null;
      },
    },

    // 标签
    tags: {
      type: new GraphQLList(TagType),
      resolve: () => prisma.tag.findMany({ orderBy: { name: 'asc' } }),
    },

    // 站点信息
    siteInfo: {
      type: new GraphQLObjectType({
        name: 'SiteInfo',
        fields: {
          name: { type: GraphQLString },
          description: { type: GraphQLString },
          language: { type: GraphQLString },
        },
      }),
      resolve: async () => {
        const configs = await prisma.systemConfig.findMany({
          where: { key: { in: ['site.name', 'site.description', 'site.language'] } },
        });
        const map = Object.fromEntries(configs.map((c: any) => [c.key, c.value]));
        return {
          name: map['site.name'] ?? '',
          description: map['site.description'] ?? '',
          language: map['site.language'] ?? 'zh-CN',
        };
      },
    },
  },
});

// ================================================================
// Schema
// ================================================================

const schema = new GraphQLSchema({ query: QueryType });

// ================================================================
// Express 中间件
// ================================================================

export function graphqlMiddleware() {
  return createHandler({ schema });
}

/**
 * GraphQL 端点中间件
 * GET/POST /api/graphql
 */
export function graphqlEndpoint() {
  const handler = createHandler({ schema });
  return (req: any, res: any, next: any) => {
    if (req.path !== '/api/graphql') return next();
    return handler(req, res, next);
  };
}
