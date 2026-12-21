# CADIR 维护指南

本仓库独立维护 FreeCAD、SolidWorks、Autodesk Fusion 适配器和 CADIR Atlas。统一把操作图称作 **CADIR**。Python 导入名保留 `simplecadapi_translators`。先读 [README](README.md)，再看当前平台的文档和最接近的测试。不要依赖旧 SDK 仓库的相对目录。

## 从哪里开始

| 任务 | 优先检查 |
|---|---|
| 包读取、SDK 升级 | `pyproject.toml`、`simplecadapi_translators/package_units.py`。PyPI 发布版和部分源码版的包读取模块位置不同 |
| 引用定义、图输入错误 | `product_graph.py`、`boolean_operands.py`、`brep_regions.py`。区分定义 ID、节点 ID 和具体输出 |
| FreeCAD 或 SolidWorks 增加操作 | `operation_registry.py`、目标目录的 `emitters/`、`translator.py` 和 `runtime/`。注册项和实际处理方法都要检查 |
| Fusion 增加操作 | `fusion_translator/translator.py` 生成离线清单，`runtime.py` 的 `FusionGraphRebuilder._emit` 分派。检查 `capabilities.py`、`scheduling.py` 和专用几何模块 |
| Fusion 首次显示与命名 | `fusion_translator/display.py` 准备视图，`fusion_translator/semantic.py` 记录时间线与来源。与 FreeCAD 共用 `operation_labels.py`，修改后检查两个平台的命名测试 |
| 选面或选边不稳定 | `geometry_signature.py` 的候选筛选、唯一性、边组匹配及各平台签名提取。修改共享逻辑后复测三个平台 |
| 脚本有结果，原生模型错误 | FreeCAD 的文档属性和重算、SolidWorks 的 `runtime/model.py`、Fusion 的 `runtime.py` 及时间线 |
| 文档或网页更新 | [网站维护](website/README.md)、`website/data/rows.json` 和 `tools/build_docs.py` |

上表的适配器模块路径均相对于 `simplecadapi_translators/`。

## 修复一个失败模型

1. 记录 SDK 版本、目标软件版本、源包、首个失败节点、操作名和原始错误。只运行可信的 Python 程序。在新输出目录复现，保留原件。
2. 验证源端。检查操作图、表达式、输入顺序、输出引用和最终结果。外部几何可能缺少构造历史。若源包缺失依赖，先补齐依赖，避免在目标端猜测应生成什么。
3. 缩小到首个偏差。核对毫米、米、厘米和角度转换，比较每步实体数、位置、包围盒及体积。布尔运算要分清基体、工具体、空结果和多输出。选择失败需记录候选类型、分数和歧义原因，不能直接取第一条边。
4. 用最小零件添加失败回归测试，修复对应模块。优先使用可编辑草图、特征和尺寸。原生 API 有限制时写明平台版本、最小复现和受限参数。固定几何、仅元数据、未验证三种情况要分开记录。
5. 验证生成脚本或清单，再在目标软件重建、保存、关闭、重开、重算。检查几何有效性。编辑测试要修改原生参数、读回并确认下游的预期变化。只做过离线检查时，明确写清范围。
6. 更新平台映射和测试证据。不要修改历史评测分母、用缺失数据填高分或把单件通过扩展为整类通过。没有新实测时保留原记录的验证范围。

Fusion 归档首次打开时先截图，核对实体可见性和 `meshManager.displayMeshes`，再执行重算。直接在重开后调用 `computeAll()` 可能掩盖初始视图为空的问题。改动命名时，另查重开后的时间线名称、特征类型、`CADIR` 属性和驱动尺寸。保留重建时供约束使用的临时草图名，待几何构建完成后统一命名。

## 接入新 API

先确认公开函数实际记录的操作。一个 API 可能复用已有节点，或拆成多个步骤。复用已有逻辑时只补参数处理、示例和测试。确需新增操作时分别核对三个适配器，给不支持的平台写明限制。避免在通用模块中加入模型名称、文件路径或固定节点编号特判。

先读 [FreeCAD](docs/FreeCAD.md)、[SolidWorks](docs/SolidWorks.md)、[Fusion](docs/Fusion.md) 对照表。编辑每份文档开头的说明时保留生成标记。下方表格由数据生成，修改 `rows.json` 后运行以下命令。

```powershell
.\.venv\Scripts\python.exe -m pip install -e ".[test]"
.\.venv\Scripts\python.exe -m pytest -q -rs
.\.venv\Scripts\python.exe examples/translate.py --out build/check
.\.venv\Scripts\python.exe audit_capabilities.py build/audit
python tools/build_docs.py
python tools/build_docs.py --check
npm --prefix website ci
npm --prefix website run build
npm --prefix website run check
```

`audit_capabilities.py` 覆盖 FreeCAD 和 SolidWorks 的注册声明。Fusion 另查实际分派和对应测试。安装 FreeCAD 时设置 `FREECAD_CMD` 以运行原生用例。SolidWorks 需安装匹配的 COM 运行环境。Fusion 的 `adsk` 只在 Fusion 内导入，保持离线入口可独立运行。网站改动可在安装 Playwright 与 Edge 的环境执行 `python tools/check_browser.py`。

## 提交前

检查 `git status --short` 和 `git diff --check`。排除用户模型、账户信息、绝对路径、环境目录及临时日志。例子仅使用可公开的文件。不要把捕获异常、跳过特征或丢弃失败案例当作修复。提交说明写清复现、修改和验证范围。
