import { useState, useEffect } from 'react'

/**
 * Monitors scroll position via IntersectionObserver to determine
 * which section is currently active (most visible in the viewport).
 *
 * @param sectionIds - Array of DOM element IDs to observe
 * @param options - Optional IntersectionObserver thresholds / rootMargin
 * @returns The ID of the currently active section
 */
export function useScrollSpy(
  sectionIds: string[],
  options?: { rootMargin?: string; threshold?: number | number[] },
) {
  const [activeId, setActiveId] = useState<string>(sectionIds[0] ?? '')

  useEffect(() => {
    if (sectionIds.length === 0) return

    // Track the intersection ratio for each observed section
    const ratioMap = new Map<string, number>()

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          ratioMap.set(entry.target.id, entry.intersectionRatio)
        }

        // Pick the section with the highest visible ratio
        let bestId = sectionIds[0]
        let bestRatio = -1
        for (const id of sectionIds) {
          const ratio = ratioMap.get(id) ?? 0
          if (ratio > bestRatio) {
            bestRatio = ratio
            bestId = id
          }
        }

        if (bestId) {
          setActiveId(bestId)
        }
      },
      {
        rootMargin: options?.rootMargin ?? '-10% 0px -60% 0px',
        threshold: options?.threshold ?? [0, 0.25, 0.5, 0.75, 1],
      },
    )

    const elements: Element[] = []
    for (const id of sectionIds) {
      const el = document.getElementById(id)
      if (el) {
        observer.observe(el)
        elements.push(el)
      }
    }

    return () => {
      for (const el of elements) {
        observer.unobserve(el)
      }
      observer.disconnect()
    }
  }, [sectionIds, options?.rootMargin, options?.threshold])

  return activeId
}
