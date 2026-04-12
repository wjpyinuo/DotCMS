/**
 * useApi — Axios 实例 composable
 *
 * 提供与 @/api 默认导出一致的 axios 实例，
 * 方便在 composable 场景下使用。
 */
import api from '@/api'

export function useApi() {
  return api
}
