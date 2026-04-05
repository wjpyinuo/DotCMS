<template>
  <div>
    <div class="page-header"><h2>插件 & Webhook</h2></div>
    <el-tabs v-model="tab">
      <el-tab-pane label="插件" name="plugins">
        <div class="card">
          <el-table :data="plugins" stripe v-loading="loading">
            <el-table-column prop="name" label="插件名" />
            <el-table-column prop="slug" label="标识" />
            <el-table-column prop="version" label="版本" width="80" />
            <el-table-column prop="isActive" label="状态" width="80"><template #default="{ row }"><el-tag :type="row.isActive?'success':'info'" size="small">{{ row.isActive?'启用':'禁用' }}</el-tag></template></el-table-column>
            <el-table-column label="操作" width="120">
              <template #default="{ row }">
                <el-button size="small" @click="togglePlugin(row)">{{ row.isActive?'禁用':'启用' }}</el-button>
                <el-popconfirm title="删除？" @confirm="deletePlugin(row.id)"><template #reference><el-button size="small" type="danger">删除</el-button></template></el-popconfirm>
              </template>
            </el-table-column>
          </el-table>
          <el-empty v-if="!plugins.length" description="暂无插件" />
        </div>
      </el-tab-pane>
      <el-tab-pane label="Webhooks" name="webhooks">
        <div class="card">
          <div style="margin-bottom:16px;"><el-button type="primary" @click="showWebhookDialog()">添加 Webhook</el-button></div>
          <el-table :data="webhooks" stripe v-loading="loading">
            <el-table-column prop="name" label="名称" />
            <el-table-column prop="url" label="URL" show-overflow-tooltip />
            <el-table-column prop="events" label="事件"><template #default="{ row }">{{ parseEvents(row.events).join(', ') || '全部' }}</template></el-table-column>
            <el-table-column prop="isActive" label="状态" width="80"><template #default="{ row }"><el-tag :type="row.isActive?'success':'info'" size="small">{{ row.isActive?'启用':'禁用' }}</el-tag></template></el-table-column>
            <el-table-column label="操作" width="180">
              <template #default="{ row }">
                <el-button size="small" @click="testWebhook(row.id)">测试</el-button>
                <el-button size="small" @click="showWebhookDialog(row)">编辑</el-button>
                <el-popconfirm title="删除？" @confirm="deleteWebhook(row.id)"><template #reference><el-button size="small" type="danger">删除</el-button></template></el-popconfirm>
              </template>
            </el-table-column>
          </el-table>
          <el-empty v-if="!webhooks.length" description="暂无 Webhook" />
        </div>
      </el-tab-pane>
    </el-tabs>
    <el-dialog v-model="whVisible" :title="whEditId?'编辑 Webhook':'添加 Webhook'" width="500px">
      <el-form :model="whForm" label-width="80px">
        <el-form-item label="名称"><el-input v-model="whForm.name" /></el-form-item>
        <el-form-item label="URL"><el-input v-model="whForm.url" placeholder="https://..." /></el-form-item>
        <el-form-item label="Secret"><el-input v-model="whForm.secret" placeholder="可选" /></el-form-item>
        <el-form-item label="事件"><el-select v-model="whForm.events" multiple filterable allow-create placeholder="留空=全部事件" style="width:100%">
          <el-option v-for="e in eventOptions" :key="e" :label="e" :value="e" />
        </el-select></el-form-item>
      </el-form>
      <template #footer><el-button @click="whVisible=false">取消</el-button><el-button type="primary" @click="saveWebhook">保存</el-button></template>
    </el-dialog>
  </div>
</template>
<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'

const tab=ref('plugins');const loading=ref(false)
const plugins=ref([]);const webhooks=ref([])
const whVisible=ref(false);const whEditId=ref('')
const whForm=reactive({name:'',url:'',secret:'',events:[]})
const eventOptions=['article.create','article.update','article.delete','user.register','user.login','comment.create','inquiry.create','inquiry.reply','form.submit','member.level_up']

function parseEvents(s){try{return JSON.parse(s||'[]')}catch{return[]}}
async function load(){loading.value=true;try{const[p,w]=await Promise.all([api.get('/plugins'),api.get('/webhooks')]);plugins.value=p.data?.plugins||[];webhooks.value=w.data||[]}finally{loading.value=false}}
async function togglePlugin(row){await api.put(`/plugins/${row.id}/toggle`);ElMessage.success('已更新');load()}
async function deletePlugin(id){await api.delete(`/plugins/${id}`);ElMessage.success('已删除');load()}
function showWebhookDialog(row){if(row){whEditId.value=row.id;Object.assign(whForm,{name:row.name,url:row.url,secret:row.secret,events:parseEvents(row.events)})}else{whEditId.value='';Object.assign(whForm,{name:'',url:'',secret:'',events:[]})}whVisible.value=true}
async function saveWebhook(){if(!whForm.name||!whForm.url)return ElMessage.warning('请填写名称和URL');if(whEditId.value)await api.put(`/webhooks/${whEditId.value}`,whForm);else await api.post('/webhooks',whForm);ElMessage.success('保存成功');whVisible.value=false;load()}
async function deleteWebhook(id){await api.delete(`/webhooks/${id}`);ElMessage.success('已删除');load()}
async function testWebhook(id){try{const res=await api.post(`/webhooks/${id}/test`);ElMessage.success(res.data?.ok?'测试成功':'已发送，响应异常')}catch{ElMessage.error('测试失败')}}
onMounted(load)
</script>
