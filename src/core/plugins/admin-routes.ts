/**
 * Qidot CMS — Admin 插件路由注入
 * 
 * 允许插件注册 Admin 面板路由和菜单项
 * 无需修改源码即可扩展后台功能
 */

import type { Router, Request, Response, NextFunction } from 'express';
import express from 'express';
import { logger } from '../../utils/logger.js';

interface AdminPluginRoute {
  pluginId: string;
  path: string;           // /admin/plugins/:pluginId/xxx
  method: 'get' | 'post' | 'put' | 'delete';
  handler: (req: Request, res: Response, next: NextFunction) => void | Promise<void>;
  label?: string;          // 菜单显示名称
  icon?: string;           // 菜单图标
  menuGroup?: string;      // 菜单分组
  hidden?: boolean;        // 是否在菜单中隐藏
}

interface AdminPluginMenuItem {
  pluginId: string;
  label: string;
  icon: string;
  path: string;
  group: string;
  order: number;
}

class AdminPluginRegistry {
  private routes: AdminPluginRoute[] = [];
  private menuItems: AdminPluginMenuItem[] = [];

  /**
   * 注册 Admin 路由
   */
  addRoute(route: AdminPluginRoute): void {
    this.routes.push(route);
    logger.debug(`[AdminPlugins] 路由注册: ${route.method.toUpperCase()} /admin/plugins/${route.pluginId}${route.path}`);
  }

  /**
   * 注册菜单项
   */
  addMenuItem(item: AdminPluginMenuItem): void {
    this.menuItems.push(item);
    this.menuItems.sort((a, b) => a.order - b.order);
  }

  /**
   * 获取所有插件路由
   */
  getRoutes(): AdminPluginRoute[] {
    return [...this.routes];
  }

  /**
   * 获取所有菜单项
   */
  getMenuItems(): AdminPluginMenuItem[] {
    return [...this.menuItems];
  }

  /**
   * 按分组获取菜单
   */
  getMenuByGroup(): Record<string, AdminPluginMenuItem[]> {
    const groups: Record<string, AdminPluginMenuItem[]> = {};
    for (const item of this.menuItems) {
      if (!groups[item.group]) groups[item.group] = [];
      groups[item.group]!.push(item);
    }
    return groups;
  }

  /**
   * 创建 Express Router
   */
  createRouter(authGuard: (req: Request, res: Response, next: NextFunction) => void): Router {
    const router = express.Router();

    for (const route of this.routes) {
      const fullPath = `/admin/plugins/${route.pluginId}${route.path}`;
      const method = route.method.toLowerCase() as 'get' | 'post' | 'put' | 'delete';

      router[method](fullPath, authGuard, async (req, res, next) => {
        try {
          await route.handler(req, res, next);
        } catch (err) {
          next(err);
        }
      });

      logger.info(`[AdminPlugins] 已挂载: ${method.toUpperCase()} ${fullPath}`);
    }

    // 菜单 API
    router.get('/admin/plugins/menu', authGuard, (_req, res) => {
      res.json({ code: 200, data: this.getMenuByGroup() });
    });

    // 插件路由列表 API
    router.get('/admin/plugins/routes', authGuard, (_req, res) => {
      const routeList = this.routes.map(r => ({
        pluginId: r.pluginId,
        path: `/admin/plugins/${r.pluginId}${r.path}`,
        method: r.method,
        label: r.label,
        icon: r.icon,
        menuGroup: r.menuGroup,
        hidden: r.hidden,
      }));
      res.json({ code: 200, data: routeList });
    });

    return router;
  }

  /**
   * 清除某插件的所有路由
   */
  removePluginRoutes(pluginId: string): void {
    this.routes = this.routes.filter(r => r.pluginId !== pluginId);
    this.menuItems = this.menuItems.filter(m => m.pluginId !== pluginId);
  }
}

export const adminPlugins = new AdminPluginRegistry();
export type { AdminPluginRoute, AdminPluginMenuItem };
