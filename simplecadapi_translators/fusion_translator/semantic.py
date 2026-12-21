"""Label native Fusion objects from the recorded CADIR operation, independent of the SDK."""

import re

from ..operation_labels import operation_label, semantic_tag, unique_label


def _text(value):
    text = " ".join(str(value or "").split())
    if text == "_" or re.fullmatch(r"(?:(?:d\d{4}_.+|.+\.c[\da-f]+)_)?(?:node|sketch)_[a-fA-F0-9]+", text):
        return ""
    return text


def source_name(node):
    params = node.get("params") or {}
    explicit = _text(params.get("name"))
    if node["op"] == "make_part_rpart":
        explicit = explicit or _text(params.get("part_id"))
        if explicit:
            return explicit
    if explicit and node["op"] == "make_sketch_rsketch":
        return explicit
    source = node.get("source") or {}
    targets = [_text(s) for s in source.get("assignment_targets") or ()]
    variable = ", ".join(dict.fromkeys(t for t in targets if t))
    return variable or explicit or semantic_tag(node.get("tags") or ())


def _join(role, name):
    if not name or name.casefold() == role.casefold():
        return role
    return f"{role} · {name}"


def node_label(node):
    return _join(operation_label(node["op"]), source_name(node))


def timeline_label(node, kind, current):
    """One CADIR node may contribute a profile, datums and the feature itself."""
    op = node["op"]
    title = node_label(node)
    if kind == "ConstructionPlane":
        if current.startswith("SC datum "):
            return "Datum " + current.removeprefix("SC datum ") + " mm"
        if op.endswith("_rworkplane"):
            return title
        return _join("Plane", title)
    if kind == "ConstructionPoint":
        return _join("Point", title)
    if kind == "ConstructionAxis":
        return _join("Axis", title)
    if kind == "Sketch":
        if op == "make_sketch_rsketch":
            return title
        if current == "Ruled section correspondences":
            return _join("Section Guides", title)
        if current.endswith("revolve axis"):
            return _join("Axis Sketch", title)
        if current.endswith("twist path"):
            return _join("Twist Path", source_name(node))
        if current.startswith("Helix "):
            return _join(current, source_name(node))
        if title.startswith("Profile"):
            return title
        return _join("Profile", title)
    if kind == "CopyPasteBody":
        return _join("Copy", title)
    if kind == "PatchFeature" and op == "sew_faces_rshell":
        return _join("Surface Patch", source_name(node))
    if kind == "CircularPatternFeature":
        return _join("Circular Pattern", source_name(node))
    if kind == "BaseFeature":
        if op == "sew_faces_rshell":
            return _join("Surface Panels", source_name(node))
        if current.startswith("NURBS "):
            return _join(current.rsplit(" ", 1)[0], source_name(node))
    if kind == "MoveFeature" and op not in {"make_translate_rshape", "make_rotate_rshape"}:
        return _join("Position", title)
    return title


def _annotate(obj, node):
    attrs = obj.attributes
    attrs.add("CADIR", "node_id", node["node_id"])
    attrs.add("CADIR", "operation", node["op"])


class TreeNames:
    """Record only new timeline entries. A later reference must not rename its producer."""

    def __init__(self, timeline, nodes):
        self.timeline = timeline
        self.nodes = {node["node_id"]: node for node in nodes}
        self.next_index = timeline.count
        self.entries = []
        self.counts = {}
        self.body_counts = {}

    def record(self, node):
        end = self.timeline.count
        if end != self.next_index:
            self.entries.append((node, range(self.next_index, end)))
            self.next_index = end

    def apply(self):
        # Finish binding constraints and dimensions before changing any sketch name.
        for node, indices in self.entries:
            for index in indices:
                item = self.timeline.item(index)
                entity = item.entity
                if entity is None:
                    continue
                kind = entity.objectType.rsplit("::", 1)[-1]
                # A sketch shared by the edges of a wire belongs to the profile.
                owner = node
                if kind == "Sketch" and node["op"].endswith("_redge"):
                    owner = self.nodes.get(item.name, node)
                label = timeline_label(owner, kind, item.name)
                item.name = unique_label(label[:76], self.counts)
                _annotate(entity, owner)

    def name_body(self, body, key):
        node = self.nodes[key]
        name = node_label(node)
        if node["op"] == "make_part_rpart":
            name = source_name(node) or name
        body.name = unique_label(name[:76], self.body_counts)
        _annotate(body, node)

    def removal(self, feature, key):
        node = self.nodes.get(key)
        label = _join("Remove", node_label(node)) if node else "Remove Tool"
        feature.name = unique_label(label[:76], self.counts)
        if node:
            _annotate(feature, node)
