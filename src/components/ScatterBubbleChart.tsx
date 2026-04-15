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
  '一线新一线': '#1D4ED8', // 深蓝
  '二线': '#3B82F6',       // 中蓝
  '三线及以下': '#93C5FD', // 浅蓝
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
  const GRAY = '#6B7280'
  const WHITE = '#FFFFFF'
  const BLUE = '#3B82F6'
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

/** Generate quadrant insight text (2-3 sentences). */
function generateQuadrantInsight(
  points: Point[],
  metric: 'mau' | 'dau',
  compareMode: 'mom' | 'yoy',
  medianX: number,
  medianY: number,
): string {
  if (points.length === 0) return '当前筛选下没有数据。'

  const metricLabel = metric === 'mau' ? 'MAU' : 'DAU'
  const compareLabel = compareMode === 'mom' ? 'MoM' : 'YoY'

  // Categorize into quadrants
  const star = points.filter(p => p.x >= medianX && p.y >= medianY) // 高增高粘
  const stable = points.filter(p => p.x < medianX && p.y >= medianY) // 低增高粘
  const volume = points.filter(p => p.x >= medianX && p.y < medianY) // 高增低粘
  const warn = points.filter(p => p.x < medianX && p.y < medianY) // 低增低粘

  const totalScale = points.reduce((s, p) => s + p.scale, 0)
  const starScale = star.reduce((s, p) => s + p.scale, 0)
  const starPct = totalScale > 0 ? (starScale / totalScale) * 100 : 0

  // Build sentence 1: star quadrant composition
  const starFemale = star.filter(p => p.cell.gender === '女').length
  const starLowerTier = star.filter(p => p.cell.cityTier === '三线及以下').length
  const sentence1 =
    star.length > 0
      ? `明星象限聚集 ${star.length} 个高${metricLabel}-高粘性人群（其中女性 ${starFemale} 个、三线下沉 ${starLowerTier} 个），合计规模约 ${formatWan(starScale)}，占筛选总量 ${starPct.toFixed(0)}%。`
      : `当前没有人群同时落在高${metricLabel}-高粘性象限，需关注${compareLabel}增速结构。`

  // Build sentence 2: warn quadrant
  const warnHighTier = warn.filter(p => p.cell.cityTier === '一线新一线').length
  const warnOlder = warn.filter(p => {
    const i = AGE_GROUPS.indexOf(p.cell.ageGroup)
    return i >= AGE_GROUPS.indexOf('40-44')
  }).length
  const warnScale = warn.reduce((s, p) => s + p.scale, 0)
  const sentence2 =
    warn.length > 0
      ? `需警惕象限有 ${warn.length} 个人群（高线 ${warnHighTier} 个、40+ ${warnOlder} 个），规模约 ${formatWan(warnScale)} 但${compareLabel}增速持续偏弱。`
      : '需警惕象限暂无人群，结构相对健康。'

  // Build sentence 3: stable & volume tradeoff
  const sentence3 = `稳定基本盘 ${stable.length} 个、有量不粘 ${volume.length} 个，建议在前者中挖掘留存深化机会、对后者加强活跃运营。`

  return `${sentence1} ${sentence2} ${sentence3}`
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
            { coord: [medianX, medianY], itemStyle: { color: 'rgba(59,130,246,0.08)' } },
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
            { coord: [xLow, yLow], itemStyle: { color: 'rgba(224,85,85,0.08)' } },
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
        axisLabel: {
          fontSize: 10,
          color: COLORS.gray,
          formatter: (v: number) => `${v.toFixed(0)}%`,
        },
        splitLine: { lineStyle: { color: '#F3F4F6' } },
      },
      yAxis: {
        name: 'D/M 比 (%)',
        nameLocation: 'middle' as const,
        nameGap: 40,
        nameTextStyle: { fontSize: 11, color: COLORS.gray },
        type: 'value' as const,
        min: yLow,
        max: yHigh,
        axisLabel: {
          fontSize: 10,
          color: COLORS.gray,
          formatter: (v: number) => `${v.toFixed(0)}%`,
        },
        splitLine: { lineStyle: { color: '#F3F4F6' } },
      },
      graphic: [
        // Top-right: 明星人群
        {
          type: 'text' as const,
          right: 60,
          top: 40,
          style: {
            text: '明星人群',
            fontSize: 12,
            fill: COLORS.primaryLight,
            fontWeight: 'bold' as const,
          },
        },
        {
          type: 'text' as const,
          right: 60,
          top: 56,
          style: {
            text: starSummary,
            fontSize: 10,
            fill: COLORS.gray,
          },
        },
        // Top-left: 稳定基本盘（白底，灰文字）
        {
          type: 'text' as const,
          left: 70,
          top: 40,
          style: {
            text: '稳定基本盘',
            fontSize: 12,
            fill: COLORS.gray,
            fontWeight: 'bold' as const,
          },
        },
        {
          type: 'text' as const,
          left: 70,
          top: 56,
          style: {
            text: stableSummary,
            fontSize: 10,
            fill: COLORS.gray,
          },
        },
        // Bottom-right: 有量不粘（白底，灰文字）
        {
          type: 'text' as const,
          right: 60,
          bottom: 60,
          style: {
            text: '有量不粘',
            fontSize: 12,
            fill: COLORS.gray,
            fontWeight: 'bold' as const,
          },
        },
        {
          type: 'text' as const,
          right: 60,
          bottom: 46,
          style: {
            text: volumeSummary,
            fontSize: 10,
            fill: COLORS.gray,
          },
        },
        // Bottom-left: 需警惕
        {
          type: 'text' as const,
          left: 70,
          bottom: 60,
          style: {
            text: '需警惕',
            fontSize: 12,
            fill: COLORS.negative,
            fontWeight: 'bold' as const,
          },
        },
        {
          type: 'text' as const,
          left: 70,
          bottom: 46,
          style: {
            text: warnSummary,
            fontSize: 10,
            fill: COLORS.gray,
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

      {/* AI summary box */}
      <div
        className="mt-3 p-4 rounded border text-xs leading-relaxed"
        style={{ backgroundColor: COLORS.cardBg, borderColor: COLORS.grayLight, color: '#374151' }}
      >
        <div className="text-[11px] font-medium mb-1" style={{ color: COLORS.primary }}>
          📊 视图洞察
        </div>
        <div>{insight}</div>
      </div>
    </div>
  )
}

export default ScatterBubbleChart
