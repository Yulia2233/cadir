"""The script must stay UTF-8 even when the CAD process prints local-codepage bytes."""
import sys

from simplecadapi_translators.freecad_translator.exporter import export_freecad_script_to_fcstd


def test_non_utf8_output(tmp_path):
    target = tmp_path / "长方体.FCStd"
    stub = """
import sys
from pathlib import Path
def _save_fcstd_with_gui_visibility(path):
    Path(path).write_text("长方体", encoding="utf-8")
    sys.stdout.buffer.write(bytes([0xbc, 0xfe]))
RESULT_NODE_IDS = []
def _apply_result_visibility(ids): pass
def _set_active_result_object(ids): pass
def _restore_occurrence_tree_visibility(): pass
"""
    export_freecad_script_to_fcstd(stub, str(target), freecad_executable=sys.executable)
    assert target.read_text(encoding="utf-8") == "长方体"
