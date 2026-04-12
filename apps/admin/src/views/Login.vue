<template>
  <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-600 to-indigo-700" role="main">
    <a-card class="w-[400px] shadow-xl" :aria-label="t('login.title')">
      <h2 class="text-2xl font-bold text-center mb-8" id="login-heading">{{ t('login.title') }}</h2>
      <a-form :model="form" @finish="handleLogin" layout="vertical" aria-labelledby="login-heading">
        <a-form-item name="username" :rules="[{ required: true, message: t('login.usernameRequired') }]">
          <a-input v-model:value="form.username" :placeholder="t('login.username')" size="large" :aria-label="t('login.username')" autocomplete="username">
            <template #prefix><UserOutlined /></template>
          </a-input>
        </a-form-item>
        <a-form-item name="password" :rules="[{ required: true, message: t('login.passwordRequired') }]">
          <a-input-password v-model:value="form.password" :placeholder="t('login.password')" size="large" :aria-label="t('login.password')" autocomplete="current-password">
            <template #prefix><LockOutlined /></template>
          </a-input-password>
        </a-form-item>
        <a-form-item>
          <a-button type="primary" html-type="submit" size="large" block :loading="loading" :aria-label="t('login.login')">
            {{ t('login.login') }}
          </a-button>
        </a-form-item>
      </a-form>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { UserOutlined, LockOutlined } from '@ant-design/icons-vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const router = useRouter()
const authStore = useAuthStore()
const loading = ref(false)
const form = reactive({ username: '', password: '' })

async function handleLogin() {
  loading.value = true
  try {
    await authStore.login(form.username, form.password)
    message.success(t('login.loginSuccess'))
    router.push('/')
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : (err as { response?: { data?: { message?: string } } })?.response?.data?.message
    message.error(msg || t('login.loginFailed'))
  } finally {
    loading.value = false
  }
}
</script>
