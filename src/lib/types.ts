import type { Gender, CityTier, AgeGroup } from './constants'

// 单个人群格子
export interface CrowdCell {
  gender: Gender
  cityTier: CityTier
  ageGroup: AgeGroup
  mau: number           // MAU 规模（万）
  dau: number           // DAU 规模（万）
  mauMom: number        // MAU 环比变化率 %
  mauYoy: number        // MAU 同比变化率 %
  dauMom: number        // DAU 环比变化率 %
  dauYoy: number        // DAU 同比变化率 %
  mauYoyDelta: number   // MAU YoY 绝对值增量（万）
  dauYoyDelta: number   // DAU YoY 绝对值增量（万）
  wechatCeiling: number // 微信设备大盘天花板（万）
}

// 月度数据
export interface MonthlyData {
  month: string
  totalMau: number
  totalDau: number
  totalMauMom: number
  totalMauYoy: number
  totalDauMom: number
  totalDauYoy: number
  cells: CrowdCell[]    // 60 个格子
}

// 全量数据
export interface DashboardData {
  months: MonthlyData[]
  summaries: MonthlySummary[]
}

// 月度小结
export interface MonthlySummary {
  month: string
  autoText: string      // AI / 预写结论
  editedText?: string   // 分析师修改后
}

// 全局筛选状态（V2.2：移除 metric 和 compareMode，它们现在是模块级控件）
export interface FilterState {
  month: string                  // 当前观察月（= 时间滑块右端，影响数据切片）
  monthRangeStart: string        // 时间滑块左端
  genderFilter: Gender[]
  cityTierFilter: CityTier[]
  ageGroupFilter: AgeGroup[]
}

// 目标人群（修改4：单一可配置）
export interface TargetGroup {
  label: string                 // 显示名，如"男性"
  genderFilter?: Gender[]
  cityTierFilter?: CityTier[]
  ageGroupFilter?: AgeGroup[]
}

// KPI 视角
export interface KpiPerspective {
  label: string
  genderFilter?: Gender[]
  ageGroupFilter?: AgeGroup[]
  cityTierFilter?: CityTier[]
}

// KPI 视角配置
export interface KpiViewConfig {
  perspectives: KpiPerspective[]
}

// 选中的人群格（用于下钻联动）
export interface SelectedCell {
  gender: Gender
  cityTier: CityTier
  ageGroup: AgeGroup
}
