<template>
  <div>
    <div class="page-header"><h2>媒体管理</h2>
      <el-upload :action="'/api/media/upload'" :headers="{Authorization:'Bearer '+token}" :on-success="handleSuccess" :show-file-list="false" accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx">
        <el-button type="primary">上传文件</el-button>
      </el-upload>
    </div>
    <div class="card">
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;">
        <div v-for="m in list" :key="m.id" style="border:1px solid #eee;border-radius:8px;overflow:hidden;cursor:pointer;" @click="selectMedia(m)">
          <div style="aspect-ratio:1;background:#f5f5f5;display:flex;align-items:center;justify-content:center;overflow:hidden;">
            <img v-if="m.mimetype?.startsWith('image')" :src="m.url" style="width:100%;height:100%;object-fit:cover;">
            <span v-else style="font-size:2rem;">📄</span>
          </div>
          <div style="padding:8px;font-size:.8rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">{{ m.originalName }}</div>
        </div>
      </div>
      <div v-if="!list.length" style="text-align:center;padding:60px;color:#999;">暂无媒体文件</div>
    </div>
    <el-dialog v-model="previewVisible" title="媒体详情" width="500px">
      <div v-if="selected" style="text-align:center;">
        <img v-if="selected.mimetype?.startsWith('image')" :src="selected.url" style="max-width:100%;border-radius:8px;">
        <div style="margin-top:16px;text-align:left;font-size:.9rem;">
          <p><strong>文件名：</strong>{{ selected.originalName }}</p>
          <p><strong>大小：</strong>{{ (selected.size/1024).toFixed(1) }} KB</p>
          <p><strong>URL：</strong><el-input :model-value="selected.url" readonly size="small" style="margin-top:4px;" /></p>
        </div>
      </div>
      <template #footer><el-popconfirm title="删除此文件？" @confirm="handleDelete"><template #reference><el-button type="danger">删除</el-button></template></el-popconfirm><el-button @click="previewVisible=false">关闭</el-button></template>
    </el-dialog>
  </div>
</template>
<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../../api'
const list=ref([]);const previewVisible=ref(false);const selected=ref(null);const token=localStorage.getItem('admin_token')
async function load(){try{const res=await api.get('/media',{params:{pageSize:50}});list.value=res.data?.data||[]}catch{}}
function selectMedia(m){selected.value=m;previewVisible.value=true}
function handleSuccess(){ElMessage.success('上传成功');load()}
async function handleDelete(){await api.delete(`/media/${selected.value.id}`);ElMessage.success('已删除');previewVisible.value=false;load()}
onMounted(load)
</script>
