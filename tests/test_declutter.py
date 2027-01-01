"""The declutter example: the quiet page must do everything the crowded page does. Skipped where Playwright is not installed."""
import json, os, shutil, subprocess, unittest

HERE = os.path.dirname(os.path.abspath(__file__))


def has_playwright():
    return shutil.which("node") and subprocess.run(["node", "-e", "require('playwright')"], capture_output=True, cwd=HERE).returncode == 0


@unittest.skipUnless(has_playwright(), "Playwright is not installed")
class Declutter(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        done = subprocess.run(["node", os.path.join(HERE, "declutter.cjs")], capture_output=True, text=True, timeout=110)
        if done.returncode:
            raise AssertionError(done.stderr)
        cls.r = json.loads(done.stdout)
        cls.a, cls.b = cls.r["after"], cls.r["before"]

    def test_less_to_look_at_and_more_work_in_view(self):
        self.assertLessEqual(self.b["records"], 1)
        self.assertGreaterEqual(self.a["records"], 5)
        self.assertLess(self.a["controls"], self.b["controls"])
        self.assertEqual((self.r["errors"], self.r["sideways"]), ([], []))

    def test_every_feature_is_still_there(self):
        for k in ("ines", "price", "added", "edited", "deleted", "undone", "confirmed", "tabs"):
            self.assertEqual(self.a[k], self.b[k], k)
        self.assertEqual((self.a["added"], self.a["edited"], self.a["deleted"]), ("Test Client", "Mateo Cruz", True))

    def test_hidden_things_leave_a_sign_and_another_way(self):
        a = self.a
        self.assertEqual(a["filter"][0], "Filter, 1 on")
        self.assertIn("3 of 9", a["filter"][1])
        self.assertEqual(a["exceptions"], 3)  # two unconfirmed, and the one just added
        self.assertEqual(a["phone"], "(503) 555-0117")  # reached with the keyboard alone
        self.assertEqual(a["draft"], "Half typed")
        self.assertTrue(a["lastRowClear"] and a["fabHidden"])
        self.assertEqual((a["boxesBefore"], a["boxesAfter"]), (0, 0))

    def test_swipe(self):
        self.assertGreater(self.a["swiped"], 100)
        self.assertEqual(self.a["swipedNext"][0], 0, "opening a row closes the one before")
        self.assertGreater(self.a["swipedNext"][1], 100)
        self.assertEqual(self.a["overlap"], [False, True])
        self.assertEqual(self.a["swipeEdit"], "Imani Cole")

    def test_cards(self):
        """One flick with a finger, then the keyboard: round the whole deck, and one step back."""
        self.assertEqual(self.a["cards"], ["revenue", "bookings", "clients", "reviews", "revenue", "reviews"])
        self.assertIn("4.9", self.a["cardSaid"])

    def test_right_to_left(self):
        self.assertEqual(self.r["rtl"], {"addOnLeft": True, "sideways": 0})


if __name__ == "__main__":
    unittest.main()
