import type { CrowdCell, MonthlyData, FilterState } from './types'
import type { Gender, CityTier, AgeGroup } from './constants'

// 根据筛选条件过滤格子
export function filterCells(cells: CrowdCell[], filter: FilterState): CrowdCell[] {
  return cells.filter(c =>
    filter.genderFilter.includes(c.gender) &&
    filter.cityTierFilter.includes(c.cityTier) &&
    filter.ageGroupFilter.includes(c.ageGroup as AgeGroup)
  )
}

// 聚合一组格子的总量
export function aggregateCells(cells: CrowdCell[], metric: 'mau' | 'dau') {
  const total = cells.reduce((s, c) => s + c[metric], 0)
  return total
}

// 获取变化率
export function getChangeRate(cell: CrowdCell, metric: 'mau' | 'dau', mode: 'mom' | 'yoy'): number {
  if (metric === 'mau') return mode === 'mom' ? cell.mauMom : cell.mauYoy
  return mode === 'mom' ? cell.dauMom : cell.dauYoy
}

// 获取变化绝对值
export function getChangeDelta(cell: CrowdCell, metric: 'mau' | 'dau', mode: 'mom' | 'yoy'): number {
  if (mode === 'yoy') {
    return metric === 'mau' ? cell.mauYoyDelta : cell.dauYoyDelta
  }
  // MoM delta 近似计算
  const value = metric === 'mau' ? cell.mau : cell.dau
  const rate = metric === 'mau' ? cell.mauMom : cell.dauMom
  if (rate === 0) return 0
  const prev = value / (1 + rate / 100)
  return Math.round(value - prev)
}

// 获取剩余空间（万），不为负
export function getRemainingSpace(cell: CrowdCell): number {
  return Math.max(0, cell.wechatCeiling - cell.mau)
}

// 格子标签
export function cellLabel(cell: CrowdCell | { gender: Gender; cityTier: CityTier; ageGroup: AgeGroup }): string {
  return `${cell.cityTier} ${cell.ageGroup} ${cell.gender}`
}

// Top N 变化人群 (双条件)
export function getTopChanges(
  cells: CrowdCell[],
  metric: 'mau' | 'dau',
  mode: 'mom' | 'yoy',
  minScale: number,
  minChangeRate: number,
) {
  const qualified = cells.filter(c => {
    const value = metric === 'mau' ? c.mau : c.dau
    const rate = getChangeRate(c, metric, mode)
    return value >= minScale && Math.abs(rate) >= minChangeRate
  })

  const sorted = [...qualified].sort((a, b) => getChangeRate(b, metric, mode) - getChangeRate(a, metric, mode))

  const growing = sorted.filter(c => getChangeRate(c, metric, mode) > 0)
  const declining = [...sorted].reverse().filter(c => getChangeRate(c, metric, mode) < 0)

  return { growing, declining }
}

// 获取某个格子的历史数据
export function getCellHistory(
  allMonths: MonthlyData[],
  gender: Gender,
  cityTier: CityTier,
  ageGroup: AgeGroup,
): { month: string; mau: number; dau: number }[] {
  return allMonths.map(md => {
    const cell = md.cells.find(
      c => c.gender === gender && c.cityTier === cityTier && c.ageGroup === ageGroup
    )
    return {
      month: md.month,
      mau: cell?.mau ?? 0,
      dau: cell?.dau ?? 0,
    }
  })
}

// 计算占比
export function getSharePct(cell: CrowdCell, totalMau: number, totalDau: number, metric: 'mau' | 'dau'): number {
  const total = metric === 'mau' ? totalMau : totalDau
  const value = metric === 'mau' ? cell.mau : cell.dau
  return total > 0 ? Math.round(value / total * 1000) / 10 : 0
}

// 格式化数字（万）
export function formatWan(value: number): string {
  if (Math.abs(value) >= 10000) {
    return `${(value / 10000).toFixed(1)}亿`
  }
  return `${value.toFixed(0)}万`
}

// 格式化百分比
export function formatPct(value: number, showPlus = true): string {
  const sign = value > 0 && showPlus ? '+' : ''
  return `${sign}${value.toFixed(1)}%`
}

// 生成 3 张核心判断卡片的数据
export interface InsightCard {
  type: 'trend' | 'contribution' | 'risk'
  label: string           // "整体趋势" / "净增贡献" / "结构风险"
  headline: string        // 主数据点 "MAU 8.37亿 YoY +8.0%"
  metric: string          // 小数字标签
  change: number          // 用于正负着色
  interpretation: string  // 一句解读
}

export function generateInsightCards(
  cells: CrowdCell[],
  totalMau: number,
  totalMauYoy: number,
  totalMauMom: number,
  metric: 'mau' | 'dau' = 'mau',
  mode: 'mom' | 'yoy' = 'yoy',
): InsightCard[] {
  // ===== Card 1: 整体趋势 =====
  const totalChange = mode === 'yoy' ? totalMauYoy : totalMauMom
  const modeLabel = mode === 'yoy' ? 'YoY' : 'MoM'
  const trendTone =
    totalChange > 5 ? '加速增长，但需关注增长质量'
    : totalChange > 0 ? '温和增长，强度集中在少数分群'
    : totalChange > -2 ? '基本持平，结构在分化'
    : '整体承压，需警惕衰退信号'

  const trendCard: InsightCard = {
    type: 'trend',
    label: '整体趋势',
    headline: `MAU ${formatWan(totalMau)}`,
    metric: `${modeLabel} ${formatPct(totalChange)}`,
    change: totalChange,
    interpretation: `盘面${totalChange >= 0 ? '仍在增长' : '出现放缓'}，${trendTone}。`,
  }

  // ===== Card 2: 净增贡献 =====
  // 找出贡献最大的人群组合
  const totalDelta = cells.reduce((s, c) => {
    const d = mode === 'yoy' ? (metric === 'mau' ? c.mauYoyDelta : c.dauYoyDelta) : 0
    return s + d
  }, 0)

  // 年轻女性 19-34 贡献
  const youngFemaleCells = cells.filter(
    c => c.gender === '女' && ['19-24', '25-29', '30-34'].includes(c.ageGroup),
  )
  const youngFemaleDelta = youngFemaleCells.reduce(
    (s, c) => s + (metric === 'mau' ? c.mauYoyDelta : c.dauYoyDelta),
    0,
  )
  const youngFemaleContribPct = totalDelta !== 0 ? (youngFemaleDelta / totalDelta) * 100 : 0

  // 30岁以下贡献
  const youngCells = cells.filter(c =>
    ['12及以下', '13-18', '19-24', '25-29'].includes(c.ageGroup),
  )
  const youngDelta = youngCells.reduce(
    (s, c) => s + (metric === 'mau' ? c.mauYoyDelta : c.dauYoyDelta),
    0,
  )
  const youngContribPct = totalDelta !== 0 ? (youngDelta / totalDelta) * 100 : 0

  // 选更有亮点的那个
  const useYoungFemale = Math.abs(youngFemaleContribPct) > Math.abs(youngContribPct)
  const contribLabel = useYoungFemale ? '19-34岁女性' : '30岁以下人群'
  const contribDelta = useYoungFemale ? youngFemaleDelta : youngDelta
  const contribPct = useYoungFemale ? youngFemaleContribPct : youngContribPct

  const contribCard: InsightCard = {
    type: 'contribution',
    label: '净增贡献',
    headline: `${contribLabel} 贡献 ${contribPct >= 0 ? '+' : ''}${contribPct.toFixed(1)}%`,
    metric: `净增 ${formatWan(Math.abs(contribDelta))}`,
    change: contribPct,
    interpretation:
      contribPct > 60
        ? '新增高度集中，需关注单一人群依赖风险。'
        : contribPct > 30
        ? '该人群是净增主力，供给侧可倾斜资源。'
        : contribPct > 0
        ? '贡献为正但相对分散，增长结构健康。'
        : '该人群未成为增长主力，需排查原因。',
  }

  // ===== Card 3: 结构风险 =====
  // 找跌幅最大的高基数人群
  const decliningCells = cells
    .filter(c => {
      const value = metric === 'mau' ? c.mau : c.dau
      const rate = mode === 'yoy' ? (metric === 'mau' ? c.mauYoy : c.dauYoy) : (metric === 'mau' ? c.mauMom : c.dauMom)
      return value >= 50 && rate < 0 // 至少 50万 且在下降
    })
    .sort((a, b) => {
      const aDelta = mode === 'yoy' ? (metric === 'mau' ? a.mauYoyDelta : a.dauYoyDelta) : 0
      const bDelta = mode === 'yoy' ? (metric === 'mau' ? b.mauYoyDelta : b.dauYoyDelta) : 0
      return aDelta - bDelta // 最大负数在前
    })[0]

  let riskCard: InsightCard
  if (decliningCells) {
    const dcRate = mode === 'yoy'
      ? (metric === 'mau' ? decliningCells.mauYoy : decliningCells.dauYoy)
      : (metric === 'mau' ? decliningCells.mauMom : decliningCells.dauMom)
    const dcDelta = mode === 'yoy'
      ? (metric === 'mau' ? decliningCells.mauYoyDelta : decliningCells.dauYoyDelta)
      : 0
    riskCard = {
      type: 'risk',
      label: '结构风险',
      headline: `${cellLabel(decliningCells)} 拖累 ${formatWan(dcDelta)}`,
      metric: `${modeLabel} ${formatPct(dcRate)}`,
      change: dcRate,
      interpretation: '该人群基数较大但在持续收缩，可能形成结构挤压，建议排查衰退原因。',
    }
  } else {
    riskCard = {
      type: 'risk',
      label: '结构风险',
      headline: '暂无显著下滑人群',
      metric: '全部分群稳定',
      change: 0,
      interpretation: '各分群均未出现明显衰退，结构健康度良好。',
    }
  }

  return [trendCard, contribCard, riskCard]
}
