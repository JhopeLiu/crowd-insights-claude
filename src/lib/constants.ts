/**
 * 色码规范（single source of truth）
 * 要换整套色系，直接改下面 PALETTE 即可，所有组件会同步生效。
 *
 * 结构分三层：
 *  - PALETTE：原子色值（基础颜色）
 *  - SEMANTIC：语义化 token（UI 用途）
 *  - COLORS：兼容旧用法的扁平导出
 */

// === Layer 1: 原子色值 ===
const PALETTE = {
  // 主色（蓝色系）
  blue900: '#1E3A8A',
  blue800: '#1E40AF',
  blue700: '#1D4ED8',
  blue500: '#3B82F6',
  blue400: '#60A5FA',
  blue300: '#93C5FD',
  blue100: '#DBEAFE',
  blue50:  '#EFF6FF',

  // 镜像图专用（红蓝男女对比，不跟主色联动）
  pink:       '#E8A8A8',
  pinkDark:   '#D67B7B',
  skyBlue:    '#A8C8E8',
  skyBlueDark:'#6BA3D6',

  // 灰阶
  gray900: '#111827',
  gray800: '#1F2937',
  gray700: '#374151',
  gray600: '#4B5563',
  gray500: '#6B7280',
  gray400: '#9CA3AF',
  gray300: '#D1D5DB',
  gray200: '#E5E7EB',
  gray100: '#F3F4F6',
  gray50:  '#F9FAFB',

  // 警示红
  red500:  '#E05555',
  red400:  '#F87171',
  red50:   '#FEF2F2',

  // 辅助
  gold:    '#D4A017',
  white:   '#FFFFFF',
  black:   '#000000',
} as const

// === Layer 2: 语义化 token ===
export const THEME = {
  // 页面 chrome
  chrome: {
    headerFrom:      PALETTE.blue800,     // 顶部标题栏渐变起点（深）
    headerTo:        PALETTE.blue700,     // 顶部标题栏渐变终点
    headerText:      PALETTE.white,
    headerSubtext:   PALETTE.blue100,
    sidebarBg:       PALETTE.blue50,      // 左侧导航栏浅蓝底
    sidebarIconIdle: PALETTE.gray400,
    sidebarIconHover:PALETTE.gray600,
    sidebarIconActive: PALETTE.blue700,   // 选中 icon：深蓝
    sidebarActiveBar:  PALETTE.blue500,   // 选中左侧竖条：亮蓝
    pageBg:          PALETTE.gray50,
    cardBg:          PALETTE.white,
    cardBorder:      PALETTE.gray200,
  },

  // 品牌/激活色
  brand: {
    primary:      PALETTE.blue700,        // 主色（chrome、加粗数字、图标激活）
    primaryLight: PALETTE.blue500,        // 亮色（正向数据、激活态）
    primaryTint:  PALETTE.blue100,        // 极浅（tag 背景、tint）
  },

  // 语义色
  semantic: {
    positive:    PALETTE.blue500,         // 正向数据
    positiveBg:  'rgba(59,130,246,0.06)', // 正向列背景 tint
    negative:    PALETTE.red500,          // 负向数据
    negativeBg:  'rgba(224,85,85,0.06)',  // 负向列背景 tint
    neutral:     PALETTE.gray500,
  },

  // 文字
  text: {
    primary:   PALETTE.gray900,           // 正文加粗
    body:      PALETTE.gray700,           // 正文
    secondary: PALETTE.gray500,           // 次要
    muted:     PALETTE.gray400,           // 禁用/弱
    inverse:   PALETTE.white,             // 深底上的文字
  },

  // 控件（filters/toggles 统一灰底）
  control: {
    containerBg: PALETTE.gray100,         // segmented 容器底
    activeBg:    PALETTE.white,           // 选中态：白底带阴影
    activeText:  PALETTE.gray800,
    idleText:    PALETTE.gray500,
    border:      PALETTE.gray200,
  },

  // 数据可视化
  viz: {
    male:         PALETTE.skyBlue,        // 镜像图男（保持）
    female:       PALETTE.pink,           // 镜像图女（保持）
    maleDark:     PALETTE.skyBlueDark,    // Top 5 男（深）
    femaleDark:   PALETTE.pinkDark,       // Top 5 女（深）
    dauBar:       PALETTE.blue500,        // DAU 柱（亮蓝）
    dauLine:      PALETTE.blue700,        // DAU 折线（深蓝）
    mauBar:       PALETTE.gray300,        // MAU 柱（灰）
    mauLine:      PALETTE.gray900,        // MAU 折线（近黑）
    grid:         PALETTE.gray200,
    // 城市线三色
    tier1: PALETTE.blue700,
    tier2: PALETTE.blue500,
    tier3: PALETTE.blue300,
    // 气泡图象限背景
    quadrantStar: 'rgba(59,130,246,0.08)',   // 右上-明星 蓝
    quadrantWarn: 'rgba(224,85,85,0.08)',    // 左下-警惕 红
    quadrantBlank:'rgba(255,255,255,0)',     // 其余白底
  },

  // 兼容色
  highlight: PALETTE.gold,
} as const

// === Layer 3: 旧的 COLORS 扁平导出（保持兼容，指向 THEME） ===
export const COLORS = {
  primary:        THEME.brand.primary,
  primaryLight:   THEME.brand.primaryLight,
  negative:       THEME.semantic.negative,
  male:           THEME.viz.male,
  female:         THEME.viz.female,
  maleDark:       THEME.viz.maleDark,
  femaleDark:     THEME.viz.femaleDark,
  bg:             THEME.chrome.cardBg,
  cardBg:         PALETTE.blue50,
  gray:           THEME.text.secondary,
  grayLight:      PALETTE.gray200,
  highlight:      THEME.highlight,
  highlightBorder:THEME.brand.primary,
} as const

// 暴露调色板以便调试/扩展
export { PALETTE }

// 维度枚举
export const GENDERS = ['男', '女'] as const
export type Gender = typeof GENDERS[number]

export const CITY_TIERS = ['一线新一线', '二线', '三线及以下'] as const
export type CityTier = typeof CITY_TIERS[number]

export const AGE_GROUPS = [
  '12及以下', '13-18', '19-24', '25-29', '30-34',
  '35-39', '40-44', '45-49', '50-59', '60以上'
] as const
export type AgeGroup = typeof AGE_GROUPS[number]

// 月份范围：24/12 ~ 26/03 = 16个月
export const MONTHS = [
  '2024-12',
  '2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06',
  '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12',
  '2026-01', '2026-02', '2026-03',
] as const

// YoY 对比支持月份（需要有12个月前的数据）
export const YOY_MONTHS = ['2025-12', '2026-01', '2026-02', '2026-03'] as const

export const METRICS = ['mau', 'dau'] as const
export type Metric = typeof METRICS[number]

export const COMPARE_MODES = ['mom', 'yoy'] as const
export type CompareMode = typeof COMPARE_MODES[number]

// 导航栏板块（icon 字符串只作 key；真实 SVG 图标在 SideNav 组件内）
export const NAV_SECTIONS = [
  { id: 'cockpit', label: '增长驾驶舱' },
  { id: 'overview', label: '人群概览' },
  { id: 'analysis', label: '人群分析' },
] as const

// Top 变化默认阈值
export const DEFAULT_THRESHOLDS = {
  minScale: 30,     // MAU ≥ 30万
  minChangeRate: 5, // |变化率| ≥ 5%
} as const

// 微信设备大盘 mock 数据（亿）
export const WECHAT_TOTAL = {
  total: 130000, // 13亿 = 130000万
  male: 80000,   // 8亿
  female: 70000, // 7亿 (男+女>总 是因为未知部分)
} as const

// 城市线分布比例 (mock)
export const CITY_TIER_RATIO = {
  '一线新一线': 0.30,
  '二线': 0.25,
  '三线及以下': 0.45,
} as const

// 年龄分布比例 (mock)
export const AGE_GROUP_RATIO: Record<string, number> = {
  '12及以下': 0.05,
  '13-18': 0.08,
  '19-24': 0.14,
  '25-29': 0.13,
  '30-34': 0.13,
  '35-39': 0.12,
  '40-44': 0.10,
  '45-49': 0.09,
  '50-59': 0.10,
  '60以上': 0.06,
} as const
