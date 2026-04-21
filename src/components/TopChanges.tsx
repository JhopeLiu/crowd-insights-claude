import { useMemo, useState, type FC } from 'react'
import type { MonthlyData, FilterState, SelectedCell, CrowdCell } from '../lib/types'
import { COLORS, DEFAULT_THRESHOLDS } from '../lib/constants'
import {
  filterCells,
  getChangeRate,
  getChangeDelta,
  cellLabel,
  formatWan,
  formatPct,
} from '../lib/dataUtils'

interface Props {
  monthData: MonthlyData
  allMonths: MonthlyData[]
  metric: 'mau' | 'dau'
  compareMode: 'mom' | 'yoy'
  filter: FilterState
  onCellClick: (cell: SelectedCell) => void
}

const RANK_ICONS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩']
const PAGE_SIZE = 10

/** Count consecutive months of same-direction change ending at current month */
function countConsecutiveMonths(
  allMonths: MonthlyData[],
  cell: CrowdCell,
  metric: 'mau' | 'dau',
  compareMode: 'mom' | 'yoy',
  currentMonth: string,
): number {
  const currentIdx = allMonths.findIndex(m => m.month === currentMonth)
  if (currentIdx < 0) return 1

  const currentRate = getChangeRate(cell, metric, compareMode)
  const direction = currentRate > 0 ? 1 : -1

  let count = 1
  for (let i = currentIdx - 1; i >= 0; i--) {
    const prevMonthData = allMonths[i]
    const prevCell = prevMonthData.cells.find(
      c =>
        c.gender === cell.gender &&
        c.cityTier === cell.cityTier &&
        c.ageGroup === cell.ageGroup,
    )
    if (!prevCell) break

    const prevRate = getChangeRate(prevCell, metric, compareMode)
    if ((prevRate > 0 ? 1 : -1) !== direction || prevRate === 0) break
    count++
  }

  return count
}

const TopChanges: FC<Props> = ({
  monthData,
  allMonths,
  metric,
  compareMode,
  filter,
  onCellClick,
}) => {
  // Module-level toggles independent from global filter
  const [localMetric, setLocalMetric] = useState<'mau' | 'dau'>(metric ?? 'mau')
  const [localCompareMode, setLocalCompareMode] = useState<'mom' | 'yoy'>(
    compareMode ?? 'yoy',
  )
  const [growingPage, setGrowingPage] = useState<number>(0)
  const [decliningPage, setDecliningPage] = useState<number>(0)
  const [minScale, setMinScale] = useState<number>(DEFAULT_THRESHOLDS.minScale)
  const [minChangeRate, setMinChangeRate] = useState<number>(
    DEFAULT_THRESHOLDS.minChangeRate,
  )

  const filteredCells = useMemo(
    () => filterCells(monthData.cells, filter),
    [monthData.cells, filter],
  )

  // Apply dual threshold then sort by NET CONTRIBUTION (delta value)
  const { growing, declining } = useMemo(() => {
    const qualified = filteredCells.filter(c => {
      const value = localMetric === 'mau' ? c.mau : c.dau
      const rate = getChangeRate(c, localMetric, localCompareMode)
      return value >= minScale && Math.abs(rate) >= minChangeRate
    })

    const growingList = qualified
      .filter(c => getChangeDelta(c, localMetric, localCompareMode) > 0)
      .sort(
        (a, b) =>
          getChangeDelta(b, localMetric, localCompareMode) -
          getChangeDelta(a, localMetric, localCompareMode),
      )

    const decliningList = qualified
      .filter(c => getChangeDelta(c, localMetric, localCompareMode) < 0)
      .sort(
        (a, b) =>
          getChangeDelta(a, localMetric, localCompareMode) -
          getChangeDelta(b, localMetric, localCompareMode),
      )

    return { growing: growingList, declining: decliningList }
  }, [filteredCells, localMetric, localCompareMode, minScale, minChangeRate])

  const growingTotalPages = Math.max(1, Math.ceil(growing.length / PAGE_SIZE))
  const decliningTotalPages = Math.max(1, Math.ceil(declining.length / PAGE_SIZE))

  // Clamp pages if data shrinks
  const safeGrowingPage = Math.min(growingPage, growingTotalPages - 1)
  const safeDecliningPage = Math.min(decliningPage, decliningTotalPages - 1)

  const growingPageItems = growing.slice(
    safeGrowingPage * PAGE_SIZE,
    safeGrowingPage * PAGE_SIZE + PAGE_SIZE,
  )
  const decliningPageItems = declining.slice(
    safeDecliningPage * PAGE_SIZE,
    safeDecliningPage * PAGE_SIZE + PAGE_SIZE,
  )

  // Page max for bar width
  const growingPageMax = useMemo(() => {
    if (growingPageItems.length === 0) return 1
    return Math.max(
      ...growingPageItems.map(c =>
        Math.abs(getChangeDelta(c, localMetric, localCompareMode)),
      ),
    )
  }, [growingPageItems, localMetric, localCompareMode])

  const decliningPageMax = useMemo(() => {
    if (decliningPageItems.length === 0) return 1
    return Math.max(
      ...decliningPageItems.map(c =>
        Math.abs(getChangeDelta(c, localMetric, localCompareMode)),
      ),
    )
  }, [decliningPageItems, localMetric, localCompareMode])

  const renderItem = (
    cell: CrowdCell,
    idx: number,
    pageMax: number,
    isGrowing: boolean,
  ) => {
    const rate = getChangeRate(cell, localMetric, localCompareMode)
    const delta = getChangeDelta(cell, localMetric, localCompareMode)
    const consecutive = countConsecutiveMonths(
      allMonths,
      cell,
      localMetric,
      localCompareMode,
      monthData.month,
    )
    const direction = rate > 0 ? '上升' : '下降'
    const barColor = isGrowing ? COLORS.primaryLight : COLORS.negative
    const barPct =
      pageMax > 0 ? Math.max(2, (Math.abs(delta) / pageMax) * 100) : 0
    const globalRank = safeRankFor(idx, isGrowing ? safeGrowingPage : safeDecliningPage)

    return (
      <div
        key={`${cell.gender}-${cell.cityTier}-${cell.ageGroup}`}
        className="px-2 py-1.5 rounded-md cursor-pointer transition-colors hover:bg-white/60"
        onClick={() =>
          onCellClick({
            gender: cell.gender,
            cityTier: cell.cityTier,
            ageGroup: cell.ageGroup,
          })
        }
      >
        <div className="flex items-center gap-2">
          {/* Rank badge */}
          <span
            className="flex-shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-full bg-gray-100 text-gray-600 text-[10px] font-semibold"
          >
            {globalRank <= 10 ? RANK_ICONS[globalRank - 1] : globalRank}
          </span>

          {/* Cell label */}
          <span className="flex-shrink-0 text-[12px] font-semibold text-gray-800 w-[120px] truncate">
            {cellLabel(cell)}
          </span>

          {/* Bar */}
          <div className="flex-1 min-w-0 h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${barPct}%`,
                backgroundColor: barColor,
              }}
            />
          </div>

          {/* Numbers */}
          <span
            className="flex-shrink-0 text-[11px] font-medium text-right tabular-nums w-[56px]"
            style={{ color: barColor }}
          >
            {delta >= 0 ? '+' : ''}
            {formatWan(delta)}
          </span>
          <span
            className="flex-shrink-0 text-[11px] font-medium text-right tabular-nums w-[52px]"
            style={{ color: barColor }}
          >
            {formatPct(rate)}
          </span>
        </div>

        {consecutive > 1 && (
          <div className="mt-0.5 ml-7 text-[10px] text-gray-400">
            连续{direction} {consecutive} 个月
          </div>
        )}
      </div>
    )
  }

  const renderPagination = (
    page: number,
    totalPages: number,
    setPage: (p: number) => void,
  ) => (
    <div className="flex items-center justify-end gap-1.5 pt-2 text-[11px] text-gray-500">
      <button
        type="button"
        disabled={page <= 0}
        onClick={() => setPage(Math.max(0, page - 1))}
        className="w-5 h-5 inline-flex items-center justify-center rounded hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
        aria-label="上一页"
      >
        ‹
      </button>
      <span className="tabular-nums">
        {page + 1}/{totalPages}
      </span>
      <button
        type="button"
        disabled={page >= totalPages - 1}
        onClick={() => setPage(Math.min(totalPages - 1, page + 1))}
        className="w-5 h-5 inline-flex items-center justify-center rounded hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
        aria-label="下一页"
      >
        ›
      </button>
    </div>
  )

  return (
    <div className="bg-white rounded-lg shadow-sm p-4">
      {/* Single horizontal control row: title | metric | compare | scale | change rate */}
      <div className="flex items-center gap-4 mb-4 flex-wrap">
        {/* Title */}
        <div className="text-sm font-semibold text-gray-800">Top 变化人群</div>

        {/* Metric toggle - module-level, independent */}
        <div className="inline-flex items-center bg-gray-100 rounded-full p-0.5 text-xs">
          <span className="px-2 text-gray-500">指标:</span>
          <button
            type="button"
            onClick={() => setLocalMetric('mau')}
            className={`px-2.5 py-0.5 rounded-full transition-colors ${
              localMetric === 'mau'
                ? 'bg-white shadow-sm font-medium text-gray-800'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            MAU
          </button>
          <button
            type="button"
            onClick={() => setLocalMetric('dau')}
            className={`px-2.5 py-0.5 rounded-full transition-colors ${
              localMetric === 'dau'
                ? 'bg-white shadow-sm font-medium text-gray-800'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            DAU
          </button>
        </div>

        {/* Compare toggle - module-level, independent */}
        <div className="inline-flex items-center bg-gray-100 rounded-full p-0.5 text-xs">
          <span className="px-2 text-gray-500">对比:</span>
          <button
            type="button"
            onClick={() => setLocalCompareMode('mom')}
            className={`px-2.5 py-0.5 rounded-full transition-colors ${
              localCompareMode === 'mom'
                ? 'bg-white shadow-sm font-medium text-gray-800'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            MoM
          </button>
          <button
            type="button"
            onClick={() => setLocalCompareMode('yoy')}
            className={`px-2.5 py-0.5 rounded-full transition-colors ${
              localCompareMode === 'yoy'
                ? 'bg-white shadow-sm font-medium text-gray-800'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            YoY
          </button>
        </div>

        {/* Scale threshold slider */}
        <div className="flex items-center gap-1.5">
          <label className="text-xs text-gray-500 whitespace-nowrap">
            规模 ≥
          </label>
          <input
            type="range"
            min={0}
            max={500}
            step={5}
            value={minScale}
            onChange={e => setMinScale(Number(e.target.value))}
            className="w-20 accent-[#C96442]"
          />
          <span className="text-xs text-gray-700 w-10 text-right tabular-nums">
            {minScale}万
          </span>
        </div>

        {/* Change rate threshold slider */}
        <div className="flex items-center gap-1.5">
          <label className="text-xs text-gray-500 whitespace-nowrap">
            变化率 ≥
          </label>
          <input
            type="range"
            min={0}
            max={30}
            step={1}
            value={minChangeRate}
            onChange={e => setMinChangeRate(Number(e.target.value))}
            className="w-20 accent-[#C96442]"
          />
          <span className="text-xs text-gray-700 w-8 text-right tabular-nums">
            {minChangeRate}%
          </span>
        </div>
      </div>

      {/* Two-column layout with fixed-height columns */}
      <div className="grid grid-cols-2 gap-4">
        {/* Growing column */}
        <div
          className="flex flex-col h-[480px] rounded-lg p-3"
          style={{ backgroundColor: 'rgba(217,119,87,0.06)' }}
        >
          <div
            className="text-sm font-semibold mb-2 pb-1 border-b-2 flex items-center gap-1"
            style={{ color: COLORS.primaryLight, borderColor: COLORS.primaryLight }}
          >
            <span>📈</span>
            <span>增长 Top</span>
            <span className="text-[11px] font-normal text-gray-400 ml-auto">
              共 {growing.length} 个
            </span>
          </div>
          <div className="flex-1 overflow-hidden space-y-0.5">
            {growingPageItems.map((cell, idx) =>
              renderItem(cell, idx, growingPageMax, true),
            )}
            {growing.length === 0 && (
              <div className="text-xs text-gray-400 py-4 text-center">
                无符合条件的增长人群
              </div>
            )}
          </div>
          <div className="mt-auto">
            {growing.length > PAGE_SIZE &&
              renderPagination(safeGrowingPage, growingTotalPages, setGrowingPage)}
          </div>
        </div>

        {/* Declining column */}
        <div
          className="flex flex-col h-[480px] rounded-lg p-3"
          style={{ backgroundColor: 'rgba(184,81,63,0.05)' }}
        >
          <div
            className="text-sm font-semibold mb-2 pb-1 border-b-2 flex items-center gap-1"
            style={{ color: COLORS.negative, borderColor: COLORS.negative }}
          >
            <span>📉</span>
            <span>流失 Top</span>
            <span className="text-[11px] font-normal text-gray-400 ml-auto">
              共 {declining.length} 个
            </span>
          </div>
          <div className="flex-1 overflow-hidden space-y-0.5">
            {decliningPageItems.map((cell, idx) =>
              renderItem(cell, idx, decliningPageMax, false),
            )}
            {declining.length === 0 && (
              <div className="text-xs text-gray-400 py-4 text-center">
                无符合条件的下降人群
              </div>
            )}
          </div>
          <div className="mt-auto">
            {declining.length > PAGE_SIZE &&
              renderPagination(
                safeDecliningPage,
                decliningTotalPages,
                setDecliningPage,
              )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Compute global rank (1-indexed) given page index and current page */
function safeRankFor(idxInPage: number, page: number): number {
  return page * PAGE_SIZE + idxInPage + 1
}

export default TopChanges
