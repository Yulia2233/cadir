# CADIR

**用同一份 SimpleCADAPI 建模记录，在 FreeCAD、SolidWorks 和 Autodesk Fusion 中重建零件。**

[FreeCAD 接口对照](docs/FreeCAD.md) · [SolidWorks 接口对照](docs/SolidWorks.md) · [Fusion 接口对照](docs/Fusion.md) · [交互式网站](website/README.md) · [维护指南](agent.md)

## 翻译器读取什么

**标准文件输入为 `.scadpkg`。三个平台适配器实际读取的是包中的 CADIR 操作图、参数表达式和最终输出引用。** SimpleCADAPI 负责执行建模程序并记录这些信息。拿到完整的包后，可在另一台安装相同 SDK 的电脑上翻译，无须再次执行原建模程序。

以一个包含长方体、切孔和倒角的程序为例。Python 中的循环可以生成多个孔，一条 API 调用也可以拆出多个操作节点。适配器根据输入依赖先建基体和工具体，再切孔。遇到后续倒角引用的边时，适配器在当前目标实体上匹配边，最后创建倒角。源代码行数、CADIR 节点数和目标特征数可能各不相同。

```mermaid
flowchart TD
    P["可信 SimpleCADAPI 建模程序"] --> R["运行程序并记录零件定义"]
    R --> C["sca.capture"]
    C --> A[".scadpkg 产品定义包"]
    A --> L["校验包并解析依赖定义"]
    L --> G["CADIR 操作图、表达式、结果引用"]
    R -->|"内存中的已验证特征图"| G
    G --> F["FreeCAD 适配器"]
    G --> S["SolidWorks 适配器"]
    G --> U["Fusion 适配器"]
    F --> FS["Python 脚本"]
    S --> SS["Python COM 脚本"]
    U --> US["Fusion JSON 清单和启动脚本"]
    FS --> FR["FreeCAD / FreeCADCmd"]
    SS --> SR["SolidWorks"]
    US --> UR["Fusion 进程内重建"]
    FR --> FO["保存 .FCStd"]
    SR --> SO["保存 .SLDPRT"]
    UR --> UO["导出 .f3d"]
```

| 信息 | 用途 |
|---|---|
| `graph.nodes`、输入引用与依赖边 | 获取操作、参数及上游输出。多输出节点需要保留具体输出位置和输入顺序 |
| `expression_graph` | 把可表达的参数关系映射为原生尺寸、约束、电子表格或方程 |
| `result_node_ids` | 指明交付的模型结果，避免把临时工具体当成成品 |
| 选择记录及几何签名 | 在目标平台的当前几何上找面和边。GSM 在需要选择时参与匹配 |
| 零件定义和外部引用 | 解析被引用的零件和必要资源。若存在外部依赖，请保留包旁的依赖文件 |

[包读取入口](simplecadapi_translators/package_units.py) 调用 SDK 校验器。输入也可为包对象或字节。引用外部文件时优先传路径。FreeCAD 按定义处理，SolidWorks 合并为带命名空间的图，Fusion 按定义生成 JSON 清单，当前单件脚本要求恰好一个定义。**Fusion 清单仅用于 Fusion 重建**，不会自动带上包中的全部历史、标签或装配信息。

直接输入 `.py` 时，适配器可通过 `translate_notebook_to_script(path)` 运行受支持的 SimpleCADAPI 零件 notebook，在内存中取得特征图。仅对可信代码使用此入口。普通 Python 工厂函数可用下文示例的 `scad.capture` 路径。仅有 STEP 或通过外部内核直接得到的几何，无法据此恢复缺失的构造步骤。部分操作可以保留固定几何，原始尺寸和草图约束未必可编辑。

## 快速开始

在仓库根目录运行。推荐 Windows、Python 3.10 和 SimpleCADAPI 2.3.0.post1。SDK 从 PyPI 安装，无须克隆它的源码。保留 Python 包名 `simplecadapi_translators`，便于迁移原有调用。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[test,solidworks]"
.\.venv\Scripts\python.exe examples/translate.py --sw-version 2023
```

[示例](examples/translate.py) 创建 48 × 32 × 12 mm 的长方体并只捕获一次。默认在 `build/demo/` 写入 `box.scadpkg`、`freecad.py`、`solidworks.py` 和 `fusion-manifest.json`。**这一步只生成重建所需的文件**。在目标软件中执行、保存和重开后，才能确认原生模型可用。SolidWorks 版本可指定 2023 或 2025。

已有单件包时可跳过源端建模。使用新的输出目录，以免覆盖同名文件。

```powershell
.\.venv\Scripts\python.exe examples/translate.py model.scadpkg --out build/part --sw-version 2025
```

| 目标 | 如何取得原生文件 | 实现 |
|---|---|---|
| [FreeCAD](docs/FreeCAD.md) | 使用 `translate_product_package_to_fcstd` 调用本机 FreeCADCmd 保存 `.FCStd` | [编译器](simplecadapi_translators/freecad_translator/translator.py) |
| [SolidWorks](docs/SolidWorks.md) | 在安装并授权对应版本的 Windows 上执行生成的 COM 脚本，输出 `.SLDPRT` | [编译器](simplecadapi_translators/solidworks_translator/translator.py) |
| [Autodesk Fusion](docs/Fusion.md) | 生成脚本目录，在 Fusion 的“脚本和附加模块”中运行并导出 `.f3d` | [清单生成](simplecadapi_translators/fusion_translator/translator.py) · [重建](simplecadapi_translators/fusion_translator/runtime.py) |

## Fusion 版本

| 版本 | 打开文件后的变化 |
|---|---|
| [v0.1.1](https://github.com/Yulia2233/cadir/tree/v0.1.1) | 导出前准备好视图和实体显示网格。批处理重开归档后，在第一次重算前检查显示状态 |
| [v0.2.0](https://github.com/Yulia2233/cadir/tree/v0.2.0) | 保留上述修复，按源操作和程序里的名字标注时间线、草图、构造几何和结果实体。参见 [Fusion 命名规则](docs/Fusion.md#时间线和实体名称) |

推荐使用 v0.2.0。已有的归档不会随适配器升级自动变化。要生成带源操作名称的文件，请用新版本从原始包或程序重新生成脚本，在 Fusion 中运行并导出新的 `.f3d`。

## 查询映射与验证

下载或克隆整个仓库，双击 [website/index.html](website/index.html) 即可离线打开 **CADIR Atlas**。GitHub 文件预览只显示源码。按接口名搜索，切换源模型和三个平台的视图，查看参数映射、编辑证据及示例文件。网站收录 199 条记录，包含内部选择操作。多个记录可共用同一示例。站内实测来自随仓库保存的历史数据，单个示例通过不能推断所有输入和参数均可编辑。

```powershell
.\.venv\Scripts\python.exe -m pytest -q
python tools/build_docs.py --check
npm --prefix website run check
```

未检测到 FreeCADCmd 时，依赖该软件的测试会跳过。要验证原生文件，请将 `FREECAD_CMD` 设为本机可执行文件的完整路径。SolidWorks 与 Fusion 需各自实机验收。详见 [agent.md](agent.md)。

## 来源与许可

本仓库独立维护跨平台适配器、回归测试和映射网站。源 SDK 由 [PhySpace/SimpleCADAPI](https://github.com/PhySpace/SimpleCADAPI) 维护。代码沿用 [Apache 2.0](LICENSE)，抽取版本见 [NOTICE](NOTICE)，前端依赖许可见 [website/licenses](website/licenses)。
