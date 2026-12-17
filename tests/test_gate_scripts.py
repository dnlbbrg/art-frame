"""The repository gates in scripts/: each rule is driven against a throwaway git repository."""

from __future__ import annotations

import json
from pathlib import Path
import re
import subprocess
import tomllib

import pytest

from .gate_support import ROOT, SCRIPTS, git, make_repo, run

# Synthetic stand-ins for private literals; the real ones live only in a private pattern file.
FAKE_SERIAL = "FA6E00C0FFEE"
FAKE_ROOM = "Testkammer"


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    return make_repo(tmp_path)


@pytest.fixture
def patterns(tmp_path: Path) -> Path:
    path = tmp_path / "patterns.txt"
    path.write_text(f"# private literals\n{FAKE_SERIAL[:6]}\n\\b{FAKE_ROOM}\\b\n")
    return path


def scan(repo: Path, mode: str, patterns: Path) -> subprocess.CompletedProcess[str]:
    return run(["node", str(SCRIPTS / "private-scan.mjs"), mode, "--patterns", str(patterns)], repo)


# private-scan.mjs


def test_private_scan_clean_tree(repo: Path, patterns: Path) -> None:
    result = scan(repo, "--tree", patterns)
    assert result.returncode == 0, result.stdout
    assert "clean" in result.stdout


def test_private_scan_finds_staged_serial_without_printing_it(repo: Path, patterns: Path) -> None:
    (repo / "fixture.ts").write_text(f'const id = "{FAKE_SERIAL}";\n')
    git(repo, "add", "fixture.ts")
    result = scan(repo, "--staged", patterns)
    assert result.returncode == 1
    assert "fixture.ts:1: pattern 2" in result.stdout
    assert FAKE_SERIAL[:6].lower() not in (result.stdout + result.stderr).lower()


def test_private_scan_staged_ignores_unstaged_files(repo: Path, patterns: Path) -> None:
    (repo / "loose.txt").write_text(f"{FAKE_ROOM}\n")
    assert scan(repo, "--staged", patterns).returncode == 0


def test_private_scan_tree_finds_file_name(repo: Path, patterns: Path) -> None:
    (repo / f"{FAKE_ROOM}.jpg").write_bytes(b"\x00\x01binary")
    git(repo, "add", ".")
    git(repo, "commit", "-qm", "picture")
    result = scan(repo, "--tree", patterns)
    assert result.returncode == 1
    assert "file name matches pattern 3" in result.stdout
    assert FAKE_ROOM not in result.stdout


def test_private_scan_history_counts_removed_lines(repo: Path, patterns: Path) -> None:
    (repo / "a.txt").write_text(f"room {FAKE_ROOM}\n")
    git(repo, "add", ".")
    git(repo, "commit", "-qm", "leak")
    (repo / "a.txt").write_text("room\n")
    git(repo, "commit", "-qam", "fix")
    assert scan(repo, "--tree", patterns).returncode == 0
    result = scan(repo, "--history", patterns)
    assert result.returncode == 1
    commits = [line for line in result.stdout.splitlines() if line.endswith(": 1 hit(s)")]
    assert len(commits) == 2  # the leak and the fix (its removed line)
    assert FAKE_ROOM not in result.stdout


def test_private_scan_without_pattern_file_warns_and_passes(repo: Path, tmp_path: Path) -> None:
    result = scan(repo, "--tree", tmp_path / "missing.txt")
    assert result.returncode == 0
    assert "WARNING" in result.stderr


def test_private_scan_allows_marked_examples_only_in_the_export_gate(
    repo: Path, patterns: Path
) -> None:
    (repo / "scripts").mkdir(exist_ok=True)
    gate = repo / "scripts" / "export-public.sh"
    marked = f"{FAKE_SERIAL}  # private-scan: example\n"
    gate.write_text(marked)
    git(repo, "add", ".")
    assert scan(repo, "--staged", patterns).returncode == 0
    gate.write_text(marked + f"{FAKE_SERIAL}\n")
    (repo / "other.sh").write_text(marked)
    git(repo, "add", ".")
    result = scan(repo, "--staged", patterns)
    assert result.returncode == 1
    assert "export-public.sh:2: pattern 2" in result.stdout
    assert "export-public.sh:1:" not in result.stdout
    assert "other.sh:1: pattern 2" in result.stdout


def test_private_scan_rejects_a_missing_mode(repo: Path, patterns: Path) -> None:
    result = run(["node", str(SCRIPTS / "private-scan.mjs"), "--patterns", str(patterns)], repo)
    assert result.returncode == 2


# prepare-commit-msg and commit-msg: no AI attribution, also on cherry-pick


ALLOWLIST = """
[[allowlists]]
# reason: fixture hashes
# owner: dnlbbrg
# expires: 2027-06-30
paths = ['''^a$''']
"""


def expiry(tmp_path: Path, text: str, today: str) -> subprocess.CompletedProcess[str]:
    config = tmp_path / "gitleaks.toml"
    config.write_text(text)
    script = str(SCRIPTS / "check-allowlist-expiry.mjs")
    return run(["node", script, str(config), "--today", today], tmp_path)


def test_allowlist_within_expiry_passes(tmp_path: Path) -> None:
    assert expiry(tmp_path, ALLOWLIST, "2027-06-30").returncode == 0


def test_allowlist_past_expiry_fails(tmp_path: Path) -> None:
    result = expiry(tmp_path, ALLOWLIST, "2027-07-01")
    assert result.returncode == 1
    assert "expired on 2027-06-30" in result.stderr


def test_allowlist_without_owner_fails(tmp_path: Path) -> None:
    result = expiry(tmp_path, ALLOWLIST.replace("# owner: dnlbbrg\n", ""), "2026-01-01")
    assert result.returncode == 1
    assert '"# owner:"' in result.stderr


def test_committed_gitleaks_config_is_well_formed() -> None:
    """Reason, owner and date on every entry, judged on a fixed day: never red with the calendar.

    The expiry itself is judged by the push gate, not by the test suite.
    """
    script = str(SCRIPTS / "check-allowlist-expiry.mjs")
    result = run(["node", script, str(ROOT / ".gitleaks.toml"), "--today", "2026-12-16"], ROOT)
    assert result.returncode == 0, result.stderr


# npm-audit-gate.mjs


def audit(
    tmp_path: Path, report: dict[str, object], today: str = "2026-12-12"
) -> subprocess.CompletedProcess[str]:
    allow = tmp_path / "allow.json"
    allow.write_text(
        json.dumps({"allow": [{"id": "GHSA-known", "reason": "dev-only", "expires": "2027-01-01"}]})
    )
    script = str(SCRIPTS / "npm-audit-gate.mjs")
    cmd = ["node", script, "--allow", str(allow), "--today", today]
    return run(cmd, tmp_path, stdin=json.dumps(report))


def advisory(ghsa: str, severity: str) -> dict[str, object]:
    via = {"url": f"https://github.com/advisories/{ghsa}", "severity": severity, "title": "t"}
    return {"vulnerabilities": {"pkg": {"via": [via]}}}


def test_npm_audit_allowlisted_critical_passes(tmp_path: Path) -> None:
    result = audit(tmp_path, advisory("GHSA-known", "critical"))
    assert result.returncode == 0
    assert "known and allowlisted: GHSA-known" in result.stdout


def test_npm_audit_new_high_fails(tmp_path: Path) -> None:
    result = audit(tmp_path, advisory("GHSA-new", "high"))
    assert result.returncode == 1
    assert "high GHSA-new in pkg" in result.stderr


def test_npm_audit_moderate_passes(tmp_path: Path) -> None:
    assert audit(tmp_path, advisory("GHSA-new", "moderate")).returncode == 0


def test_npm_audit_expired_entry_fails(tmp_path: Path) -> None:
    result = audit(tmp_path, advisory("GHSA-known", "critical"), today="2027-01-02")
    assert result.returncode == 1
    assert "expired on 2027-01-01" in result.stderr


def test_npm_audit_without_report_is_inconclusive(tmp_path: Path) -> None:
    assert audit(tmp_path, {"error": {"summary": "offline"}}).returncode == 2


# commit-size.sh


def test_commit_size_warns_above_the_bound(repo: Path) -> None:
    (repo / "big.py").write_text("x = 1\n" * 401)
    git(repo, "add", ".")
    git(repo, "commit", "-qm", "big")
    result = run([str(SCRIPTS / "commit-size.sh"), "HEAD~1..HEAD"], repo)
    assert result.returncode == 0
    assert "401 lines" in result.stderr


def test_commit_size_accepts_a_size_reason_and_skips_the_bundle(repo: Path) -> None:
    (repo / "big.py").write_text("x = 1\n" * 401)
    git(repo, "add", ".")
    git(repo, "commit", "-qm", "big\n\nSize reason: generated table")
    bundle = repo / "custom_components" / "artframe_studio" / "frontend"
    bundle.mkdir(parents=True)
    (bundle / "main.js").write_text("a;\n" * 5000)
    (repo / "package-lock.json").write_text("{}\n" * 5000)
    git(repo, "add", ".")
    git(repo, "commit", "-qm", "bundle")
    result = run([str(SCRIPTS / "commit-size.sh"), "HEAD~2..HEAD"], repo)
    assert "WARNING" not in result.stderr
    assert "commit-size: ok" in result.stdout


def test_commit_size_counts_a_rename_as_small(repo: Path) -> None:
    (repo / "big.py").write_text("".join(f"line_{i} = {i}\n" for i in range(500)))
    git(repo, "add", ".")
    git(repo, "commit", "-qm", "big\n\nSize reason: seed")
    git(repo, "mv", "big.py", "moved.py")
    git(repo, "commit", "-qm", "move")
    result = run([str(SCRIPTS / "commit-size.sh"), "HEAD~1..HEAD"], repo)
    assert "WARNING" not in result.stderr


# gate-fast.sh and gate-push.sh: which tests run where


def steps(script: str) -> list[str]:
    """The step names of a gate script, in the order it runs them."""
    text = (SCRIPTS / script).read_text()
    return re.findall(r'^(?:if [^;]+; then )?step "([^"]+)"', text, re.MULTILINE)


def test_exhaustive_marker_is_registered_and_strict() -> None:
    config = tomllib.loads((ROOT / "pyproject.toml").read_text())["tool"]["pytest"]["ini_options"]
    assert any(m.startswith("exhaustive:") for m in config["markers"])
    assert "--strict-markers" in config["addopts"]
    assert not re.search(r"(^|\s)-m\b", config["addopts"]), "plain pytest runs everything"


def test_fast_gate_skips_exhaustive_on_a_bounded_worker_count() -> None:
    text = (SCRIPTS / "gate-fast.sh").read_text()
    assert '-m "not exhaustive"' in text
    assert "-n auto" not in text
    assert 1 < int(re.search(r"-n (\d+)", text).group(1)) <= 6  # type: ignore[union-attr]


def test_fast_gate_runs_cheap_checks_first_and_pytest_last() -> None:
    order = steps("gate-fast.sh")
    assert order[-1] == "pytest"
    for cheap in ("check-size", "check-bundle", "format", "lint", "mypy", "typecheck"):
        assert order.index(cheap) < order.index("frontend tests") < order.index("pytest")
    assert "allowlist expiry" not in order, "a calendar date must not turn the commit gate red"


def test_push_gate_runs_the_complete_suite() -> None:
    text = (SCRIPTS / "gate-push.sh").read_text()
    line = next(x for x in text.splitlines() if 'step "pytest (complete)"' in x)
    assert "exhaustive" not in line
    assert "-n auto" not in line
    assert 1 < int(re.search(r"-n (\d+)", line).group(1)) <= 6  # type: ignore[union-attr]
