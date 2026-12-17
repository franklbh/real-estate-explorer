# Real Estate Explorer

给大温 Realtor 使用的本地房源筛选工具。先在 Paragon 圈定候选，再用 Web App 或 Chrome 侧边栏核对朝向、学区、空调、评估价和开发潜力等条件。

## 本地运行

使用 Node.js 22.12 或更高版本。在 Mac 上可双击 [启动 Real Estate Explorer.command](Real%20Estate%20Explorer/启动%20Real%20Estate%20Explorer.command)，也可以从 Repo 根目录运行以下命令。

```sh
cd "Real Estate Explorer"
npm ci
npm run dev
```

打开 [本地网页](http://127.0.0.1:4173/)，默认加载虚构示例。使用真实数据前请确认读取、保存和处理权限。房源表格与个人资料应留在本机。

- [使用说明与测试](Real%20Estate%20Explorer/README.md)
- [Chrome Extension 安装和导入](Real%20Estate%20Explorer/extension-guide.md)
- [地图覆盖范围和数据来源](Real%20Estate%20Explorer/geo-guide.md)
