import { useMemo, useRef, useState, useEffect } from 'react'
import { GENDERS, CITY_TIERS, AGE_GROUPS, MONTHS, COLORS } from '../lib/constants'
import type { FilterState } from '../lib/types'
import type { Gender, CityTier, AgeGroup } from '../lib/constants'

interface Props {
  filter: FilterState
  onFilterChange: (partial: Partial<FilterState>) => void
}

/**
 * 主页 filter 控件区
 * 行1：指标 + 对比模式 + 时间区间 range slider
 * 行2：性别 / 城市线 / 年龄 多选
 *
 * Range slider 联动：
 * - 滑块右端 = filter.month（数据切片）
 * - 滑块左端 = filter.monthRangeStart（趋势图起点）
 */
export default function GlobalFilters({ filter, onFilterChange }: Props) {
  const startIdx = MONTHS.indexOf(filter.monthRangeStart as typeof MONTHS[number])
  const endIdx = MONTHS.indexOf(filter.month as typeof MONTHS[number])

  // 区间月数（含两端）
  const safeStart = Math.max(0, startIdx)
  const safeEnd = Math.max(0, endIdx)
  const rangeMonths = safeEnd - safeStart + 1
  const sliceMonth = MONTHS[safeEnd].replace('-', '/')
  const startMonthLabel = MONTHS[safeStart].replace('-', '/')

  return (
    <div className="flex items-center gap-3">
      {/* 时间区间 */}
      <div className="flex flex-col gap-0.5 min-w-[300px]">
        <div className="flex items-center gap-2">
          <span className="whitespace-nowrap text-[11px] text-gray-500">时间</span>
          <PeriodRangeSlider
            startIdx={safeStart}
            endIdx={safeEnd}
            onChange={(s, e) =>
              onFilterChange({
                monthRangeStart: MONTHS[s],
                month: MONTHS[e],
              })
            }
          />
        </div>
        {/* 选中含义说明（双端拖动） */}
        <div className="flex items-center justify-between gap-2 pl-7 pr-1 text-[10px] leading-tight text-gray-400">
          <span>
            当前切片：<span className="font-medium text-gray-600">{sliceMonth}</span> 当月数据
          </span>
          <span title="拖动左右两端调整区间">
            趋势区间：{startMonthLabel} → {sliceMonth}（{rangeMonths} 月）
          </span>
        </div>
      </div>

      <div className="h-5 w-px bg-gray-200" />

      {/* 3 个画像维度 — 下拉选择器 */}
      <DemographicDropdown
        label="性别"
        options={GENDERS}
        selected={filter.genderFilter}
        onChange={(v) => onFilterChange({ genderFilter: v as Gender[] })}
      />
      <DemographicDropdown
        label="城市线"
        options={CITY_TIERS}
        selected={filter.cityTierFilter}
        onChange={(v) => onFilterChange({ cityTierFilter: v as CityTier[] })}
      />
      <DemographicDropdown
        label="年龄"
        options={AGE_GROUPS}
        selected={filter.ageGroupFilter}
        onChange={(v) => onFilterChange({ ageGroupFilter: v as AgeGroup[] })}
      />
    </div>
  )
}

/* ===== 子组件 ===== */

/**
 * 紧凑的多选下拉：按钮显示"标签 · 全部" 或 "标签 · N 项"，点击展开 checkbox 列表
 */
function DemographicDropdown<T extends string>({
  label, options, selected, onChange,
}: {
  label: string
  options: readonly T[]
  selected: T[]
  onChange: (v: T[]) => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const allSelected = selected.length === options.length
  const isEmpty = selected.length === 0

  // 点击外部关闭
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const toggle = (v: T) => {
    if (selected.includes(v)) onChange(selected.filter(s => s !== v))
    else onChange([...selected, v])
  }

  const toggleAll = () => {
    if (allSelected) onChange([])
    else onChange([...options])
  }

  const buttonText = allSelected ? '全部' : isEmpty ? '未选' : `已选 ${selected.length}`

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-1.5 rounded-md bg-gray-100 px-2.5 py-1 text-[11px] text-gray-700 hover:bg-gray-200 transition-colors"
      >
        <span className="text-gray-500">{label}</span>
        <span className={`font-medium ${allSelected ? 'text-gray-500' : 'text-gray-800'}`}>
          {buttonText}
        </span>
        <span className="text-[9px] text-gray-400">▼</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1 min-w-[160px] rounded-md border border-gray-200 bg-white p-2 shadow-lg">
          <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-gray-50">
            <input
              type="checkbox"
              checked={allSelected}
              ref={el => { if (el) el.indeterminate = !allSelected && !isEmpty }}
              onChange={toggleAll}
              className="h-3 w-3 accent-[#1D4ED8]"
            />
            <span className="text-[11px] text-gray-600">全选</span>
          </label>
          <div className="my-1 h-px bg-gray-100" />
          <div className="max-h-[260px] overflow-y-auto">
            {options.map(o => {
              const checked = selected.includes(o)
              return (
                <label key={o} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-gray-50">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(o)}
                    className="h-3 w-3 accent-[#1D4ED8]"
                  />
                  <span className="text-[11px] text-gray-700">{o}</span>
                </label>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * 时间区间双滑块
 */
function PeriodRangeSlider({
  startIdx, endIdx, onChange,
}: {
  startIdx: number
  endIdx: number
  onChange: (start: number, end: number) => void
}) {
  const max = MONTHS.length - 1
  const trackRef = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState<'start' | 'end' | null>(null)

  const startPct = (startIdx / max) * 100
  const endPct = (endIdx / max) * 100

  const calcIdxFromX = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect) return 0
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    return Math.round(pct * max)
  }

  useEffect(() => {
    if (!dragging) return
    const onMove = (e: MouseEvent) => {
      const idx = calcIdxFromX(e.clientX)
      if (dragging === 'start') {
        if (idx < endIdx) onChange(idx, endIdx)
      } else {
        if (idx > startIdx) onChange(startIdx, idx)
      }
    }
    const onUp = () => setDragging(null)
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
    return () => {
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
  }, [dragging, startIdx, endIdx, max, onChange])

  return (
    <div className="flex flex-1 items-center gap-3">
      <span className="whitespace-nowrap text-xs text-gray-600 tabular-nums">
        {MONTHS[startIdx].replace('-', '/')}
      </span>

      <div
        ref={trackRef}
        className="relative h-6 flex-1 cursor-pointer"
        onClick={(e) => {
          if ((e.target as HTMLElement).tagName === 'BUTTON') return
          const idx = calcIdxFromX(e.clientX)
          const distStart = Math.abs(idx - startIdx)
          const distEnd = Math.abs(idx - endIdx)
          if (distStart < distEnd) {
            if (idx < endIdx) onChange(idx, endIdx)
          } else {
            if (idx > startIdx) onChange(startIdx, idx)
          }
        }}
      >
        <div className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gray-200" />
        <div
          className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full"
          style={{
            left: `${startPct}%`,
            width: `${endPct - startPct}%`,
            backgroundColor: COLORS.primary,
          }}
        />
        <button
          onMouseDown={(e) => { e.stopPropagation(); setDragging('start') }}
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 bg-white shadow-sm transition-all hover:scale-110 active:cursor-grabbing"
          style={{ left: `${startPct}%`, borderColor: COLORS.primary }}
          aria-label="区间起点"
        />
        <button
          onMouseDown={(e) => { e.stopPropagation(); setDragging('end') }}
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 bg-white shadow-sm transition-all hover:scale-110 active:cursor-grabbing"
          style={{ left: `${endPct}%`, borderColor: COLORS.primary }}
          aria-label="当前观察月"
        />
      </div>

      <span
        className="whitespace-nowrap rounded-md bg-gray-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-gray-800"
        title="数据切片月份"
      >
        {MONTHS[endIdx].replace('-', '/')}
      </span>
    </div>
  )
}

