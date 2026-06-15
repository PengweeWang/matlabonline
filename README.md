# MATLAB Online

一个基于 Web 的 MATLAB 交互式开发环境，使用 TypeScript + React 构建。支持 MATLAB 语法的解释执行、矩阵运算、绘图、文件管理等功能。

## 技术栈

- **前端框架**: React 19 + TypeScript 6
- **构建工具**: Vite 8
- **编辑器**: CodeMirror 6（MATLAB 语法高亮）
- **布局系统**: dockview-react（可拖拽面板布局）
- **数学引擎**: mathjs 15
- **绘图**: Plotly.js 3
- **文件系统**: localStorage 虚拟文件系统

## 快速开始

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 构建生产版本
npm run build

# 预览生产构建
npm run preview
```

## 界面布局

```
+------------------+------------------------+----------------+
| Current Folder   |       Editor           |   Workspace    |
|                  |                        |                |
|                  +------------------------+                |
|                  |    Command Window      |                |
+------------------+------------------------+----------------+
|                         Status Bar                         |
+------------------------------------------------------------+
```

- **Current Folder**: 虚拟文件系统浏览器，支持文件/目录的创建、删除、重命名
- **Editor**: CodeMirror 编辑器，支持 MATLAB 语法高亮、自动补全、括号匹配
- **Command Window**: 交互式命令窗口，输入 MATLAB 命令并查看输出
- **Workspace**: 显示当前工作区中的所有变量

## 项目结构

```
src/
├── App.tsx                    # 应用入口和布局配置
├── store/
│   └── AppContext.tsx         # 全局状态管理 (useReducer)
├── ui/
│   ├── MenuBar.tsx            # 顶部菜单栏
│   ├── Toolbar.tsx            # 工具栏
│   ├── EditorPanel.tsx        # 编辑器面板 (CodeMirror)
│   ├── CommandWindow.tsx      # 命令窗口
│   ├── CurrentFolder.tsx      # 文件浏览器
│   ├── Workspace.tsx          # 工作区变量显示
│   ├── VariableViewer.tsx     # 变量详情查看器
│   ├── FigureWindow.tsx       # 绘图窗口
│   └── window/
│       └── TabBar.tsx         # 标签栏组件
├── interpreter/
│   ├── lexer.ts               # 词法分析器
│   ├── parser.ts              # 语法分析器
│   ├── evaluator.ts           # 解释执行器
│   ├── ast.ts                 # AST 类型定义
│   └── workspace.ts           # 变量作用域管理
├── engine/
│   ├── mathEngine.ts          # 数学运算引擎 (基于 mathjs)
│   ├── PlotManager.ts         # 绘图管理器
│   ├── lineSpec.ts            # LineSpec 解析
│   └── plotlyTheme.ts         # Plotly 主题配置
└── filesystem/
    └── VirtualFS.ts           # 虚拟文件系统 (localStorage)
```

## 键盘快捷键

| 快捷键 | 功能 |
|--------|------|
| `Ctrl+Enter` | 运行当前编辑器中的文件 |
| `Ctrl+S` | 保存当前文件 |
| `Ctrl+N` | 新建文件 |
| `Ctrl+W` | 关闭当前文件 |

## 测试

```bash
# 运行所有测试
npx vitest run

# 监听模式
npx vitest
```

## 许可证

MIT
