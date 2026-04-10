<template>
  <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-600 to-indigo-700">
    <a-card class="w-[400px] shadow-xl">
      <h2 class="text-2xl font-bold text-center mb-8">{{ t('login.title') }}</h2>
      <a-form :model="form" @finish="handleLogin" layout="vertical">
        <a-form-item name="username" :rules="[{ required: true, message: t('login.usernameRequired') }]">
          <a-input v-model:value="form.username" :placeholder="t('login.username')" size="large">
            <template #prefix><UserOutlined /></template>
          </a-input>
        </a-form-item>
        <a-form-item name="password" :rules="[{ required: true, message: t('login.passwordRequired') }]">
          <a-input-password v-model:value="form.password" :placeholder="t('login.password')" size="large">
            <template #prefix><LockOutlined /></template>
          </a-input-password>
        </a-form-item>
        <a-form-item>
          <a-button type="primary" html-type="submit" size="large" block :loading="loading">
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
    message.error(err.response?.data?.message || t('login.loginFailed'))
  } finally {
    loading.value = false
  }
}
</script>
