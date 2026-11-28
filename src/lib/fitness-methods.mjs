/**
 * Curated lean-muscle (薄肌) coaching methods and default 5-day + 2-rest weekly splits
 * for both Home (bodyweight/dumbbell) and Gym modes.
 */
export const LEAN_MUSCLE_COACHES = [
  {
    id: 'athlean-x',
    name: 'Jeff Cavaliere（ATHLEAN-X）',
    tagline: '解剖学科学发力 · 关节友好 · 清晰肩背倒三角与腹肌线条',
    bodyFatTarget: '10%–13%',
    principles: [
      '强调动作全程控制与顶峰收缩（Mind-Muscle Connection），宁轻勿借力',
      '每次力量训练后追加 6–8 分钟高密度自重腹肌循环，雕刻核心分离度',
      '高度重视肩袖稳定与上背肌群（面拉 Face Pull），打造挺拔穿衣显瘦的薄肌仪态',
    ],
    signatureMoves: ['面拉（Face Pull）', '俯卧撑变式超级组', '悬挂举腿 + 剪刀腿', '哑铃侧平举（微前倾）'],
    nutritionTip: '以优质蛋白（每公斤体重 1.8–2.2g）+ 低升糖碳水为主，少做极端断碳，保持长期可持续体脂。',
  },
  {
    id: 'jeremy-ethier',
    name: 'Jeremy Ethier（Built With Science）',
    tagline: '循证增肌减脂 · 渐进超负荷 · 精准薄肌身材比例',
    bodyFatTarget: '11%–14%',
    principles: [
      '重点雕刻「显宽显瘦」的关键肌群：三角肌中束、上胸、背阔肌上部与核心',
      '采用小幅热量缺口（每日 -300 kcal）配合力量训练，实现体脂下降同时保留/微增瘦体重',
      '每个核心复合动作记录重量与次数，保证每周可量化的渐进超负荷',
    ],
    signatureMoves: ['上斜哑铃卧推（30°）', '宽握引体向上 / 高位下拉', '绳索/哑铃侧平举', '保加利亚分腿蹲'],
    nutritionTip: '追踪每日蛋白质总量与总热量比纠结单一食物更有效；睡前保证充足睡眠防止皮质醇升高。',
  },
  {
    id: 'chris-heria',
    name: 'Chris Heria（THENX）',
    tagline: '街头健身徒手美学 · 高密度超级组 · 居家薄肌线条雕刻',
    bodyFatTarget: '9%–12%',
    principles: [
      '以自重复合动作（引体、双杠臂屈伸、钻石俯卧撑、核心控制）为主，塑造极高肌肉密度与协调性',
      '利用 45 秒训练 + 15 秒极短组休的 HIIT/循环法，同步拉高心率与代谢燃脂',
      '随时随地可练，无需复杂器械，极适合居家日常坚持',
    ],
    signatureMoves: ['弓箭手俯卧撑 / 钻石俯卧撑', '澳式引体 / 标准引体向上', '双杠臂屈伸（Dips）', 'L-Sit 支撑与登山跑 HIIT'],
    nutritionTip: '配合 16:8 轻断食或干净饮食窗口，训练后及时补充蛋白质与电解质。',
  },
  {
    id: 'jeff-nippard',
    name: 'Jeff Nippard',
    tagline: '科学容量配比 · 拉伸位肥大刺激 · 极简高效推拉腿/上下肢',
    bodyFatTarget: '11%–14%',
    principles: [
      '每个目标肌群每周控制在 10–16 组高质量有效组（接近力竭 RPE 8–9），避免垃圾容量',
      '优先选择在肌肉「拉伸位」张力最大的动作（如上斜弯举、过头臂屈伸、深拉引体）',
      '每周安排 2 天主动恢复/低强度有氧（Zone 2 快走或慢跑），加速恢复并稳定消耗',
    ],
    signatureMoves: ['深拉引体 / 单臂哑铃划船', '哑铃上斜飞鸟/卧推', '过头哑铃臂屈伸', '罗马尼亚硬拉（RDL）'],
    nutritionTip: '训练前 1–2 小时摄入易消化碳水提升训练表现，每周称重取 7 天均值观察真实趋势。',
  },
];

export const DEFAULT_WEEKLY_WORKOUTS = {
  home: [
    {
      weekday: 1,
      focus_area: '推类塑形（上胸 + 肩中束 + 肱三头）',
      exercises: [
        { id: 'h1_1', name: '上斜俯卧撑 / 哑铃上斜卧推', sets: '4组 × 12次', tip: '下放控制2秒，感受上胸拉伸' },
        { id: 'h1_2', name: '钻石俯卧撑', sets: '3组 × 10-12次', tip: '核心收紧不塌腰，雕刻胸中缝与肱三头' },
        { id: 'h1_3', name: '哑铃侧平举（微前倾）', sets: '4组 × 15次', tip: '打造宽肩薄肌视觉核心，沉肩不耸肩' },
        { id: 'h1_4', name: '俯身哑铃臂屈伸 / 板凳臂屈伸', sets: '3组 × 12次', tip: '顶峰停留1秒' },
        { id: 'h1_5', name: 'ATHLEAN-X 6分钟核心收尾（卷腹+剪刀腿+平板）', sets: '1轮', tip: '全程腹肌持续紧张' },
      ],
    },
    {
      weekday: 2,
      focus_area: '拉类塑形（倒三角背阔 + 挺拔上背 + 二头）',
      exercises: [
        { id: 'h2_1', name: '引体向上 / 弹力带辅助引体', sets: '4组 × 6-10次', tip: '挺胸沉肩，用肘部带动下拉' },
        { id: 'h2_2', name: '单臂哑铃划船', sets: '4组 × 12次/侧', tip: '向髋部方向拉，充分收缩背阔肌' },
        { id: 'h2_3', name: '弹力带面拉（Face Pull）', sets: '3组 × 15次', tip: '改善圆肩驼背，强化三角肌后束' },
        { id: 'h2_4', name: '哑铃交替弯举', sets: '3组 × 12次', tip: '大臂贴紧身体不借力' },
      ],
    },
    {
      weekday: 3,
      focus_area: '下肢紧致 + 核心线条（避免粗腿，强调爆发与线条）',
      exercises: [
        { id: 'h3_1', name: '保加利亚分腿蹲', sets: '4组 × 10次/侧', tip: '薄肌下肢神动作，雕刻臀腿衔接线' },
        { id: 'h3_2', name: '哑铃罗马尼亚硬拉（RDL）', sets: '4组 × 12次', tip: '屈髋后移，感受大腿后侧拉伸' },
        { id: 'h3_3', name: '徒手深蹲跳 / 高脚杯深蹲', sets: '3组 × 15次', tip: '节奏明快，提升下肢代谢' },
        { id: 'h3_4', name: '死虫式 + 侧平板支撑', sets: '3组 × 40秒', tip: '雕刻腹外斜肌与腰线' },
      ],
    },
    {
      weekday: 4,
      focus_area: '主动恢复日（拉伸 + Zone 2 轻有氧）',
      exercises: [
        { id: 'h4_1', name: '全身筋膜放松与胸椎/髋关节灵活度拉伸', sets: '15分钟', tip: '缓解肌肉紧绷，促进恢复' },
        { id: 'h4_2', name: '户外快走 / 轻松慢跑（心率 125–140）', sets: '30分钟', tip: '低压力高效燃脂，不掉肌肉' },
      ],
    },
    {
      weekday: 5,
      focus_area: '上肢线条超级组（肩宽 + 胸背泵感 + 手臂）',
      exercises: [
        { id: 'h5_1', name: '超级组：标准俯卧撑 + 哑铃俯身划船', sets: '4组 × 12+12次', tip: '组间休60秒，维持高代谢张力' },
        { id: 'h5_2', name: '哑铃推举 + 侧平举递减组', sets: '3组 × 10+12次', tip: '彻底雕刻饱满薄肌肩部轮廓' },
        { id: 'h5_3', name: '锤式弯举 + 过头哑铃臂屈伸', sets: '3组 × 12+12次', tip: '强化前臂与手臂整体线条' },
        { id: 'h5_4', name: '反向卷腹 + 俄罗斯转体', sets: '3组 × 15次', tip: '雕刻下腹与人鱼线' },
      ],
    },
    {
      weekday: 6,
      focus_area: '薄肌燃脂 HIIT + 核心雕刻（Chris Heria 风格）',
      exercises: [
        { id: 'h6_1', name: '高抬腿 + 登山跑 + 波比跳循环（40s练/20s休）', sets: '4轮', tip: '控制落地缓冲，拉高后燃效应' },
        { id: 'h6_2', name: '悬挂举腿 / 仰卧举腿', sets: '4组 × 12次', tip: '卷起骨盆发力，避免借力甩腿' },
        { id: 'h6_3', name: 'L-Sit 支撑 / 真空腹练习', sets: '3组 × 30秒', tip: '收紧深层腹横肌，视觉腰围更细' },
      ],
    },
    {
      weekday: 7,
      focus_area: '完全休息日（营养复盘与睡眠修复）',
      exercises: [
        { id: 'h7_1', name: '轻度散步（6000+ 步）与肩颈放松', sets: '全天', tip: '肌肉在休息与睡眠中生长' },
        { id: 'h7_2', name: '记录本周晨重均值与体态对比', sets: '5分钟', tip: '根据趋势微调下周碳水与蛋白' },
      ],
    },
  ],
  gym: [
    {
      weekday: 1,
      focus_area: '推类（上胸 + 三角肌中束 + 肱三头）',
      exercises: [
        { id: 'g1_1', name: '30° 上斜哑铃卧推', sets: '4组 × 8-10次', tip: 'RPE 8，薄肌上胸饱满关键动作' },
        { id: 'g1_2', name: '双杠臂屈伸（躯干微前倾）', sets: '3组 × 10-12次', tip: '下胸与三头联动，线条极佳' },
        { id: 'g1_3', name: '龙门架绳索侧平举', sets: '4组 × 12-15次', tip: '全程恒定张力，打造宽肩比例' },
        { id: 'g1_4', name: '绳索过头臂屈伸', sets: '3组 × 12次', tip: '充分拉伸肱三头长头' },
        { id: 'g1_5', name: '绳索跪姿卷腹', sets: '3组 × 15次', tip: '负重雕刻清晰腹肌块' },
      ],
    },
    {
      weekday: 2,
      focus_area: '拉类（倒三角宽度 + 背部细节 + 二头）',
      exercises: [
        { id: 'g2_1', name: '宽握引体向上 / 高位下拉', sets: '4组 × 8-10次', tip: '专注背阔肌上部宽度' },
        { id: 'g2_2', name: '坐姿绳索划船（窄握）', sets: '4组 × 10-12次', tip: '肩胛骨后缩挤压中背' },
        { id: 'g2_3', name: '龙门架面拉（Face Pull）', sets: '4组 × 15次', tip: '外旋手腕，打造立体后束与好体态' },
        { id: 'g2_4', name: '上斜哑铃弯举', sets: '3组 × 10-12次', tip: '拉伸位强化二头肌峰' },
      ],
    },
    {
      weekday: 3,
      focus_area: '下肢功能性 + 核心控制',
      exercises: [
        { id: 'g3_1', name: '杠铃/史密斯深蹲 或 哈克深蹲', sets: '4组 × 8-10次', tip: '控制离心，提升全身睾酮与代谢' },
        { id: 'g3_2', name: '杠铃/哑铃罗马尼亚硬拉', sets: '4组 × 10次', tip: '强化后链与臀腿线条' },
        { id: 'g3_3', name: '行走箭步蹲', sets: '3组 × 12步/侧', tip: '雕琢腿部清晰分离度' },
        { id: 'g3_4', name: '单杠悬挂举腿', sets: '4组 × 12次', tip: '慢放不晃动，强刺激下腹' },
      ],
    },
    {
      weekday: 4,
      focus_area: '主动恢复日（坡度快走 Zone 2）',
      exercises: [
        { id: 'g4_1', name: '跑步机坡度 10–12 / 速度 4.8–5.2 快走', sets: '35分钟', tip: '经典薄肌低损耗刷脂有氧' },
        { id: 'g4_2', name: '泡沫轴滚压背阔、臀肌与股四头', sets: '10分钟', tip: '加速乳酸清除' },
      ],
    },
    {
      weekday: 5,
      focus_area: '上肢线条强化（肩臂 + 胸背超级组）',
      exercises: [
        { id: 'g5_1', name: '龙门架夹胸 + 直臂下压超级组', sets: '4组 × 12+12次', tip: '孤立雕琢胸背细节线条' },
        { id: 'g5_2', name: '坐姿哑铃推举 + 侧平举', sets: '4组 × 10+15次', tip: '强化穿衣宽肩骨架感' },
        { id: 'g5_3', name: '牧师凳弯举 + 绳索下压', sets: '3组 × 12+12次', tip: '手臂清晰线条收尾' },
      ],
    },
    {
      weekday: 6,
      focus_area: '代谢体能 + 核心雕刻',
      exercises: [
        { id: 'g6_1', name: '划船机 / 椭圆机间歇冲刺（1分钟快+1分钟慢）', sets: '15分钟', tip: '高效刷脂且不伤膝盖' },
        { id: 'g6_2', name: '健腹轮 / 龙门架伐木转体', sets: '4组 × 12次', tip: '打造紧凑腰腹与腹斜肌' },
      ],
    },
    {
      weekday: 7,
      focus_area: '完全休息日（营养与恢复）',
      exercises: [
        { id: 'g7_1', name: '充分睡眠 7.5h+ 与足量优质蛋白摄入', sets: '全天', tip: '为下一周渐进超负荷蓄能' },
      ],
    },
  ],
};
