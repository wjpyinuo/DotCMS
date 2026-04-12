/** 安全提取 Axios 或通用错误消息 */
export function errorMessage(err: unknown): string {
  if (typeof err === 'object' && err !== null) {
    // Axios 错误结构
    const axiosErr = err as { response?: { data?: { message?: string } } }
    if (axiosErr.response?.data?.message) return axiosErr.response.data.message
    // 标准 Error
    if (err instanceof Error) return err.message
  }
  return String(err)
}
