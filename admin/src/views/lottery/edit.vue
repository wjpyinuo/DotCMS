<template>
  <div>
    <div class="page-header">
      <h2>{{ isEdit ? '编辑活动' : '创建活动' }}</h2>
      <el-button @click="$router.push('/lottery')">返回列表</el-button>
    </div>

    <el-form :model="form" label-width="120px" class="card" v-loading="loading">
      <!-- 基本信息 -->
      <h3>📋 基本信息</h3>
      <el-form-item label="活动名称" required>
        <el-input v-model="form.name" placeholder="如：新年大转盘" style="width:400px" />
      </el-form-item>
      <el-form-item label="活动描述">
        <el-input v-model="form.description" type="textarea" :rows="2" style="width:400px" />
      </el-form-item>
      <el-form-item label="抽奖类型">
        <el-radio-group v-model="form.type">
          <el-radio-button value="wheel">🎡 转盘</el-radio-button>
          <el-radio-button value="scratch">🎫 刮刮卡</el-radio-button>
          <el-radio-button value="grid">🎯 九宫格</el-radio-button>
          <el-radio-button value="slot">🎰 老虎机</el-radio-button>
          <el-radio-button value="redbag">🧧 红包雨</el-radio-button>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="活动状态">
        <el-select v-model="form.status" style="width:200px">
          <el-option label="草稿" :value="0" />
          <el-option label="进行中" :value="1" />
          <el-option label="已暂停" :value="2" />
          <el-option label="已结束" :value="3" />
        </el-select>
      </el-form-item>
      <el-form-item label="活动时间">
        <el-date-picker v-model="timeRange" type="datetimerange" range-separator="至" start-placeholder="开始时间" end-placeholder="结束时间" value-format="YYYY-MM-DDTHH:mm:ss.SSSZ" />
      </el-form-item>

      <el-divider />

      <!-- 参与条件 -->
      <h3>🔒 参与条件</h3>
      <el-form-item label="最低会员等级">
        <el-input-number v-model="form.userLevel" :min="0" :max="10" />
        <span class="form-tip">0 = 不限制</span>
      </el-form-item>
      <el-form-item label="消耗积分">
        <el-input-number v-model="form.pointsCost" :min="0" :max="9999" />
        <span class="form-tip">0 = 免费</span>
      </el-form-item>
      <el-form-item label="每日次数限制">
        <el-input-number v-model="form.dailyLimit" :min="0" :max="100" />
        <span class="form-tip">0 = 不限制</span>
      </el-form-item>
      <el-form-item label="总次数限制">
        <el-input-number v-model="form.totalLimit" :min="0" :max="9999" />
        <span class="form-tip">0 = 不限制</span>
      </el-form-item>
      <el-form-item label="最低消费金额">
        <el-input-number v-model="form.minAmount" :min="0" :precision="2" />
        <span class="form-tip">0 = 不限制</span>
      </el-form-item>
      <el-form-item label="其他条件">
        <el-checkbox v-model="form.newUserOnly">仅新用户可参与</el-checkbox>
        <el-checkbox v-model="form.needSignin">需要签到后才可参与</el-checkbox>
      </el-form-item>

      <el-divider />

      <!-- 红包雨专属设置 -->
      <template v-if="form.type === 'redbag'">
        <h3>🧧 红包设置</h3>
        <el-form-item label="红包总金额">
          <el-input-number v-model="form.redbagTotal" :min="0" :precision="2" /> 元
        </el-form-item>
        <el-form-item label="红包个数">
          <el-input-number v-model="form.redbagCount" :min="1" />
        </el-form-item>
        <el-form-item label="单个金额范围">
          <el-input-number v-model="form.redbagMin" :min="0" :precision="2" :step="0.01" /> ~
          <el-input-number v-model="form.redbagMax" :min="0" :precision="2" :step="0.01" /> 元
        </el-form-item>
        <el-divider />
      </template>

      <!-- 奖品设置 -->
      <h3>🎁 奖品设置
        <el-button type="primary" size="small" @click="addPrize" style="margin-left:12px;">添加奖品</el-button>
      </h3>
      <div v-if="form.prizes.length === 0" class="empty-prizes">
        <p>暂无奖品，点击上方"添加奖品"开始配置</p>
      </div>
      <div v-for="(prize, idx) in form.prizes" :key="idx" class="prize-item">
        <div class="prize-header">
          <span>奖品 #{{ idx + 1 }}</span>
          <el-button type="danger" size="small" text @click="form.prizes.splice(idx, 1)">移除</el-button>
        </div>
        <el-row :gutter="12">
          <el-col :span="6">
            <el-input v-model="prize.name" placeholder="奖品名称" />
          </el-col>
          <el-col :span="4">
            <el-select v-model="prize.type" placeholder="类型">
              <el-option label="虚拟物品" value="virtual" />
              <el-option label="实物奖品" value="physical" />
              <el-option label="优惠券" value="coupon" />
              <el-option label="积分" value="points" />
              <el-option label="现金" value="cash" />
              <el-option label="谢谢参与" value="thanks" />
            </el-select>
          </el-col>
          <el-col :span="4">
            <el-select v-model="prize.level" placeholder="奖项等级" clearable>
              <el-option label="特等奖" value="特等奖" />
              <el-option label="一等奖" value="一等奖" />
              <el-option label="二等奖" value="二等奖" />
              <el-option label="三等奖" value="三等奖" />
              <el-option label="参与奖" value="参与奖" />
              <el-option label="谢谢参与" value="谢谢参与" />
            </el-select>
          </el-col>
          <el-col :span="3">
            <el-input v-model="prize.value" placeholder="奖品值" />
          </el-col>
          <el-col :span="3">
            <el-input-number v-model="prize.probability" :min="0" :max="100" :step="0.1" placeholder="概率%" size="small" />
          </el-col>
          <el-col :span="4">
            <el-input-number v-model="prize.stock" :min="-1" placeholder="库存" size="small" />
            <span style="font-size:.75rem;color:#999;margin-left:4px;">(-1无限)</span>
          </el-col>
        </el-row>
      </div>

      <div v-if="form.prizes.length > 0" style="margin:12px 0;padding:12px;background:#f0f9ff;border-radius:8px;">
        <strong>概率总和：</strong>
        <span :style="{ color: totalProb > 100 ? '#f56c6c' : totalProb < 100 ? '#e6a23c' : '#67c23a' }">
          {{ totalProb.toFixed(1) }}%
        </span>
        <span style="color:#999;margin-left:8px;" v-if="totalProb !== 100">
          {{ totalProb > 100 ? '⚠️ 超过100%' : totalProb < 100 ? '⚠️ 不足100%（差额为未中奖）' : '' }}
        </span>
      </div>

      <el-divider />

      <el-form-item>
        <el-button type="primary" @click="save" :loading="saving">{{ isEdit ? '保存修改' : '创建活动' }}</el-button>
        <el-button @click="$router.push('/lottery')">取消</el-button>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const saving = ref(false)
const isEdit = computed(() => !!route.params.id)
const timeRange = ref(null)

const form = reactive({
  name: '', description: '', type: 'wheel', status: 0,
  startTime: null, endTime: null,
  userLevel: 0, pointsCost: 0, dailyLimit: 0, totalLimit: 0,
  newUserOnly: false, needSignin: false, minAmount: 0,
  redbagTotal: 0, redbagCount: 0, redbagMin: 0, redbagMax: 0,
  prizes: [],
})

const totalProb = computed(() => form.prizes.reduce((s, p) => s + (p.probability || 0), 0))

watch(timeRange, (val) => {
  form.startTime = val?.[0] || null
  form.endTime = val?.[1] || null
})

function addPrize() {
  form.prizes.push({
    name: '', type: 'virtual', level: '', value: '', probability: 10, stock: -1, dailyLimit: 0, sortOrder: form.prizes.length,
  })
}

async function api(path, opts = {}) {
  const token = localStorage.getItem('admin_token')
  const res = await fetch(`/api${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...opts.headers },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  return res.json()
}

async function loadActivity() {
  if (!isEdit.value) return
  loading.value = true
  const res = await api(`/lottery/activities/${route.params.id}`)
  if (res.code === 0 && res.data) {
    Object.assign(form, res.data)
    form.prizes = res.data.prizes || []
    if (form.startTime || form.endTime) {
      timeRange.value = [form.startTime, form.endTime]
    }
  }
  loading.value = false
}

async function save() {
  if (!form.name.trim()) return ElMessage.warning('请输入活动名称')
  saving.value = true
  const path = isEdit.value ? `/lottery/admin/activities/${route.params.id}` : '/lottery/admin/activities'
  const method = isEdit.value ? 'PUT' : 'POST'
  const res = await api(path, { method, body: form })
  saving.value = false
  if (res.code === 0) {
    ElMessage.success(res.message)
    router.push('/lottery')
  } else {
    ElMessage.error(res.message)
  }
}

onMounted(loadActivity)
</script>

<style scoped>
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.page-header h2 { margin: 0; }
.card { background: #fff; border-radius: 12px; padding: 24px; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
.form-tip { font-size: .8rem; color: #909399; margin-left: 8px; }
.prize-item { background: #fafafa; border-radius: 8px; padding: 16px; margin-bottom: 12px; border: 1px solid #e4e7ed; }
.prize-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; font-weight: 600; }
.empty-prizes { text-align: center; padding: 40px; color: #c0c4cc; background: #fafafa; border-radius: 8px; margin-bottom: 16px; }
h3 { margin: 0 0 16px; font-size: 1.1rem; }
</style>
