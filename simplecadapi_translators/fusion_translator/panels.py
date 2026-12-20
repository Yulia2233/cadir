"""Build fixed boundary curves for mixed, measured surface shells."""
import math
import adsk.core
import adsk.fusion

from . import surfaces


CURVES = {"make_line_redge", "make_three_point_arc_redge", "make_circle_redge", "make_spline_redge"}
PANELS = {"make_cylindrical_surface_rface", "make_face_from_wires_rface", "make_ruled_surface_rface",
          "set_surface_poles_rface", "make_select_redge", "make_select_rface", "make_cone_rsolid",
          "make_wire_from_edges_rwire", "make_face_from_wire_rface", "convert_to_bspline_rface",
          "make_rotate_rshape", "trim_surface_rface"} | surfaces.PATCH_EDITS | CURVES


def fixed_nodes(nodes, remaining, seeds, trims):
    """Fold constant surface construction only when the whole set feeds stitching."""
    by_id = {n["node_id"]:n for n in nodes}
    shells = [n for n in nodes if n["op"] == "sew_faces_rshell"]
    roots = [k for n in shells for k in n["inputs"] if by_id[k]["op"] != "sew_faces_rshell"]
    kinds = {by_id[k]["op"] for k in roots}
    if not {"make_cylindrical_surface_rface","set_surface_poles_rface"} <= kinds:
        return set()
    used = set()
    todo = list(roots)
    while todo:
        key = todo.pop()
        if key in used:
            continue
        node = by_id[key]
        if node["op"] not in PANELS or node.get("param_exprs"):
            return set()
        if node["op"] == "convert_to_bspline_rface" and key not in seeds:
            return set()
        if node["op"] == "trim_surface_rface" and key not in trims:
            return set()
        used.add(key)
        todo.extend(node.get("inputs", []))
    counts = remaining.copy()
    for n in shells + [by_id[key] for key in used]:
        counts.subtract(n.get("inputs", []))
    if any(counts[k] for k in used):
        return set()
    return used - trims


def point(xyz):
    return adsk.core.Point3D.create(*(x/10 for x in xyz))


def curve(op, p):
    core = adsk.core
    if op == "make_line_redge":
        return core.Line3D.create(point(p["start"]), point(p["end"]))
    if op == "make_three_point_arc_redge":
        return core.Arc3D.createByThreePoints(*(point(p[k]) for k in ("start","middle","end")))
    if op == "make_circle_redge":
        return core.Circle3D.createByCenter(point(p["center"]),core.Vector3D.create(*p["normal"]),p["radius"]/10)
    poles = [point(pt) for pt in p["control_points"]]
    knots = p["knots"]
    if p.get("multiplicities") and len(knots) == len(p["multiplicities"]):
        knots = [k for k,m in zip(knots,p["multiplicities"]) for _ in range(m)]
    if p.get("weights"):
        return core.NurbsCurve3D.createRational(poles,p["degree"],knots,p["weights"],p.get("periodic",False))
    return core.NurbsCurve3D.createNonRational(poles,p["degree"],knots,p.get("periodic",False))


def wire(curves):
    manager = adsk.fusion.TemporaryBRepManager.get()
    body, edges = manager.createWireFromCurves(curves, False)
    if not body or body.wires.count != 1 or len(edges) != len(curves):
        raise ValueError(f"Fusion failed to connect {len(curves)} boundary curves")
    return body


def cylinder(p):
    u0, u1 = p["u_range"]
    v0, v1 = p["v_range"]
    axis = adsk.core.Vector3D.create(*p["axis"])
    axis.normalize()
    def center(v):
        return point([x+v*d for x,d in zip(p["origin"],axis.asArray())])
    def arc(v):
        if math.isclose(u1-u0,math.tau):
            return adsk.core.Circle3D.createByCenter(center(v),axis,p["radius"]/10)
        x = adsk.core.Vector3D.create(*p["x_direction"])
        return adsk.core.Arc3D.createByCenter(center(v),axis,x,p["radius"]/10,u0,u1)
    return ruled(wire([arc(v0)]),wire([arc(v1)]))


def ruled(first, second):
    manager = adsk.fusion.TemporaryBRepManager.get()
    return manager.createRuledSurface(first.wires.item(0),second.wires.item(0))


def round_wall(net):
    """Recognize an exact four-quadrant rational cylinder or frustum."""
    if (net.u.degree,net.v.degree,net.u.count,net.v.count) != (2,1,9,2) or not net.weights:
        return None
    if len(net.loops) != 1 or len(net.loops[0]) != 4:
        return None
    corners = [(x,y) for x in (net.u.knots[0],net.u.knots[-1]) for y in (net.v.knots[0],net.v.knots[-1])]
    for edge in net.loops[0]:
        if not edge.objectType.endswith("Line2D"):
            return None
        start = edge.startPoint.asArray()
        nearest = min(corners,key=lambda c:math.dist(c,start))
        if math.dist(start,nearest)>1e-8:
            return None
        corners.remove(nearest)
    for i,row in enumerate(net.weights):
        if any(abs(w-(math.sqrt(.5) if i%2 else 1))>1e-10 for w in row):
            return None
    def center(column):
        return [(x+y)/2 for x,y in zip(net.poles[0][column],net.poles[4][column])]
    centers = center(0),center(1)
    radii = [math.dist(net.poles[0][i],c) for i,c in enumerate(centers)]
    if min(radii) < 1e-7:
        return None
    def unit(i):
        return [(x-y)/radii[0] for x,y in zip(net.poles[i][0],centers[0])]
    x, y = unit(0), unit(2)
    axis = [b-a for a,b in zip(*centers)]
    if abs(math.hypot(*y)-1)>1e-9 or any(abs(sum(a*b for a,b in zip(s,t)))>1e-8
                                          for s,t in ((x,y),(x,axis),(y,axis))):
        return None
    directions = ((1,0),(1,1),(0,1),(-1,1),(-1,0),(-1,-1),(0,-1),(1,-1),(1,0))
    for row,(a,b) in zip(net.poles,directions):
        for pole,c,r in zip(row,centers,radii):
            if math.dist(pole,[v+r*(a*i+b*j) for v,i,j in zip(c,x,y)])>1e-7:
                return None
    manager = adsk.fusion.TemporaryBRepManager.get()
    body = manager.createCylinderOrCone(point(centers[0]),radii[0]/10,point(centers[1]),radii[1]/10)
    side, = [f for f in body.faces if not f.geometry.objectType.endswith("Plane")]
    return manager.copy(side)


def emit(builder, node, inputs):
    key, op, p = node["node_id"], node["op"], node["params"]
    manager = adsk.fusion.TemporaryBRepManager.get()
    if op in CURVES:
        return dict(curve=curve(op,p))
    if op == "make_wire_from_edges_rwire":
        return dict(boundary=[x["curve"] for x in inputs])
    if op == "make_face_from_wire_rface":
        return inputs[0]
    if op == "convert_to_bspline_rface":
        return dict(patch=builder.surface_seeds[key])
    if op in surfaces.PATCH_EDITS:
        net = inputs[0]["patch"].edit(op, p)
        if key not in builder.surface_outputs:
            return dict(patch=net)
        sheet = round_wall(net) or surfaces.patch_body(net)
    elif op == "make_face_from_wires_rface":
        sheet = manager.createFaceFromPlanarWires([wire(x["boundary"]) for x in inputs])
    elif op == "make_ruled_surface_rface":
        sections = [wire([x["curve"]]) if "curve" in x else manager.copy(x["entities"][0]) for x in inputs]
        sheet = ruled(*sections)
    elif op == "make_cylindrical_surface_rface":
        sheet = cylinder(p)
    elif op == "make_cone_rsolid":
        origin = p["bottom_face_center"]
        direction = adsk.core.Vector3D.create(*p["axis"])
        direction.normalize()
        top = [x+p["height"]*d for x,d in zip(origin,direction.asArray())]
        cone = manager.createCylinderOrCone(point(origin), p["bottom_radius"]/10, point(top), p["top_radius"]/10)
        return dict(tool=cone)
    elif op == "make_rotate_rshape":
        transform = adsk.core.Matrix3D.create()
        transform.setToRotation(math.radians(p["angle"]),adsk.core.Vector3D.create(*p["axis"]),point(p["origin"]))
        if "curve" in inputs[0]:
            rotated = inputs[0]["curve"].copy()
            rotated.transformBy(transform)
            return dict(curve=rotated)
        tool = manager.copy(inputs[0]["tool"])
        manager.transform(tool,transform)
        return dict(tool=tool)
    elif op == "make_select_redge":
        return builder._emit_selection(node,inputs)
    elif op == "make_select_rface":
        selected = builder._emit_selection(node,[dict(sheet=inputs[0]["tool"])])
        face, = selected["entities"]
        sheet = manager.copy(face)
    else:
        raise NotImplementedError(op)
    if not sheet or not sheet.isValid or sheet.isSolid:
        raise ValueError(f"Fusion failed to construct the surface of {key}")
    return dict(sheet=sheet, panel_id=key)


def stitch(builder, node, inputs):
    """Insert native surface bodies as a group, then sew in the parametric timeline."""
    component = builder.component
    base = component.features.baseFeatures.add()
    base.name = "Surface panels " + node["node_id"]
    base.startEdit()
    try:
        for data in inputs:
            if "panel_id" in data:
                added = component.bRepBodies.add(data["sheet"],base)
                added.name = data["panel_id"]
    finally:
        base.finishEdit()
    sheets = [dict(sheet=body) for body in base.bodies]
    sheets.extend(data for data in inputs if "panel_id" not in data)
    if len(sheets) != len(inputs):
        raise ValueError(f"Expected {len(inputs)} panels, got {len(sheets)}")
    if builder.trace_geometry and builder.progress_path:
        from .runtime import _write_json
        _write_json(builder.progress_path.with_name(node["node_id"]+"-boundaries.json"),
                    [dict(id=body.name,edges=[surfaces.edge_samples(e) for e in body.edges])
                     for body in base.bodies])
    return surfaces.stitch_profiles(builder,dict(node,fixed_panels=True),sheets,
                                    allow_open=node["node_id"] in builder.partial_shells)
