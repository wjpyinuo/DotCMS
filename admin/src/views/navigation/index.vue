<template>
  <div>
    <div class="page-header"><h2>导航菜单</h2></div>
    <div class="card" v-loading="loading">
      <div v-for="nav in list" :key="nav.id" style="margin-bottom:24px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3>{{ nav.name }} <el-tag size="small">{{ nav.location }}</el-tag></h3>
          <el-button size="small" type="primary" @click="editNav(nav)">编辑菜单</el-button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <el-tag v-for="(item,i) in parseItems(nav.items)" :key="i" size="large" closable @close="removeItem(nav,i)">{{ item.label }} → {{ item.url }}</el-tag>
          <el-tag v-if="!parseItems(nav.items).length" type="info">暂无菜单项</el-tag>
        </div>
      </div>
      <el-empty v-if="!list.length" description="暂无导航" />
    </div>
    <el-dialog v-model="visible" title="编辑导航" width="600px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="名称"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="位置">
          <el-select v-model="form.location"><el-option label="顶部" value="header" /><el-option label="底部" value="footer" /></el-select>
        </el-form-item>
      </el-form>
      <h4 style="margin:16px 0 12px;">菜单项</h4>
      <div v-for="(item,i) in formItems" :key="i" style="display:flex;gap:8px;margin-bottom:8px;">
        <el-input v-model="item.label" placeholder="名称" style="flex:1" />
        <el-input v-model="item.url" placeholder="链接" style="flex:2" />
        <el-button type="danger" text @click="formItems.splice(i,1)">删除</el-button>
      </div>
      <el-button type="primary" text @click="formItems.push({label:'',url:'',target:'_self'})">+ 添加菜单项</el-button>
      <template #footer><el-button @click="visible=false">取消</el-button><el-button type="primary" @click="handleSave">保存</el-button></template>
    </el-dialog>
  </div>
</template>
<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'
const list=ref([]);const loading=ref(false);const visible=ref(false);const editId=ref('')
const form=reactive({name:'',location:'header'});const formItems=ref([])
function parseItems(s){try{return JSON.parse(s||'[]')}catch{return[]}}
async function load(){loading.value=true;try{const res=await api.get('/navigations');list.value=res.data||[]}finally{loading.value=false}}
function editNav(nav){editId.value=nav.id;form.name=nav.name;form.location=nav.location;formItems.value=parseItems(nav.items);visible.value=true}
function removeItem(nav,i){const items=parseItems(nav.items);items.splice(i,1);api.put(`/navigations/${nav.id}`,{...nav,items:JSON.stringify(items)}).then(()=>{ElMessage.success('已更新');load()})}
async function handleSave(){await api.put(`/navigations/${editId.value}`,{...form,items:JSON.stringify(formItems.value)});ElMessage.success('保存成功');visible.value=false;load()}
onMounted(load)
</script>
