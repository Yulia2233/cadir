"""Guard the difference between recomputable geometry and a visible saved part."""
import sys
from types import SimpleNamespace as NS
from unittest.mock import patch

import pytest

from simplecadapi_translators.fusion_translator.display import (
    check_display,
    display_state,
    prepare_view,
)


def body(name, *counts, visible=True):
    meshes = [NS(triangleCount=count) for count in counts]
    return NS(name=name, isVisible=visible, meshManager=NS(displayMeshes=meshes))


def test_initial_view_does_not_recompute_or_create_a_new_mesh():
    part = NS(rootComponent=NS(bRepBodies=[body("Airfoil", 10, 40), body("Root")]))
    rows = display_state(part)
    assert rows[0] == dict(name="Airfoil", visible=True, triangles=40)
    check_display(rows[:1])
    with pytest.raises(RuntimeError, match="Root"):
        check_display(rows)


def test_hidden_or_missing_result_is_not_a_visible_part():
    with pytest.raises(RuntimeError, match="no bodies"):
        check_display([])
    part = NS(rootComponent=NS(bRepBodies=[body("Hidden", 12, visible=False)]))
    with pytest.raises(RuntimeError, match="Hidden"):
        check_display(display_state(part))


def test_fit_happens_after_drawing_and_before_export():
    sketch = NS(isVisible=True)
    part = NS(rootComponent=NS(bRepBodies=NS(count=1), sketches=[sketch]))
    events = []
    camera = NS(isFitView=False)

    def refresh():
        events.append("framed" if camera.isFitView else "drawn")

    view = NS(camera=camera, refresh=refresh)
    app = NS(activeViewport=view, activeProduct=part)
    core = NS(Application=NS(get=lambda: app), ViewOrientations=NS(IsoTopRightViewOrientation=7))
    sdk = NS(core=core, doEvents=lambda: events.append("events"))
    with patch.dict(sys.modules, {"adsk": sdk, "adsk.core": core}):
        prepare_view(part)
        assert not sketch.isVisible
        assert events.index("drawn") < events.index("framed")
        assert events[-1] == "events"
        assert camera.viewOrientation == 7 and not camera.isSmoothTransition
        part.rootComponent.bRepBodies.count = 0
        sketch.isVisible = True
        prepare_view(part)
        assert sketch.isVisible
        app.activeProduct = object()
        part.rootComponent.bRepBodies.count = 1
        with pytest.raises(RuntimeError, match="Activate"):
            prepare_view(part)
        assert sketch.isVisible
