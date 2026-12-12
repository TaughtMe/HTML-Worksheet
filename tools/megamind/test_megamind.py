import concurrent.futures
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import yaml


CLI = Path(__file__).with_name("megamind.py").resolve()


class WorkflowTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.cli("init", "--claude")
        self.vault = self.root / "Megamind-Vault"
        self.config = self.vault / "checks.json"
        self.config.write_text(json.dumps([[sys.executable, "-c", "assert 2 + 2 == 4"]]))

    def cli(self, *args, ok=True):
        result = subprocess.run([sys.executable, str(CLI), "--projekt", str(self.root), *args],
                                capture_output=True, text=True, timeout=15)
        self.assertEqual(result.returncode == 0, ok, result.stderr)
        return result.stdout.strip()

    def create(self, risk):
        return self.cli("neu", "Zähler", "--ziel", "0 + 1 ergibt 1", "--risiko", risk)

    def advance(self, uid, phase, role, ok=True):
        return self.cli("weiter", uid, "--phase", phase, "--rolle", role, "--notiz", "Befund geprüft", ok=ok)

    def test_routes(self):
        for risk, pre in [("niedrig", []), ("mittel", ["planen"]), ("hoch", ["planen", "planreview"])]:
            uid = self.create(risk)
            roles = {"planen": "ameisenkoenigin", "planreview": "goldfisch", "bauen": "arbeiter",
                     "prüfen": "goldfisch", "abnehmen": "megamind"}
            phases = pre + ["bauen", "prüfen"] + (["abnehmen"] if risk == "hoch" else [])
            for phase in phases:
                self.advance(uid, phase, roles[phase])
            self.assertEqual(yaml.safe_load(self.cli("kontext", uid))["phase"], "fertig")
            self.assertIn("Bestanden:", (self.vault / "Aufgaben" / f"{uid}.md").read_text())
            self.advance(uid, "fertig", "elefant", ok=False)

    def test_gate_failure_retry_and_permissions(self):
        uid = self.create("niedrig")
        self.advance(uid, "bauen", "goldfisch", ok=False)
        self.advance(uid, "bauen", "arbeiter")
        path = self.vault / "Aufgaben" / f"{uid}.md"
        path.write_text(path.read_text() + "\nEigene Notiz\n")
        original = path.read_bytes()
        for config in [[], ["pwd"], [[sys.executable, "-c", "raise SystemExit(1)"]]]:
            self.config.write_text(json.dumps(config))
            self.advance(uid, "prüfen", "goldfisch", ok=False)
            self.assertEqual(original, path.read_bytes())
        self.config.write_text(json.dumps([[sys.executable, str(CLI), "liste"]]))
        self.advance(uid, "prüfen", "goldfisch")
        self.assertIn("Eigene Notiz", path.read_text())

    def test_concurrent_handoff(self):
        uid = self.create("niedrig")
        cmd = [sys.executable, str(CLI), "--projekt", str(self.root), "weiter", uid,
               "--phase", "bauen", "--rolle", "arbeiter", "--notiz", "implementiert"]
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            codes = list(pool.map(lambda _: subprocess.run(cmd, capture_output=True).returncode, range(2)))
        self.assertEqual(sorted(codes), [0, 1])

    def test_init_preserves_files(self):
        before = self.config.read_bytes()
        profiles = self.root / ".claude/agents"
        self.assertEqual(len(list(profiles.glob("*.md"))), 5)
        self.cli("init", "--claude")
        self.assertEqual(before, self.config.read_bytes())
        self.assertEqual(yaml.safe_load((self.vault / "Dashboard.base").read_text())["views"][0]["type"], "table")
        self.cli("kontext", "../x", ok=False)
