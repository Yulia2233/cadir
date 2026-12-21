"""Check CADIR naming and provenance without a Fusion installation."""
from types import SimpleNamespace as NS

from simplecadapi_translators.fusion_translator.semantic import (
    TreeNames,
    node_label,
    source_name,
    timeline_label,
)


def node(op, key="id", *, targets=(), tags=(), **params):
    return dict(node_id=key, op=op, params=params, source={"assignment_targets": targets}, tags=tags)


def test_source_and_native_role():
    cylinder = node("make_cylinder_rsolid", targets=("_", "groove", "groove"))
    assert node_label(cylinder) == "Cylinder · groove"
    assert timeline_label(cylinder, "Sketch", "node_001 profile") == "Profile · Cylinder · groove"
    assert timeline_label(cylinder, "ExtrudeFeature", "node_001") == "Cylinder · groove"
    assert timeline_label(cylinder, "ConstructionPlane", "SC datum Z 14") == "Datum Z 14 mm"
    assert source_name(node("make_sketch_rsketch", targets=["s0"], name="disc")) == "disc"
    assert source_name(node("make_part_rpart", targets=["product"], part_id="blade")) == "blade"
    assert source_name(node("make_part_rpart", part_id="blade", name="Rotor Blade")) == "Rotor Blade"
    assert source_name(node("make_part_rpart", targets=["housing"])) == "housing"


def test_tags_and_fallbacks():
    fillet = node("make_fillet_rsolid", targets=["node_123"], tags=["group.hub", "role.outer.rim"])
    assert node_label(fillet) == "Fillet · outer rim"
    assert node_label(node("make_cut_rsolid", targets=["d0003_plate_node_000000ab"])) == "Cut"
    assert node_label(node("make_box_rsolid", targets=["base.c3141_node_00000001"])) == "Box"
    assert node_label(node("make_extrude_rsolid", targets=["上盖"])) == "Extrude · 上盖"
    assert node_label({"op": "make_cut_rsolid"}) == "Cut"
    assert node_label({"op": "make_new_feature_rsolid"}) == "New Feature"
    surface = node("set_surface_poles_rface")
    assert timeline_label(surface, "BaseFeature", "NURBS 10 x 6 node_01") == "NURBS 10 x 6"


class Attributes(dict):
    def add(self, group, key, value):
        self[group, key] = value


def test_shared_profile_names_and_repeated_operations():
    line = node("make_line_redge", "l")
    profile = node("make_wire_from_edges_rwire", "w", targets=["rim"])
    cut = node("make_cut_rsolid", "c", targets=["pocket"])
    part = node("make_part_rpart", "p", part_id="bracket")
    items = []
    timeline = NS(count=0, item=items.__getitem__)
    names = TreeNames(timeline, [line, profile, cut, part])

    def emit(op, kind=None, name=""):
        if kind:
            entity = NS(attributes=Attributes(), objectType="adsk::fusion::" + kind)
            items.append(NS(entity=entity, name=name))
            timeline.count += 1
        names.record(op)

    emit(line, "Sketch", "w")
    emit(profile)
    emit(cut, "CombineFeature")
    emit(cut, "CombineFeature")
    emit(part)
    names.apply()
    assert [i.name for i in items] == ["Profile · rim", "Cut · pocket", "Cut · pocket (2)"]
    assert items[0].entity.attributes["CADIR", "node_id"] == "w"
    assert items[1].entity.attributes["CADIR", "operation"] == cut["op"]
    result = NS(attributes=Attributes())
    names.name_body(result, "p")
    assert result.name == "bracket"
    assert result.attributes["CADIR", "node_id"] == "p"
    removed = NS(attributes=Attributes())
    names.removal(removed, "c")
    assert removed.name == "Remove · Cut · pocket"
