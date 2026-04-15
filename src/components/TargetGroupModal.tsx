import { useEffect, useState } from 'react'
import type { TargetGroup } from '../lib/types'
import type { Gender, CityTier, AgeGroup } from '../lib/constants'
import { GENDERS, CITY_TIERS, AGE_GROUPS } from '../lib/constants'

interface TargetGroupModalProps {
  isOpen: boolean
  target: TargetGroup
  onSave: (target: TargetGroup) => void
  onClose: () => void
}

const PRESETS: TargetGroup[] = [
  { label: '男性', genderFilter: ['男'] },
  {
    label: '30岁以下',
    ageGroupFilter: ['12及以下', '13-18', '19-24', '25-29'],
  },
  {
    label: '高线女性',
    genderFilter: ['女'],
    cityTierFilter: ['一线新一线'],
  },
  {
    label: '下沉年轻人',
    cityTierFilter: ['三线及以下'],
    ageGroupFilter: ['19-24', '25-29', '30-34'],
  },
]

export default function TargetGroupModal({
  isOpen,
  target,
  onSave,
  onClose,
}: TargetGroupModalProps) {
  const [draft, setDraft] = useState<TargetGroup>(target)

  useEffect(() => {
    if (isOpen) {
      setDraft({
        label: target.label,
        genderFilter: target.genderFilter ? [...target.genderFilter] : undefined,
        cityTierFilter: target.cityTierFilter ? [...target.cityTierFilter] : undefined,
        ageGroupFilter: target.ageGroupFilter ? [...target.ageGroupFilter] : undefined,
      })
    }
  }, [isOpen, target])

  const toggleGender = (g: Gender) => {
    setDraft((prev) => {
      const cur = prev.genderFilter ?? []
      const next = cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]
      return { ...prev, genderFilter: next.length ? next : undefined }
    })
  }

  const toggleCityTier = (t: CityTier) => {
    setDraft((prev) => {
      const cur = prev.cityTierFilter ?? []
      const next = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]
      return { ...prev, cityTierFilter: next.length ? next : undefined }
    })
  }

  const toggleAge = (a: AgeGroup) => {
    setDraft((prev) => {
      const cur = prev.ageGroupFilter ?? []
      const next = cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a]
      return { ...prev, ageGroupFilter: next.length ? next : undefined }
    })
  }

  const applyPreset = (p: TargetGroup) => {
    setDraft({
      label: p.label,
      genderFilter: p.genderFilter ? [...p.genderFilter] : undefined,
      cityTierFilter: p.cityTierFilter ? [...p.cityTierFilter] : undefined,
      ageGroupFilter: p.ageGroupFilter ? [...p.ageGroupFilter] : undefined,
    })
  }

  const handleSave = () => {
    const finalLabel = draft.label.trim() || '自定义'
    onSave({ ...draft, label: finalLabel })
  }

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="absolute inset-0 bg-black/40" />

      <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h2 className="text-lg font-semibold text-gray-900">配置目标群体</h2>
          <button
            type="button"
            className="text-gray-400 hover:text-gray-600 p-1"
            onClick={onClose}
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-5">
          {/* Quick presets */}
          <div>
            <div className="text-xs font-medium text-gray-500 mb-2">快捷预设</div>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="bg-gray-50 hover:bg-gray-100 text-gray-700 text-xs rounded-full px-3 py-1 border border-gray-200 transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Label */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              标签名称
            </label>
            <input
              type="text"
              className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-[#1D4ED8] focus:border-[#1D4ED8]"
              value={draft.label}
              onChange={(e) => setDraft((prev) => ({ ...prev, label: e.target.value }))}
              placeholder="输入目标群体名称"
            />
          </div>

          {/* Gender */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-2">
              性别
              <span className="text-gray-400 font-normal ml-1">(不选 = 全部)</span>
            </label>
            <div className="flex gap-3">
              {GENDERS.map((g) => (
                <label
                  key={g}
                  className="flex items-center gap-1.5 cursor-pointer text-sm"
                >
                  <input
                    type="checkbox"
                    className="rounded border-gray-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                    checked={(draft.genderFilter ?? []).includes(g)}
                    onChange={() => toggleGender(g)}
                  />
                  <span className="text-gray-700">{g}</span>
                </label>
              ))}
            </div>
          </div>

          {/* City Tiers */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-2">
              城市线级
              <span className="text-gray-400 font-normal ml-1">(不选 = 全部)</span>
            </label>
            <div className="flex gap-3 flex-wrap">
              {CITY_TIERS.map((t) => (
                <label
                  key={t}
                  className="flex items-center gap-1.5 cursor-pointer text-sm"
                >
                  <input
                    type="checkbox"
                    className="rounded border-gray-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                    checked={(draft.cityTierFilter ?? []).includes(t)}
                    onChange={() => toggleCityTier(t)}
                  />
                  <span className="text-gray-700">{t}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Age Groups */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-2">
              年龄段
              <span className="text-gray-400 font-normal ml-1">(不选 = 全部)</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {AGE_GROUPS.map((a) => (
                <label
                  key={a}
                  className="flex items-center gap-1.5 cursor-pointer text-sm"
                >
                  <input
                    type="checkbox"
                    className="rounded border-gray-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                    checked={(draft.ageGroupFilter ?? []).includes(a)}
                    onChange={() => toggleAge(a)}
                  />
                  <span className="text-gray-700">{a}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t bg-gray-50 rounded-b-lg">
          <button
            type="button"
            className="px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-300 rounded hover:bg-gray-50 transition-colors"
            onClick={onClose}
          >
            取消
          </button>
          <button
            type="button"
            className="px-4 py-2 text-sm font-medium text-white rounded transition-colors"
            style={{ backgroundColor: '#1D4ED8' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1740B6')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1D4ED8')}
            onClick={handleSave}
          >
            保存
          </button>
        </div>
      </div>
    </div>
  )
}
