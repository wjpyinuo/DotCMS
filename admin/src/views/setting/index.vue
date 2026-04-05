<template>
  <div>
    <div class="page-header"><h2>系统设置</h2><el-button type="primary" :loading="saving" @click="handleSave">保存设置</el-button></div>
    <el-tabs v-model="tab">
      <el-tab-pane label="站点信息" name="site">
        <div class="card" style="max-width:600px;">
          <el-form :model="form" label-width="100px">
            <el-form-item label="站点名称"><el-input v-model="form['site.name']" /></el-form-item>
            <el-form-item label="站点 URL"><el-input v-model="form['site.url']" placeholder="https://example.com" /></el-form-item>
            <el-form-item label="Logo"><el-input v-model="form['site.logo']" placeholder="Logo URL" /></el-form-item>
            <el-form-item label="ICP 备案"><el-input v-model="form['site.icp']" placeholder="京ICP备xxxxxx号" /></el-form-item>
            <el-form-item label="版权信息"><el-input v-model="form['site.copyright']" /></el-form-item>
          </el-form>
        </div>
      </el-tab-pane>
      <el-tab-pane label="会员设置" name="member">
        <div class="card" style="max-width:600px;">
          <el-form :model="form" label-width="120px">
            <el-form-item label="允许注册"><el-switch v-model="regEnabled" active-value="1" inactive-value="0" /></el-form-item>
            <el-form-item label="默认角色"><el-input v-model="form['member.default_role']" placeholder="member" /></el-form-item>
          </el-form>
        </div>
      </el-tab-pane>
      <el-tab-pane label="外观" name="theme">
        <div class="card" style="max-width:600px;">
          <el-form :model="form" label-width="100px">
            <el-form-item label="当前主题"><el-input v-model="form['theme.active']" placeholder="default" /></el-form-item>
          </el-form>
        </div>
      </el-tab-pane>
      <el-tab-pane label="域名管理" name="domains">
        <div class="card">
          <div style="display:flex;gap:8px;margin-bottom:16px;">
            <el-input v-model="newDomain" placeholder="输入域名" style="width:300px" />
            <el-button type="primary" @click="addDomain">添加</el-button>
          </div>
          <el-table :data="domains" stripe>
            <el-table-column prop="domain" label="域名" />
            <el-table-column prop="isMain" label="主域名" width="80"><template #default="{ row }"><el-tag v-if="row.isMain" type="success" size="small">主域名</el-tag></template></el-table-column>
            <el-table-column prop="isActive" label="状态" width="80"><template #default="{ row }"><el-tag :type="row.isActive?'success':'info'" size="small">{{ row.isActive?'启用':'禁用' }}</el-tag></template></el-table-column>
            <el-table-column label="操作" width="80"><template #default="{ row }"><el-popconfirm title="删除？" @confirm="removeDomain(row.id)"><template #reference><el-button size="small" type="danger">删除</el-button></template></el-popconfirm></template></el-table-column>
          </el-table>
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>
<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'

const tab=ref('site');const saving=ref(false);const newDomain=ref('')
const form=reactive({});const domains=ref([])
const regEnabled=computed({get:()=>form['member.enable_register']||'1',set:v=>form['member.enable_register']=v})

async function load(){try{const res=await api.get('/config');const cfg=res.data||{};Object.keys(cfg).forEach(k=>form[k]=cfg[k])}catch{};try{const res=await api.get('/config/domains');domains.value=res.data||[]}catch{}}

async function handleSave(){saving.value=true;try{await api.put('/config',{settings:form});ElMessage.success('保存成功')}finally{saving.value=false}}

async function addDomain(){if(!newDomain.value)return;await api.post('/config/domains',{domain:newDomain.value});ElMessage.success('添加成功');newDomain.value='';load()}
async function removeDomain(id){await api.delete(`/config/domains/${id}`);ElMessage.success('已删除');load()}
onMounted(load)
</script>
