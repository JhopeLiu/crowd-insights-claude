import { useMemo, type FC } from 'react'
import ReactECharts from 'echarts-for-react'
import type { MonthlyData, FilterState, SelectedCell, CrowdCell } from '../lib/types'
import type { Gender, CityTier, AgeGroup } from '../lib/constants'
import { COLORS, AGE_GROUPS, CITY_TIERS } from '../lib/constants'
import {
  filterCells,
  getChangeRate,
  cellLabel,
  formatWan,
  formatPct,
  getRemainingSpace,
} from '../lib/dataUtils'

type ColorMode = 'gender' | 'cityTier' | 'age'

interface Props {
  monthData: MonthlyData
  metric: 'mau' | 'dau'
  compareMode: 'mom' | 'yoy'
  filter: FilterState
  selectedCell: SelectedCell | null
  onCellClick: (cell: SelectedCell) => void
  /** Bubble color encoding mode (default 'gender') */
  colorMode?: ColorMode
  onColorModeChange?: (mode: ColorMode) => void
}

interface Point {
  cell: CrowdCell
  x: number
  y: number
  scale: number
  remainingSpace: number
  label: string
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2
}

// Color palettes
const CITY_TIER_COLORS: Record<CityTier, string> = {
  '一线新一线': '#C96442', // 深蓝
  '二线': '#D97757',       // 中蓝
  '三线及以下': '#EBAD94', // 浅蓝
}

/** Interpolate hex color between two endpoints; t in [0,1] */
function lerpHex(a: string, b: string, t: number): string {
  const ai = parseInt(a.slice(1), 16)
  const bi = parseInt(b.slice(1), 16)
  const ar = (ai >> 16) & 0xff
  const ag = (ai >> 8) & 0xff
  const ab = ai & 0xff
  const br = (bi >> 16) & 0xff
  const bg = (bi >> 8) & 0xff
  const bb = bi & 0xff
  const r = Math.round(ar + (br - ar) * t)
  const g = Math.round(ag + (bg - ag) * t)
  const bl = Math.round(ab + (bb - ab) * t)
  return `#${((r << 16) | (g << 8) | bl).toString(16).padStart(6, '0')}`
}

/**
 * Age → color gradient with three stops: gray → white → green.
 * Youngest age groups are gray, middle are white, oldest are bright green.
 */
function colorForAge(age: AgeGroup): string {
  const idx = AGE_GROUPS.indexOf(age)
  const n = AGE_GROUPS.length
  const t = n > 1 ? idx / (n - 1) : 0
  const GRAY = '#82807A'
  const WHITE = '#FFFFFF'
  const BLUE = '#D97757'
  if (t <= 0.5) {
    // gray → white on the first half
    return lerpHex(GRAY, WHITE, t * 2)
  }
  // white → blue on the second half
  return lerpHex(WHITE, BLUE, (t - 0.5) * 2)
}

function colorForCell(cell: CrowdCell, mode: ColorMode): string {
  if (mode === 'gender') {
    return cell.gender === '男' ? COLORS.male : COLORS.female
  }
  if (mode === 'cityTier') {
    return CITY_TIER_COLORS[cell.cityTier]
  }
  return colorForAge(cell.ageGroup)
}

/**
 * Generate quadrant insight text (2-3 sharp sentences).
 *
 * 关键设计原则（V2.3）：
 * - 气泡【位置】反映"现在/趋势"：增速 × 粘性
 * - 气泡【大小】反映"还能涨多少"：剩余空间 = 投入优先级的关键判断变量
 * - 因此输出应优先识别：
 *   1) 高 ROI（拉新待留存 + 核心增长引擎中，剩余空间大）→ 该加码
 *   2) 已近天花板（核心增长引擎但剩余空间小）→ ROI 边际下降
 *   3) 应止损（结构挤压区 + 剩余空间小）→ 战略放弃
 */
function generateQuadrantInsight(
  points: Point[],
  metric: 'mau' | 'dau',
  _compareMode: 'mom' | 'yoy',
  medianX: number,
  medianY: number,
): string {
  if (points.length === 0) return '当前筛选下没有数据。'

  const metricLabel = metric === 'mau' ? 'MAU' : 'DAU'

  // 4 个象限
  const engine = points.filter(p => p.x >= medianX && p.y >= medianY) // 核心增长引擎
  const root = points.filter(p => p.x < medianX && p.y >= medianY) // 存量根基
  const acquire = points.filter(p => p.x >= medianX && p.y < medianY) // 拉新待留存
  const press = points.filter(p => p.x < medianX && p.y < medianY) // 结构挤压区

  // 全局剩余空间中位数 — 用于判定"大小"
  const allSpaces = points.map(p => p.remainingSpace).sort((a, b) => a - b)
  const medianSpace = allSpaces[Math.floor(allSpaces.length / 2)] || 0

  // Helper：取一个数组里剩余空间最大的人群
  const topBySpace = (arr: Point[]): Point | null =>
    arr.length === 0 ? null : [...arr].sort((a, b) => b.remainingSpace - a.remainingSpace)[0]
  // Helper：剩余空间最小的人群
  const lowestBySpace = (arr: Point[]): Point | null =>
    arr.length === 0 ? null : [...arr].sort((a, b) => a.remainingSpace - b.remainingSpace)[0]

  // ===== 句 1：高 ROI 加码建议 =====
  // 优先看「拉新待留存」象限（增速高但粘性弱），其次「核心增长引擎」象限
  // 必须剩余空间 > 中位数才算高 ROI
  const acquireHighROI = topBySpace(acquire.filter(p => p.remainingSpace > medianSpace))
  const engineHighROI = topBySpace(engine.filter(p => p.remainingSpace > medianSpace))
  let s1: string
  if (acquireHighROI) {
    s1 = `📈 ${acquireHighROI.label} 增速领先但粘性弱、剩余空间 ${formatWan(acquireHighROI.remainingSpace)}，是当下投入回报比最高的人群 — 建议优先补留存与活跃机制。`
  } else if (engineHighROI) {
    s1 = `📈 ${engineHighROI.label} 已是核心增长引擎且仍有 ${formatWan(engineHighROI.remainingSpace)} 空间，建议持续加大供给倾斜。`
  } else {
    s1 = `📈 当前筛选下没有"增速强 + 剩余空间大"的明确高 ROI 人群，可放宽筛选或拉长时间窗再观察。`
  }

  // ===== 句 2：核心引擎中已近天花板的提醒 =====
  // 核心增长引擎象限里剩余空间偏小的 → ROI 边际下降，加码要审慎
  const cappedEngine = engine.filter(p => p.remainingSpace < medianSpace)
  let s2: string
  if (cappedEngine.length > 0) {
    const c = lowestBySpace(cappedEngine)!
    s2 = `⚠️ ${c.label} 虽落在核心引擎象限，但剩余空间仅 ${formatWan(c.remainingSpace)}，已接近天花板 — 加码 ROI 有限，应转向防守与精细化运营。`
  } else if (engine.length > 0) {
    s2 = `✅ 核心引擎象限的人群剩余空间普遍充足，加码节奏可保持。`
  } else {
    s2 = `⚠️ 核心引擎象限暂无人群，整体${metricLabel}-粘性结构偏弱。`
  }

  // ===== 句 3：止损/战略放弃信号 =====
  // 结构挤压区 + 剩余空间小 → 应放弃；剩余空间大 → 仍有翻盘机会
  const stopLoss = press.filter(p => p.remainingSpace < medianSpace)
  const pressTurnaround = topBySpace(press.filter(p => p.remainingSpace > medianSpace))
  let s3: string
  if (stopLoss.length > 0) {
    const c = lowestBySpace(stopLoss)!
    s3 = `🛑 ${c.label} 同时陷入低增速 + 低粘性 + 剩余空间仅 ${formatWan(c.remainingSpace)}，建议止损或战略放弃，资源转投上述高 ROI 人群。`
  } else if (pressTurnaround) {
    s3 = `🔄 结构挤压区的 ${pressTurnaround.label} 仍有 ${formatWan(pressTurnaround.remainingSpace)} 空间，可作为翻盘候选定向投入。`
  } else {
    s3 = `✅ 结构挤压区暂无明显止损人群。`
  }

  // 附：象限分布一行
  const tail = `当前 4 象限分布：核心引擎 ${engine.length} · 存量根基 ${root.length} · 拉新待留存 ${acquire.length} · 结构挤压 ${press.length}。`

  return `${s1}\n${s2}\n${s3}\n${tail}`
}

const ScatterBubbleChart: FC<Props> = ({
  monthData,
  metric,
  compareMode,
  filter,
  selectedCell,
  onCellClick,
  colorMode = 'gender',
  onColorModeChange,
}) => {
  const { option, insight } = useMemo(() => {
    const cells = filterCells(monthData.cells, filter)

    const points: Point[] = cells.map(cell => {
      const growthRate = getChangeRate(cell, metric, compareMode)
      const scale = metric === 'mau' ? cell.mau : cell.dau
      const dmRatio = cell.mau > 0 ? (cell.dau / cell.mau) * 100 : 0
      const remainingSpace = getRemainingSpace(cell)
      return {
        cell,
        x: growthRate,
        y: dmRatio,
        scale,
        remainingSpace,
        label: cellLabel(cell),
      }
    })

    const xValues = points.map(p => p.x)
    const yValues = points.map(p => p.y)
    const medianX = points.length > 0 ? median(xValues) : 0
    const medianY = points.length > 0 ? median(yValues) : 0

    const maxScale = Math.max(...points.map(p => p.scale), 1)
    const maxRemainingSpace = Math.max(
      ...points.map(p => p.remainingSpace),
      1,
    )

    // Top 8 by scale → always show labels
    const topByScale = [...points]
      .sort((a, b) => b.scale - a.scale)
      .slice(0, 8)
    const labelKeys = new Set(
      topByScale.map(p => `${p.cell.gender}|${p.cell.cityTier}|${p.cell.ageGroup}`),
    )

    // X / Y bounds for chart (and quadrant tints)
    const xMin = points.length > 0 ? Math.min(...xValues) : -10
    const xMax = points.length > 0 ? Math.max(...xValues) : 10
    const yMin = points.length > 0 ? Math.min(...yValues) : 0
    const yMax = points.length > 0 ? Math.max(...yValues) : 100
    const xLow = xMin - 5
    const xHigh = xMax + 5
    const yLow = Math.max(0, yMin - 5)
    const yHigh = yMax + 5

    // Build single series with per-point color
    const data = points.map(p => {
      const selected =
        selectedCell !== null &&
        selectedCell.gender === p.cell.gender &&
        selectedCell.cityTier === p.cell.cityTier &&
        selectedCell.ageGroup === p.cell.ageGroup
      const hasSelection = selectedCell !== null
      const baseColor = colorForCell(p.cell, colorMode)
      // Bubble size now encodes 剩余空间 (remaining headroom), not scale.
      const baseSize = Math.max(
        8,
        Math.sqrt(p.remainingSpace / maxRemainingSpace) * 50,
      )
      const symbolSize = selected ? baseSize * 1.35 : baseSize
      const labelKey = `${p.cell.gender}|${p.cell.cityTier}|${p.cell.ageGroup}`
      const showLabel = labelKeys.has(labelKey) || selected

      return {
        value: [p.x, p.y, p.scale, p.remainingSpace] as [
          number,
          number,
          number,
          number,
        ],
        symbolSize,
        itemStyle: {
          color: baseColor,
          opacity: hasSelection ? (selected ? 1 : 0.35) : 0.85,
          borderWidth: selected ? 3 : 0.5,
          borderColor: selected ? COLORS.primary : 'rgba(0,0,0,0.15)',
        },
        label: {
          show: showLabel,
          formatter: p.label,
          fontSize: 9,
          color: COLORS.gray,
          position: 'top' as const,
        },
        emphasis: {
          label: {
            show: true,
            formatter: p.label,
            fontSize: 10,
            color: COLORS.primary,
          },
        },
        _meta: {
          gender: p.cell.gender,
          cityTier: p.cell.cityTier,
          ageGroup: p.cell.ageGroup,
        },
      }
    })

    const compareModeLabel = compareMode === 'mom' ? 'MoM' : 'YoY'
    const metricLabel = metric === 'mau' ? 'MAU' : 'DAU'

    // Compute per-quadrant subtotals: count + aggregated scale (in 亿)
    const starPts = points.filter(p => p.x >= medianX && p.y >= medianY)
    const stablePts = points.filter(p => p.x < medianX && p.y >= medianY)
    const volumePts = points.filter(p => p.x >= medianX && p.y < medianY)
    const warnPts = points.filter(p => p.x < medianX && p.y < medianY)
    const formatYi = (wan: number) => `${(wan / 10000).toFixed(2)}亿`
    const quadrantSummary = (arr: Point[]) => {
      const total = arr.reduce((s, p) => s + p.scale, 0)
      return `${arr.length} 群 · ${formatYi(total)}`
    }
    const starSummary = quadrantSummary(starPts)
    const stableSummary = quadrantSummary(stablePts)
    const volumeSummary = quadrantSummary(volumePts)
    const warnSummary = quadrantSummary(warnPts)

    // Quadrant background tints via markArea (subtle)
    const quadrantSeries = {
      type: 'scatter' as const,
      data: [],
      silent: true,
      markArea: {
        silent: true,
        itemStyle: { opacity: 1 },
        data: [
          // Top-right (高增高粘) – 明星人群：蓝色底
          [
            { coord: [medianX, medianY], itemStyle: { color: 'rgba(217,119,87,0.08)' } },
            { coord: [xHigh, yHigh] },
          ],
          // Bottom-right (高增低粘) – 有量不粘：白底（透明）
          [
            { coord: [medianX, yLow], itemStyle: { color: 'rgba(255,255,255,0)' } },
            { coord: [xHigh, medianY] },
          ],
          // Top-left (低增高粘) – 稳定基本盘：白底（透明）
          [
            { coord: [xLow, medianY], itemStyle: { color: 'rgba(255,255,255,0)' } },
            { coord: [medianX, yHigh] },
          ],
          // Bottom-left (低增低粘) – 需警惕：红色底
          [
            { coord: [xLow, yLow], itemStyle: { color: 'rgba(184,81,63,0.08)' } },
            { coord: [medianX, medianY] },
          ],
        ],
      },
      markLine: {
        silent: true,
        symbol: ['none', 'none'] as [string, string],
        lineStyle: {
          type: 'dashed' as const,
          color: COLORS.grayLight,
          width: 1,
        },
        data: [
          { xAxis: medianX, label: { show: false } },
          { yAxis: medianY, label: { show: false } },
        ],
      },
    }

    const mainSeries = {
      name: metricLabel,
      type: 'scatter' as const,
      data,
    }

    const builtOption = {
      grid: { top: 30, right: 50, bottom: 50, left: 60 },
      tooltip: {
        trigger: 'item' as const,
        formatter(params: {
          value: [number, number, number, number]
          data?: { _meta?: { gender: Gender; cityTier: CityTier; ageGroup: AgeGroup } }
        }) {
          const meta = params.data?._meta
          if (!meta) return ''
          const [x, y, scale, remainingSpace] = params.value
          return [
            `<strong>${meta.cityTier} ${meta.ageGroup} ${meta.gender}</strong>`,
            `${metricLabel}: ${formatWan(scale)}`,
            `剩余空间: ${formatWan(remainingSpace)}`,
            `${compareModeLabel}增长率: ${formatPct(x)}`,
            `D/M 比: ${y.toFixed(1)}%`,
          ].join('<br/>')
        },
      },
      xAxis: {
        name: `${compareModeLabel}增长率 (%)`,
        nameLocation: 'middle' as const,
        nameGap: 30,
        nameTextStyle: { fontSize: 11, color: COLORS.gray },
        type: 'value' as const,
        min: xLow,
        max: xHigh,
        // 轴线末端加箭头，强化"低 → 高"方向语义
        axisLine: {
          show: true,
          symbol: ['none', 'arrow'] as [string, string],
          symbolSize: [8, 10] as [number, number],
          symbolOffset: [0, 6] as [number, number],
          lineStyle: { color: COLORS.gray },
        },
        axisLabel: {
          fontSize: 10,
          color: COLORS.gray,
          formatter: (v: number) => `${v.toFixed(0)}%`,
        },
        splitLine: { lineStyle: { color: '#F0EDE2' } },
      },
      yAxis: {
        name: 'D/M 比 (%)',
        nameLocation: 'middle' as const,
        nameGap: 40,
        nameTextStyle: { fontSize: 11, color: COLORS.gray },
        type: 'value' as const,
        min: yLow,
        max: yHigh,
        axisLine: {
          show: true,
          symbol: ['none', 'arrow'] as [string, string],
          symbolSize: [8, 10] as [number, number],
          symbolOffset: [0, 6] as [number, number],
          lineStyle: { color: COLORS.gray },
        },
        axisLabel: {
          fontSize: 10,
          color: COLORS.gray,
          formatter: (v: number) => `${v.toFixed(0)}%`,
        },
        splitLine: { lineStyle: { color: '#F0EDE2' } },
      },
      graphic: [
        // ===== 4 象限标签（V2.3：业务动作型命名）=====
        // Top-right: 核心增长引擎（高增·高粘）— 蓝色高亮，对应"加码"
        {
          type: 'text' as const,
          right: 60,
          top: 40,
          style: {
            text: '核心增长引擎',
            fontSize: 12,
            fill: COLORS.primaryLight,
            fontWeight: 'bold' as const,
          },
        },
        {
          type: 'text' as const,
          right: 60,
          top: 56,
          style: { text: starSummary, fontSize: 10, fill: COLORS.gray },
        },
        // Top-left: 存量根基（低增·高粘）— 中性灰，对应"守住"
        {
          type: 'text' as const,
          left: 70,
          top: 40,
          style: {
            text: '存量根基',
            fontSize: 12,
            fill: COLORS.gray,
            fontWeight: 'bold' as const,
          },
        },
        {
          type: 'text' as const,
          left: 70,
          top: 56,
          style: { text: stableSummary, fontSize: 10, fill: COLORS.gray },
        },
        // Bottom-right: 拉新待留存（高增·低粘）— 中性灰，对应"补留存"
        {
          type: 'text' as const,
          right: 60,
          bottom: 60,
          style: {
            text: '拉新待留存',
            fontSize: 12,
            fill: COLORS.gray,
            fontWeight: 'bold' as const,
          },
        },
        {
          type: 'text' as const,
          right: 60,
          bottom: 46,
          style: { text: volumeSummary, fontSize: 10, fill: COLORS.gray },
        },
        // Bottom-left: 结构挤压区（低增·低粘）— 红色警示，对应"止损"
        {
          type: 'text' as const,
          left: 70,
          bottom: 60,
          style: {
            text: '结构挤压区',
            fontSize: 12,
            fill: COLORS.negative,
            fontWeight: 'bold' as const,
          },
        },
        {
          type: 'text' as const,
          left: 70,
          bottom: 46,
          style: { text: warnSummary, fontSize: 10, fill: COLORS.gray },
        },

        // ===== 轴向方向标 — 让"低→高"语义无需脑补 =====
        // 横轴左端: 低增速
        {
          type: 'text' as const,
          left: 60,
          bottom: 22,
          style: {
            text: '← 低增速',
            fontSize: 10,
            fill: COLORS.grayLight,
          },
        },
        // 横轴右端: 高增速
        {
          type: 'text' as const,
          right: 50,
          bottom: 22,
          style: {
            text: '高增速 →',
            fontSize: 10,
            fill: COLORS.grayLight,
          },
        },
        // 纵轴顶端: 高粘性
        {
          type: 'text' as const,
          left: 12,
          top: 18,
          style: {
            text: '↑ 高粘性',
            fontSize: 10,
            fill: COLORS.grayLight,
          },
        },
        // 纵轴底端: 低粘性
        {
          type: 'text' as const,
          left: 12,
          bottom: 60,
          style: {
            text: '低粘性 ↓',
            fontSize: 10,
            fill: COLORS.grayLight,
          },
        },
      ],
      series: [quadrantSeries, mainSeries],
    }

    const insightText = generateQuadrantInsight(points, metric, compareMode, medianX, medianY)

    return { option: builtOption, insight: insightText }
  }, [monthData, metric, compareMode, filter, selectedCell, colorMode])

  const handleClick = (params: {
    data?: {
      _meta?: { gender: Gender; cityTier: CityTier; ageGroup: AgeGroup }
    }
  }) => {
    const meta = params.data?._meta
    if (meta) {
      onCellClick({
        gender: meta.gender,
        cityTier: meta.cityTier,
        ageGroup: meta.ageGroup,
      })
    }
  }

  const colorModes: { key: ColorMode; label: string }[] = [
    { key: 'gender', label: '性别' },
    { key: 'cityTier', label: '城市线' },
    { key: 'age', label: '年龄' },
  ]

  return (
    <div className="bg-white rounded-lg shadow-sm p-4">
      {/* Header row */}
      <div className="flex items-center justify-between mb-2">
        <div className="text-sm font-medium" style={{ color: COLORS.primary }}>
          人群分布 — 增幅、粘性、空间
        </div>
        <div className="inline-flex items-center rounded-md bg-gray-100 p-0.5 text-xs">
          <span className="px-2 text-gray-500">颜色</span>
          {colorModes.map(m => {
            const active = m.key === colorMode
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => onColorModeChange?.(m.key)}
                className={`rounded px-2.5 py-0.5 transition-colors ${
                  active
                    ? 'bg-white shadow-sm font-medium text-gray-800'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
                disabled={!onColorModeChange}
              >
                {m.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Color legend */}
      <div className="flex items-center gap-3 text-[11px] text-gray-500 mb-2 flex-wrap">
        {colorMode === 'gender' && (
          <>
            <span className="flex items-center gap-1">
              <span className="inline-block w-3 h-3 rounded-full" style={{ backgroundColor: COLORS.female }} />
              女
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block w-3 h-3 rounded-full" style={{ backgroundColor: COLORS.male }} />
              男
            </span>
          </>
        )}
        {colorMode === 'cityTier' &&
          CITY_TIERS.map(t => (
            <span key={t} className="flex items-center gap-1">
              <span
                className="inline-block w-3 h-3 rounded-full"
                style={{ backgroundColor: CITY_TIER_COLORS[t] }}
              />
              {t}
            </span>
          ))}
        {colorMode === 'age' && (
          <span className="flex items-center gap-1">
            <span
              className="inline-block w-16 h-3 rounded border"
              style={{
                background: `linear-gradient(to right, ${colorForAge(
                  AGE_GROUPS[0],
                )}, ${colorForAge(
                  AGE_GROUPS[Math.floor((AGE_GROUPS.length - 1) / 2)],
                )}, ${colorForAge(AGE_GROUPS[AGE_GROUPS.length - 1])})`,
                borderColor: COLORS.grayLight,
              }}
            />
            年轻 → 年长
          </span>
        )}
      </div>

      <ReactECharts
        option={option}
        style={{ height: 420 }}
        opts={{ renderer: 'svg' }}
        onEvents={{ click: handleClick }}
        notMerge={true}
      />

      {/* AI summary box — 投入优先级洞察 */}
      <div
        className="mt-3 p-4 rounded border text-xs leading-relaxed whitespace-pre-line"
        style={{ backgroundColor: COLORS.cardBg, borderColor: COLORS.grayLight, color: '#3D3B33' }}
      >
        <div className="text-[11px] font-medium mb-1.5" style={{ color: COLORS.primary }}>
          📊 投入优先级洞察 <span className="font-normal text-gray-400">· 位置=趋势，气泡大小=剩余空间</span>
        </div>
        <div>{insight}</div>
      </div>
    </div>
  )
}

export default ScatterBubbleChart
