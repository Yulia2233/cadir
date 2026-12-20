"""Translate private parameter-space trim curves to Fusion NURBS boundaries."""
from dataclasses import replace
import math

import adsk.core


def private_nodes(nodes, remaining, seeds, edits):
    """Only fold wires whose sole use is trimming a rectangular spline seed."""
    by_id = {n["node_id"]: n for n in nodes}
    reshaped = set()
    for node in reversed(nodes):
        if node["op"] == "set_surface_poles_rface" or (
                node["op"] in edits and node["node_id"] in reshaped):
            reshaped.update(key for key in node["inputs"] if remaining[key] == 1)
    private = set()
    for trim in nodes:
        if (trim["op"] != "trim_surface_rface" or trim["node_id"] not in reshaped
                or trim["inputs"][0] not in seeds):
            continue
        wires = [by_id[k] for k in trim["inputs"][1:]]
        if not wires or any(n["op"] != "make_wire_from_edges_rwire" for n in wires):
            continue
        edges = [by_id[k] for w in wires for k in w["inputs"]]
        if any(remaining[n["node_id"]] != 1 for n in wires + edges):
            continue
        if all(supported(e) for e in edges):
            private.update(n["node_id"] for n in wires + edges + [trim])
    return private


def supported(edge):
    p = edge["params"]
    if edge.get("param_exprs") or p.get("periodic"):
        return False
    if edge["op"] == "make_line_redge":
        pts = [p["start"], p["end"]]
    elif edge["op"] == "make_spline_redge" and p.get("knots") and p.get("control_points"):
        pts = p["control_points"]
    else:
        return False
    return all(len(pt) == 3 and abs(pt[2]) < 1e-10 for pt in pts)


def emit(node, inputs):
    op, p = node["op"], node["params"]
    if op == "trim_surface_rface":
        loops = tuple(wire["uv_loop"] for wire in inputs[1:])
        return dict(patch=replace(inputs[0]["patch"], loops=loops))
    if op == "make_wire_from_edges_rwire":
        curves = [edge["uv_curve"] for edge in inputs]
        ends = [c.evaluator.getEndPoints() for c in curves]
        if any(a[2].distanceTo(b[1]) > 1e-7 for a,b in zip(ends, ends[1:]+ends[:1])):
            raise ValueError("A UV trimming loop has disconnected endpoints")
        return dict(uv_loop=curves)
    # UVs are surface parameters. They are not model lengths in centimetres.
    def point(pt):
        return adsk.core.Point2D.create(pt[0], pt[1])
    if op == "make_line_redge":
        curve = adsk.core.Line2D.create(point(p["start"]), point(p["end"]))
    else:
        knots = p["knots"]
        if p.get("multiplicities") and len(knots) == len(p["multiplicities"]):
            knots = [k for k,m in zip(knots,p["multiplicities"]) for _ in range(m)]
        pts = [point(pt) for pt in p["control_points"]]
        if p.get("weights"):
            curve = adsk.core.NurbsCurve2D.createRational(pts,p["degree"],knots,p["weights"],False)
        else:
            curve = adsk.core.NurbsCurve2D.createNonRational(pts,p["degree"],knots,False)
    return dict(uv_curve=curve)


def full_circle(curve, patch):
    if not curve.objectType.endswith("Line2D") or patch.u.degree != 2 or patch.u.count != 9:
        return None
    a,b = curve.startPoint,curve.endPoint
    if (abs(a.y-b.y)>1e-8 or abs(abs(a.x-b.x)-(patch.u.knots[-1]-patch.u.knots[0]))>1e-8
            or not patch.weights):
        return None
    column = min((0,-1),key=lambda j:abs(patch.v.knots[j]-a.y))
    if abs(patch.v.knots[column]-a.y)>1e-8:
        return None
    row = [r[column] for r in patch.poles]
    if math.dist(row[0],row[-1]) > 1e-8:
        return None
    if any(abs(w[column]-(math.sqrt(.5) if i%2 else 1))>1e-9 for i,w in enumerate(patch.weights)):
        return None
    center = [(a+b)/2 for a,b in zip(row[0],row[4])]
    x,y = ([a-b for a,b in zip(row[i],center)] for i in (0,2))
    if abs(sum(a*b for a,b in zip(x,y))) > 1e-8 or abs(math.hypot(*x)-math.hypot(*y))>1e-8:
        return None
    directions = ((1,0),(1,1),(0,1),(-1,1),(-1,0),(-1,-1),(0,-1),(1,-1),(1,0))
    if any(math.dist(p,[c+i*u+j*v for c,u,v in zip(center,x,y)])>1e-8
           for p,(i,j) in zip(row,directions)):
        return None
    if b.x < a.x:
        row.reverse()
    pts = [adsk.core.Point3D.create(*(x/10 for x in p)) for p in row]
    ring = adsk.core.Circle3D.createByThreePoints(pts[0],pts[2],pts[4])
    if not ring or abs(pts[6].distanceTo(ring.center)-ring.radius)>1e-8:
        return None
    return ring


def add_loops(definition, face, surface, patch):
    evaluator = surface.evaluator
    for index, curves in enumerate(patch.loops):
        contour, starts = [], []
        edges = []
        for curve in curves:
            ev = curve.evaluator
            _, lo, hi = ev.getParameterExtents()
            # Sampling is only for winding. The mapped curve retains its spline.
            starts.append(ev.getPointAtParameter(lo)[1])
            contour.append(starts[-1])
            contour.extend(ev.getPointAtParameter(lo+(hi-lo)*j/16)[1] for j in range(1,16))
            circle = full_circle(curve,patch)
            if circle:
                edges.append(circle)
                continue
            segments = evaluator.getModelCurveFromParametricCurve(curve)
            if not segments or segments.count != 1:
                raise ValueError("Fusion did not map the trim to one surface curve")
            edges.append(segments.item(0))
        area = math.fsum(a.x*b.y-a.y*b.x for a,b in zip(contour,contour[1:]+contour[:1]))
        reverse = (area < 0) != (index > 0)
        vertices = [definition.createVertexDefinition(evaluator.getPointAtParameter(uv)[1])
                    for uv in starts]
        pairs = zip(vertices,vertices[1:]+vertices[:1],edges)
        definitions = [definition.createEdgeDefinitionByCurve(a,b,c) for a,b,c in pairs]
        loop = face.loopDefinitions.add().bRepCoEdgeDefinitions
        for edge in reversed(definitions) if reverse else definitions:
            loop.add(edge, reverse)
