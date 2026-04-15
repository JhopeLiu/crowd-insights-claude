import { useMemo, type FC } from 'react'
import ReactECharts from 'echarts-for-react'
import type { MonthlyData, TargetGroup } from '../lib/types'
import type { Gender, AgeGroup, CityTier } from '../lib/constants'
import { COLORS } from '../lib/constants'
import { formatWan } from '../lib/dataUtils'

interface Props {
  monthData: MonthlyData
  prevMonthData?: MonthlyData
  yoyMonthData?: MonthlyData
  allMonths: MonthlyData[]
  startMonth?: string
  endMonth?: string
  targetGroup: TargetGroup
  onTargetGroupClick: () => void
}

type MetricKey = 'mau' | 'dau'

/** Filter cells by a target group's criteria */
function filterByTarget(cells: MonthlyData['cells'], target: TargetGroup) {
  return cells.filter((c) => {
    if (target.genderFilter?.length && !target.genderFilter.includes(c.gender as Gender)) return false
    if (target.cityTierFilter?.length && !target.cityTierFilter.includes(c.cityTier as CityTier)) return false
    if (target.ageGroupFilter?.length && !target.ageGroupFilter.includes(c.ageGroup as AgeGroup)) return false
    return true
  })
}

function sumMetric(cells: MonthlyData['cells'], metric: MetricKey): number {
  return cells.reduce((s, c) => s + c[metric], 0)
}

interface MetricResult {
  totalValue: number
  targetValue: number
  sharePct: number
  totalMom: number | null
  totalYoy: number | null
  targetMom: number | null
  targetYoy: number | null
  shareMomDiff: number | null
  shareYoyDiff: number | null
}

function computeMetric(
  monthData: MonthlyData,
  prevMonthData: MonthlyData | undefined,
  yoyMonthData: MonthlyData | undefined,
  target: TargetGroup,
  metric: MetricKey,
): MetricResult {
  const totalValue = sumMetric(monthData.cells, metric)
  const targetCells = filterByTarget(monthData.cells, target)
  const targetValue = sumMetric(targetCells, metric)
  const sharePct = totalValue > 0 ? (targetValue / totalValue) * 100 : 0

  const computeChange = (cur: number, prev: number): number | null => {
    if (prev <= 0) return null
    return ((cur - prev) / prev) * 100
  }

  let totalMom: number | null = null
  let targetMom: number | null = null
  let shareMomDiff: number | null = null
  if (prevMonthData) {
    const prevTotal = sumMetric(prevMonthData.cells, metric)
    const prevTargetCells = filterByTarget(prevMonthData.cells, target)
    const prevTargetValue = sumMetric(prevTargetCells, metric)
    const prevShare = prevTotal > 0 ? (prevTargetValue / prevTotal) * 100 : 0
    totalMom = computeChange(totalValue, prevTotal)
    targetMom = computeChange(targetValue, prevTargetValue)
    shareMomDiff = prevTotal > 0 ? sharePct - prevShare : null
  }

  let totalYoy: number | null = null
  let targetYoy: number | null = null
  let shareYoyDiff: number | null = null
  if (yoyMonthData) {
    const yoyTotal = sumMetric(yoyMonthData.cells, metric)
    const yoyTargetCells = filterByTarget(yoyMonthData.cells, target)
    const yoyTargetValue = sumMetric(yoyTargetCells, metric)
    const yoyShare = yoyTotal > 0 ? (yoyTargetValue / yoyTotal) * 100 : 0
    totalYoy = computeChange(totalValue, yoyTotal)
    targetYoy = computeChange(targetValue, yoyTargetValue)
    shareYoyDiff = yoyTotal > 0 ? sharePct - yoyShare : null
  }

  return {
    totalValue,
    targetValue,
    sharePct,
    totalMom,
    totalYoy,
    targetMom,
    targetYoy,
    shareMomDiff,
    shareYoyDiff,
  }
}

interface BarSeriesData {
  months: string[]
  totalValues: number[]
  targetValues: number[]
}

function buildBarSeries(
  allMonths: MonthlyData[],
  target: TargetGroup,
  metric: MetricKey,
  startMonth?: string,
  endMonth?: string,
): BarSeriesData {
  const inRange = allMonths.filter((m) => {
    if (startMonth && m.month < startMonth) return false
    if (endMonth && m.month > endMonth) return false
    return true
  })
  const months = inRange.map((m) => m.month)
  const totalValues = inRange.map((m) => sumMetric(m.cells, metric))
  const targetValues = inRange.map((m) => sumMetric(filterByTarget(m.cells, target), metric))
  return { months, totalValues, targetValues }
}

const Delta: FC<{ value: number | null; mode: 'pct' | 'pt' }> = ({ value, mode }) => {
  if (value === null || !isFinite(value)) {
    return <span className="text-gray-400">—</span>
  }
  if (Math.abs(value) < 0.05) {
    return <span className="text-gray-400">—</span>
  }
  const positive = value > 0
  const color = positive ? '#3B82F6' : '#E05555'
  const arrow = positive ? '▲' : '▼'
  const sign = positive ? '+' : ''
  const suffix = mode === 'pct' ? '%' : 'pt'
  return (
    <span style={{ color }}>
      {arrow}
      {sign}
      {value.toFixed(1)}
      {suffix}
    </span>
  )
}

const MetricColumn: FC<{
  label: string
  display: string
  momValue: number | null
  yoyValue: number | null
  diffMode: 'pct' | 'pt'
}> = ({ label, display, momValue, yoyValue, diffMode }) => (
  <div className="flex flex-col">
    <div className="text-xs text-gray-500 mb-1">{label}</div>
    <div className="text-2xl font-bold text-gray-900 leading-tight">{display}</div>
    <div className="mt-1 flex flex-col gap-0.5 text-xs">
      <div className="flex items-center gap-1">
        <span className="text-gray-400">MoM</span>
        <Delta value={momValue} mode={diffMode} />
      </div>
      <div className="flex items-center gap-1">
        <span className="text-gray-400">YoY</span>
        <Delta value={yoyValue} mode={diffMode} />
      </div>
    </div>
  </div>
)

const TrendCard: FC<{
  title: string
  metric: MetricKey
  monthData: MonthlyData
  prevMonthData?: MonthlyData
  yoyMonthData?: MonthlyData
  allMonths: MonthlyData[]
  startMonth?: string
  endMonth?: string
  target: TargetGroup
  onTargetGroupClick: () => void
}> = ({
  title,
  metric,
  monthData,
  prevMonthData,
  yoyMonthData,
  allMonths,
  startMonth,
  endMonth,
  target,
  onTargetGroupClick,
}) => {
  const m = useMemo(
    () => computeMetric(monthData, prevMonthData, yoyMonthData, target, metric),
    [monthData, prevMonthData, yoyMonthData, target, metric],
  )

  const series = useMemo(
    () => buildBarSeries(allMonths, target, metric, startMonth, endMonth),
    [allMonths, target, metric, startMonth, endMonth],
  )

  const chartOption = useMemo(
    () => ({
      grid: { left: 50, right: 16, top: 16, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#FFFFFF',
        borderColor: '#E5E7EB',
        borderWidth: 1,
        textStyle: { color: '#374151', fontSize: 12 },
        axisPointer: { type: 'shadow' },
        formatter: (params: Array<{ axisValue: string; seriesName: string; value: number; color: string }>) => {
          if (!params || params.length === 0) return ''
          const month = params[0].axisValue
          const lines = params
            .map((p) => {
              return `<div style="display:flex;align-items:center;gap:6px;">
                <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p.color};"></span>
                <span style="color:#6B7280;">${p.seriesName}</span>
                <span style="margin-left:auto;font-weight:600;color:#111827;">${formatWan(p.value)}</span>
              </div>`
            })
            .join('')
          return `<div style="font-size:12px;min-width:160px;">
            <div style="color:#6B7280;margin-bottom:4px;">${month}</div>
            ${lines}
          </div>`
        },
      },
      xAxis: {
        type: 'category',
        data: series.months,
        axisLine: { lineStyle: { color: '#E5E7EB' } },
        axisTick: { show: false },
        axisLabel: {
          color: '#6B7280',
          fontSize: 10,
          formatter: (v: string) => v.slice(2),
        },
      },
      yAxis: {
        type: 'value',
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: '#F3F4F6' } },
        axisLabel: {
          color: '#9CA3AF',
          fontSize: 10,
          formatter: (v: number) => formatWan(v),
        },
      },
      series: [
        {
          name: '全体',
          type: 'bar',
          data: series.totalValues,
          itemStyle: { color: '#D1D5DB', borderRadius: [2, 2, 0, 0] },
          barMaxWidth: 22,
          z: 1,
        },
        {
          name: target.label,
          type: 'bar',
          data: series.targetValues,
          itemStyle: { color: COLORS.primaryLight, borderRadius: [2, 2, 0, 0] },
          barMaxWidth: 22,
          barGap: '-100%',
          z: 2,
        },
      ],
    }),
    [series, target.label],
  )

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="font-semibold text-base text-gray-900">{title}</div>
        <button
          type="button"
          onClick={onTargetGroupClick}
          className="bg-gray-50 hover:bg-gray-100 rounded-full px-3 py-1 text-xs text-gray-600 transition-colors flex items-center gap-1"
        >
          <span className="text-gray-400">目标群体:</span>
          <span className="font-medium text-gray-700">{target.label}</span>
          <span className="text-gray-400">▼</span>
        </button>
      </div>

      {/* 3-column metric strip */}
      <div className="grid grid-cols-3 gap-3 mt-3">
        <MetricColumn
          label="全体"
          display={formatWan(m.totalValue)}
          momValue={m.totalMom}
          yoyValue={m.totalYoy}
          diffMode="pct"
        />
        <MetricColumn
          label={target.label}
          display={formatWan(m.targetValue)}
          momValue={m.targetMom}
          yoyValue={m.targetYoy}
          diffMode="pct"
        />
        <MetricColumn
          label={`${target.label}占比`}
          display={`${m.sharePct.toFixed(1)}%`}
          momValue={m.shareMomDiff}
          yoyValue={m.shareYoyDiff}
          diffMode="pt"
        />
      </div>

      {/* Bar chart */}
      <div className="mt-3">
        <ReactECharts
          option={chartOption}
          style={{ height: 200, width: '100%' }}
          notMerge
          opts={{ renderer: 'svg' }}
        />
      </div>
    </div>
  )
}

const KpiCards: FC<Props> = ({
  monthData,
  prevMonthData,
  yoyMonthData,
  allMonths,
  startMonth,
  endMonth,
  targetGroup,
  onTargetGroupClick,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <TrendCard
        title="DAU 视图"
        metric="dau"
        monthData={monthData}
        prevMonthData={prevMonthData}
        yoyMonthData={yoyMonthData}
        allMonths={allMonths}
        startMonth={startMonth}
        endMonth={endMonth}
        target={targetGroup}
        onTargetGroupClick={onTargetGroupClick}
      />
      <TrendCard
        title="MAU 视图"
        metric="mau"
        monthData={monthData}
        prevMonthData={prevMonthData}
        yoyMonthData={yoyMonthData}
        allMonths={allMonths}
        startMonth={startMonth}
        endMonth={endMonth}
        target={targetGroup}
        onTargetGroupClick={onTargetGroupClick}
      />
    </div>
  )
}

export default KpiCards
