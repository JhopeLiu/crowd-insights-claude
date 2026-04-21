import { useMemo, useState, type FC } from 'react'
import ReactECharts from 'echarts-for-react'
import type { MonthlyData, FilterState, SelectedCell, CrowdCell } from '../lib/types'
import type { Gender, CityTier, AgeGroup } from '../lib/constants'
import { CITY_TIERS, AGE_GROUPS, COLORS } from '../lib/constants'
import {
  filterCells,
  getChangeDelta,
  getRemainingSpace,
  formatWan,
} from '../lib/dataUtils'

interface Props {
  monthData: MonthlyData
  filter: FilterState
  selectedCell: SelectedCell | null
  onCellClick: (cell: SelectedCell) => void
  /** Optional initial metric for the internal module-level toggle. Default 'mau'. */
  defaultMetric?: 'mau' | 'dau'
  /** Optional legacy metric prop — used only as fallback for defaultMetric. */
  metric?: 'mau' | 'dau'
  /** Legacy prop kept for backward compatibility; ignored internally (YoY is used). */
  compareMode?: 'mom' | 'yoy'
}

/**
 * Build Y-axis category list.
 * To create visual breaks between city tier sections, we insert blank
 * "spacer" rows between tiers. Spacer rows have empty labels and produce
 * no bar data.
 */
interface Category {
  label: string
  tier: CityTier | null
  age: AgeGroup | null
  isSpacer: boolean
}

function buildCategories(): Category[] {
  const cats: Category[] = []
  CITY_TIERS.forEach((tier, tIdx) => {
    AGE_GROUPS.forEach(age => {
      cats.push({ label: `${tier} ${age}`, tier, age, isSpacer: false })
    })
    // Insert a blank spacer row between tiers (but not after the last tier)
    if (tIdx < CITY_TIERS.length - 1) {
      cats.push({ label: '', tier: null, age: null, isSpacer: true })
    }
  })
  return cats
}

/** Find a cell for a specific gender/tier/age */
function findCell(
  cells: CrowdCell[],
  gender: Gender,
  tier: CityTier,
  age: AgeGroup,
): CrowdCell | undefined {
  return cells.find(
    c => c.gender === gender && c.cityTier === tier && c.ageGroup === age,
  )
}

/** Check if a cell matches the selected cell */
function isSelected(
  gender: Gender,
  tier: CityTier,
  age: AgeGroup,
  sel: SelectedCell | null,
): boolean {
  if (!sel) return false
  return sel.gender === gender && sel.cityTier === tier && sel.ageGroup === age
}

type ChartColumn = 'scale' | 'delta' | 'remaining'

/** Format value to 亿 if large enough, otherwise 万 */
function formatBig(v: number): string {
  const abs = Math.abs(v)
  const sign = v < 0 ? '-' : ''
  if (abs >= 10000) {
    return `${sign}${(abs / 10000).toFixed(2)}亿`
  }
  return `${sign}${abs.toFixed(0)}万`
}

function buildOption(
  column: ChartColumn,
  categories: Category[],
  filteredCells: CrowdCell[],
  metric: 'mau' | 'dau',
  compareMode: 'mom' | 'yoy',
  selectedCell: SelectedCell | null,
  onCellClick: (cell: SelectedCell) => void,
  hoveredCatIdx: number | null,
) {
  // Y-axis labels:
  // - leftmost ('scale') column: full "城市线 年龄" label
  // - other columns: hide axisLabel entirely (rows are aligned)
  const fullLabels = categories.map(c => c.label)

  // Indices of spacer rows (used to draw divider markLines between tiers)
  const spacerIndices: number[] = []
  categories.forEach((c, i) => {
    if (c.isSpacer) spacerIndices.push(i)
  })

  // Build values per gender
  const genders: Gender[] = ['男', '女']
  const seriesList: Array<{
    name: string
    type: string
    stack: string
    data: Array<{
      value: number
      itemStyle: Record<string, unknown>
    } | null>
    barWidth: number
    markLine?: Record<string, unknown>
  }> = []

  // Compute values for both genders across all categories
  const allValues: {
    gender: Gender
    tier: CityTier
    age: AgeGroup
    value: number
    absValue: number
    catIdx: number
  }[] = []

  for (const gender of genders) {
    for (let i = 0; i < categories.length; i++) {
      const cat = categories[i]
      if (cat.isSpacer || !cat.tier || !cat.age) continue
      const cell = findCell(filteredCells, gender, cat.tier, cat.age)
      if (!cell) continue

      let value = 0
      if (column === 'scale') {
        value = metric === 'mau' ? cell.mau : cell.dau
      } else if (column === 'delta') {
        value = getChangeDelta(cell, metric, compareMode)
      } else {
        value = getRemainingSpace(cell)
      }

      allValues.push({
        gender,
        tier: cat.tier,
        age: cat.age,
        value,
        absValue: Math.abs(value),
        catIdx: i,
      })
    }
  }

  // 每列各自的 Top 5（按性别分别取）
  // - scale 列：Top 5 规模
  // - delta 列：Top 5 同比增量（按绝对值）
  // - remaining 列：Top 5 剩余空间
  // 这些 cell 保持高饱和度 + 深色填充；其余 cell 全部降到 0.4 透明度作为背景分布
  const topIndices = new Set<string>()
  for (const gender of genders) {
    const sorted = allValues
      .filter(v => v.gender === gender)
      .sort((a, b) => b.absValue - a.absValue)
    sorted.slice(0, 5).forEach(v => {
      topIndices.add(`${v.gender}-${v.catIdx}`)
    })
  }

  for (const gender of genders) {
    const baseColor = gender === '男' ? COLORS.male : COLORS.female
    const darkColor = gender === '男' ? COLORS.maleDark : COLORS.femaleDark
    const direction = gender === '女' ? -1 : 1

    const data = categories.map((cat, idx) => {
      if (cat.isSpacer || !cat.tier || !cat.age) {
        // Spacer row: no bar
        return null
      }
      const cell = findCell(filteredCells, gender, cat.tier, cat.age)
      let rawValue = 0
      if (cell) {
        if (column === 'scale') {
          rawValue = metric === 'mau' ? cell.mau : cell.dau
        } else if (column === 'delta') {
          rawValue = getChangeDelta(cell, metric, compareMode)
        } else {
          rawValue = getRemainingSpace(cell)
        }
      }

      // For mirror effect: female goes left (negative), male goes right (positive)
      // For delta column, preserve sign but flip female direction
      let displayValue: number
      if (column === 'delta') {
        displayValue = rawValue * direction
      } else {
        displayValue = Math.abs(rawValue) * direction
      }

      const selected = isSelected(gender, cat.tier, cat.age, selectedCell)
      const key = `${gender}-${idx}`
      const isTop = topIndices.has(key)
      const isHoveredRow = hoveredCatIdx === idx

      // 视觉策略（优先级从高到低）：
      // 1) selected：描边 + 满色 + 深色
      // 2) hover 同行：所有列同步抬到 0.95 透明度（即使非 Top 也会临时变亮）
      // 3) Top 5：满色 + 深色（当前关注）
      // 4) 其余 cell：浅色 + 0.4 透明度（背景分布）
      const fill = (selected || isTop) ? darkColor : baseColor
      let opacity = selected ? 1 : isTop ? 1 : 0.4
      if (isHoveredRow) opacity = Math.max(opacity, 0.95)

      return {
        value: displayValue,
        itemStyle: {
          color: fill,
          opacity,
          borderColor: selected ? COLORS.primary : 'transparent',
          borderWidth: selected ? 2 : 0,
        },
        // Store metadata for click handling
        _meta: { gender, cityTier: cat.tier, ageGroup: cat.age, catIdx: idx },
      }
    })

    const series: {
      name: string
      type: string
      stack: string
      data: Array<{ value: number; itemStyle: Record<string, unknown> } | null>
      barWidth: number
      markLine?: Record<string, unknown>
    } = {
      name: gender,
      type: 'bar',
      stack: 'total',
      data: data as Array<
        { value: number; itemStyle: Record<string, unknown> } | null
      >,
      barWidth: 6,
    }

    // Attach tier divider markLines to the first series only
    if (gender === genders[0] && spacerIndices.length > 0) {
      series.markLine = {
        silent: true,
        symbol: ['none', 'none'],
        lineStyle: {
          type: 'dashed',
          color: COLORS.grayLight,
          width: 1,
        },
        label: { show: false },
        data: spacerIndices.map(i => ({ yAxis: i })),
      }
    }

    seriesList.push(series)
  }

  const compareModeLabel = compareMode === 'mom' ? 'MoM' : 'YoY'
  const metricLabel = metric === 'mau' ? 'MAU' : 'DAU'
  const titles: Record<ChartColumn, string> = {
    scale: `${metricLabel}分布 (万)`,
    delta: `${compareModeLabel}增量 (万)`,
    remaining: '剩余空间 (万)',
  }

  const showLeftLabels = column === 'scale'

  return {
    title: {
      text: titles[column],
      textStyle: { fontSize: 12, color: COLORS.gray, fontWeight: 'normal' as const },
      left: 'center',
      top: 0,
    },
    grid: {
      top: 30,
      right: 10,
      bottom: 10,
      left: showLeftLabels ? 10 : 4,
      containLabel: true,
    },
    tooltip: {
      trigger: 'axis' as const,
      axisPointer: { type: 'shadow' as const },
      formatter(params: Array<{ dataIndex: number; seriesName: string; value: number }>) {
        if (!params.length) return ''
        const cat = categories[params[0].dataIndex]
        if (!cat || cat.isSpacer) return ''
        const items = params
          .map(p => {
            const absVal = Math.abs(p.value ?? 0)
            return `${p.seriesName}: ${formatWan(absVal)}`
          })
          .join('<br/>')
        return `<strong>${cat.label}</strong><br/>${items}`
      },
    },
    xAxis: {
      type: 'value' as const,
      axisLabel: {
        fontSize: 9,
        color: COLORS.gray,
        formatter: (v: number) => formatWan(Math.abs(v)),
      },
      splitLine: { lineStyle: { color: '#F0EDE2' } },
    },
    yAxis: {
      type: 'category' as const,
      data: fullLabels,
      inverse: true,
      axisLabel: showLeftLabels
        ? {
            fontSize: 9,
            color: COLORS.gray,
            width: 100,
            overflow: 'truncate' as const,
          }
        : { show: false },
      axisTick: { show: false },
      axisLine: { lineStyle: { color: COLORS.grayLight } },
    },
    series: seriesList,
    _onCellClick: onCellClick,
  }
}

/** Compute per-tier subtotals for a given column ('scale' or 'delta'). */
function computeSubtotals(
  filteredCells: CrowdCell[],
  metric: 'mau' | 'dau',
  compareMode: 'mom' | 'yoy',
  column: 'scale' | 'delta',
): Record<CityTier, { female: number; male: number }> {
  const result = {} as Record<CityTier, { female: number; male: number }>
  for (const tier of CITY_TIERS) {
    let female = 0
    let male = 0
    for (const cell of filteredCells) {
      if (cell.cityTier !== tier) continue
      let v = 0
      if (column === 'scale') {
        v = metric === 'mau' ? cell.mau : cell.dau
      } else {
        v = getChangeDelta(cell, metric, compareMode)
      }
      if (cell.gender === '女') female += v
      else male += v
    }
    result[tier] = { female, male }
  }
  return result
}

const MirrorBarChart: FC<Props> = ({
  monthData,
  filter,
  selectedCell,
  onCellClick,
  defaultMetric,
  metric: legacyMetric,
}) => {
  // Module-level metric state — independent from any global filter.
  const [metric, setMetric] = useState<'mau' | 'dau'>(
    defaultMetric ?? legacyMetric ?? 'mau',
  )

  // Hover state — 当鼠标悬浮任一列的 bar 时，所有列同步高亮该 Y 行（city tier × age）
  const [hoveredCatIdx, setHoveredCatIdx] = useState<number | null>(null)

  // Module-level comparison is fixed to YoY (global compare toggle removed).
  const compareMode: 'mom' | 'yoy' = 'yoy'

  const categories = useMemo(() => buildCategories(), [])

  const filteredCells = useMemo(
    () => filterCells(monthData.cells, filter),
    [monthData.cells, filter],
  )

  const columns: ChartColumn[] = ['scale', 'delta', 'remaining']

  const options = useMemo(
    () =>
      columns.map(col =>
        buildOption(
          col,
          categories,
          filteredCells,
          metric,
          compareMode,
          selectedCell,
          onCellClick,
          hoveredCatIdx,
        ),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [categories, filteredCells, metric, compareMode, selectedCell, onCellClick, hoveredCatIdx],
  )

  const scaleSubtotals = useMemo(
    () => computeSubtotals(filteredCells, metric, compareMode, 'scale'),
    [filteredCells, metric, compareMode],
  )
  const deltaSubtotals = useMemo(
    () => computeSubtotals(filteredCells, metric, compareMode, 'delta'),
    [filteredCells, metric, compareMode],
  )

  const handleChartClick = (params: {
    data?: { _meta?: { gender: Gender; cityTier: CityTier; ageGroup: AgeGroup } }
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

  // Hover bar → 同步高亮三列同行
  const handleChartMouseOver = (params: {
    data?: { _meta?: { catIdx?: number } }
  }) => {
    const idx = params.data?._meta?.catIdx
    if (typeof idx === 'number') setHoveredCatIdx(idx)
  }

  // 整个 chart 离开 → 清掉高亮
  const handleChartGlobalOut = () => {
    setHoveredCatIdx(null)
  }

  // Chart height: enough to show 30 rows + 2 tier-divider spacers without clipping.
  const CHART_HEIGHT = 480

  return (
    <div className="bg-white rounded-lg shadow-sm p-4">
      {/* Header row: title (left) | module-level MAU/DAU toggle (right) */}
      <div className="flex items-center justify-between gap-4 mb-3 flex-wrap">
        <div className="text-sm font-semibold text-gray-800">
          人群分布 — 规模、增量、空间
        </div>

        {/* Module-level MAU/DAU toggle (independent from any global filter) */}
        <div className="inline-flex items-center bg-gray-100 rounded-full p-0.5 text-[11px]">
          <span className="px-2 text-gray-500">指标:</span>
          <button
            type="button"
            onClick={() => setMetric('mau')}
            className={`px-2.5 py-0.5 rounded-full transition-colors ${
              metric === 'mau'
                ? 'bg-white shadow-sm font-medium text-gray-800'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            MAU
          </button>
          <button
            type="button"
            onClick={() => setMetric('dau')}
            className={`px-2.5 py-0.5 rounded-full transition-colors ${
              metric === 'dau'
                ? 'bg-white shadow-sm font-medium text-gray-800'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            DAU
          </button>
        </div>
      </div>

      {/* Legend row — 改为「关注度三档」体系 */}
      <div className="flex items-center gap-4 mb-2 flex-wrap text-[11px] text-gray-500">
        {/* 性别方向（女左/男右） */}
        <div className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: COLORS.female }} />
          女（左）
        </div>
        <div className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: COLORS.male }} />
          男（右）
        </div>

        <span className="h-3 w-px bg-gray-200" />

        {/* 关注度三档 */}
        <div className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: COLORS.femaleDark }} />
          <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: COLORS.maleDark }} />
          <span className="ml-0.5">深色 = 当前关注（每列 Top 5：规模 / 增量 / 空间）</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: COLORS.female, opacity: 0.4 }} />
          <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: COLORS.male, opacity: 0.4 }} />
          <span className="ml-0.5">浅色 = 背景分布</span>
        </div>
        <div className="flex items-center gap-1">
          <span
            className="inline-block w-3 h-3 rounded-sm"
            style={{
              backgroundColor: COLORS.maleDark,
              outline: `2px solid ${COLORS.primary}`,
              outlineOffset: '-2px',
            }}
          />
          <span className="ml-0.5">描边 = 选中人群</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {options.map((opt, idx) => (
          <ReactECharts
            key={columns[idx]}
            option={opt}
            style={{ height: CHART_HEIGHT }}
            opts={{ renderer: 'svg' }}
            onEvents={{
              click: handleChartClick,
              mouseover: handleChartMouseOver,
              globalout: handleChartGlobalOut,
            }}
          />
        ))}
      </div>
      {/* Per-tier subtotals: shown for scale & delta columns, blank for remaining */}
      <div className="grid grid-cols-3 gap-2 mt-1">
        {(['scale', 'delta', 'remaining'] as const).map(col => (
          <div key={col} className="text-[11px] text-gray-600 space-y-0.5">
            {col !== 'remaining' &&
              CITY_TIERS.map(tier => {
                const sub =
                  col === 'scale' ? scaleSubtotals[tier] : deltaSubtotals[tier]
                const femaleStr = formatBig(sub.female)
                const maleStr = formatBig(sub.male)
                return (
                  <div key={tier} className="flex items-center gap-2">
                    <span className="text-gray-400 w-20 truncate">{tier}</span>
                    <span style={{ color: COLORS.femaleDark }}>女 {femaleStr}</span>
                    <span style={{ color: COLORS.maleDark }}>男 {maleStr}</span>
                  </div>
                )
              })}
          </div>
        ))}
      </div>

      {/* 怎么读这张图 — 简短使用说明 */}
      <div
        className="mt-3 pt-2 border-t border-gray-100 text-[10.5px] leading-relaxed text-gray-500"
      >
        <span className="font-medium text-gray-600">💡 怎么读：</span>
        每行 = 一个细分人群（城市线 × 年龄）；女在左，男在右。三列分别看
        <span className="mx-0.5 text-gray-700">「现在多大 / 一年涨了多少 / 还能涨多少」</span>
        。
        <span className="mx-1 text-gray-300">·</span>
        <span className="text-gray-700">深色</span>是本列 Top 5 重点关注，<span className="text-gray-700">浅色</span>是背景分布。
        <span className="mx-1 text-gray-300">·</span>
        鼠标 <span className="text-gray-700">悬浮一行</span> → 三列同步高亮该人群；
        <span className="text-gray-700">点击</span> → 在所有图表锁定该人群联动。
      </div>
    </div>
  )
}

export default MirrorBarChart
