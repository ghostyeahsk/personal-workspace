# 个人工作台（Personal Workspace）

一款自托管、零外部依赖、数据完全私有的个人效率与知识中枢。融合了任务项目管理、Markdown 双向链接知识库、灵感速记、日程时间线、番茄钟专注与每日习惯打卡，并支持 PWA 安装为独立桌面/手机应用窗口。

## 核心特性

- **每日仪表盘（Dashboard）**：今日焦点任务、日程概览、最近编辑笔记、专注时长与习惯打卡进度一屏掌控。
- **任务与项目管理（Tasks）**：支持项目分类、列表/看板双视图（拖拽流转状态）、优先级、截止日期与详情抽屉。
- **笔记与知识库（Notes）**：支持文件夹树、标签筛选、双栏/编辑/阅读三种模式、工具栏、`[[笔记名]]` 双向链接自动补全与反向链接（Backlinks）面板。
- **灵感速记与命令面板（Inbox & Cmd/Ctrl+K）**：随时捕获灵感并一键转为任务或笔记；全局 `Cmd/Ctrl+K` 跨模块检索与快捷指令。
- **日程与时间线（Calendar）**：月/周/日三视图，统一展示日程事件与带截止日期的任务。
- **专注与习惯（Focus & Habits）**：内置番茄钟（可绑定任务自动记录时长）与每日习惯打卡（连续天数 Streak 与 30 天趋势条）。
- **隐私安全与数据主权**：单文件 SQLite 数据库（WAL 模式）、可选 `APP_PASSWORD` 单密码锁、一键导出全量 JSON 与 Markdown ZIP 备份。
- **PWA 独立窗口**：在 Chrome / Edge / Safari 中选择「安装应用 / 添加到主屏幕」，即可以无地址栏的独立软件窗口运行。

## 快速启动

需要 Node.js 22.5+（内置 `node:sqlite`，无需安装任何 npm 依赖）：

```bash
# 直接运行
npm start

# 开发模式（文件改动自动重启）
npm run dev

# 运行自动化测试
npm test
```

打开浏览器访问 `http://localhost:3000`。

## 开启单密码锁（公网部署推荐）

```bash
APP_PASSWORD=your-secret-password npm start
```

留空 `APP_PASSWORD` 时免登录直入；设置密码后自动启用登录页与 `HttpOnly` 签名 Session Cookie。

## Docker 一键部署

```bash
cp .env.example .env
# 按需编辑 .env 中的 APP_PASSWORD
docker compose up -d --build
```

数据文件持久化在宿主机 `./data/workspace.db`。
