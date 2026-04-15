import { useMemo, type FC, type ReactNode } from 'react'
import type { MonthlyData, FilterState, CrowdCell } from '../lib/types'
import { formatWan, formatPct, cellLabel, filterCells, getRemainingSpace } from '../lib/dataUtils'
import { COLORS } from '../lib/constants'

interface Props {
  monthData: MonthlyData
  prevMonthData?: MonthlyData
  yoyMonthData?: MonthlyData
  allMonths?: MonthlyData[]     // 用于连续涨跌判断
  month: string
  metric: 'mau' | 'dau'
  compareMode: 'mom' | 'yoy'
  filter: FilterState
}

// ============= Helpers =============

function getCellValue(cell: CrowdCell, metric: 'mau' | 'dau'): number {
  return metric === 'mau' ? cell.mau : cell.dau
}

function getCellYoyDelta(cell: CrowdCell, metric: 'mau' | 'dau'): number {
  return metric === 'mau' ? cell.mauYoyDelta : cell.dauYoyDelta
}

function getCellYoyRate(cell: CrowdCell, metric: 'mau' | 'dau'): number {
  return metric === 'mau' ? cell.mauYoy : cell.dauYoy
}

function getCellMomRate(cell: CrowdCell, metric: 'mau' | 'dau'): number {
  return metric === 'mau' ? cell.mauMom : cell.dauMom
}

function totalOf(cells: CrowdCell[], metric: 'mau' | 'dau'): number {
  return cells.reduce((s, c) => s + getCellValue(c, metric), 0)
}

interface OverallTrend {
  value: number          // current total
  change: number         // change rate %
  accel: number | null   // pp acceleration vs prior period (null if unavailable)
  modeLabel: string
}

function computeOverallTrend(
  monthData: MonthlyData,
  prevMonthData: MonthlyData | undefined,
  yoyMonthData: MonthlyData | undefined,
  metric: 'mau' | 'dau',
  compareMode: 'mom' | 'yoy',
): OverallTrend {
  const value = metric === 'mau' ? monthData.totalMau : monthData.totalDau
  const change = compareMode === 'yoy'
    ? (metric === 'mau' ? monthData.totalMauYoy : monthData.totalDauYoy)
    : (metric === 'mau' ? monthData.totalMauMom : monthData.totalDauMom)

  // Acceleration vs prior month's same-mode rate
  let accel: number | null = null
  if (prevMonthData) {
    const prevChange = compareMode === 'yoy'
      ? (metric === 'mau' ? prevMonthData.totalMauYoy : prevMonthData.totalDauYoy)
      : (metric === 'mau' ? prevMonthData.totalMauMom : prevMonthData.totalDauMom)
    accel = change - prevChange
  }

  return {
    value,
    change,
    accel,
    modeLabel: compareMode === 'yoy' ? 'YoY' : 'MoM',
  }
}

interface TopContributor {
  label: string
  contributionPct: number
  deltaWan: number
}

interface SegmentCandidate {
  label: string
  predicate: (c: CrowdCell) => boolean
}

function computeTopContributor(
  monthData: MonthlyData,
  yoyMonthData: MonthlyData | undefined,
  metric: 'mau' | 'dau',
): TopContributor | null {
  if (!yoyMonthData) {
    // Fall back to YoY delta inside cells
    const totalDelta = monthData.cells.reduce((s, c) => s + getCellYoyDelta(c, metric), 0)
    if (totalDelta === 0) return null
    const candidates: SegmentCandidate[] = [
      { label: '30岁以下女性', predicate: c => c.gender === '女' && ['12及以下', '13-18', '19-24', '25-29'].includes(c.ageGroup) },
      { label: '30岁以下男性', predicate: c => c.gender === '男' && ['12及以下', '13-18', '19-24', '25-29'].includes(c.ageGroup) },
      { label: '19-34岁女性', predicate: c => c.gender === '女' && ['19-24', '25-29', '30-34'].includes(c.ageGroup) },
      { label: '三线及以下女性', predicate: c => c.gender === '女' && c.cityTier === '三线及以下' },
      { label: '一线新一线 25-34 男性', predicate: c => c.gender === '男' && c.cityTier === '一线新一线' && ['25-29', '30-34'].includes(c.ageGroup) },
    ]
    let best: TopContributor | null = null
    for (const cand of candidates) {
      const segCells = monthData.cells.filter(cand.predicate)
      const segDelta = segCells.reduce((s, c) => s + getCellYoyDelta(c, metric), 0)
      const pct = (segDelta / totalDelta) * 100
      if (best === null || Math.abs(pct) > Math.abs(best.contributionPct)) {
        best = { label: cand.label, contributionPct: pct, deltaWan: segDelta }
      }
    }
    return best
  }

  // With yoyMonthData, compute delta against actual past
  const yoyMap = new Map<string, CrowdCell>()
  for (const c of yoyMonthData.cells) {
    yoyMap.set(`${c.gender}|${c.cityTier}|${c.ageGroup}`, c)
  }
  const totalDelta = monthData.cells.reduce((s, c) => {
    const past = yoyMap.get(`${c.gender}|${c.cityTier}|${c.ageGroup}`)
    return s + (getCellValue(c, metric) - (past ? getCellValue(past, metric) : 0))
  }, 0)
  if (totalDelta === 0) return null

  const candidates: SegmentCandidate[] = [
    { label: '30岁以下女性', predicate: c => c.gender === '女' && ['12及以下', '13-18', '19-24', '25-29'].includes(c.ageGroup) },
    { label: '30岁以下男性', predicate: c => c.gender === '男' && ['12及以下', '13-18', '19-24', '25-29'].includes(c.ageGroup) },
    { label: '19-34岁女性', predicate: c => c.gender === '女' && ['19-24', '25-29', '30-34'].includes(c.ageGroup) },
    { label: '三线及以下女性', predicate: c => c.gender === '女' && c.cityTier === '三线及以下' },
    { label: '一线新一线 25-34 男性', predicate: c => c.gender === '男' && c.cityTier === '一线新一线' && ['25-29', '30-34'].includes(c.ageGroup) },
  ]

  let best: TopContributor | null = null
  for (const cand of candidates) {
    const segCells = monthData.cells.filter(cand.predicate)
    const segDelta = segCells.reduce((s, c) => {
      const past = yoyMap.get(`${c.gender}|${c.cityTier}|${c.ageGroup}`)
      return s + (getCellValue(c, metric) - (past ? getCellValue(past, metric) : 0))
    }, 0)
    const pct = (segDelta / totalDelta) * 100
    if (best === null || Math.abs(pct) > Math.abs(best.contributionPct)) {
      best = { label: cand.label, contributionPct: pct, deltaWan: segDelta }
    }
  }
  return best
}

interface StructuralShift {
  rising: { label: string; deltaPp: number } | null
  falling: { label: string; deltaPp: number } | null
}

function computeStructuralShift(
  monthData: MonthlyData,
  yoyMonthData: MonthlyData | undefined,
  metric: 'mau' | 'dau',
): StructuralShift {
  if (!yoyMonthData) return { rising: null, falling: null }

  const totalNow = totalOf(monthData.cells, metric)
  const totalPast = totalOf(yoyMonthData.cells, metric)
  if (totalNow === 0 || totalPast === 0) return { rising: null, falling: null }

  const yoyMap = new Map<string, CrowdCell>()
  for (const c of yoyMonthData.cells) {
    yoyMap.set(`${c.gender}|${c.cityTier}|${c.ageGroup}`, c)
  }

  // Coarser segments by (cityTier, gender, ageBucket)
  const youngAges = new Set(['19-24', '25-29'])
  const midAges = new Set(['30-34'])
  const seniorAges = new Set(['35-39', '40-44', '45-49', '50-59', '60以上'])
  function ageBucket(ag: string): string {
    if (youngAges.has(ag)) return '19-29'
    if (midAges.has(ag)) return '30-34'
    if (seniorAges.has(ag)) return '35+'
    return '其他'
  }

  type Acc = { now: number; past: number; label: string }
  const buckets = new Map<string, Acc>()
  for (const c of monthData.cells) {
    const ab = ageBucket(c.ageGroup)
    if (ab === '其他') continue
    const key = `${c.cityTier}|${ab}|${c.gender}`
    const past = yoyMap.get(`${c.gender}|${c.cityTier}|${c.ageGroup}`)
    const acc = buckets.get(key) ?? { now: 0, past: 0, label: `${c.cityTier} ${ab} ${c.gender}` }
    acc.now += getCellValue(c, metric)
    acc.past += past ? getCellValue(past, metric) : 0
    buckets.set(key, acc)
  }

  let rising: { label: string; deltaPp: number } | null = null
  let falling: { label: string; deltaPp: number } | null = null
  for (const acc of buckets.values()) {
    const shareNow = (acc.now / totalNow) * 100
    const sharePast = (acc.past / totalPast) * 100
    const deltaPp = shareNow - sharePast
    if (rising === null || deltaPp > rising.deltaPp) rising = { label: acc.label, deltaPp }
    if (falling === null || deltaPp < falling.deltaPp) falling = { label: acc.label, deltaPp }
  }
  return { rising, falling }
}

interface RiskOpportunity {
  kind: 'risk' | 'opportunity' | 'none'
  text: ReactNode
}

function computeRiskOrOpportunity(
  monthData: MonthlyData,
  yoyMonthData: MonthlyData | undefined,
  metric: 'mau' | 'dau',
): RiskOpportunity {
  // 1) largest declining cell with meaningful base
  const declining = [...monthData.cells]
    .filter(c => getCellValue(c, metric) >= 50 && getCellYoyRate(c, metric) < 0)
    .sort((a, b) => getCellYoyDelta(a, metric) - getCellYoyDelta(b, metric))[0]

  // 2) largest under-penetrated cell (biggest remaining space, with non-trivial ceiling)
  const underPenetrated = [...monthData.cells]
    .filter(c => c.wechatCeiling > 0 && getRemainingSpace(c) > 0)
    .sort((a, b) => getRemainingSpace(b) - getRemainingSpace(a))[0]

  if (declining) {
    const rate = getCellYoyRate(declining, metric)
    return {
      kind: 'risk',
      text: (
        <>
          <strong style={{ color: COLORS.primary }}>{cellLabel(declining)}</strong> 同比{' '}
          <strong style={{ color: COLORS.primary }}>{formatPct(rate)}</strong>，需关注结构挤压风险
        </>
      ),
    }
  }
  if (underPenetrated) {
    const space = getRemainingSpace(underPenetrated)
    const penetration = underPenetrated.wechatCeiling > 0
      ? (getCellValue(underPenetrated, metric) / underPenetrated.wechatCeiling) * 100
      : 0
    return {
      kind: 'opportunity',
      text: (
        <>
          <strong style={{ color: COLORS.primary }}>{cellLabel(underPenetrated)}</strong> 渗透率仅{' '}
          <strong style={{ color: COLORS.primary }}>{penetration.toFixed(1)}%</strong>，仍有{' '}
          <strong style={{ color: COLORS.primary }}>{formatWan(space)}</strong> 增长空间
        </>
      ),
    }
  }
  // Avoid unused var when neither path hit
  void yoyMonthData
  return { kind: 'none', text: '各分群均无显著异常，整体保持稳定。' }
}

function buildClosingNarrative(
  trend: OverallTrend,
  contrib: TopContributor | null,
  shift: StructuralShift,
  risk: RiskOpportunity,
): string {
  const growthTone = trend.change > 10 ? '保持双位数增长' : trend.change > 0 ? '维持温和增长' : '增长承压'
  const contribTone = contrib && contrib.contributionPct > 30
    ? `增量结构高度集中在${contrib.label}`
    : contrib && contrib.contributionPct > 0
    ? `增量分布相对均衡，${contrib.label}略占主导`
    : '增量分布分散'
  const actionTone = risk.kind === 'risk'
    ? '短期可加大对增长引擎的供给倾斜，中期需警惕成熟人群的结构挤压。'
    : risk.kind === 'opportunity'
    ? '建议在增长引擎上巩固优势，同时挖掘低渗透人群的获客空间。'
    : '建议在保持现有节奏的同时，关注结构变化的早期信号。'
  void shift
  return `本月平台${growthTone}，${contribTone}。${actionTone}`
}

// ============= New Helpers for V2.2 =============

interface MetricStructure {
  metric: 'mau' | 'dau'
  modeLabel: string
  topGrower: { cell: CrowdCell; rate: number; delta: number; consecutive: number } | null
  topDecliner: { cell: CrowdCell; rate: number; delta: number; consecutive: number } | null
}

/** 数组辅助：某 cell 向前连续同向月数 */
function countConsecutive(
  allMonths: MonthlyData[] | undefined,
  cell: CrowdCell,
  metric: 'mau' | 'dau',
  mode: 'mom' | 'yoy',
  currentMonth: string,
): number {
  if (!allMonths) return 1
  const idx = allMonths.findIndex(m => m.month === currentMonth)
  if (idx < 0) return 1
  const cur = metric === 'mau' ? (mode === 'mom' ? cell.mauMom : cell.mauYoy) : (mode === 'mom' ? cell.dauMom : cell.dauYoy)
  const dir = cur > 0 ? 1 : -1
  let count = 1
  for (let i = idx - 1; i >= 0; i--) {
    const pc = allMonths[i].cells.find(
      c => c.gender === cell.gender && c.cityTier === cell.cityTier && c.ageGroup === cell.ageGroup,
    )
    if (!pc) break
    const pr = metric === 'mau' ? (mode === 'mom' ? pc.mauMom : pc.mauYoy) : (mode === 'mom' ? pc.dauMom : pc.dauYoy)
    if ((pr > 0 ? 1 : -1) !== dir || pr === 0) break
    count++
  }
  return count
}

/** 计算某 metric 视角下的 top 涨 / top 跌 人群 */
function computeMetricStructure(
  monthData: MonthlyData,
  _yoyMonthData: MonthlyData | undefined,
  allMonths: MonthlyData[] | undefined,
  metric: 'mau' | 'dau',
  mode: 'mom' | 'yoy',
  month: string,
): MetricStructure {
  const rateOf = (c: CrowdCell) =>
    metric === 'mau' ? (mode === 'mom' ? c.mauMom : c.mauYoy) : (mode === 'mom' ? c.dauMom : c.dauYoy)
  const deltaOf = (c: CrowdCell) => {
    if (mode === 'yoy') return metric === 'mau' ? c.mauYoyDelta : c.dauYoyDelta
    const v = metric === 'mau' ? c.mau : c.dau
    const r = rateOf(c)
    if (r === 0) return 0
    return Math.round(v - v / (1 + r / 100))
  }
  // 基础规模过滤，避免小格噪声
  const minScale = 30 // 万
  const valid = monthData.cells.filter(c => (metric === 'mau' ? c.mau : c.dau) >= minScale)

  // top grower by delta desc
  const growers = [...valid]
    .filter(c => rateOf(c) > 0)
    .sort((a, b) => deltaOf(b) - deltaOf(a))
  const decliners = [...valid]
    .filter(c => rateOf(c) < 0)
    .sort((a, b) => deltaOf(a) - deltaOf(b))

  const top = growers[0]
  const bot = decliners[0]

  return {
    metric,
    modeLabel: mode === 'yoy' ? 'YoY' : 'MoM',
    topGrower: top
      ? {
          cell: top,
          rate: rateOf(top),
          delta: deltaOf(top),
          consecutive: countConsecutive(allMonths, top, metric, mode, month),
        }
      : null,
    topDecliner: bot
      ? {
          cell: bot,
          rate: rateOf(bot),
          delta: deltaOf(bot),
          consecutive: countConsecutive(allMonths, bot, metric, mode, month),
        }
      : null,
  }
}

/** 把一个 metric 视角下的 top 涨/跌 渲染成句子 */
function renderStructureSub(s: MetricStructure): ReactNode {
  const parts: ReactNode[] = []
  if (s.topGrower) {
    const g = s.topGrower
    parts.push(
      <span key="up">
        <strong style={{ color: COLORS.primary }}>{cellLabel(g.cell)}</strong>{' '}
        {s.modeLabel} {formatPct(g.rate)}（连续{g.consecutive > 1 ? `涨 ${g.consecutive} 月` : '涨'}）
      </span>,
    )
  }
  if (s.topDecliner) {
    const d = s.topDecliner
    if (parts.length > 0) parts.push(<span key="sep">；</span>)
    parts.push(
      <span key="down">
        <strong style={{ color: COLORS.negative }}>{cellLabel(d.cell)}</strong>{' '}
        {s.modeLabel} {formatPct(d.rate)}（连续{d.consecutive > 1 ? `跌 ${d.consecutive} 月` : '跌'}）
      </span>,
    )
  }
  if (parts.length === 0) {
    return <span className="text-gray-400">无显著涨跌人群</span>
  }
  return <>{parts}</>
}

/** 对比 MAU 和 DAU 视角：若 top grower 一致说明同向强势；否则指出异同 */
function computeMauDauCompare(mau: MetricStructure, dau: MetricStructure): string {
  if (!mau.topGrower || !dau.topGrower) return '两个视角下的涨跌信号不明显'
  const sameTop =
    mau.topGrower.cell.gender === dau.topGrower.cell.gender &&
    mau.topGrower.cell.cityTier === dau.topGrower.cell.cityTier &&
    mau.topGrower.cell.ageGroup === dau.topGrower.cell.ageGroup
  if (sameTop) {
    return `${cellLabel(mau.topGrower.cell)} 在 MAU/DAU 双视角下同为最强引擎，活跃与规模同步提升，粘性正向`
  }
  return `MAU 最强为 ${cellLabel(mau.topGrower.cell)}，DAU 最强为 ${cellLabel(dau.topGrower.cell)}，规模增长与活跃驱动存在错位，可关注活跃侧潜力`
}

/** 整体规模趋势口吻（两指标齐看） */
function buildScaleTone(mau: OverallTrend, dau: OverallTrend): string {
  if (mau.change > 10 && dau.change > 10) return '整体保持双位数增长，规模与活跃共振'
  if (mau.change > 0 && dau.change < 0) return 'MAU 仍在增长但 DAU 已下滑，需警惕留存弱化'
  if (mau.change < 0 && dau.change > 0) return 'MAU 有所回落但 DAU 相对坚挺，活跃基本盘稳固'
  if (mau.change > 0 && dau.change > 0) return '规模与活跃同向温和增长'
  return '规模与活跃均承压，需启动排查'
}

/** 月度 Highlight：与上月相比本月最值得强调的变化 */
function computeMonthlyHighlight(
  monthData: MonthlyData,
  prevMonthData: MonthlyData | undefined,
  _yoyMonthData: MonthlyData | undefined,
  _allMonths: MonthlyData[] | undefined,
  _month: string,
): ReactNode {
  if (!prevMonthData) {
    return '首月数据，暂无月环比 Highlight'
  }
  // 找 MoM 涨幅最大且规模较大的 cell
  const minScale = 100
  const candidates = monthData.cells
    .filter(c => c.mau >= minScale)
    .map(c => {
      const prev = prevMonthData.cells.find(
        p => p.gender === c.gender && p.cityTier === c.cityTier && p.ageGroup === c.ageGroup,
      )
      const prevMau = prev?.mau ?? 0
      const deltaMau = c.mau - prevMau
      return { c, deltaMau, prev }
    })
    .sort((a, b) => b.deltaMau - a.deltaMau)

  const topUp = candidates[0]
  const topDown = candidates[candidates.length - 1]

  if (!topUp) return '本月整体表现平稳，无突出变化'

  const upLabel = cellLabel(topUp.c)
  const upDelta = formatWan(topUp.deltaMau)
  const upRate = topUp.prev?.mau ? ((topUp.deltaMau / topUp.prev.mau) * 100).toFixed(1) + '%' : '—'

  if (topDown && topDown.deltaMau < 0 && Math.abs(topDown.deltaMau) > Math.abs(topUp.deltaMau) * 0.4) {
    const downLabel = cellLabel(topDown.c)
    const downDelta = formatWan(topDown.deltaMau)
    return (
      <>
        本月相比上月，
        <strong style={{ color: COLORS.primary }}>{upLabel}</strong> MAU +{upDelta}（环比 +{upRate}）为最大增量；
        <strong style={{ color: COLORS.negative }}>{downLabel}</strong> {downDelta} 承压明显
      </>
    )
  }
  return (
    <>
      本月相比上月，
      <strong style={{ color: COLORS.primary }}>{upLabel}</strong> MAU +{upDelta}（环比 +{upRate}），是当月规模拉升的核心驱动
    </>
  )
}

// ============= Component =============

const MonthlySummary: FC<Props> = ({
  monthData,
  prevMonthData,
  yoyMonthData,
  allMonths,
  month,
  metric,
  compareMode,
  filter,
}) => {
  void metric // 本组件同时使用 MAU/DAU 不依赖单一 metric 选择
  // Apply filter to a derived MonthlyData snapshot for downstream calcs
  const filteredMonth = useMemo<MonthlyData>(() => {
    const cells = filterCells(monthData.cells, filter)
    return { ...monthData, cells }
  }, [monthData, filter])

  const filteredYoy = useMemo<MonthlyData | undefined>(() => {
    if (!yoyMonthData) return undefined
    return { ...yoyMonthData, cells: filterCells(yoyMonthData.cells, filter) }
  }, [yoyMonthData, filter])

  const trend = useMemo(
    () => computeOverallTrend(monthData, prevMonthData, yoyMonthData, metric, compareMode),
    [monthData, prevMonthData, yoyMonthData, metric, compareMode],
  )
  const contrib = useMemo(
    () => computeTopContributor(filteredMonth, filteredYoy, metric),
    [filteredMonth, filteredYoy, metric],
  )
  const shift = useMemo(
    () => computeStructuralShift(filteredMonth, filteredYoy, metric),
    [filteredMonth, filteredYoy, metric],
  )
  const risk = useMemo(
    () => computeRiskOrOpportunity(filteredMonth, filteredYoy, metric),
    [filteredMonth, filteredYoy, metric],
  )

  const closing = useMemo(
    () => buildClosingNarrative(trend, contrib, shift, risk),
    [trend, contrib, shift, risk],
  )

  // 规模趋势：MAU + DAU 双指标
  const mauTrend = useMemo(
    () => computeOverallTrend(monthData, prevMonthData, yoyMonthData, 'mau', compareMode),
    [monthData, prevMonthData, yoyMonthData, compareMode],
  )
  const dauTrend = useMemo(
    () => computeOverallTrend(monthData, prevMonthData, yoyMonthData, 'dau', compareMode),
    [monthData, prevMonthData, yoyMonthData, compareMode],
  )

  // 结构趋势：MAU 视角 & DAU 视角的 top 涨/跌
  const mauStructure = useMemo(
    () => computeMetricStructure(filteredMonth, filteredYoy, allMonths, 'mau', compareMode, month),
    [filteredMonth, filteredYoy, allMonths, compareMode, month],
  )
  const dauStructure = useMemo(
    () => computeMetricStructure(filteredMonth, filteredYoy, allMonths, 'dau', compareMode, month),
    [filteredMonth, filteredYoy, allMonths, compareMode, month],
  )
  const compareInsight = useMemo(
    () => computeMauDauCompare(mauStructure, dauStructure),
    [mauStructure, dauStructure],
  )

  // 月度 Highlight
  const monthlyHighlight = useMemo(
    () => computeMonthlyHighlight(filteredMonth, prevMonthData, filteredYoy, allMonths, month),
    [filteredMonth, prevMonthData, filteredYoy, allMonths, month],
  )

  void contrib; void shift; void risk; void closing; void trend // 保留以备扩展

  const periodLabel = `${month.replace('-', '/')} · ${compareMode === 'yoy' ? 'YoY' : 'MoM'}`

  // ===== 渲染 3 段内容 =====
  const section1: ReactNode = (
    <>
      整体 MAU <strong style={{ color: COLORS.primary }}>{formatWan(mauTrend.value)}</strong>，
      {mauTrend.modeLabel}{' '}
      <strong style={{ color: COLORS.primary }}>{formatPct(mauTrend.change)}</strong>
      {mauTrend.accel !== null && (
        <>
          （{mauTrend.accel >= 0 ? '加速' : '回落'}{' '}
          {Math.abs(mauTrend.accel).toFixed(1)}pp）
        </>
      )}
      ；DAU <strong style={{ color: COLORS.primary }}>{formatWan(dauTrend.value)}</strong>，
      {dauTrend.modeLabel}{' '}
      <strong style={{ color: COLORS.primary }}>{formatPct(dauTrend.change)}</strong>
      {dauTrend.accel !== null && (
        <>
          （{dauTrend.accel >= 0 ? '加速' : '回落'}{' '}
          {Math.abs(dauTrend.accel).toFixed(1)}pp）
        </>
      )}
      ；{buildScaleTone(mauTrend, dauTrend)}
    </>
  )

  const section2mau: ReactNode = renderStructureSub(mauStructure)
  const section2dau: ReactNode = renderStructureSub(dauStructure)
  const section2compare: ReactNode = <>{compareInsight}</>

  const section3: ReactNode = <>{monthlyHighlight}</>

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      {/* Header — 一行：At a Glance | 本月核心判断 */}
      <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-gray-100 pb-2.5">
        <div className="flex items-baseline gap-2">
          <span className="text-base font-bold" style={{ color: COLORS.primary }}>At a Glance</span>
          <span className="text-gray-300">|</span>
          <span className="text-sm font-semibold text-gray-700">本月核心判断</span>
        </div>
        <span className="text-xs font-medium text-gray-400">{periodLabel}</span>
      </div>

      {/* 3 sections */}
      <div className="space-y-3">
        {/* Section 1 · 规模趋势 */}
        <SectionBlock label="规模趋势">
          {section1}
        </SectionBlock>

        {/* Section 2 · 结构趋势 */}
        <SectionBlock label="结构趋势">
          <ul className="space-y-1">
            <li className="flex gap-2">
              <span className="inline-block shrink-0 font-semibold text-gray-700" style={{ width: 88 }}>MAU 视角</span>
              <span className="flex-1">{section2mau}</span>
            </li>
            <li className="flex gap-2">
              <span className="inline-block shrink-0 font-semibold text-gray-700" style={{ width: 88 }}>DAU 视角</span>
              <span className="flex-1">{section2dau}</span>
            </li>
            <li className="flex gap-2">
              <span className="inline-block shrink-0 font-semibold text-gray-700" style={{ width: 88 }}>MAU vs DAU</span>
              <span className="flex-1">{section2compare}</span>
            </li>
          </ul>
        </SectionBlock>

        {/* Section 3 · 月度视角 */}
        <SectionBlock label="月度 Highlight">
          {section3}
        </SectionBlock>
      </div>
    </div>
  )
}

/** 每段有一个小标签 + 内容 —— 标签固定宽度让 bullets 左对齐 */
function SectionBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 text-[13.5px] leading-relaxed text-gray-700">
      <span
        className="flex shrink-0 items-center justify-center whitespace-nowrap rounded-md text-[11px] font-medium"
        style={{
          backgroundColor: COLORS.primary + '12',
          color: COLORS.primary,
          width: 92,
          height: 22,
          marginTop: '2px',
        }}
      >
        {label}
      </span>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  )
}

export default MonthlySummary
