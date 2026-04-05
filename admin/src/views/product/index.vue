<template>
  <div>
    <div class="page-header"><h2>产品管理</h2></div>
    <el-tabs v-model="tab">
      <!-- 产品属性 -->
      <el-tab-pane label="产品属性" name="attrs">
        <div class="card">
          <div style="margin-bottom:16px;"><el-button type="primary" @click="showAttrDialog()">添加属性</el-button></div>
          <el-table :data="attrs" stripe v-loading="loading">
            <el-table-column prop="name" label="属性名" />
            <el-table-column prop="type" label="类型" width="100">
              <template #default="{ row }"><el-tag size="small">{{ typeMap[row.type] || row.type }}</el-tag></template>
            </el-table-column>
            <el-table-column label="可选值" min-width="200">
              <template #default="{ row }">
                <el-tag v-for="v in parseValues(row.values)" :key="v" size="small" style="margin:2px;">{{ v }}</el-tag>
                <el-tag v-if="!parseValues(row.values).length" type="info" size="small">无</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="isFilter" label="可筛选" width="80"><template #default="{ row }">{{ row.isFilter ? '✅' : '-' }}</template></el-table-column>
            <el-table-column prop="isSku" label="SKU维度" width="90"><template #default="{ row }">{{ row.isSku ? '✅' : '-' }}</template></el-table-column>
            <el-table-column label="操作" width="120">
              <template #default="{ row }">
                <el-button size="small" @click="showAttrDialog(row)">编辑</el-button>
                <el-popconfirm title="删除？" @confirm="deleteAttr(row.id)"><template #reference><el-button size="small" type="danger">删除</el-button></template></el-popconfirm>
              </template>
            </el-table-column>
          </el-table>
          <el-empty v-if="!attrs.length" description="暂无属性" />
        </div>
      </el-tab-pane>

      <!-- 产品 SKU -->
      <el-tab-pane label="SKU 管理" name="skus">
        <div class="card">
          <div style="display:flex;gap:12px;margin-bottom:16px;">
            <el-select v-model="selectedProduct" filterable placeholder="选择产品" style="width:300px" @change="loadSkus">
              <el-option v-for="p in products" :key="p.id" :label="p.title" :value="p.id" />
            </el-select>
          </div>
          <el-table :data="skus" stripe v-loading="skuLoading" v-if="selectedProduct">
            <el-table-column prop="name" label="SKU名称" />
            <el-table-column label="属性" min-width="150">
              <template #default="{ row }">
                <el-tag v-for="(v,k) in parseAttrs(row.attributes)" :key="k" size="small" style="margin:2px;">{{ k }}: {{ v }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="price" label="价格" width="100">
              <template #default="{ row }">¥{{ row.price }}</template>
            </el-table-column>
            <el-table-column prop="stock" label="库存" width="100">
              <template #default="{ row }">
                <el-tag :type="row.stock > 0 ? 'success' : 'danger'" size="small">{{ row.stock }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="skuCode" label="编码" width="120" />
            <el-table-column prop="isActive" label="启用" width="70"><template #default="{ row }">{{ row.isActive ? '✅' : '❌' }}</template></el-table-column>
            <el-table-column label="操作" width="80">
              <template #default="{ row }"><el-popconfirm title="删除？" @confirm="deleteSku(row.id)"><template #reference><el-button size="small" type="danger">删除</el-button></template></el-popconfirm></template>
            </el-table-column>
          </el-table>
          <el-empty v-if="!selectedProduct" description="请先选择产品" />
          <el-empty v-else-if="!skus.length" description="该产品暂无 SKU" />
        </div>
      </el-tab-pane>
    </el-tabs>

    <!-- 属性弹窗 -->
    <el-dialog v-model="attrVisible" :title="attrEditId?'编辑属性':'添加属性'" width="500px">
      <el-form :model="attrForm" label-width="90px">
        <el-form-item label="属性名"><el-input v-model="attrForm.name" /></el-form-item>
        <el-form-item label="类型">
          <el-select v-model="attrForm.type" style="width:100%">
            <el-option label="下拉选择" value="select" /><el-option label="文本" value="text" /><el-option label="数字" value="number" /><el-option label="颜色" value="color" />
          </el-select>
        </el-form-item>
        <el-form-item label="可选值">
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <el-tag v-for="(v,i) in attrValues" :key="i" closable @close="attrValues.splice(i,1)">{{ v }}</el-tag>
          </div>
          <div style="display:flex;gap:8px;">
            <el-input v-model="newValue" placeholder="输入值" @keyup.enter="addValue" style="width:200px" />
            <el-button @click="addValue">添加</el-button>
          </div>
        </el-form-item>
        <el-form-item label="可筛选"><el-switch v-model="attrForm.isFilter" /></el-form-item>
        <el-form-item label="SKU维度"><el-switch v-model="attrForm.isSku" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="attrVisible=false">取消</el-button><el-button type="primary" @click="saveAttr">保存</el-button></template>
    </el-dialog>
  </div>
</template>
<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'

const tab = ref('attrs'); const loading = ref(false); const skuLoading = ref(false)
const attrs = ref([]); const skus = ref([]); const products = ref([])
const selectedProduct = ref('')
const attrVisible = ref(false); const attrEditId = ref('')
const attrForm = reactive({ name:'', type:'select', isFilter:false, isSku:false })
const attrValues = ref([]); const newValue = ref('')
const typeMap = { select:'下拉选择', text:'文本', number:'数字', color:'颜色' }

function parseValues(s) { try { return JSON.parse(s||'[]') } catch { return [] } }
function parseAttrs(s) { try { return JSON.parse(s||'{}') } catch { return {} } }
function addValue() { if(newValue.value && !attrValues.value.includes(newValue.value)) { attrValues.value.push(newValue.value); newValue.value='' } }

async function load() {
  loading.value = true
  try {
    const [aRes, pRes] = await Promise.all([api.get('/product-attributes'), api.get('/articles')])
    attrs.value = aRes.data || []; products.value = pRes.data?.data || []
  } finally { loading.value = false }
}

async function loadSkus() {
  if (!selectedProduct.value) return
  skuLoading.value = true
  try { const res = await api.get(`/products/${selectedProduct.value}/skus`); skus.value = res.data || [] }
  finally { skuLoading.value = false }
}

function showAttrDialog(row) {
  if (row) { attrEditId.value = row.id; Object.assign(attrForm, { name:row.name, type:row.type, isFilter:row.isFilter, isSku:row.isSku }); attrValues.value = parseValues(row.values) }
  else { attrEditId.value = ''; Object.assign(attrForm, { name:'', type:'select', isFilter:false, isSku:false }); attrValues.value = [] }
  attrVisible.value = true
}

async function saveAttr() {
  if (!attrForm.name) return ElMessage.warning('请输入属性名')
  const data = { ...attrForm, values: JSON.stringify(attrValues.value) }
  if (attrEditId.value) await api.put(`/product-attributes/${attrEditId.value}`, data)
  else await api.post('/product-attributes', data)
  ElMessage.success('保存成功'); attrVisible.value = false; load()
}

async function deleteAttr(id) { await api.delete(`/product-attributes/${id}`); ElMessage.success('已删除'); load() }
async function deleteSku(id) { await api.delete(`/products/skus/${id}`); ElMessage.success('已删除'); loadSkus() }

onMounted(load)
</script>
