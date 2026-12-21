"""Prepare the current part for F3D export and check the initial view on import."""


def display_state(design):
    """Inspect Fusion's existing display meshes without requesting a new tessellation."""
    bodies = []
    for body in design.rootComponent.bRepBodies:
        meshes = body.meshManager.displayMeshes
        triangles = max((mesh.triangleCount for mesh in meshes), default=0)
        bodies.append(dict(name=body.name, visible=body.isVisible, triangles=triangles))
    return bodies


def check_display(rows):
    if not rows:
        raise RuntimeError("Fusion has no bodies to display")
    missing = [row["name"] for row in rows if not row["visible"] or not row["triangles"]]
    if missing:
        raise RuntimeError("Fusion has no visible display mesh for " + ", ".join(missing))


def prepare_view(design):
    """Let Fusion draw the final bodies before it serializes its graphics cache."""
    import adsk.core

    app = adsk.core.Application.get()
    adsk.doEvents()
    view = app.activeViewport
    if not view or app.activeProduct != design:
        raise RuntimeError("Activate the Fusion part before preparing its view")
    component = design.rootComponent
    if component.bRepBodies.count:
        # Unconsumed construction profiles may lie far outside the finished part.
        for sketch in component.sketches:
            if sketch.isVisible:
                sketch.isVisible = False
    # Generate display meshes first. Fitting a stale viewport can frame only the origin.
    view.refresh()
    adsk.doEvents()
    camera = view.camera
    camera.isSmoothTransition = False
    camera.viewOrientation = adsk.core.ViewOrientations.IsoTopRightViewOrientation
    camera.isFitView = True
    view.camera = camera
    adsk.doEvents()
    view.refresh()
    adsk.doEvents()
