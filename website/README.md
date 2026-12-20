# CADIR Atlas

下载完整仓库后直接打开 [index.html](index.html)。页面支持本地文件方式，无须服务器。保留同级 JS、CSS、`data/` 和 `downloads/`。也可以将整个 `website/` 作为静态目录托管。打开 `index.html#make_box_rsolid` 可以直达长方体示例。

## 数据和界面

| 文件 | 用途 |
|---|---|
| `data/rows.json`、`data/groups.json` | 接口名、分组、规范化操作、参数到三平台的映射和编辑证据。平台文档复用这份数据 |
| `data/examples.js` | `window.cadirExamples`。按示例名保存源代码、平台脚本、Fusion 清单、下载链接及验证信息 |
| `data/meshes.js` | `window.cadirMeshes`。键为示例名和 `source`、`fc`、`sw` 或 `fu`，保存三角网格及尺寸 |
| `downloads/` | 可下载的程序包和原生文件，用户点击时读取 |
| `data/benchmark.json` | 原始评测汇总及逐项结果的历史快照，与接口示例分开统计 |
| `app.js`、`viewer.js`、`benchmark.js` | 搜索、映射详情、三维视图及评测结果 |
| `bundle.js` | esbuild 构建输出，已提交以支持离线查看 |

## 更新方法

1. 在 `rows.json` 里按 `id` 更新条目。保持 `defaults`、`params` 与 `fusion.params` 的参数名一致。`params` 中每项数组依次对应 FreeCAD、SolidWorks。Fusion 的目标、实现、限制分别记在 `fusion.api`、`strategy`、`limitation`。
2. 原有示例可通过 `example` 复用。新增示例需在 `examples.js` 登记可复现的程序和验证状态。该文件和 `meshes.js` 均为固定全局变量赋值加 JSON。用结构化脚本处理大文件。示例的 `files.py`、`fc`、`sw` 和 `manifest` 是 UTF-8 内容经 zlib 压缩再做 Base64 编码。原生文件和 ZIP 则保存相对路径。Fusion 下载脚本从环境变量 `CADIR_ROOT` 导入本机适配器。
3. 预览数据取自真实模型。网格 `data` 使用 zlib 和 Base64，解压后依次为三维 Float32 顶点和 Uint32 三角形索引，`n` 与 `triangles` 分别为顶点、三角形数量，`dims` 为毫米包围盒尺寸。未实测的平台不要复用源端网格。
4. 从仓库根目录重新生成并检查。提交源码、构建结果和关联的文档。更新前端依赖时核对 [许可证](licenses)。

```powershell
npm --prefix website ci
npm --prefix website run build
npm --prefix website run check
python tools/build_docs.py
python tools/build_docs.py --check
```

使用安装了 Playwright 的 Python 及 Edge 运行 `python tools/check_browser.py` 可检查本地文件、桌面和手机宽度下的模型显示与交互。截图输出到 `build/screenshots/`。本仓库包含网站和既有公开示例，原始批量评测环境、全部源模型和论文工程不在其中。
