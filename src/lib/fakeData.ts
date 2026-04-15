import {
  GENDERS, CITY_TIERS, AGE_GROUPS, MONTHS,
  WECHAT_TOTAL, CITY_TIER_RATIO, AGE_GROUP_RATIO,
} from './constants'
import type { CrowdCell, MonthlyData, DashboardData, MonthlySummary } from './types'
import type { Gender, CityTier, AgeGroup } from './constants'

// 伪随机种子，确保每次生成一致
function seededRandom(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807 + 0) % 2147483647
    return (s - 1) / 2147483646
  }
}

const rand = seededRandom(42)

// 在 [min, max] 间生成随机数
function randBetween(min: number, max: number): number {
  return min + rand() * (max - min)
}

// 计算微信天花板（万）
function getWechatCeiling(gender: Gender, cityTier: CityTier, ageGroup: AgeGroup): number {
  const genderTotal = gender === '男' ? WECHAT_TOTAL.male : WECHAT_TOTAL.female
  const cityRatio = CITY_TIER_RATIO[cityTier]
  const ageRatio = AGE_GROUP_RATIO[ageGroup] ?? 0.05
  return Math.round(genderTotal * cityRatio * ageRatio)
}

// 生成基础 MAU 规模（万），模拟真实分布
function getBaseMau(gender: Gender, cityTier: CityTier, ageGroup: AgeGroup): number {
  // 基础值：平台总 MAU 约 3 亿 = 30000 万，60 格平均 500 万
  let base = 500

  // 性别权重：女性略多
  if (gender === '女') base *= 1.15
  if (gender === '男') base *= 0.85

  // 城市线权重
  const cityWeight: Record<string, number> = { '一线新一线': 1.4, '二线': 1.0, '三线及以下': 0.75 }
  base *= cityWeight[cityTier] ?? 1

  // 年龄权重：19-34 是核心人群
  const ageWeight: Record<string, number> = {
    '12及以下': 0.3, '13-18': 0.7, '19-24': 1.6, '25-29': 1.5,
    '30-34': 1.3, '35-39': 1.1, '40-44': 0.8, '45-49': 0.6,
    '50-59': 0.4, '60以上': 0.2,
  }
  base *= ageWeight[ageGroup] ?? 0.5

  // 加一些随机波动 ±20%
  base *= randBetween(0.8, 1.2)

  return Math.round(base)
}

// 生成 DAU/MAU 比率
function getDmRatio(gender: Gender, _cityTier: CityTier, ageGroup: AgeGroup): number {
  let ratio = 0.25 // 基础 D/M

  // 年轻人粘性更高
  if (['19-24', '25-29', '13-18'].includes(ageGroup)) ratio += 0.05
  if (['40-44', '45-49', '50-59', '60以上'].includes(ageGroup)) ratio -= 0.03

  // 女性粘性略高
  if (gender === '女') ratio += 0.02

  ratio *= randBetween(0.85, 1.15)
  return Math.max(0.1, Math.min(0.45, ratio))
}

// 为每个格子生成月度增长趋势
function generateMonthlyGrowth(): number[] {
  // 16 个月的月环比增长率
  const growths: number[] = []
  for (let i = 0; i < 16; i++) {
    // 基础趋势：整体平台在温和增长 0-2%/月
    let g = randBetween(-0.01, 0.03)

    // 季节性：春节前后（1-2月）和暑假（7-8月）有波峰
    const monthIdx = (11 + i) % 12 + 1 // 从12月开始
    if (monthIdx === 1 || monthIdx === 2) g += 0.02
    if (monthIdx === 7 || monthIdx === 8) g += 0.015
    if (monthIdx === 3 || monthIdx === 4) g -= 0.01 // 春节后回落

    growths.push(g)
  }
  return growths
}

// 生成全部假数据
export function generateFakeData(): DashboardData {
  // 预先为每个格子生成增长曲线
  const cellGrowthMap = new Map<string, number[]>()
  const cellBaseMau = new Map<string, number>()
  const cellDmRatio = new Map<string, number>()
  const cellCeiling = new Map<string, number>()

  for (const gender of GENDERS) {
    for (const cityTier of CITY_TIERS) {
      for (const ageGroup of AGE_GROUPS) {
        const key = `${gender}-${cityTier}-${ageGroup}`
        cellGrowthMap.set(key, generateMonthlyGrowth())
        cellBaseMau.set(key, getBaseMau(gender, cityTier, ageGroup))
        cellDmRatio.set(key, getDmRatio(gender, cityTier, ageGroup))
        cellCeiling.set(key, getWechatCeiling(gender, cityTier, ageGroup))
      }
    }
  }

  const months: MonthlyData[] = []

  for (let mi = 0; mi < MONTHS.length; mi++) {
    const month = MONTHS[mi]
    const cells: CrowdCell[] = []

    let totalMau = 0
    let totalDau = 0

    for (const gender of GENDERS) {
      for (const cityTier of CITY_TIERS) {
        for (const ageGroup of AGE_GROUPS) {
          const key = `${gender}-${cityTier}-${ageGroup}`
          const baseMau = cellBaseMau.get(key)!
          const growths = cellGrowthMap.get(key)!
          const dmRatio = cellDmRatio.get(key)!
          const ceiling = cellCeiling.get(key)!

          // 累积增长
          let mau = baseMau
          for (let g = 0; g <= mi; g++) {
            mau *= (1 + growths[g])
          }
          mau = Math.round(mau)

          const dau = Math.round(mau * dmRatio * randBetween(0.92, 1.08))

          // 计算环比
          let prevMau = baseMau
          if (mi > 0) {
            for (let g = 0; g < mi; g++) {
              prevMau *= (1 + growths[g])
            }
          }
          prevMau = Math.round(prevMau)
          const mauMom = prevMau > 0 ? Math.round(((mau - prevMau) / prevMau) * 1000) / 10 : 0

          // DAU 环比 (简化)
          const dauMom = Math.round((mauMom + randBetween(-2, 2)) * 10) / 10

          // 计算同比 (需要12个月前数据)
          let mauYoy = 0
          let dauYoy = 0
          let mauYoyDelta = 0
          let dauYoyDelta = 0
          if (mi >= 12) {
            let yoyMau = baseMau
            for (let g = 0; g <= mi - 12; g++) {
              yoyMau *= (1 + growths[g])
            }
            yoyMau = Math.round(yoyMau)
            mauYoy = yoyMau > 0 ? Math.round(((mau - yoyMau) / yoyMau) * 1000) / 10 : 0
            mauYoyDelta = mau - yoyMau

            const yoyDau = Math.round(yoyMau * dmRatio * randBetween(0.92, 1.08))
            dauYoy = yoyDau > 0 ? Math.round(((dau - yoyDau) / yoyDau) * 1000) / 10 : 0
            dauYoyDelta = dau - yoyDau
          }

          cells.push({
            gender, cityTier, ageGroup,
            mau, dau,
            mauMom, mauYoy,
            dauMom, dauYoy,
            mauYoyDelta, dauYoyDelta,
            wechatCeiling: ceiling,
          })

          totalMau += mau
          totalDau += dau
        }
      }
    }

    // 计算总盘环比同比
    const prevMonth = months[mi - 1]
    const totalMauMom = prevMonth ? Math.round(((totalMau - prevMonth.totalMau) / prevMonth.totalMau) * 1000) / 10 : 0
    const totalDauMom = prevMonth ? Math.round(((totalDau - prevMonth.totalDau) / prevMonth.totalDau) * 1000) / 10 : 0

    let totalMauYoy = 0
    let totalDauYoy = 0
    if (mi >= 12) {
      const yoyMonth = months[mi - 12]
      totalMauYoy = Math.round(((totalMau - yoyMonth.totalMau) / yoyMonth.totalMau) * 1000) / 10
      totalDauYoy = Math.round(((totalDau - yoyMonth.totalDau) / yoyMonth.totalDau) * 1000) / 10
    }

    months.push({
      month,
      totalMau, totalDau,
      totalMauMom, totalMauYoy,
      totalDauMom, totalDauYoy,
      cells,
    })
  }

  // 生成月度小结
  const summaries: MonthlySummary[] = MONTHS.map((month, i) => {
    const md = months[i]
    const topGrowth = [...md.cells].sort((a, b) => b.mauMom - a.mauMom)[0]
    const topDecline = [...md.cells].sort((a, b) => a.mauMom - b.mauMom)[0]

    return {
      month,
      autoText: [
        `【整体趋势】本月整体 MAU ${(md.totalMau / 10000).toFixed(1)} 亿，环比 ${md.totalMauMom > 0 ? '+' : ''}${md.totalMauMom}%${md.totalMauYoy ? `，同比 ${md.totalMauYoy > 0 ? '+' : ''}${md.totalMauYoy}%` : ''}。整体节奏${md.totalMauMom > 1 ? '加速增长' : md.totalMauMom > 0 ? '温和增长' : md.totalMauMom > -1 ? '基本持平' : '出现放缓'}。`,
        `【结构变化】增幅最大人群为${topGrowth.cityTier} ${topGrowth.ageGroup} ${topGrowth.gender}（环比 ${topGrowth.mauMom > 0 ? '+' : ''}${topGrowth.mauMom}%），降幅最大为${topDecline.cityTier} ${topDecline.ageGroup} ${topDecline.gender}（环比 ${topDecline.mauMom}%）。`,
        `【目标人群】男性 MAU 占比${(md.cells.filter(c => c.gender === '男').reduce((s, c) => s + c.mau, 0) / md.totalMau * 100).toFixed(1)}%；30岁以下人群占比${(md.cells.filter(c => ['12及以下', '13-18', '19-24', '25-29'].includes(c.ageGroup)).reduce((s, c) => s + c.mau, 0) / md.totalMau * 100).toFixed(1)}%。`
      ].join('\n'),
    }
  })

  return { months, summaries }
}

// 单例缓存
let _data: DashboardData | null = null
export function getFakeData(): DashboardData {
  if (!_data) _data = generateFakeData()
  return _data
}
