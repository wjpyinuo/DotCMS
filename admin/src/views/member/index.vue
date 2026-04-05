<template>
  <div>
    <div class="page-header"><h2>会员管理</h2><el-button type="primary" @click="showDialog()">添加会员</el-button></div>
    <div class="card">
      <div style="display:flex;gap:12px;margin-bottom:16px;">
        <el-input v-model="query.keyword" placeholder="搜索用户名/邮箱" clearable style="width:240px" @clear="load" @keyup.enter="load" />
        <el-select v-model="query.status" placeholder="状态" clearable style="width:120px" @change="load"><el-option label="正常" :value="1" /><el-option label="禁用" :value="0" /></el-select>
        <el-button @click="load">搜索</el-button>
      </div>
      <el-table :data="list" stripe v-loading="loading">
        <el-table-column prop="username" label="用户名" />
        <el-table-column prop="nickname" label="昵称" />
        <el-table-column prop="email" label="邮箱" show-overflow-tooltip />
        <el-table-column prop="phone" label="手机" width="120" />
        <el-table-column prop="role.name" label="角色" width="100" />
        <el-table-column prop="level" label="等级" width="80"><template #default="{ row }">Lv.{{ row.level }}</template></el-table-column>
        <el-table-column prop="points" label="积分" width="80" />
        <el-table-column prop="status" label="状态" width="80"><template #default="{ row }"><el-tag :type="row.status===1?'success':'danger'" size="small">{{ row.status===1?'正常':'禁用' }}</el-tag></template></el-table-column>
        <el-table-column prop="createdAt" label="注册时间" width="160"><template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template></el-table-column>
        <el-table-column label="操作" width="150">
          <template #default="{ row }">
            <el-button size="small" @click="showDialog(row)">编辑</el-button>
            <el-popconfirm title="删除此会员？" @confirm="handleDelete(row.id)"><template #reference><el-button size="small" type="danger">删除</el-button></template></el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
      <div style="display:flex;justify-content:flex-end;margin-top:16px;"><el-pagination background layout="total, prev, pager, next" :total="total" :page-size="query.pageSize" :current-page="query.page" @current-change="p=>{query.page=p;load()}" /></div>
    </div>
    <el-dialog v-model="visible" :title="editId?'编辑会员':'添加会员'" width="500px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="用户名"><el-input v-model="form.username" :disabled="!!editId" /></el-form-item>
        <el-form-item label="邮箱"><el-input v-model="form.email" /></el-form-item>
        <el-form-item label="昵称"><el-input v-model="form.nickname" /></el-form-item>
        <el-form-item label="手机"><el-input v-model="form.phone" /></el-form-item>
        <el-form-item label="密码"><el-input v-model="form.password" type="password" :placeholder="editId?'留空不修改':'请输入密码'" /></el-form-item>
        <el-form-item label="状态"><el-switch v-model="form.status" :active-value="1" :inactive-value="0" active-text="正常" inactive-text="禁用" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="visible=false">取消</el-button><el-button type="primary" @click="handleSave">保存</el-button></template>
    </el-dialog>
  </div>
</template>
<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'
const list=ref([]);const total=ref(0);const loading=ref(false);const visible=ref(false);const editId=ref('')
const query=reactive({page:1,pageSize:20,keyword:'',status:undefined})
const form=reactive({username:'',email:'',nickname:'',phone:'',password:'',status:1,roleId:''})
async function load(){loading.value=true;try{const res=await api.get('/users',{params:query});list.value=res.data?.data||[];total.value=res.pagination?.total||0}finally{loading.value=false}}
function showDialog(row){if(row){editId.value=row.id;Object.assign(form,{username:row.username,email:row.email,nickname:row.nickname,phone:row.phone,password:'',status:row.status})}else{editId.value='';Object.assign(form,{username:'',email:'',nickname:'',phone:'',password:'',status:1})}visible.value=true}
async function handleSave(){if(!form.username)return ElMessage.warning('请输入用户名');if(editId.value){const d={...form};if(!d.password)delete d.password;await api.put(`/users/${editId.value}`,d)}else{if(!form.password)form.password='123456';const roles=await api.get('/roles');const memberRole=(roles.data||[]).find(r=>r.name==='普通会员')||roles.data?.[0];form.roleId=memberRole?.id;await api.post('/users',form)}ElMessage.success('保存成功');visible.value=false;load()}
async function handleDelete(id){await api.delete(`/users/${id}`);ElMessage.success('删除成功');load()}
onMounted(load)
</script>
