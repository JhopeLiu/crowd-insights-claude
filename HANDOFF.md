# Crowd Insight Dashboard — 交接文档

> 最后更新：2026-04-15
> 快照 Tag：`snapshot-20260415-1536`
> 打包文件：`~/Desktop/crowd-insight-snapshot-20260415-1538.tar.gz` (291KB)
> 会话历史：`~/Desktop/crowd-insight-chat-history-20260415-1549.tar.gz` (6.8MB)

---

## 🎯 项目概览

一个"人群洞察"数据看板（半成品），前端工程，使用 mock 数据，可交互。

## 🛠 技术栈

- **框架**：React + TypeScript
- **构建**：Vite
- **样式**：Tailwind CSS
- **代码规范**：ESLint
- **数据源**：目前为 mock（`src/lib/fakeData.ts`），未来接真实数据

---

## 🚀 启动方式

```bash
cd crowd-insight-dashboard

# 首次运行需要安装依赖
npm install

# 启动 dev server
bash start-dev.sh
# 或
npm run dev
```

访问 **http://localhost:5173/**

---

## 📂 项目结构

```
crowd-insight-dashboard/
├── index.html
├── package.json
├── start-dev.sh                    # 启动脚本（已 chmod +x）
├── vite.config.ts
├── tailwind.config.js
├── tsconfig.*.json
├── eslint.config.js
├── public/
│   ├── favicon.svg
│   └── icons.svg
└── src/
    ├── main.tsx                    # React 入口
    ├── App.tsx
    ├── index.css
    ├── pages/
    │   └── Dashboard.tsx           # 主看板页面（组装入口）
    ├── components/                 # 12 个组件
    │   ├── Header.tsx
    │   ├── Footer.tsx
    │   ├── SideNav.tsx
    │   ├── GlobalFilters.tsx       # 全局筛选栏
    │   ├── KpiCards.tsx            # KPI 卡片
    │   ├── TrendChart.tsx          # 趋势图
    │   ├── MirrorBarChart.tsx      # 镜像条形图
    │   ├── ScatterBubbleChart.tsx  # 散点/气泡图
    │   ├── MonthlySummary.tsx      # 月度摘要
    │   ├── TopChanges.tsx          # Top 变化榜
    │   ├── DrillDownPanel.tsx      # 钻取面板
    │   └── TargetGroupsModal.tsx   # 目标人群弹窗
    ├── hooks/
    │   ├── useFilterState.ts       # 筛选状态管理
    │   └── useScrollSpy.ts         # 滚动联动导航
    └── lib/
        ├── constants.ts
        ├── types.ts                # 全局类型定义
        ├── dataUtils.ts            # 数据处理工具
        └── fakeData.ts             # Mock 数据源
```

---

## ✅ 当前进度

- 整体 dashboard 框架已搭好
- 12 个可视化组件均已实现
- 全局筛选 + 滚动联动 + 钻取面板已连通
- **进行中任务：Step 2 — sub-bullet labels fixed width**
  （子项标签固定宽度对齐，具体组件待确认，优先排查：`DrillDownPanel.tsx` / `TargetGroupsModal.tsx` / `MirrorBarChart.tsx`）

---

## ⚠️ 已解决的问题

**`Operation not permitted` 启动失败**
- 原因：`start-dev.sh` 缺少执行权限 + macOS 对 Desktop 目录的 TCC 保护
- 解决：
  1. `chmod +x start-dev.sh`
  2. 系统设置 → 隐私与安全性 → 完全磁盘访问权限，添加 Claude 和 Terminal

---

## 📋 下一步 TODO

- [ ] 完成 Step 2：sub-bullet labels 固定宽度对齐
- [ ] 回归测试：各图表在不同筛选条件下的表现
- [ ] （后续）替换 `fakeData.ts` 为真实数据源对接
- [ ] （后续）响应式适配 / 移动端

---

## 🤖 给接手 AI 的阅读顺序

1. **先读** 本 `HANDOFF.md`
2. **再读** `src/pages/Dashboard.tsx` —— 了解页面如何组装
3. **再读** `src/lib/types.ts` 和 `src/lib/fakeData.ts` —— 了解数据结构
4. **启动** dev server，在 `http://localhost:5173/` 实际查看
5. **针对 Step 2**，定位到具体组件后再动手

---

## 💾 恢复 / 回滚

如果改坏了，回到快照：
```bash
cd ~/Desktop/Claude\ -\ people/crowd-insight-dashboard
git reset --hard snapshot-20260415-1536
```

从打包文件重建：
```bash
mkdir -p /tmp/restore && cd /tmp/restore
tar -xzf ~/Desktop/crowd-insight-snapshot-20260415-1538.tar.gz
cd crowd-insight-dashboard && npm install
```

---

## 📦 交接资料清单

| 文件 | 用途 | 位置 |
|---|---|---|
| `crowd-insight-snapshot-20260415-1538.tar.gz` | 完整代码包（不含 node_modules） | `~/Desktop/` |
| `crowd-insight-chat-history-20260415-1549.tar.gz` | 原始对话历史（供复盘） | `~/Desktop/` |
| `HANDOFF.md` | 本文档 | 项目根目录 |
| Git tag `snapshot-20260415-1536` | 可回滚锚点 | 项目仓库 |
