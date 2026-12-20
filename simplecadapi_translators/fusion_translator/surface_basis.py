"""Clamped tensor-product bases for the rectangle-to-surface modeling sequence."""

from bisect import insort
from dataclasses import dataclass, replace
from math import isfinite


@dataclass(frozen=True)
class Basis:
    degree: int
    knots: tuple

    @property
    def count(self):
        return len(self.knots) - self.degree - 1

    def elevate(self, degree):
        if degree < self.degree:
            raise ValueError("Surface degree elevation cannot lower the degree")
        # Each distinct knot gains the degree increment, preserving continuity.
        extra = list(dict.fromkeys(self.knots)) * (degree - self.degree)
        return Basis(degree, tuple(sorted((*self.knots, *extra))))

    def insert(self, value, multiplicity):
        if not self.knots[0] < value < self.knots[-1]:
            raise ValueError(f"Knot {value} lies outside the open surface interval")
        knots = list(self.knots)
        if multiplicity < 1 or knots.count(value) + multiplicity > self.degree:
            raise ValueError(f"Invalid interior knot multiplicity at {value}")
        for _ in range(multiplicity):
            insort(knots, value)
        return Basis(self.degree, tuple(knots))

    def coordinates(self):
        # Greville abscissae reproduce the identity map on a refined plane.
        return [sum(self.knots[i+1:i+1+self.degree]) / self.degree for i in range(self.count)]


@dataclass(frozen=True)
class Patch:
    u: Basis
    v: Basis
    z: float
    poles: list | None = None
    weights: list | None = None
    loops: tuple = ()

    @classmethod
    def from_rectangle(cls, edges):
        """Recognize the untrimmed XY seed used by make_rectangle_rface."""
        if len(edges) != 4 or any(e["op"] != "make_line_redge" for e in edges):
            return None
        points = [tuple(e["params"]["start"]) for e in edges]
        if any(tuple(e["params"]["end"]) != points[(i+1) % 4] for i,e in enumerate(edges)):
            return None
        a, b, c, d = points
        x0, y0, z = a
        x1, y1, _ = c
        if not (x0 < x1 and y0 < y1 and b == (x1, y0, z) and d == (x0, y1, z) and c[2] == z):
            return None
        # The source plane is parameterized about the center of the rectangle.
        if x0 != -x1 or y0 != -y1:
            return None
        return cls(Basis(1, (x0,x0,x1,x1)), Basis(1, (y0,y0,y1,y1)), z)

    def grid(self):
        if self.poles is not None:
            return self.poles
        ys = self.v.coordinates()
        return [[(x, y, self.z) for y in ys] for x in self.u.coordinates()]

    def edit(self, op, p):
        if op in {"set_surface_poles_rface", "set_surface_weights_rface"}:
            field = "poles" if op == "set_surface_poles_rface" else "weights"
            grid = p[field]
            if len(grid) != self.u.count or any(len(row) != self.v.count for row in grid):
                raise ValueError(f"Expected {self.u.count} U x {self.v.count} V surface {field}")
            if field == "weights" and not all(isfinite(w) and w > 0 for row in grid for w in row):
                raise ValueError("Surface weights must be finite and positive")
            return replace(self, **{field: grid})
        if op == "move_surface_poles_rface":
            grid = [list(row) for row in self.grid()]
            for i, j, point in p["moves"]:
                grid[i][j] = point
            return replace(self, poles=grid)
        if self.poles is not None or self.weights is not None:
            raise NotImplementedError("Refinement after assigning freeform surface poles or weights")
        if op == "elevate_surface_degree_rface":
            return replace(self, u=self.u.elevate(p["u_degree"]), v=self.v.elevate(p["v_degree"]))
        if op == "insert_surface_knot_rface":
            axis = p["direction"].lower()
            if axis not in ("u", "v"):
                raise ValueError(f"Unknown surface knot direction {axis}")
            basis = getattr(self, axis).insert(p["parameter"], p["multiplicity"])
            return replace(self, **{axis: basis})
        raise NotImplementedError(op)
