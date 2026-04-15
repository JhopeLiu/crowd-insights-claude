import { useMemo, type FC } from 'react'
import ReactECharts from 'echarts-for-react'
import type { MonthlyData } from '../lib/types'
import { formatWan, formatPct } from '../lib/dataUtils'

interface Props {
  months: MonthlyData[]
  metric: 'mau' | 'dau'
  /** 时间区间起点 yyyy-mm，可选，省略=全部 */
  startMonth?: string
  /** 时间区间终点 yyyy-mm，可选 */
  endMonth?: string
}

/** Format month "2025-01" -> "25/01" */
function fmtMonth(m: string): string {
  const [y, mo] = m.split('-')
  return `${y.slice(2)}/${mo}`
}

const TrendChart: FC<Props> = ({ months, metric, startMonth, endMonth }) => {
  const option = useMemo(() => {
    // 按时间区间过滤
    const sliced = months.filter(m => {
      if (startMonth && m.month < startMonth) return false
      if (endMonth && m.month > endMonth) return false
      return true
    })
    const labels = sliced.map(m => fmtMonth(m.month))
    const values = sliced.map(m => (metric === 'mau' ? m.totalMau : m.totalDau))
    const momRates = sliced.map(m =>
      metric === 'mau' ? m.totalMauMom : m.totalDauMom,
    )

    // Find highest-growth and biggest-decline months (skip index 0 since no MoM)
    let maxGrowthIdx = -1
    let maxGrowthRate = -Infinity
    let maxDeclineIdx = -1
    let maxDeclineRate = Infinity

    for (let i = 1; i < momRates.length; i++) {
      if (momRates[i] > maxGrowthRate) {
        maxGrowthRate = momRates[i]
        maxGrowthIdx = i
      }
      if (momRates[i] < maxDeclineRate) {
        maxDeclineRate = momRates[i]
        maxDeclineIdx = i
      }
    }

    const markPoints: Array<{
      coord: [number, number]
      symbol: string
      symbolSize: number
      itemStyle: { color: string }
      label: {
        show: boolean
        formatter: string
        fontSize: number
        color: string
        position: string
      }
    }> = []

    if (maxGrowthIdx >= 0 && maxGrowthRate > 0) {
      markPoints.push({
        coord: [maxGrowthIdx, values[maxGrowthIdx]],
        symbol: 'circle',
        symbolSize: 10,
        itemStyle: { color: '#3B82F6' },
        label: {
          show: true,
          formatter: `最高增长 ${formatPct(maxGrowthRate)}`,
          fontSize: 10,
          color: '#3B82F6',
          position: 'top',
        },
      })
    }

    if (maxDeclineIdx >= 0 && maxDeclineRate < 0) {
      markPoints.push({
        coord: [maxDeclineIdx, values[maxDeclineIdx]],
        symbol: 'circle',
        symbolSize: 10,
        itemStyle: { color: '#E05555' },
        label: {
          show: true,
          formatter: `最大下降 ${formatPct(maxDeclineRate)}`,
          fontSize: 10,
          color: '#E05555',
          position: 'bottom',
        },
      })
    }

    return {
      grid: { top: 40, right: 20, bottom: 30, left: 60 },
      tooltip: {
        trigger: 'axis' as const,
        formatter(params: Array<{ dataIndex: number; value: number }>) {
          const p = params[0]
          const idx = p.dataIndex
          const val = p.value
          const mom = idx > 0 ? momRates[idx] : null
          let text = `<strong>${labels[idx]}</strong><br/>${metric.toUpperCase()}: ${formatWan(val)}`
          if (mom !== null) {
            text += `<br/>环比: ${formatPct(mom)}`
          }
          return text
        },
      },
      xAxis: {
        type: 'category' as const,
        data: labels,
        axisLabel: { fontSize: 11, color: '#6B7280' },
        axisLine: { lineStyle: { color: '#E5E7EB' } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value' as const,
        axisLabel: {
          fontSize: 11,
          color: '#6B7280',
          formatter: (v: number) => formatWan(v),
        },
        splitLine: { lineStyle: { color: '#F3F4F6' } },
      },
      series: [
        {
          type: 'line',
          data: values,
          smooth: true,
          symbol: 'circle',
          symbolSize: 4,
          lineStyle: { color: '#1D4ED8', width: 2 },
          itemStyle: { color: '#1D4ED8' },
          areaStyle: {
            color: {
              type: 'linear' as const,
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(29,78,216,0.15)' },
                { offset: 1, color: 'rgba(29,78,216,0.01)' },
              ],
            },
          },
          markPoint: {
            data: markPoints,
            animation: false,
          },
        },
      ],
    }
  }, [months, metric, startMonth, endMonth])

  return (
    <div className="bg-white rounded-lg shadow-sm p-4">
      <div className="text-xs text-gray-400 mb-2">
        {metric === 'mau' ? 'MAU' : 'DAU'} 趋势
      </div>
      <ReactECharts
        option={option}
        style={{ height: 240 }}
        opts={{ renderer: 'svg' }}
      />
    </div>
  )
}

export default TrendChart
