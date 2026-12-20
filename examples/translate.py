"""Create a demo .scadpkg, or translate a supplied single part for all three CAD systems."""
import argparse
import json
from pathlib import Path
import simplecadapi as scad
from simplecadapi_translators.freecad_translator import FreeCADTranslator
from simplecadapi_translators.solidworks_translator import SolidWorksTranslator
from simplecadapi_translators.fusion_translator import FusionTranslator


@scad.part(id="box")
def box():
    shape = scad.make_box_rsolid(width=48, height=32, depth=12)
    return scad.make_part_rpart(part_id="box", body=shape)


def translate(package: Path, out: Path, sw_version: str):
    out.mkdir(exist_ok=True, parents=True)
    adapters = {
        "freecad.py": FreeCADTranslator(),
        "solidworks.py": SolidWorksTranslator(
            output_path=str(out / "part.SLDPRT"), solidworks_version=sw_version
        ),
        "fusion-manifest.json": FusionTranslator(),
    }
    for name, adapter in adapters.items():
        artifact = adapter.translate_product_package(package)
        if name.endswith(".py"):
            compile(artifact.content, name, "exec")
        else:
            part, = json.loads(artifact.content)["definitions"]
            if not part["result_node_ids"]:
                raise ValueError("Missing Fusion result nodes")
        (out / name).write_text(artifact.content, encoding="utf-8")
        print(out / name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path, nargs="?")
    parser.add_argument("--out", type=Path, default=Path("build/demo"))
    parser.add_argument("--sw-version", default="2025", choices=["2023", "2025"])
    args = parser.parse_args()
    destination = args.out.resolve()
    package = args.package
    if package is None:
        destination.mkdir(exist_ok=True, parents=True)
        package = destination / "box.scadpkg"
        scad.capture(box(), package, include_scene=False)
    translate(package, destination, args.sw_version)
