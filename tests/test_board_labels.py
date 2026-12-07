import tempfile
import unittest
from pathlib import Path

from gsb.board import BoardStore, priority_from_labels
from gsb.config import Config


class BoardLabelPriorityTests(unittest.TestCase):
    def test_priority_from_labels_supports_converged_and_legacy_labels(self):
        self.assertEqual(priority_from_labels([{"name": "priority:P0"}]), "P0")
        self.assertEqual(priority_from_labels([{"name": "priority:P2"}]), "P2")
        self.assertEqual(priority_from_labels([{"name": "bug/P1"}]), "P1")
        self.assertEqual(priority_from_labels([{"name": "priority/major"}]), "P1")
        self.assertEqual(priority_from_labels([{"name": "bug/P3"}, {"name": "priority:P0"}]), "P0")
        self.assertIsNone(priority_from_labels([{"name": "bug"}, {"name": "area:desktop"}]))

    def test_board_derives_priority_from_github_labels_unless_overridden_locally(self):
        with tempfile.TemporaryDirectory() as directory:
            cfg = Config(repo="example/repo", data_dir=Path(directory))
            snapshot = {
                "repo": "example/repo",
                "generated_at": "2026-12-07T12:00:00Z",
                "sections": {
                    "issues": {
                        "data": {
                            "items": [
                                {
                                    "number": 10,
                                    "state": "open",
                                    "title": "P0 desktop issue",
                                    "url": "https://github.com/example/repo/issues/10",
                                    "labels": [{"name": "priority:P0"}, {"name": "area:desktop"}],
                                    "assignees": [],
                                    "updated_at": "2026-12-07T12:00:00Z",
                                },
                                {
                                    "number": 11,
                                    "state": "open",
                                    "title": "Legacy P2 issue",
                                    "url": "https://github.com/example/repo/issues/11",
                                    "labels": [{"name": "bug/P2"}],
                                    "assignees": [],
                                    "updated_at": "2026-12-07T11:00:00Z",
                                },
                            ],
                            "closed_recent": [],
                        }
                    },
                    "prs": {"data": {"items": [], "recent_merged": []}},
                },
            }

            public_board = BoardStore(cfg, persist=False).payload(snapshot)
            by_id = {item["id"]: item for item in public_board["items"]}
            self.assertEqual(by_id["issue:10"]["priority"], "P0")
            self.assertEqual(by_id["issue:10"]["areas"], ["area:desktop"])
            self.assertEqual(by_id["issue:11"]["priority"], "P2")
            self.assertIn("area:desktop", public_board["facets"]["areas"])

            local_board = BoardStore(cfg, persist=True)
            local_board.update_item("issue:10", {"priority": "P3"})
            updated = local_board.payload(snapshot)
            by_id_local = {item["id"]: item for item in updated["items"]}
            self.assertEqual(by_id_local["issue:10"]["priority"], "P3")
            self.assertEqual(by_id_local["issue:11"]["priority"], "P2")

            local_board.update_item("issue:10", {"priority": None})
            cleared = local_board.payload(snapshot)
            by_id_cleared = {item["id"]: item for item in cleared["items"]}
            self.assertIsNone(by_id_cleared["issue:10"]["priority"])


if __name__ == "__main__":
    unittest.main()
