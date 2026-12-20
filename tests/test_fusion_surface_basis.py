"""Regression tests for recorded, rectangular B-spline surface seeds."""
import unittest

from simplecadapi_translators.fusion_translator.surface_basis import Patch


def edges(corners):
    return [dict(op="make_line_redge", params=dict(start=a, end=b))
            for a, b in zip(corners, corners[1:] + corners[:1])]


class SurfaceBasisTests(unittest.TestCase):
    def setUp(self):
        self.rect = edges([(-2, -1, 0), (2, -1, 0), (2, 1, 0), (-2, 1, 0)])
        self.seed = Patch.from_rectangle(self.rect)
        self.cubic = self.seed.edit("elevate_surface_degree_rface", dict(u_degree=3, v_degree=3))

    def test_seed_and_elevation(self):
        self.assertEqual(self.seed.grid(), [[(-2,-1,0), (-2,1,0)], [(2,-1,0), (2,1,0)]])
        self.assertEqual(self.cubic.u.knots, (-2,)*4 + (2,)*4)
        self.assertEqual(self.cubic.v.knots, (-1,)*4 + (1,)*4)
        self.assertEqual(self.cubic.grid()[1][2], (-2/3, 1/3, 0))

    def test_refined_branches_do_not_share_mutations(self):
        a = self.cubic.edit("insert_surface_knot_rface", dict(direction="U",parameter=-1.8,multiplicity=2))
        b = self.cubic.edit("insert_surface_knot_rface", dict(direction="V",parameter=.8,multiplicity=1))
        self.assertEqual((a.u.count, a.v.count), (6,4))
        self.assertEqual((b.u.count, b.v.count), (4,5))
        self.assertEqual((self.cubic.u.count, self.cubic.v.count), (4,4))
        grid = a.grid()
        grid[3][1] = (3,4,5)
        skin = a.edit("set_surface_poles_rface", dict(poles=grid))
        moved = skin.edit("move_surface_poles_rface", dict(moves=[(3,1,(3,4,6))]))
        self.assertEqual(moved.grid()[3][1], (3,4,6))
        self.assertEqual(skin.grid()[3][1], (3,4,5))
        self.assertEqual(a.grid()[3][1][2], 0)

    def test_reject_swapped_poles_and_invalid_weights(self):
        net = self.seed.edit("elevate_surface_degree_rface", dict(u_degree=2,v_degree=1))
        with self.assertRaisesRegex(ValueError,"3 U x 2 V"):
            net.edit("set_surface_poles_rface",dict(poles=list(zip(*net.grid()))))
        with self.assertRaisesRegex(ValueError,"positive"):
            net.edit("set_surface_weights_rface",dict(weights=[[1,1],[0,1],[1,1]]))
        weights = [[1,1],[.5,.5],[1,1]]
        weighted = net.edit("set_surface_weights_rface",dict(weights=weights))
        self.assertEqual(weighted.edit("set_surface_poles_rface",dict(poles=net.grid())).weights, weights)

    def test_reject_out_of_domain_knot_and_excess_multiplicity(self):
        with self.assertRaisesRegex(ValueError,"interval"):
            self.cubic.u.insert(-2, 1)
        with self.assertRaisesRegex(ValueError,"multiplicity"):
            self.cubic.v.insert(.2, 2).insert(.2, 2)

    def test_nonrectangular_and_disconnected_faces_are_not_seeds(self):
        self.assertIsNone(Patch.from_rectangle(edges([(-2,-1,0),(2,-1,0),(2,1,1),(-2,1,0)])))
        self.rect[0]["params"]["end"] = (3, -1, 0)
        self.assertIsNone(Patch.from_rectangle(self.rect))


if __name__ == "__main__":
    unittest.main()
