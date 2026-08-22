const DraftDB = {
    DB_NAME: 'ProcessRecord_DB_V1',
    STORE_NAME: 'drafts',
    async getDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.DB_NAME, 1);
            request.onupgradeneeded = (e) => {
                if (!e.target.result.objectStoreNames.contains(this.STORE_NAME)) {
                    e.target.result.createObjectStore(this.STORE_NAME);
                }
            };
            request.onsuccess = (e) => resolve(e.target.result);
            request.onerror = (e) => reject(e);
        });
    },
    async setItem(key, value) {
        const db = await this.getDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(this.STORE_NAME, 'readwrite');
            tx.objectStore(this.STORE_NAME).put(value, key);
            tx.oncomplete = () => resolve();
            tx.onerror = (e) => reject(e);
        });
    },
    async getItem(key) {
        const db = await this.getDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(this.STORE_NAME, 'readonly');
            const req = tx.objectStore(this.STORE_NAME).get(key);
            req.onsuccess = () => resolve(req.result);
            req.onerror = (e) => reject(e);
        });
    },
    async removeItem(key) {
        const db = await this.getDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(this.STORE_NAME, 'readwrite');
            tx.objectStore(this.STORE_NAME).delete(key);
            tx.oncomplete = () => resolve();
        });
    }
};

// 【缓存机制 1】: 初始化全局缓存对象
if (!window._ProcessRecordDrafts) {
    window._ProcessRecordDrafts = {};
}

Vue.component('process-record-panel', {
    props: {
        projectId: {
            type: [String, Number],
            required: true
        },
        projectNumber: {
            type: String,
            default: ''
        }
    },
    template: `
            <div class="main-panel" style="width:100%;height:100%">
                <div class="content-wrapper">
                    <div class="card">
                        <div class="draft-status-bar d-flex justify-content-between align-items-center mb-4">
                            <div class="status-left d-flex align-items-center">
                                <div class="project-badge mr-3">
                                    <i class="el-icon-price-tag mr-1"></i>
                                    <span style="font-weight: bold;">
                                        {{ recordInfo ? (recordInfo.projectNumber || recordInfo.project_number) : projectId }}
                                    </span>
                                </div>
                                
                                <span class="text-muted" v-if="lastSavedTime" style="font-size: 13px;">
                                    <i class="el-icon-time"></i> 上次保存: {{ lastSavedTime }}
                                </span>
                            </div>
                            <div class="status-right">
                                <el-button 
                                    type="primary" 
                                    size="small" 
                                    icon="el-icon-folder-checked" 
                                    :disabled="!hasUnsavedChanges"
                                    @click="handleManualSave">
                                    {{ hasUnsavedChanges ? '保存草稿' : '已保存' }}
                                </el-button>
                            </div>
                        </div>
                        <div class="card-body">
                            <h4 class="card-title">新建设计过程记录表</h4>
                            <p class="card-description">
                               请填写此零件/工序的相关信息，并从下方按钮列表中选择需要包含的检查项 (Sheet)。
                            </p>
                            
                            <el-form ref="recordForm" :model="recordForm" :rules="rules" label-width="120px" label-position="right">
                                <!-- 1. 零件和工序信息 -->
                                <el-row :gutter="20">
                                    <el-col :span="12">
                                        <el-form-item label="零件名称" prop="partName">
                                            <el-input v-model="recordForm.partName" placeholder="例如: 左前门外板"></el-input>
                                        </el-form-item>
                                    </el-col>
                                    <el-col :span="12">
                                        <el-form-item label="工序名称" prop="processName">
                                            <el-input v-model="recordForm.processName" placeholder="例如: OP10-拉延"></el-input>
                                        </el-form-item>
                                    </el-col>
                                </el-row>
                                
                                <el-row :gutter="20" style="background: #f8f9fa; padding: 15px 10px; border-radius: 6px; margin: 0 1px 15px 1px; border-left: 4px solid #67c23a;">
                                    <el-col :span="24">
                                        <el-form-item label="模具类型" prop="moldType" :rules="[{ required: true, message: '请选择模具类型', trigger: 'change' }]">
                                            <el-radio-group v-model="recordForm.moldType">
                                                <el-radio label="拉延模">拉延模</el-radio>
                                                <el-radio label="后工序模具">后工序模具</el-radio>
                                                <el-radio label="落料模具">落料模具</el-radio>
                                                <el-radio label="包边模具">包边模具</el-radio>
                                                <el-radio label="多工位模具">多工位模具</el-radio>
                                            </el-radio-group>
                                        </el-form-item>
                                    </el-col>
                                    
                                    <el-col :span="12" v-if="['拉延模', '后工序模具', '多工位模具'].includes(recordForm.moldType)">
                                        <el-form-item label="有无修边">
                                            <el-radio-group v-model="recordForm.hasTrimming">
                                                <el-radio label="有">有修边</el-radio>
                                                <el-radio label="无">无修边</el-radio>
                                            </el-radio-group>
                                        </el-form-item>
                                    </el-col>
                                    <el-col :span="12" v-if="recordForm.moldType === '拉延模'">
                                        <el-form-item label="有无压料芯">
                                            <el-radio-group v-model="recordForm.hasBlankHolder">
                                                <el-radio label="有">有压料芯</el-radio>
                                                <el-radio label="无">无压料芯</el-radio>
                                            </el-radio-group>
                                        </el-form-item>
                                    </el-col>
                                    <el-col :span="12" v-if="recordForm.moldType === '落料模具'">
                                        <el-form-item label="有无压料托料芯">
                                            <el-radio-group v-model="recordForm.hasBlankSupportPad">
                                                <el-radio label="有">有压料托料芯</el-radio>
                                                <el-radio label="无">无压料托料芯</el-radio>
                                            </el-radio-group>
                                        </el-form-item>
                                    </el-col>
                                    <el-col :span="12" v-if="recordForm.moldType === '多工位模具'">
                                        <el-form-item label="有无拉延">
                                            <el-radio-group v-model="recordForm.hasDrawing">
                                                <el-radio label="有">有拉延</el-radio>
                                                <el-radio label="无">无拉延</el-radio>
                                            </el-radio-group>
                                        </el-form-item>
                                    </el-col>
                                </el-row>

                                <el-divider>详细规格信息</el-divider>
                                
                                <!-- 基础信息部分 -->
                                <el-row :gutter="20">
                                    <el-col :span="12"><el-form-item label="制件材质" prop="material"><el-input v-model="recordForm.material"></el-input></el-form-item></el-col>
                                    <el-col :span="12"><el-form-item label="制件料厚" prop="thickness"><el-input v-model="recordForm.thickness" placeholder="例如: 1.2"></el-input></el-form-item></el-col>
                                </el-row>
                                <el-row :gutter="20">
                                    <el-col :span="12"><el-form-item label="抗拉强度" prop="tensileStrength"><el-input v-model="recordForm.tensileStrength" placeholder="例如: 350"></el-input></el-form-item></el-col>
                                    <el-col :span="12"><el-form-item label="客户名称" prop="customerName"><el-input v-model="recordForm.customerName"></el-input></el-form-item></el-col>
                                </el-row>
                                
                                <el-form-item label="模具图号" prop="moldDrawingNumber"><el-input v-model="recordForm.moldDrawingNumber" type="textarea" :rows="2"></el-input></el-form-item>
                                
                                <!-- 【修改】将设备分为主线和副线，使用两列布局 -->
                                <el-row :gutter="20">
                                    <el-col :span="12">
                                        <el-form-item label="使用设备 (主线)" prop="equipment">
                                            <el-input v-model="recordForm.equipment" placeholder="必填"></el-input>
                                        </el-form-item>
                                    </el-col>
                                    <el-col :span="12">
                                        <el-form-item label="使用设备 (副线)" prop="subEquipment">
                                            <el-input v-model="recordForm.subEquipment" placeholder="选填，无则留空"></el-input>
                                        </el-form-item>
                                    </el-col>
                                </el-row>
                                
                                <el-divider>人员信息</el-divider>

                                <el-row :gutter="20">
                                    <el-col :span="12">
                                        <el-form-item label="设计人员" prop="designerName">
                                            <el-input v-model="recordForm.designerName" placeholder="请输入提交人姓名"></el-input>
                                        </el-form-item>
                                    </el-col>
                                    <el-col :span="12">
                                        <el-form-item label="日期" prop="designerDate">
                                            <el-date-picker type="date" placeholder="选择日期" v-model="recordForm.designerDate" style="width: 100%;"></el-date-picker>
                                        </el-form-item>
                                    </el-col>
                                </el-row>
                                <el-row :gutter="20">
                                    <el-col :span="12">
                                        <el-form-item label="校对人员" prop="checkerName">
                                            <el-input v-model="recordForm.checkerName" placeholder="提交后由校对人员填写" disabled></el-input>
                                        </el-form-item>
                                    </el-col>
                                    <el-col :span="12">
                                        <el-form-item label="日期" prop="checkerDate">
                                            <el-date-picker type="date" v-model="recordForm.checkerDate" style="width: 100%;" disabled></el-date-picker>
                                        </el-form-item>
                                    </el-col>
                                </el-row>
                                <el-row :gutter="20">
                                    <el-col :span="12">
                                        <el-form-item label="审核人员" prop="auditorName">
                                            <el-input v-model="recordForm.auditorName" placeholder="提交后由审核人员填写" disabled></el-input>
                                        </el-form-item>
                                    </el-col>
                                    <el-col :span="12">
                                        <el-form-item label="日期" prop="auditorDate">
                                            <el-date-picker type="date" v-model="recordForm.auditorDate" style="width: 100%;" disabled></el-date-picker>
                                        </el-form-item>
                                    </el-col>
                                </el-row>

                                <el-divider>尺寸与重量</el-divider>
                                
                                <el-form-item label="报价 尺寸">
                                    <el-row :gutter="10">
                                        <el-col :span="7">
                                            <el-input v-model="recordForm.quoteSize.length" placeholder="长度(mm)"></el-input>
                                        </el-col>
                                        <el-col :span="1" class="text-center">X</el-col>
                                        <el-col :span="7">
                                            <el-input v-model="recordForm.quoteSize.width" placeholder="宽度(mm)"></el-input>
                                        </el-col>
                                        <el-col :span="1" class="text-center">X</el-col>
                                        <el-col :span="7">
                                            <el-input v-model="recordForm.quoteSize.height" placeholder="高度(mm)"></el-input>
                                        </el-col>
                                    </el-row>
                                </el-form-item>
                                
                                <el-form-item label="报价 重量" prop="quoteWeight">
                                    <el-input v-model="recordForm.quoteWeight" placeholder="重量"><template slot="append">T</template></el-input>
                                </el-form-item>
                                
                                <el-form-item label="实际 尺寸">
                                     <el-row :gutter="10">
                                        <el-col :span="7">
                                            <el-input v-model="recordForm.actualSize.length" placeholder="长度(mm)"></el-input>
                                        </el-col>
                                        <el-col :span="1" class="text-center">X</el-col>
                                        <el-col :span="7">
                                            <el-input v-model="recordForm.actualSize.width" placeholder="宽度(mm)"></el-input>
                                        </el-col>
                                        <el-col :span="1" class="text-center">X</el-col>
                                        <el-col :span="7">
                                            <el-input v-model="recordForm.actualSize.height" placeholder="高度(mm)"></el-input>
                                        </el-col>
                                     </el-row>
                                </el-form-item>
                                
                                <el-form-item label="实际 重量" prop="actualWeight">
                                    <el-input v-model="recordForm.actualWeight" placeholder="重量"><template slot="append">T</template></el-input>
                                </el-form-item>
                                
                                <el-divider>检查项文件上传</el-divider>

                                <el-form-item label="检查项文件" prop="sheetFiles">
                                    <div class="p-3 border rounded">
                                            <el-row :gutter="10" class="mb-3">
                                                <!-- 默认项选择区域 -->
                                                <el-col :span="12">
                                                    <div class="d-flex align-items-center">
                                                        <el-select 
                                                                                                        v-model="selectedTemplateKeys" 
                                                                                                        multiple 
                                                                                                        collapse-tags 
                                                                                                        placeholder="请勾选需要的模板(可多选)" 
                                                                                                        size="small" 
                                                                                                        style="flex-grow: 1; margin-right: 10px;">
                                                                                                        <el-option
                                                                                                            v-for="item in availableSheetTemplates"
                                                                                                            :key="item.key"
                                                                                                            :label="item.label"
                                                                                                            :value="item.key"
                                                                                                            :disabled="isItemAlreadyAdded(item.key) || mandatoryTemplateKeys.includes(item.key)">
                                                                                                            <span v-if="mandatoryTemplateKeys.includes(item.key)" style="color: #909399;">(必选) </span>
                                                                                                            <span>{{ item.name }}</span>
                                                                                                        </el-option>
                                                                                                    </el-select>
                                                        <el-button @click="addSelectedTemplates" type="primary" size="small" icon="el-icon-plus" :loading="isTemplateLoading">批量添加</el-button>
                                                    </div>
                                                </el-col>
                                    
                                                <!-- 自定义项输入区域 -->
                                                <el-col :span="12">
                                                    <div class="d-flex align-items-center">
                                                        <el-input 
                                                            v-model="customSheetName" 
                                                            placeholder="或输入自定义检查项名称" 
                                                            size="small" 
                                                            style="flex-grow: 1; margin-right: 10px;"
                                                            @keyup.enter.native="addCustomSheetItem">
                                                        </el-input>
                                                        <el-button @click="addCustomSheetItem" type="success" size="small" icon="el-icon-plus" plain>添加自定义项</el-button>
                                                    </div>
                                                </el-col>
                                            </el-row>
                                
                                            <el-table v-if="recordForm.sheetFiles.length > 0" :data="recordForm.sheetFiles" style="width: 100%" border size="medium">
                                                                                                <el-table-column prop="name" label="检查项名称" min-width="180">
                                                    <template slot-scope="scope">
                                                        <span style="color: #F56C6C;">* </span>
                                                        <span>{{ scope.row.name }}</span>
                                                        <el-tag v-if="mandatoryTemplateKeys.includes(scope.row.key)" size="mini" type="danger" effect="plain" style="margin-left:5px">必选</el-tag>
                                                    </template>
                                                </el-table-column>
                                                
                                                <el-table-column label="上传状态" min-width="250">
                                                    <template slot-scope="scope">
                                                        <div v-if="scope.row.file">
                                                            <div class="d-flex align-items-center">
                                                                <i class="el-icon-success" style="color: #67C23A; font-size: 18px; margin-right: 8px;"></i>
                                                                <div>
                                                                    <div style="font-weight: 500; line-height: 1.2;">{{ scope.row.file.name }}</div>
                                                                    <div style="font-size: 12px; color: #909399; line-height: 1.2;">
                                                                        大小: {{ (scope.row.file.size / 1024).toFixed(2) }} KB
                                                                        <el-tag size="mini" type="info" v-if="scope.row.isTemplate" effect="plain" style="margin-left:5px">模板预设</el-tag>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div v-else class="d-flex align-items-center text-muted">
                                                            <i class="el-icon-warning-outline" style="font-size: 16px; margin-right: 8px;"></i>
                                                            <span>等待上传文件...</span>
                                                        </div>
                                                    </template>
                                                </el-table-column>
                                                
                                                <el-table-column label="上传操作" width="150" align="center">
                                                    <template slot-scope="scope">
                                                        <el-upload
                                                            action="#"
                                                            :http-request="() => {}"
                                                            :auto-upload="false"
                                                            :show-file-list="false"
                                                            :limit="1" 
                                                            :on-change="(file) => handleFileChange(file, scope.row.key)"
                                                            :on-exceed="() => handleFileExceed(scope.row.key)">
                                                            <el-button v-if="!scope.row.file" slot="trigger" size="mini" type="primary" icon="el-icon-upload2">选择文件</el-button>
                                                            <el-button v-else slot="trigger" size="mini" type="warning" icon="el-icon-refresh" plain>重新选择</el-button>
                                                        </el-upload>
                                                    </template>
                                                </el-table-column>
                                
                                                                                                <el-table-column label="删除" width="100" align="center">
                                                    <template slot-scope="scope">
                                                        <el-button v-if="!mandatoryTemplateKeys.includes(scope.row.key)" @click="removeSheetFileItem(scope.row.key)" type="danger" size="mini" icon="el-icon-delete" circle plain></el-button>
                                                        <span v-else class="text-muted" style="font-size:12px;">不可删除</span>
                                                    </template>
                                                </el-table-column>
                                            </el-table>
                                            
                                            <div v-else class="text-center text-muted p-4">
                                                <p>暂未添加任何检查项，请从上方选择并添加。</p>
                                            </div>
                                    </div>
                                </el-form-item>
                                
                                <el-divider>信息提交</el-divider>
            
                                <el-form-item>
                                    <el-button type="primary" @click="submitRecord" :loading="isSubmitting" :disabled="!isReadyToSubmit">
                                        提交记录表
                                    </el-button>
                                    <el-button @click="resetForm">重置表单</el-button>
                                </el-form-item>
                            </el-form>
                        </div>
                    </div>
                </div>
            </div>
    `,

    data() {
        const validateSheetFiles = (rule, value, callback) => {
            if (!value || value.length === 0) {
                callback(new Error('请至少添加一个检查项并上传文件'));
            } else {
                const allFilesUploaded = value.every(item => item.file !== null);
                if (!allFilesUploaded) {
                    callback(new Error('所有已添加的检查项都必须上传文件'));
                } else {
                    callback();
                }
            }
        };
        const validateNumber = (rule, value, callback) => {
            if (value && !/^[0-9]+(\.[0-9]{1,3})?$/.test(value)) {
                callback(new Error('请输入有效的数字, 最多三位小数'));
            } else {
                callback();
            }
        };

        return {
            hasUnsavedChanges: false, // 是否有未保存的修改
            lastSavedTime: '',        // 上次保存时间
            initialSnapshot: '',      // 用于比对数据变更的快照
            isSubmitting: false,
            isTemplateLoading: false,
            selectedTemplateKeys: [],
            customSheetName: '',
            recordForm: {
                partName: '',
                processName: '',
                moldType: '',          // 🔥 模具类型
                hasTrimming: '无',      // 🔥 有无修边
                hasBlankHolder: '无',   // 🔥 有无压料芯
                hasBlankSupportPad: '无',// 🔥 有无压料托料芯
                hasDrawing: '无',       // 🔥 有无拉延
                material: '',
                thickness: '',
                tensileStrength: '',
                customerName: '',
                moldDrawingNumber: '',
                equipment: '',
                subEquipment: '', // 【新增】副线设备
                quoteSize: { length: '', width: '', height: '' },
                quoteWeight: '',
                actualSize: { length: '', width: '', height: '' },
                actualWeight: '',
                designerName: '',
                designerDate: new Date(),
                checkerName: null,
                checkerDate: null,
                auditorName: null,
                auditorDate: null,
                sheetFiles: []
            },
            availableSheetTemplates: [
                // 必选项（置顶）
                { key: '设计重大风险排查表', name: '设计重大风险排查表', label: '设计重大风险排查表' },
                { key: '结构FMC审核记录表', name: '结构FMC审核记录表', label: '结构FMC审核记录表' },
                { key: '材质确认表', name: '材质确认表', label: '材质确认表' },
                { key: '25条图纸点检表', name: '25条图纸点检表', label: '25条图纸点检表' },
                { key: '落料', name: '落料', label: '落料' },
                { key: '说明', name: '说明', label: '说明' },
                // 其余可选项
                { key: '减重问题清单', name: '减重问题清单', label: '减重问题清单' },
                { key: '动态干涉检查', name: '动态干涉检查', label: '动态干涉检查' },
                { key: '包边', name: '包边', label: '包边' },
                { key: '后工序', name: '后工序', label: '后工序' },
                { key: '后序压力控制专项检查表', name: '后序压力控制专项检查表', label: '后序压力控制专项检查表' },
                { key: '安全部件检查表', name: '安全部件检查表', label: '安全部件检查表' },
                { key: '废料滑落检查表', name: '废料滑落检查表', label: '废料滑落检查表' },
                { key: '拉延', name: '拉延', label: '拉延' },
                { key: '拉延调试工艺卡', name: '拉延调试工艺卡', label: '拉延调试工艺卡' },
                { key: '机床参数检查表', name: '机床参数检查表', label: '机床参数检查表' },
                { key: '目录', name: '目录', label: '目录' },
                { key: '筋厚检查报告', name: '筋厚检查报告', label: '筋厚检查报告' },
                { key: '结构正式图审核记录表', name: '结构正式图审核记录表', label: '结构正式图审核记录表' },
                { key: '静态干涉检查', name: '静态干涉检查', label: '静态干涉检查' }
            ],
            rules: {
                partName: [{ required: true, message: '零件名称不能为空', trigger: 'blur' }],
                processName: [{ required: true, message: '工序名称不能为空', trigger: 'blur' }],
                material: [{ required: true, message: '制件材质不能为空', trigger: 'blur' }],
                thickness: [{ required: true, message: '制件料厚不能为空', trigger: 'blur' }, { validator: validateNumber, trigger: 'blur' }],
                tensileStrength: [{ required: true, message: '抗拉强度不能为空', trigger: 'blur' }, { validator: validateNumber, trigger: 'blur' }],
                customerName: [{ required: true, message: '客户名称不能为空', trigger: 'blur' }],
                moldDrawingNumber: [{ required: true, message: '模具图号不能为空', trigger: 'blur' }],
                equipment: [{ required: true, message: '使用设备(主线)不能为空', trigger: 'blur' }],
                designerName: [{ required: true, message: '设计人员姓名不能为空', trigger: 'blur' }],
                designerDate: [{ type: 'date', required: true, message: '请选择设计日期', trigger: 'change' }],
                'quoteSize.length': [{ required: true, message: '长度不能为空', trigger: 'blur' }, { validator: validateNumber, trigger: 'blur' }],
                'quoteSize.width': [{ required: true, message: '宽度不能为空', trigger: 'blur' }, { validator: validateNumber, trigger: 'blur' }],
                'quoteSize.height': [{ required: true, message: '高度不能为空', trigger: 'blur' }, { validator: validateNumber, trigger: 'blur' }],
                quoteWeight: [{ required: true, message: '报价重量不能为空', trigger: 'blur' }, { validator: validateNumber, trigger: 'blur' }],
                'actualSize.length': [{ required: true, message: '长度不能为空', trigger: 'blur' }, { validator: validateNumber, trigger: 'blur' }],
                'actualSize.width': [{ required: true, message: '宽度不能为空', trigger: 'blur' }, { validator: validateNumber, trigger: 'blur' }],
                'actualSize.height': [{ required: true, message: '高度不能为空', trigger: 'blur' }, { validator: validateNumber, trigger: 'blur' }],
                actualWeight: [{ required: true, message: '实际重量不能为空', trigger: 'blur' }, { validator: validateNumber, trigger: 'blur' }],
                sheetFiles: [
                    { type: 'array', required: true },
                    { validator: validateSheetFiles, trigger: 'change' }
                ]
            }
        }
    },
    watch: {
        // 自动加载逻辑
        projectId: {
            immediate: true,
            async handler(newId) {
                if (newId) {
                    await this.loadFromCache(newId);
                }
            }
        },
        // 监听必选规则集的改变，一旦单选框变化，自动驱动文件补封
        mandatoryTemplateKeys: {
            handler(newKeys) {
                this.ensureMandatoryItems();
            },
            deep: true
        },
        // 脏检查 + 自动保存
        recordForm: {
            handler(newVal) {
                const currentString = JSON.stringify(newVal, (k, v) => v instanceof File ? 'FILE_OBJECT' : v);
                if (this.initialSnapshot && currentString !== this.initialSnapshot) {
                    this.hasUnsavedChanges = true;

                    // 防抖自动保存 (2秒)
                    if (this._saveTimer) clearTimeout(this._saveTimer);
                    this._saveTimer = setTimeout(() => {
                        this.saveToCache(this.projectId, true);
                    }, 2000);
                }
            },
            deep: true
        },
        selectedTemplateKeys() { this.hasUnsavedChanges = true; }
    },
    mounted() {
        const style = document.createElement('style');
        style.innerHTML = `
            /* --- 容器：更清爽的蓝，左侧加重音条 --- */
            .draft-status-bar {
                background: #f0f9ff; /* 比之前的 e6f7ff 更淡一点，不刺眼 */
                border: 1px solid #d9ecff;
                border-left: 4px solid #409EFF; /* 左侧加一条深蓝重音线，提升专业感 */
                border-radius: 4px;
                padding: 12px 24px;
                box-sizing: border-box;
                transition: all 0.3s;
            }
    
            /* --- 左侧区域布局 --- */
            .status-left {
                display: flex;
                align-items: baseline; /* 文字基线对齐，看着更舒服 */
            }
    
            /* --- ID 徽章：设计成代码胶囊样式 --- */
            .project-badge {
                background: #fff;
                border: 1px solid #cff5ff;
                color: #1890ff;
                padding: 4px 12px;
                border-radius: 100px; /* 胶囊圆角 */
                font-family: 'Monaco', 'Menlo', 'Consolas', monospace; /* 等宽字体 */
                font-size: 14px;
                font-weight: 600;
                letter-spacing: 0.5px;
                box-shadow: 0 2px 4px rgba(0,0,0,0.02); /* 极微弱的立体感 */
                display: flex;
                align-items: center;
            }
    
            .project-badge i {
                font-size: 12px;
                opacity: 0.8;
            }
    
            /* --- 时间文字：弱化显示 --- */
            .text-muted {
                color: #606266;
                font-size: 13px;
                margin-left: 10px;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial;
            }
            .text-muted i {
                color: #909399;
                margin-right: 4px;
            }
    
            /* --- 按钮微调 --- */
            .status-right .el-button {
                font-weight: 500;
                padding: 9px 20px;
                box-shadow: 0 2px 6px rgba(64, 158, 255, 0.2); /* 给按钮一点点投影 */
            }
            .status-right .el-button.is-disabled {
                box-shadow: none;
                background-color: #eef2f7;
                border-color: #eef2f7;
                color: #c0c4cc;
            }
        `;
        document.head.appendChild(style);

        // 1. 拦截关闭/刷新 (防止误操作直接关掉)


        // 2. 页面不可见时立即保存 (例如最小化、切Tab)
        document.addEventListener('visibilitychange', this.handleVisibilityChange);

        // 组件挂载完成后，确保必选项已添加
        this.$nextTick(() => {
            this.ensureMandatoryItems();
        });
    },
    beforeDestroy() {
        // 【核心修改】：移除监听器
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);

        // (原有逻辑) 离开页面组件时，如果有未保存，强制存一次
        if (this.hasUnsavedChanges) {
            this.saveToCache(this.projectId, true);
        }
    },

    computed: {
        isReadyToSubmit() {
            if (this.recordForm.sheetFiles.length === 0) {
                return false;
            }
            return this.recordForm.sheetFiles.every(item => item.file !== null);
        },
        mandatoryTemplateKeys() {
            let keys = [
                '设计重大风险排查表',
                '机床参数检查表',
                '安全部件检查表',
                '25条图纸点检表',
                '落料',
                '说明',
                '动态干涉检查',
                '静态干涉检查',
                '筋厚检查报告',
                '减重问题清单',
                '材质确认表',
                '结构FMC审核记录表',
                '结构正式图审核记录表'
            ];

            if (!this.recordForm.moldType) return keys;

            switch (this.recordForm.moldType) {
                case '拉延模':
                    keys.push('拉延', '拉延调试工艺卡');
                    if (this.recordForm.hasTrimming === '有') keys.push('废料滑落检查表');
                    if (this.recordForm.hasBlankHolder === '有') keys.push('后序压力控制专项检查表');
                    break;
                case '后工序模具':
                    keys.push('后工序', '后序压力控制专项检查表');
                    if (this.recordForm.hasTrimming === '有') keys.push('废料滑落检查表');
                    break;
                case '落料模具':
                    keys.push('落料');
                    if (this.recordForm.hasBlankSupportPad === '有') keys.push('后序压力控制专项检查表');
                    break;
                case '包边模具':
                    keys.push('包边');
                    break;
                case '多工位模具':
                    keys.push('后工序', '后序压力控制专项检查表');
                    if (this.recordForm.hasTrimming === '有') keys.push('废料滑落检查表');
                    if (this.recordForm.hasDrawing === '有') keys.push('拉延', '拉延调试工艺卡');
                    break;
            }

            // 全局自动过滤去重，输出安全的动态必填键集
            return [...new Set(keys)];
        }
    },
    methods: {

        handleVisibilityChange() {
            if (document.visibilityState === 'hidden' && this.hasUnsavedChanges) {
                console.log('[Cache] 页面隐藏，触发紧急保存...');
                this.saveToCache(this.projectId, true); // true = 静默保存
            }
        },

        // 【新增】：手动保存按钮点击事件
        handleManualSave() {
            this.saveToCache(this.projectId, false);
            this.$message.success('草稿保存成功！');
        },
        // 【核心修改】：使用 IndexedDB 保存 (支持 File 对象!)
        async saveToCache(pid, isAuto = false) {
            if (!pid) return;

            // 1. 清除 pending 的倒计时
            if (this._saveTimer) {
                clearTimeout(this._saveTimer);
                this._saveTimer = null;
            }

            const draftData = {
                recordForm: this.recordForm,
                selectedTemplateKeys: this.selectedTemplateKeys,
                customSheetName: this.customSheetName,
                timestamp: new Date().toLocaleString()
            };

            try {
                await DraftDB.setItem(pid, draftData);

                this.lastSavedTime = draftData.timestamp;
                this.hasUnsavedChanges = false;

                // 更新快照 (处理 File 对象)
                this.initialSnapshot = JSON.stringify(this.recordForm, (k, v) => v instanceof File ? 'FILE_OBJECT' : v);

                console.log(`[Cache DB] 保存成功 (含文件): ${pid}, 模式: ${isAuto ? '自动' : '手动'}`);

                // 2. 只有【手动保存】时才弹窗
                if (!isAuto) {
                    // 【修改点】：这里改成了弹窗
                    this.$alert('草稿保存成功！', '保存成功', {
                        confirmButtonText: '确定',
                        type: 'success',
                        showClose: false, // 禁止点右上角X关闭，强制点确定
                        center: true
                    });
                }
            } catch (e) {
                console.error("保存失败", e);
                if (!isAuto) {
                    this.$alert('保存失败，请检查浏览器存储空间。', '错误', {
                        confirmButtonText: '关闭',
                        type: 'error'
                    });
                }
            }
        },

        // 【核心修改】：从 IndexedDB 读取
        async loadFromCache(pid) {
            if (!pid) return;

            try {
                const draft = await DraftDB.getItem(pid);

                if (draft) {
                    console.log(`[Cache DB] 发现本地草稿 (ID:${pid})，正在恢复...`);

                    // 恢复数据 (包括文件!)
                    this.recordForm = draft.recordForm;
                    this.selectedTemplateKeys = draft.selectedTemplateKeys || [];
                    this.customSheetName = draft.customSheetName || '';
                    this.lastSavedTime = draft.timestamp || '';

                    this.initialSnapshot = JSON.stringify(this.recordForm, (k, v) => v instanceof File ? 'FILE_OBJECT' : v);
                    this.hasUnsavedChanges = false;

                    this.$notify({
                        title: '草稿已恢复',
                        message: `已自动加载上次(${this.lastSavedTime})未提交的内容`,
                        type: 'success',
                        position: 'bottom-right'
                    });
                } else {
                    // 没有草稿，初始化快照
                    this.initialSnapshot = JSON.stringify(this.recordForm);
                }
            } catch (e) {
                console.error("读取草稿失败", e);
            }

            // 【修复】无论是否有草稿，加载完成后确保必选项已添加
            this.ensureMandatoryItems();
        },

        handleManualSave() {
            this.saveToCache(this.projectId);
        },



        // 【新增】: 仅清空状态，不删缓存
        clearFormState() {
            // 重置为 data() 中的初始状态（除了 sheetFiles，需要显式清空）
            this.recordForm = {
                partName: '', processName: '', material: '', thickness: '',
                tensileStrength: '', customerName: '', moldDrawingNumber: '',
                equipment: '', subEquipment: '', // 【新增】重置 subEquipment
                quoteSize: { length: '', width: '', height: '' }, quoteWeight: '',
                actualSize: { length: '', width: '', height: '' }, actualWeight: '',
                designerName: '', designerDate: new Date(),
                checkerName: null, checkerDate: null, auditorName: null, auditorDate: null,
                sheetFiles: []
            };
            this.selectedTemplateKeys = [];
            this.customSheetName = '';
            // 清除校验结果
            if (this.$refs.recordForm) {
                this.$nextTick(() => this.$refs.recordForm.clearValidate());
            }
        },

        isItemAlreadyAdded(keyOrName) {
            const trimmedValue = keyOrName.trim();
            return this.recordForm.sheetFiles.some(item => item.key.trim() === trimmedValue);
        },

        async addSelectedTemplates() {
            if (!this.selectedTemplateKeys || this.selectedTemplateKeys.length === 0) {
                this.$message.warning('请至少勾选一个模板。');
                return;
            }

            const keysToAdd = this.selectedTemplateKeys.filter(key => !this.isItemAlreadyAdded(key));

            if (keysToAdd.length === 0) {
                this.$message.warning('所选模板均已添加。');
                this.selectedTemplateKeys = [];
                return;
            }

            this.isTemplateLoading = true;
            let successCount = 0;
            let failCount = 0;

            try {
                await Promise.all(keysToAdd.map(async (key) => {
                    const template = this.availableSheetTemplates.find(t => t.key === key);
                    if (!template) return;

                    try {
                        const fileName = template.name + '.xlsx';
                        const fileUrl = `/templates/${encodeURIComponent(template.name)}.xlsx`;

                        const response = await axios.get(fileUrl, {
                            responseType: 'blob',
                            validateStatus: status => status === 200
                        });

                        const file = new File([response.data], fileName, {
                            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                            lastModified: new Date().getTime()
                        });

                        this.recordForm.sheetFiles.push({
                            key: template.key,
                            name: template.name,
                            file: file,
                            isTemplate: true
                        });
                        successCount++;

                    } catch (error) {
                        console.error(`加载模板 "${template.name}" 失败:`, error);
                        failCount++;
                        this.recordForm.sheetFiles.push({
                            key: template.key,
                            name: template.name,
                            file: null,
                            isTemplate: false
                        });
                    }
                }));

                if (successCount > 0) {
                    this.$message.success(`成功添加 ${successCount} 个模板项。`);
                }
                if (failCount > 0) {
                    this.$message.warning(`${failCount} 个模板文件加载失败，已添加空项请手动上传。`);
                }

                this.selectedTemplateKeys = [];
                this.$refs.recordForm.validateField('sheetFiles');

            } catch (error) {
                console.error("批量添加模板过程发生错误:", error);
                this.$message.error("批量添加过程中发生错误。");
            } finally {
                this.isTemplateLoading = false;
            }
        },

        addCustomSheetItem() {
            const name = this.customSheetName.trim();
            if (!name) {
                this.$message.warning('请输入有效的自定义检查项名称。');
                return;
            }
            if (this.isItemAlreadyAdded(name)) {
                this.$message.error(`检查项 "${name}" 已存在，请勿重复添加。`);
                return;
            }
            this.recordForm.sheetFiles.push({ key: name, name: name, file: null, isTemplate: false });
            this.customSheetName = '';
            this.$refs.recordForm.validateField('sheetFiles');
        },

        removeSheetFileItem(sheetKeyToRemove) {
            // 阻止删除必选项
            if (this.mandatoryTemplateKeys.includes(sheetKeyToRemove)) {
                this.$message.warning(`"${sheetKeyToRemove}" 为必选检查项，无法删除。`);
                return;
            }
            this.$confirm('确定要移除此检查项及其已选择的文件吗?', '确认删除', {
                confirmButtonText: '确定',
                cancelButtonText: '取消',
                type: 'warning'
            }).then(() => {
                const index = this.recordForm.sheetFiles.findIndex(item => item.key === sheetKeyToRemove);
                if (index !== -1) {
                    this.recordForm.sheetFiles.splice(index, 1);
                    this.$message.success('检查项已移除。');
                    this.$refs.recordForm.validateField('sheetFiles');
                }
            }).catch(() => { });
        },

        handleFileChange(file, sheetKey) {
            const index = this.recordForm.sheetFiles.findIndex(sheet => sheet.key === sheetKey);
            if (index !== -1) {
                const updatedSheet = { ...this.recordForm.sheetFiles[index], file: file.raw, isTemplate: false };
                this.$set(this.recordForm.sheetFiles, index, updatedSheet);
                this.$message.success(`已为 "${updatedSheet.name}" 选择文件: ${file.name}`);
                this.$refs.recordForm.validateField('sheetFiles');
            }
        },

        handleFileExceed(sheetKey) {
            this.$message.warning(`"${sheetKey}" 只能选择一个文件，新选择的将覆盖旧的。`);
        },

        // 确保必选检查项已存在于 sheetFiles 中
        // ====== 【手术刀升级：必选表单无感静默后台下载装配引擎】 ======
        async ensureMandatoryItems() {
            if (!this.mandatoryTemplateKeys || this.mandatoryTemplateKeys.length === 0) return;

            // 1. 清理工作：如果切换了模具类型，把之前动态生成、且用户还没手动传文件的“过时旧必选表”剔除掉
            this.recordForm.sheetFiles = this.recordForm.sheetFiles.filter(item => {
                // 如果该表已不在当前的必选清单里，且它是系统预设的没上传过实体文件的，允许抹除
                if (!this.mandatoryTemplateKeys.includes(item.key) && item.isTemplate) {
                    return false;
                }
                return true;
            });

            // 2. 补齐工作：地毯式扫描缺失的必选表，启动异步抓取
            for (const key of this.mandatoryTemplateKeys) {
                const alreadyAdded = this.recordForm.sheetFiles.some(item => item.key === key);
                if (alreadyAdded) continue;

                const template = this.availableSheetTemplates.find(t => t.key === key);
                if (!template) continue;

                // 预先占坑，UI 状态立刻展示加载中
                this.recordForm.sheetFiles.push({
                    key: template.key,
                    name: template.name,
                    file: null,
                    isTemplate: true,
                    loading: true // 加载动画
                });

                // 异步抓取服务器上的标准 .xlsx 文件
                const fileUrl = `/templates/${encodeURIComponent(template.name)}.xlsx`;
                axios.get(fileUrl, { responseType: 'blob' })
                    .then(res => {
                        const file = new File([res.data], template.name + '.xlsx', {
                            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                        });
                        // 精准替换占坑对象，补齐核心 file 字节
                        const idx = this.recordForm.sheetFiles.findIndex(item => item.key === template.key);
                        if (idx !== -1) {
                            this.$set(this.recordForm.sheetFiles, idx, {
                                key: template.key,
                                name: template.name,
                                file: file,
                                isTemplate: true
                            });
                        }
                    })
                    .catch(err => {
                        console.error(`静默加装必选模板 [${template.name}] 失败，转为人工上传模式:`, err);
                        const idx = this.recordForm.sheetFiles.findIndex(item => item.key === template.key);
                        if (idx !== -1) {
                            this.recordForm.sheetFiles[idx].isTemplate = false;
                        }
                    });
            }
        },

        submitRecord() {
            this.$refs.recordForm.validate((valid) => {
                if (valid) {
                    this.isSubmitting = true;
                    const formData = new FormData();
                    const metaData = { ...this.recordForm };
                    delete metaData.sheetFiles;
                    formData.append('recordMeta', new Blob([JSON.stringify(metaData)], { type: 'application/json' }));
                    this.recordForm.sheetFiles.forEach(sheetFile => {
                        if (sheetFile.file) {
                            formData.append(sheetFile.key, sheetFile.file, sheetFile.file.name);
                        }
                    });
                    axios.post(`/api/projects/${this.projectId}/process-records-multi-file`, formData)
                        .then(() => {
                            this.$message.success('提交成功！');
                            this.$emit('record-created');

                            // 【缓存机制 4】: 提交成功后，删除当前项目的缓存
                            console.log("[Cache v3] Submission success, clearing cache for project:", this.projectId);
                            delete window._ProcessRecordDrafts[this.projectId];

                            this.resetForm();
                        }).catch(error => {
                            this.$message.error(error.response?.data?.message || '提交失败');
                        }).finally(() => {
                            this.isSubmitting = false;
                        });
                } else {
                    this.$message.error('表单验证失败，请检查必填项！');
                }
            });
        },

        // 【修改】：resetForm 中也要清理
        async resetForm() {
            this.$refs.recordForm.resetFields();
            this.recordForm.sheetFiles = [];
            this.selectedTemplateKeys = [];
            this.customSheetName = '';
            this.recordForm.designerDate = new Date();

            // 清除数据库
            await DraftDB.removeItem(this.projectId);

            this.hasUnsavedChanges = false;
            this.lastSavedTime = '';
            this.initialSnapshot = JSON.stringify(this.recordForm);

            // 重置后重新添加必选项
            this.$nextTick(() => {
                this.ensureMandatoryItems();
            });
        },
    }
});
