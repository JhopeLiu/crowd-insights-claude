import { useMemo } from 'react'
import ReactECharts from 'echarts-for-react'
import type { SelectedCell, MonthlyData, CrowdCell } from '../lib/types'
import type { CompareMode, Metric } from '../lib/constants'
import {
  getCellHistory,
  cellLabel,
  formatWan,
  formatPct,
  getChangeRate,
} from '../lib/dataUtils'

interface DrillDownPanelProps {
  selectedCell: SelectedCell | null
  monthData: MonthlyData
  allMonths: MonthlyData[]
  metric: Metric
  compareMode: CompareMode
  startMonth?: string
  endMonth?: string
}

interface SharePoint {
  month: string
  value: number
  share: number
  total: number
}

function computeShareHistory(
  allMonths: MonthlyData[],
  selectedCell: SelectedCell,
  metric: 'mau' | 'dau',
): SharePoint[] {
  return allMonths.map(md => {
    const cell = md.cells.find(
      c =>
        c.gender === selectedCell.gender &&
        c.cityTier === selectedCell.cityTier &&
        c.ageGroup === selectedCell.ageGroup,
    )
    const total = metric === 'mau' ? md.totalMau : md.totalDau
    const value = cell ? (metric === 'mau' ? cell.mau : cell.dau) : 0
    const share = total > 0 ? Math.round((value / total) * 1000) / 10 : 0
    return { month: md.month, value, share, total }
  })
}

// 计算一段历史序列尾部的连续上/下方向月数
function countTailTrend(values: number[]): { direction: 'up' | 'down' | 'flat'; count: number } {
  if (values.length < 2) return { direction: 'flat', count: 0 }
  let upCount = 0
  let downCount = 0
  // 从尾往前看
  for (let i = values.length - 1; i > 0; i--) {
    const diff = values[i] - values[i - 1]
    if (diff > 0) {
      if (downCount > 0) break
      upCount++
    } else if (diff < 0) {
      if (upCount > 0) break
      downCount++
    } else {
      break
    }
  }
  if (upCount >= downCount && upCount > 0) return { direction: 'up', count: upCount }
  if (downCount > 0) return { direction: 'down', count: downCount }
  return { direction: 'flat', count: 0 }
}

// 生成 1-2 句数据驱动的中文小结
function computeTrendSummary(
  dauHistory: SharePoint[],
  mauHistory: SharePoint[],
  currentCell: CrowdCell,
  allCurrentCells: CrowdCell[],
  metric: Metric,
): string {
  // 只看近 6 个月
  const tailWindow = 6
  const dauTail = dauHistory.slice(-tailWindow)
  const mauTail = mauHistory.slice(-tailWindow)

  const dauTrend = countTailTrend(dauTail.map(d => d.value))
  const mauTrend = countTailTrend(mauTail.map(d => d.value))

  // 当前格的粘性
  const currentStickiness =
    currentCell.mau > 0 ? (currentCell.dau / currentCell.mau) * 100 : 0

  // 所有格粘性中位数
  const stickinesses = allCurrentCells
    .map(c => (c.mau > 0 ? (c.dau / c.mau) * 100 : 0))
    .filter(v => v > 0)
    .sort((a, b) => a - b)
  const medianStickiness =
    stickinesses.length > 0
      ? stickinesses[Math.floor(stickinesses.length / 2)]
      : 0

  const stickinessDiff = currentStickiness - medianStickiness
  const stickinessTone =
    Math.abs(stickinessDiff) < 1
      ? '粘性与同类人群相当'
      : stickinessDiff >= 3
      ? '粘性明显高于同类人群'
      : stickinessDiff > 0
      ? '粘性较同类人群略高'
      : stickinessDiff <= -3
      ? '粘性明显低于同类人群'
      : '粘性较同类人群略低'

  // 主要指标趋势描述
  const primaryTrend = metric === 'dau' ? dauTrend : mauTrend
  const primaryLabel = metric === 'dau' ? 'DAU' : 'MAU'
  const otherTrend = metric === 'dau' ? mauTrend : dauTrend
  const otherLabel = metric === 'dau' ? 'MAU' : 'DAU'

  let trendSentence = ''
  if (primaryTrend.direction === 'up' && primaryTrend.count >= 3) {
    trendSentence = `${primaryLabel} 近 ${primaryTrend.count} 个月连续上升`
  } else if (primaryTrend.direction === 'down' && primaryTrend.count >= 3) {
    trendSentence = `${primaryLabel} 近 ${primaryTrend.count} 个月连续下降，需关注留存`
  } else if (primaryTrend.direction === 'up' && primaryTrend.count === 2) {
    trendSentence = `${primaryLabel} 近两月回暖`
  } else if (primaryTrend.direction === 'down' && primaryTrend.count === 2) {
    trendSentence = `${primaryLabel} 近两月回落`
  } else if (otherTrend.direction === 'down' && otherTrend.count >= 3) {
    trendSentence = `${otherLabel} 近 ${otherTrend.count} 个月增长放缓，需关注留存`
  } else if (otherTrend.direction === 'up' && otherTrend.count >= 3) {
    trendSentence = `${otherLabel} 近 ${otherTrend.count} 个月持续走高`
  } else {
    trendSentence = `${primaryLabel} 近期走势较为平稳`
  }

  return `${trendSentence}，${stickinessTone}。`
}

function buildDualAxisOption(
  rangeData: SharePoint[],
  barColor: string,
  lineColor: string,
  metricLabel: string,
) {
  return {
    grid: { left: 48, right: 48, top: 24, bottom: 32 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any[]) => {
        const arr = Array.isArray(params) ? params : [params]
        const name = arr[0]?.name ?? ''
        const lines = arr.map(p => {
          const isShare = p.seriesName === '占比'
          const val = isShare ? `${p.value.toFixed(1)}%` : formatWan(p.value)
          return `${p.marker}${p.seriesName}: ${val}`
        })
        return `${name}<br/>${lines.join('<br/>')}`
      },
    },
    legend: {
      show: true,
      top: 0,
      right: 0,
      itemWidth: 10,
      itemHeight: 8,
      textStyle: { fontSize: 10, color: '#6B7280' },
      data: [metricLabel, '占比'],
    },
    xAxis: {
      type: 'category',
      data: rangeData.map(d => d.month.slice(2)),
      axisLabel: { fontSize: 10, interval: 'auto' as const },
      axisTick: { show: false },
    },
    yAxis: [
      {
        type: 'value',
        position: 'left',
        axisLabel: {
          fontSize: 10,
          formatter: (v: number) => formatWan(v),
        },
        splitLine: { lineStyle: { type: 'dashed', color: '#eee' } },
      },
      {
        type: 'value',
        position: 'right',
        axisLabel: { fontSize: 10, formatter: '{value}%' },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: metricLabel,
        type: 'bar',
        yAxisIndex: 0,
        data: rangeData.map(d => d.value),
        itemStyle: { color: barColor, borderRadius: [3, 3, 0, 0] },
        barMaxWidth: 18,
      },
      {
        name: '占比',
        type: 'line',
        yAxisIndex: 1,
        data: rangeData.map(d => d.share),
        smooth: true,
        symbol: 'circle',
        symbolSize: 5,
        lineStyle: { color: lineColor, width: 2 },
        itemStyle: { color: lineColor },
      },
    ],
  }
}

export default function DrillDownPanel({
  selectedCell,
  monthData,
  allMonths,
  metric,
  compareMode,
  startMonth,
  endMonth,
}: DrillDownPanelProps) {
  // --- Current cell ---
  const currentCell = useMemo(() => {
    if (!selectedCell) return null
    return (
      monthData.cells.find(
        c =>
          c.gender === selectedCell.gender &&
          c.cityTier === selectedCell.cityTier &&
          c.ageGroup === selectedCell.ageGroup,
      ) ?? null
    )
  }, [selectedCell, monthData])

  // --- Restricted month range ---
  const rangedMonths = useMemo(() => {
    if (!startMonth && !endMonth) return allMonths
    const startIdx = startMonth
      ? Math.max(
          0,
          allMonths.findIndex(m => m.month === startMonth),
        )
      : 0
    const endIdx = endMonth
      ? allMonths.findIndex(m => m.month === endMonth)
      : allMonths.length - 1
    const realEnd = endIdx < 0 ? allMonths.length - 1 : endIdx
    return allMonths.slice(startIdx, realEnd + 1)
  }, [allMonths, startMonth, endMonth])

  // --- DAU history ---
  const dauHistory = useMemo<SharePoint[]>(() => {
    if (!selectedCell) return []
    return computeShareHistory(rangedMonths, selectedCell, 'dau')
  }, [selectedCell, rangedMonths])

  // --- MAU history ---
  const mauHistory = useMemo<SharePoint[]>(() => {
    if (!selectedCell) return []
    return computeShareHistory(rangedMonths, selectedCell, 'mau')
  }, [selectedCell, rangedMonths])

  // --- D/M stickiness (DAU/MAU) ---
  const stickinessData = useMemo(() => {
    if (!currentCell) return { current: 0, mom: 0, yoy: 0 }
    const current = currentCell.mau > 0 ? (currentCell.dau / currentCell.mau) * 100 : 0

    // Prev month
    const allHistory = selectedCell
      ? getCellHistory(
          allMonths,
          selectedCell.gender,
          selectedCell.cityTier,
          selectedCell.ageGroup,
        )
      : []
    const currentIdx = allHistory.findIndex(h => h.month === monthData.month)

    const prevMomCell = currentIdx > 0 ? allHistory[currentIdx - 1] : null
    const prevYoyCell =
      currentIdx >= 12 ? allHistory[currentIdx - 12] : null

    const momPrev =
      prevMomCell && prevMomCell.mau > 0
        ? (prevMomCell.dau / prevMomCell.mau) * 100
        : 0
    const yoyPrev =
      prevYoyCell && prevYoyCell.mau > 0
        ? (prevYoyCell.dau / prevYoyCell.mau) * 100
        : 0

    return {
      current,
      mom: momPrev > 0 ? current - momPrev : 0,
      yoy: yoyPrev > 0 ? current - yoyPrev : 0,
    }
  }, [currentCell, selectedCell, allMonths, monthData.month])

  // --- Trend summary sentence ---
  const trendSummary = useMemo(() => {
    if (!currentCell || dauHistory.length === 0 || mauHistory.length === 0) {
      return ''
    }
    return computeTrendSummary(
      dauHistory,
      mauHistory,
      currentCell,
      monthData.cells,
      metric,
    )
  }, [currentCell, dauHistory, mauHistory, monthData.cells, metric])

  // --- Placeholder ---
  if (!selectedCell || !currentCell) {
    return (
      <div className="bg-white rounded-lg shadow p-6 flex flex-col items-center justify-center h-64 text-gray-400">
        <svg
          className="w-8 h-8 mb-2 opacity-50"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 15l-6-6m0 0l6-6m-6 6h12"
            transform="rotate(180 12 12)"
          />
        </svg>
        <span className="text-sm">点击任意人群格子查看详情</span>
      </div>
    )
  }

  const label = cellLabel(selectedCell)
  const dauValue = currentCell.dau
  const mauValue = currentCell.mau
  const dauRate = getChangeRate(currentCell, 'dau', compareMode)
  const mauRate = getChangeRate(currentCell, 'mau', compareMode)
  const compareLabel = compareMode === 'mom' ? 'MoM' : 'YoY'

  // DAU: bright green bar + dark green line
  const dauOption = buildDualAxisOption(
    dauHistory,
    '#3B82F6', // COLORS.primaryLight - bright green
    '#1D4ED8', // COLORS.primary - dark green
    'DAU',
  )
  // MAU: light gray bar + near-black line
  const mauOption = buildDualAxisOption(
    mauHistory,
    '#D1D5DB', // light gray
    '#111827', // near-black
    'MAU',
  )

  // --- Metric block helper ---
  const renderMetricBlock = (
    title: string,
    valueText: string,
    rateText: string,
    rateValue: number,
    emphasized: boolean,
    extraNote?: string,
  ) => (
    <div
      className={`rounded-md p-2.5 border ${
        emphasized
          ? 'border-[#1D4ED8]/30 bg-[#F5F8FD]'
          : 'border-gray-100 bg-white'
      }`}
    >
      <div className="text-[11px] text-gray-500 mb-1">{title}</div>
      <div className="flex items-baseline gap-2">
        <div className="text-lg font-bold text-gray-900 tabular-nums">
          {valueText}
        </div>
        <div
          className={`text-[11px] font-medium tabular-nums ${
            rateValue >= 0 ? 'text-[#3B82F6]' : 'text-[#E05555]'
          }`}
        >
          {compareLabel} {rateText}
        </div>
      </div>
      {extraNote && (
        <div className="text-[10px] text-gray-400 mt-0.5">{extraNote}</div>
      )}
    </div>
  )

  return (
    <div className="bg-white rounded-lg shadow-sm p-4">
      <div className="grid grid-cols-3 gap-4">
        {/* Col 1 - Core data + summary */}
        <div className="flex flex-col">
          <h3 className="text-sm font-bold text-gray-900 mb-2 pb-1 border-b border-gray-100">
            {label}
          </h3>
          <div className="space-y-2">
            {renderMetricBlock(
              'DAU 当前规模',
              formatWan(dauValue),
              formatPct(dauRate),
              dauRate,
              metric === 'dau',
            )}
            {renderMetricBlock(
              'MAU 当前规模',
              formatWan(mauValue),
              formatPct(mauRate),
              mauRate,
              metric === 'mau',
            )}
            {renderMetricBlock(
              'D/M 粘性',
              `${stickinessData.current.toFixed(1)}%`,
              `${stickinessData[compareMode] >= 0 ? '+' : ''}${stickinessData[compareMode].toFixed(1)}pt`,
              stickinessData[compareMode],
              false,
              'DAU / MAU',
            )}
          </div>
          {trendSummary && (
            <div className="mt-auto pt-3">
              <div className="text-[11px] italic text-gray-500 leading-relaxed">
                {trendSummary}
              </div>
            </div>
          )}
        </div>

        {/* Col 2 - DAU trend */}
        <div>
          <h4 className="text-xs font-semibold text-gray-700 mb-1">
            DAU 时间趋势
          </h4>
          <ReactECharts
            option={dauOption}
            style={{ height: 240 }}
            notMerge
            lazyUpdate
            opts={{ renderer: 'svg' }}
          />
        </div>

        {/* Col 3 - MAU trend */}
        <div>
          <h4 className="text-xs font-semibold text-gray-700 mb-1">
            MAU 时间趋势
          </h4>
          <ReactECharts
            option={mauOption}
            style={{ height: 240 }}
            notMerge
            lazyUpdate
            opts={{ renderer: 'svg' }}
          />
        </div>
      </div>
    </div>
  )
}
