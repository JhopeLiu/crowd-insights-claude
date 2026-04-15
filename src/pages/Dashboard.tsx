import { useState, useMemo, useCallback } from 'react'
import { getFakeData } from '../lib/fakeData'
import { useFilterState } from '../hooks/useFilterState'
import { useScrollSpy } from '../hooks/useScrollSpy'
import SideNav from '../components/SideNav'
import GlobalFilters from '../components/GlobalFilters'
import MonthlySummary from '../components/MonthlySummary'
import KpiCards from '../components/KpiCards'
import MirrorBarChart from '../components/MirrorBarChart'
import ScatterBubbleChart from '../components/ScatterBubbleChart'
import TopChanges from '../components/TopChanges'
import DrillDownPanel from '../components/DrillDownPanel'
import TargetGroupModal from '../components/TargetGroupModal'
import type { SelectedCell, TargetGroup } from '../lib/types'

const SECTION_IDS = ['cockpit', 'overview', 'analysis']

const DEFAULT_TARGET_GROUP: TargetGroup = {
  label: '男性',
  genderFilter: ['男'],
}

function loadTargetGroup(): TargetGroup {
  try {
    const raw = localStorage.getItem('crowd-insight-target')
    if (raw) return JSON.parse(raw)
  } catch { /* ignore */ }
  return DEFAULT_TARGET_GROUP
}

export default function Dashboard() {
  const data = useMemo(() => getFakeData(), [])
  const { filter, updateFilter } = useFilterState()
  const activeSection = useScrollSpy(SECTION_IDS)

  const [selectedCell, setSelectedCell] = useState<SelectedCell | null>(null)

  // 目标人群（KPI 配置）
  const [targetGroup, setTargetGroup] = useState<TargetGroup>(loadTargetGroup)
  const [showTargetModal, setShowTargetModal] = useState(false)

  // 颜色编码模式（气泡图）
  const [bubbleColorMode, setBubbleColorMode] = useState<'gender' | 'cityTier' | 'age'>('gender')

  // 当前月数据
  const currentMonthData = useMemo(
    () => data.months.find(m => m.month === filter.month) ?? data.months[data.months.length - 1],
    [data.months, filter.month]
  )

  // 上月数据（用于 MoM 加速度等）
  const prevMonthData = useMemo(() => {
    const idx = data.months.findIndex(m => m.month === filter.month)
    return idx > 0 ? data.months[idx - 1] : undefined
  }, [data.months, filter.month])

  // 12 月前同期数据（用于 YoY 真实对比）
  const yoyMonthData = useMemo(() => {
    const idx = data.months.findIndex(m => m.month === filter.month)
    return idx >= 12 ? data.months[idx - 12] : undefined
  }, [data.months, filter.month])

  // 选中格子
  const handleCellClick = useCallback((cell: SelectedCell) => {
    setSelectedCell(prev =>
      prev && prev.gender === cell.gender && prev.cityTier === cell.cityTier && prev.ageGroup === cell.ageGroup
        ? null
        : cell
    )
  }, [])

  // 保存目标人群
  const handleTargetSave = useCallback((tg: TargetGroup) => {
    setTargetGroup(tg)
    try {
      localStorage.setItem('crowd-insight-target', JSON.stringify(tg))
    } catch { /* ignore */ }
    setShowTargetModal(false)
  }, [])

  return (
    <div className="min-h-screen bg-[#FAFAF8]">
      {/* 顶部全宽标题条（title 左、filters 右） */}
      <header className="fixed left-0 right-0 top-0 z-40 border-b border-gray-200 bg-white px-8 py-3">
        <div className="flex items-center justify-between gap-6">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-gray-900 leading-tight">
              人群洞察决策看板
            </h1>
            <p className="mt-0.5 text-xs text-gray-500">
              看清人群增长趋势，结合规模增长、结构变化、剩余空间综合判断当前增长是否符合预期
            </p>
          </div>
          {/* 全局筛选 */}
          <div className="shrink-0">
            <GlobalFilters filter={filter} onFilterChange={updateFilter} />
          </div>
        </div>
      </header>

      {/* 窄侧栏 */}
      <SideNav activeSection={activeSection} />

      {/* 主内容区 */}
      <main className="ml-16 px-8 pb-12 pt-20">

        {/* ===== 增长驾驶舱 ===== */}
        <section id="cockpit" className="mb-10">
          <div className="mb-4 flex items-center gap-2">
            <span className="h-5 w-1 rounded-sm bg-[#1D4ED8]" />
            <h2 className="text-base font-bold text-gray-800">增长驾驶舱</h2>
            <span className="text-xs text-gray-400">结论 + 核心指标 + 趋势</span>
          </div>

          {/* At a Glance 核心判断 */}
          <MonthlySummary
            monthData={currentMonthData}
            prevMonthData={prevMonthData}
            yoyMonthData={yoyMonthData}
            allMonths={data.months}
            month={filter.month}
            metric="mau"
            compareMode="yoy"
            filter={filter}
          />

          {/* KPI 双图双色柱 */}
          <div className="mt-5">
            <KpiCards
              monthData={currentMonthData}
              prevMonthData={prevMonthData}
              yoyMonthData={yoyMonthData}
              allMonths={data.months}
              startMonth={filter.monthRangeStart}
              endMonth={filter.month}
              targetGroup={targetGroup}
              onTargetGroupClick={() => setShowTargetModal(true)}
            />
          </div>

        </section>

        {/* ===== 人群概览 ===== */}
        <section id="overview" className="mb-10">
          <div className="mb-4 flex items-center gap-2">
            <span className="h-5 w-1 rounded-sm bg-[#1D4ED8]" />
            <h2 className="text-base font-bold text-gray-800">人群概览</h2>
            <span className="text-xs text-gray-400">60 格结构的两个全局视角</span>
          </div>

          {/* 人群分布 — 规模、增量、空间（组件内部已含标题 + MAU/DAU 切换） */}
          <div className="mb-6 rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
            <MirrorBarChart
              monthData={currentMonthData}
              filter={filter}
              selectedCell={selectedCell}
              onCellClick={handleCellClick}
            />
          </div>

          {/* 人群分布 — 增幅、粘性、空间（气泡图） */}
          <div className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
            <ScatterBubbleChart
              monthData={currentMonthData}
              filter={filter}
              selectedCell={selectedCell}
              onCellClick={handleCellClick}
              colorMode={bubbleColorMode}
              onColorModeChange={setBubbleColorMode}
            />
          </div>
        </section>

        {/* ===== 人群分析 ===== */}
        <section id="analysis" className="mb-10">
          <div className="mb-4 flex items-center gap-2">
            <span className="h-5 w-1 rounded-sm bg-[#1D4ED8]" />
            <h2 className="text-base font-bold text-gray-800">人群分析</h2>
            <span className="text-xs text-gray-400">Top 变化 + 单格下钻</span>
          </div>

          {/* Top 变化人群 */}
          <div className="mb-6 rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
            <TopChanges
              monthData={currentMonthData}
              allMonths={data.months}
              metric="mau"
              compareMode="yoy"
              filter={filter}
              onCellClick={handleCellClick}
            />
          </div>

          {/* 人群下钻 */}
          <div className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
            <h3 className="mb-3 text-sm font-medium text-gray-600">特定人群下钻</h3>
            <DrillDownPanel
              selectedCell={selectedCell}
              monthData={currentMonthData}
              allMonths={data.months}
              metric="mau"
              compareMode="yoy"
              startMonth={filter.monthRangeStart}
              endMonth={filter.month}
            />
          </div>
        </section>
      </main>

      {/* 目标人群配置弹窗 */}
      <TargetGroupModal
        isOpen={showTargetModal}
        target={targetGroup}
        onSave={handleTargetSave}
        onClose={() => setShowTargetModal(false)}
      />
    </div>
  )
}
