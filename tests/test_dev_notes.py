"""scripts/check-dev-notes.sh: development notes are never tracked in the repository."""

from __future__ import annotations

from pathlib import Path
import shutil
import subprocess

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "check-dev-notes.sh"


def _repo(tmp_path: Path, files: list[str]) -> Path:
    for name in files:
        path = tmp_path / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("x\n")
    subprocess.run(["git", "init", "-q"], cwd=tmp_path, check=True)
    subprocess.run(["git", "add", "-A"], cwd=tmp_path, check=True)
    return tmp_path


def _check(repo: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["bash", str(SCRIPT), str(repo)], capture_output=True, text=True, check=False
    )


@pytest.mark.skipif(shutil.which("git") is None, reason="git is needed")
@pytest.mark.parametrize(
    "note",
    [
        "AGENTS.md",
        "docs/decisions.md",
        "docs/threat-model.md",
        "docs/specs/2026-12-16-plan.md",
        "docs/qa/report.md",
        "docs/measurements/size.md",
    ],
)
def test_a_tracked_note_fails(tmp_path: Path, note: str) -> None:
    result = _check(_repo(tmp_path, ["README.md", note]))
    assert result.returncode == 1
    assert note in result.stderr


@pytest.mark.skipif(shutil.which("git") is None, reason="git is needed")
def test_a_link_to_a_note_fails(tmp_path: Path) -> None:
    repo = _repo(tmp_path, ["README.md"])
    (repo / "MANUAL.md").write_text("Why: see docs/decisions.md\n")
    subprocess.run(["git", "add", "-A"], cwd=repo, check=True)
    result = _check(repo)
    assert result.returncode == 1
    assert "MANUAL.md" in result.stderr


@pytest.mark.skipif(shutil.which("git") is None, reason="git is needed")
def test_user_docs_and_images_pass(tmp_path: Path) -> None:
    repo = _repo(
        tmp_path,
        ["README.md", "MANUAL.md", "SECURITY.md", "CONTRIBUTING.md", "docs/images/shot.png"],
    )
    assert _check(repo).returncode == 0
