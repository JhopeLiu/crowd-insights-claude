import { NAV_SECTIONS, COLORS } from '../lib/constants'

interface SideNavProps {
  activeSection: string
}

/**
 * 窄侧栏：实心 SVG icon
 * 默认：浅灰填充；选中：主色绿填充背景 + 白色 icon
 */
export default function SideNav({ activeSection }: SideNavProps) {
  const handleNav = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <nav
      className="fixed left-0 z-30 flex h-screen w-16 flex-col items-center border-r border-gray-200 bg-white py-6"
      style={{ top: 0, paddingTop: 72 /* 腾出顶部 header 空间 */ }}
    >
      {/* 导航 icons */}
      <ul className="flex flex-col gap-2">
        {NAV_SECTIONS.map(({ id, label }) => {
          const isActive = activeSection === id
          return (
            <li key={id}>
              <button
                onClick={() => handleNav(id)}
                title={label}
                aria-label={label}
                className="group relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors"
                style={{
                  backgroundColor: 'transparent',
                  // 选中态：图标本身变亮绿色；默认：浅灰
                  color: isActive ? COLORS.primaryLight : '#A8A69E',
                }}
                onMouseEnter={(e) => {
                  if (!isActive) (e.currentTarget as HTMLElement).style.color = '#82807A'
                }}
                onMouseLeave={(e) => {
                  if (!isActive) (e.currentTarget as HTMLElement).style.color = '#A8A69E'
                }}
              >
                <NavIcon id={id} />
                {/* 选中态左侧绿色竖条 */}
                {isActive && (
                  <span
                    className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r"
                    style={{ backgroundColor: COLORS.primaryLight }}
                  />
                )}
                {/* hover tooltip */}
                <span className="pointer-events-none absolute left-12 z-50 whitespace-nowrap rounded-md bg-gray-800 px-2 py-1 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100">
                  {label}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/**
 * 实心 SVG 图标集（根据 section id 返回对应 icon）
 * - cockpit: 仪表盘 / 速度表
 * - overview: 人群 / 多人
 * - analysis: 放大镜 / 数据分析
 */
function NavIcon({ id }: { id: string }) {
  const size = 20
  const commonProps = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'currentColor',
    xmlns: 'http://www.w3.org/2000/svg',
  }

  if (id === 'cockpit') {
    // 仪表盘风格 — 速度/驾驶舱
    return (
      <svg {...commonProps}>
        <path d="M12 3a9 9 0 0 0-9 9 9 9 0 0 0 1.5 5h15A9 9 0 0 0 21 12a9 9 0 0 0-9-9zm0 2a7 7 0 0 1 7 7c0 1.06-.24 2.07-.66 3H5.66C5.24 14.07 5 13.06 5 12a7 7 0 0 1 7-7zm-5 5a1 1 0 0 0-1 1 1 1 0 0 0 1 1 1 1 0 0 0 1-1 1 1 0 0 0-1-1zm10 0a1 1 0 0 0-1 1 1 1 0 0 0 1 1 1 1 0 0 0 1-1 1 1 0 0 0-1-1zm-5 1a1 1 0 0 0-1 1 1 1 0 0 0 .293.707l2 2a1 1 0 0 0 1.414 0 1 1 0 0 0 0-1.414l-2-2A1 1 0 0 0 12 11z" />
      </svg>
    )
  }

  if (id === 'overview') {
    // 人群 — 多人轮廓
    return (
      <svg {...commonProps}>
        <path d="M12 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM5.5 8a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zm13 0a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM5.5 14c-2 0-4 1-4 3v2h4v-1.5c0-.8.2-1.6.6-2.3A5 5 0 0 0 5.5 14zm13 0c-.2 0-.4 0-.6.03.4.7.6 1.5.6 2.27V18h4v-2c0-2-2-3-4-3zM12 13c-2.67 0-6 1.34-6 4v2h12v-2c0-2.66-3.33-4-6-4z" />
      </svg>
    )
  }

  // analysis — 条形图柱状分析
  return (
    <svg {...commonProps}>
      <path d="M4 20V10h3v10H4zm6 0V4h3v16h-3zm6 0v-7h3v7h-3z" />
    </svg>
  )
}
