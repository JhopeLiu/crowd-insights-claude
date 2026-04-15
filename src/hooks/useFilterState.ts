import { useState, useCallback, useEffect } from 'react'
import type { FilterState } from '../lib/types'
import { GENDERS, CITY_TIERS, AGE_GROUPS } from '../lib/constants'

const STORAGE_KEY = 'crowd-insight-filter'

const DEFAULT_FILTER: FilterState = {
  month: '2026-03',
  monthRangeStart: '2024-12',
  genderFilter: [...GENDERS],
  cityTierFilter: [...CITY_TIERS],
  ageGroupFilter: [...AGE_GROUPS],
}

function loadFilter(): FilterState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FilterState>
      return { ...DEFAULT_FILTER, ...parsed }
    }
  } catch {
    // ignore corrupted data
  }
  return DEFAULT_FILTER
}

export function useFilterState() {
  const [filter, setFilter] = useState<FilterState>(loadFilter)

  // Persist to localStorage on every change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filter))
    } catch {
      // quota exceeded or unavailable — silently ignore
    }
  }, [filter])

  const updateFilter = useCallback((partial: Partial<FilterState>) => {
    setFilter((prev) => ({ ...prev, ...partial }))
  }, [])

  return { filter, setFilter, updateFilter }
}
