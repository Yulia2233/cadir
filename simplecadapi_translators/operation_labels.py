"""CADIR operation names shared by the offline SDK and Fusion's Python runtime."""
from collections.abc import Iterable

_OPERATION_LABELS: dict[str, str] = {
    "make_box_rsolid": "Box",
    "make_cylinder_rsolid": "Cylinder",
    "make_cone_rsolid": "Cone",
    "make_sphere_rsolid": "Sphere",
    "make_point_rvertex": "Point",
    "make_line_redge": "Line",
    "make_circle_redge": "Circle",
    "make_angle_arc_redge": "Arc",
    "make_three_point_arc_redge": "Three Point Arc",
    "make_spline_redge": "Spline",
    "make_helix_redge": "Helix",
    "make_interpolated_spline_redge": "Interpolated Spline",
    "make_elliptical_arc_redge": "Elliptical Arc",
    "make_wire_from_edges_rwire": "Profile",
    "make_face_from_wire_rface": "Profile",
    "make_face_from_wires_rface": "Profile",
    "make_sketch_rsketch": "Sketch",
    "make_wire_from_sketch_rwire": "Sketch",
    "make_face_from_sketch_rface": "Sketch",
    "make_extrude_rsolid": "Extrude",
    "make_revolve_rsolid": "Revolve",
    "make_loft_rsolid": "Loft",
    "make_sweep_rsolid": "Sweep",
    "make_twisted_sweep_rsolid": "Twisted Sweep",
    "make_sweep_multisection_rsolid": "Multi-Section Sweep",
    "make_loft_rshell": "Surface Loft",
    "make_surface_patch_rface": "Surface Patch",
    "make_ruled_surface_rface": "Ruled Surface",
    "make_gordon_surface_rface": "Gordon Surface",
    "make_solid_from_shell_rsolid": "Solid from Shell",
    "sew_faces_rshell": "Stitch",
    "set_surface_poles_rface": "NURBS Surface",
    "convert_to_bspline_rface": "B-Spline Surface",
    "make_workplane_rworkplane": "Work Plane",
    "make_workplane_from_axis_rworkplane": "Plane through Axis",
    "make_workplane_from_points_rworkplane": "Three-Point Plane",
    "make_workplane_from_face_rworkplane": "Face Plane",
    "make_workplane_midplane_rworkplane": "Midplane",
    "make_workplane_normal_to_curve_rworkplane": "Plane Normal to Curve",
    "make_workplane_offset_rworkplane": "Offset Plane",
    "make_boolean_rsolidlist": "Boolean",
    "make_cut_rsolid_list": "Cut",
    "make_extrude_taper_rsolid": "Tapered Extrude",
    "make_extrude_until_rsolid": "Extrude to Face",
    "make_inset_face_rsolid": "Inset Face",
    "make_offset_rsolid": "Offset",
    "make_bezier_surface_rface": "Bezier Surface",
    "make_cylindrical_surface_rface": "Cylindrical Surface",
    "fit_point_grid_rface": "Surface through Points",
    "make_cut_rsolid": "Cut",
    "make_union_rsolid": "Union",
    "make_intersect_rsolid": "Intersection",
    "make_2d_cut_rface": "Profile Cut",
    "make_2d_union_rface": "Profile Union",
    "make_2d_intersect_rface": "Profile Intersection",
    "make_fillet_rsolid": "Fillet",
    "make_chamfer_rsolid": "Chamfer",
    "make_shell_rsolid": "Shell",
    "make_mirror_rshape": "Mirror",
    "make_translate_rshape": "Move",
    "make_rotate_rshape": "Rotate",
    "make_part_rpart": "Part",
    "make_assembly_rassembly": "Assembly",
    "make_add_component_rassembly": "Component",
    "make_place_component_rassembly": "Component Placement",
    "make_material_rmaterial": "Material",
    "make_placement_rplacement": "Placement",
    "make_identity_placement_rplacement": "Placement",
    "make_compound_from_assembly_rcompound": "Assembly Result",
}


def operation_label(op: str) -> str:
    known = _OPERATION_LABELS.get(str(op))
    if known:
        return known
    token = str(op)
    if token.startswith("make_"):
        token = token[5:]
    for suffix in (
        "_rsolid",
        "_rface",
        "_rwire",
        "_redge",
        "_rvertex",
        "_rshape",
        "_rsketch",
        "_rselection",
        "_rassembly",
        "_rpart",
        "_rcompound",
        "_rshell",
        "_rworkplane",
    ):
        if token.endswith(suffix):
            token = token[: -len(suffix)]
            break
    words = [word for word in token.split("_") if word]
    return " ".join(word.capitalize() for word in words) or "Operation"


def semantic_tag(values: Iterable[str]) -> str:
    tags = sorted(set(values))
    for prefix in ("role.", "anchor.", "group."):
        for tag in tags:
            if tag.startswith(prefix) and len(tag) > len(prefix):
                return tag[len(prefix) :].replace(".", " ")
    return ""


def unique_label(base: str, counts: dict[str, int]) -> str:
    normalized = str(base).strip() or "Operation"
    counts[normalized] = counts.get(normalized, 0) + 1
    occurrence = counts[normalized]
    return normalized if occurrence == 1 else f"{normalized} ({occurrence})"
