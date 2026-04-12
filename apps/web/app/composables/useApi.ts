/**
 * useApi — API 调用封装
 *
 * 自动拼接 API base URL，统一响应格式解包
 */
/* eslint-disable no-undef */
export function useApi<T = unknown>(path: string, opts?: Parameters<typeof useFetch<T>>[1]) {
  const config = useRuntimeConfig()

  return useFetch<T>(`${config.public.apiBase}${path}`, {
    ...opts,
  })
}

/**
 * useApiData — 解包 API 响应中的 data 字段
 */
export function useApiData<T = unknown>(path: string, opts?: Parameters<typeof useApi>[1]) {
  const { data, error, pending, refresh } = useApi<{ code: number; data: T }>(path, opts)

  const result = computed(() => data.value?.data ?? null)

  return { data: result, raw: data, error, pending, refresh }
}
