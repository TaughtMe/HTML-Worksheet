"""Lokales Projektgedächtnis und prüfbare Rollenübergaben."""
import argparse
from contextlib import contextmanager
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from uuid import uuid4

import yaml

if os.name == "nt":
    import msvcrt
else:
    import fcntl


FLOWS = {
    "niedrig": ["bauen", "prüfen", "fertig"],
    "mittel": ["planen", "bauen", "prüfen", "fertig"],
    "hoch": ["planen", "planreview", "bauen", "prüfen", "abnehmen", "fertig"],
}
OWNER = {"planen": "ameisenkoenigin", "planreview": "goldfisch", "bauen": "arbeiter",
         "prüfen": "goldfisch", "abnehmen": "megamind", "fertig": "elefant"}

BASE = """filters:
  and:
    - 'file.inFolder("Aufgaben")'
views:
  - type: table
    name: Aufgaben
    order:
      - titel
      - risiko
      - phase
      - rolle
"""
ROLES = {
    "megamind": ("Koordiniert das Projekt und nimmt Änderungen mit hohem Risiko ab.", "Read, Glob, Grep"),
    "elefant": ("Verdichtet Entscheidungen und abgeschlossene Aufgaben zum Projektgedächtnis.", "Read, Glob, Grep"),
    "goldfisch": ("Prüft Plan und Ergebnis mit frischem Kontext gegen das Aufgabenziel.", "Read, Glob, Grep"),
    "ameisenkoenigin": ("Plant Arbeitspakete und formuliert eindeutige Aufträge für Arbeiter.", "Read, Glob, Grep"),
    "arbeiter": ("Implementiert das zugewiesene Arbeitspaket und führt die Projekttests aus.", "Read, Glob, Grep, Edit, Write, Bash"),
}


def init(root, profiles):
    vault = root / "Megamind-Vault"
    files = {vault / "Dashboard.base": BASE,
             vault / "Start.md": "# Projektgedächtnis\n\n![[Dashboard.base]]\n",
             vault / "checks.json": "[]\n"}
    if profiles:
        for role, (description, tools) in ROLES.items():
            files[root / ".claude" / "agents" / f"{role}.md"] = (
                f"---\nname: {role}\ndescription: {description}\ntools: {tools}\n---\n"
                f"{description} Nutze die übergebene Aufgaben-ID. Berichte Ergebnis, "
                "Belege und offenen nächsten Schritt an die koordinierende Sitzung.\n")
    (vault / "Aufgaben").mkdir(parents=True, exist_ok=True)
    for path, content in files.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        try:
            with path.open("x", encoding="utf-8") as file:
                file.write(content)
        except FileExistsError:
            pass


@contextmanager
def locked(directory):
    if os.name == "nt":
        # A persistent byte-range lock also works on Windows (directories do not).
        with (directory / ".lock").open("a+b") as lock:
            if lock.seek(0, os.SEEK_END) == 0:
                lock.write(b"\0")
                lock.flush()
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
            try:
                yield
            finally:
                lock.seek(0)
                msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)
        return
    fd = os.open(directory, os.O_RDONLY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        yield
    finally:
        os.close(fd)


def save(path, data, body):
    content = "---\n" + yaml.safe_dump(data, allow_unicode=True, sort_keys=False) + "---\n" + body
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False, mode="w", encoding="utf8") as tmp:
        try:
            tmp.write(content)
            tmp.flush()
            os.fsync(tmp.fileno())
            tmp.close()
            os.replace(tmp.name, path)
        finally:
            Path(tmp.name).unlink(missing_ok=True)


def read(path):
    raw = path.read_text(encoding="utf8")
    match = re.match(r"\A---\n(.*?)\n---\n(.*)\Z", raw, re.S)
    if not match:
        raise ValueError(f"{path.name}: YAML-Kopf fehlt")
    data = yaml.safe_load(match[1])
    if not isinstance(data, dict) or data.get("id") != path.stem:
        raise ValueError(f"{path.name}: ungültige ID")
    flow = FLOWS.get(data.get("risiko"), [])
    phase = data.get("phase")
    if phase not in flow or data.get("rolle") != OWNER[phase]:
        raise ValueError(f"{path.name}: ungültige Phase oder Rolle")
    if not all(isinstance(data.get(k), str) and data[k].strip() for k in ("titel", "ziel")):
        raise ValueError(f"{path.name}: Titel oder Abnahmeziel fehlt")
    return data, match[2]


def checks(root):
    commands = json.loads((root / "Megamind-Vault/checks.json").read_text())
    if not isinstance(commands, list) or not commands:
        raise ValueError("Projektprüfungen in Megamind-Vault/checks.json hinterlegen")
    for args in commands:
        if not isinstance(args, list) or not args or not all(isinstance(x, str) and x for x in args):
            raise ValueError("Jede Projektprüfung benötigt eine Argumentliste")
    for args in commands:
        subprocess.run(args, cwd=root, check=True, timeout=300, stdout=sys.stderr)
    return commands


def advance(root, path, args):
    data, body = read(path)
    phase = data["phase"]
    if phase == "fertig" or args.phase != phase or args.rolle != data["rolle"]:
        raise ValueError(f"Übergabe gesperrt. Aktueller Stand: {phase} ({data['rolle']})")
    proof = getattr(args, "proof", [])
    flow = FLOWS[data["risiko"]]
    following = flow[flow.index(phase) + 1]
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    body += f"\n## {phase} → {following}\n\n{now} · {args.rolle} → {OWNER[following]}\n\n{args.notiz}\n"
    if proof:
        body += "\nBestanden: " + json.dumps(proof, ensure_ascii=False) + "\n"
    data.update(phase=following, rolle=OWNER[following], letzte_uebergabe=args.notiz)
    save(path, data, body)
    print(following)


def meaningful(value):
    if not value.strip():
        raise argparse.ArgumentTypeError("Text erforderlich")
    return value.strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--projekt", type=Path, default=Path.cwd())
    sub = parser.add_subparsers(dest="action", required=True)
    sub.add_parser("init").add_argument("--claude", action="store_true")
    new = sub.add_parser("neu")
    new.add_argument("titel", type=meaningful)
    new.add_argument("--ziel", required=True, type=meaningful)
    new.add_argument("--risiko", required=True, choices=FLOWS)
    hand = sub.add_parser("weiter")
    hand.add_argument("--phase", required=True, choices=OWNER)
    hand.add_argument("--rolle", required=True, choices=ROLES)
    hand.add_argument("--notiz", required=True, type=meaningful)
    for p in (hand, sub.add_parser("kontext")):
        p.add_argument("id", type=lambda s: s if re.fullmatch("[0-9a-f]{32}", s) else parser.error("Ungültige ID"))
    sub.add_parser("liste")
    sub.add_parser("check")
    args = parser.parse_args()
    root = args.projekt.resolve()
    folder = root / "Megamind-Vault/Aufgaben"
    if args.action == "init":
        init(root, args.claude)
        return
    if not folder.is_dir():
        raise ValueError("Projekt zuerst mit init initialisieren")
    if args.action == "check":
        checks(root)
        return
    if args.action == "weiter" and args.phase == "prüfen":
        path = folder / f"{args.id}.md"
        with locked(folder):
            snapshot = path.read_bytes()
            data, _ = read(path)
            if args.phase != data["phase"] or args.rolle != data["rolle"]:
                raise ValueError("Phase oder Rolle passt nicht zur Aufgabe")
        args.proof = checks(root)
        with locked(folder):
            if path.read_bytes() != snapshot:
                raise ValueError("Aufgabe während der Prüfung geändert")
            advance(root, path, args)
        return
    with locked(folder):
        if args.action == "neu":
            uid = uuid4().hex
            phase = FLOWS[args.risiko][0]
            save(folder / f"{uid}.md", dict(id=uid, titel=args.titel, ziel=args.ziel,
                 risiko=args.risiko, phase=phase, rolle=OWNER[phase]), "# Übergaben\n")
            print(uid)
        elif args.action == "liste":
            for path in sorted(folder.glob("*.md")):
                data, _ = read(path)
                print(data["id"], data["phase"], data["titel"], sep="\t")
        elif args.action == "kontext":
            data, _ = read(folder / f"{args.id}.md")
            print(yaml.safe_dump(data, allow_unicode=True, sort_keys=False), end="")
        else:
            advance(root, folder / f"{args.id}.md", args)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, yaml.YAMLError, subprocess.SubprocessError) as exc:
        sys.exit(f"Megamind: {exc}")
