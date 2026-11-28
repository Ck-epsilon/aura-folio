# M3 契约勘察（C3.1 输入）

## `sidebar` 槽位（single，root，`replaceRisk: shadows-shipped-ui`）

官方目录注释原话：

> The whole left column. **OCCUPIED by ui-sidebar's SidebarRoot, which declares the workspace
> and settings seats inside it — registering here replaces the navigation column outright
> rather than adding to it, and the seats it declares disappear with it.** To add something to
> the sidebar, register into one of those inner seats instead.
> The occupant receives the frame's collapsed state, width and drawer mode.

**owner props**（只有三个）：

```ts
interface SidebarOwnerProps {
  collapsed: boolean   // 关闭态；drawer 隐藏、其它列保留紧凑控制条
  width: number        // 渲染宽度 px（隐藏抽屉仍保留展开宽度）
  drawer: boolean      // 以浮层抽屉呈现
}
```

**它声明并会随替换一起消失的子座位**：

| 座位 | 作用 |
|---|---|
| `sidebar.brand.mark` / `sidebar.brand.name` | 品牌 |
| `sidebar.settings`（含整个 settings.* 子树） | 设置入口与面板 |
| `sidebar.workspaces` | 工作区/会话浏览区（搜索、分组列表、对话框） |
| `sidebar.workspaces.directoryFlow` | 目录流空洞 |
| `sidebar.workspaces.session.row.action` | 会话行 hover 按钮 |
| `sidebar.session.row.leading` / `.trailing` / `.hover` | 会话行装饰位 |
| `sidebar.footer.action` | 页脚动作 |
| `sidebar.panellist.actions` / `sidebar.session.action` / `sidebar.toggle.badge` | 面板菜单 / 新建会话行 HOC / 折叠徽标 |

## 结论：M3 拆成两级，先做小面

整体替换 `sidebar` 等于重写整个导航列（品牌 + 设置 + 搜索 + 会话列表 + 页脚 + 折叠），
且被替换的座位要自己重新声明并提供 owner——工作量与风险都远超本轮预算。

因此 M3 采用**两级**：

1. **M3-B（本里程碑主线）**：替换 `sidebar.workspaces`（浏览区本体），保留 `sidebar` 宿主，
   于是品牌 / 设置 / 页脚 / 折叠逻辑原样保留。纸堆翻卡在这个座位内实现。
2. **降级分支**：若替换 `sidebar.workspaces` 导致关键子座位（会话行 hover 动作）不可恢复，
   退回**注入式增强**——用 `sidebar.session.row.leading/trailing/hover`（`replaceRisk: none`）
   加纸感、热度、徽标，保留官方列表结构。

## 数据来源（下一步要取的契约）

`sidebar` 与 `sidebar.workspaces` 的 standardProps 提供：

- `useWorkspaces: SnapshotSelectorHook<WorkspaceSnapshot>`
- `useSessions: UseSessions`
- `useSessionStatus: UseSessionStatus`
- `useSessionRetainInfo: UseSessionRetainInfo`
- `useWorkspaceAccess` / `useSessionAccess`
- `usePanelInfo` / `useRemoteAccess` / `useResource` / `useContextMenu`

下一轮先取 `sidebar.workspaces` 的 owner props 与这几个 hook 的形状，再写纸堆。
