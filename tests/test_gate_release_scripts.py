"""The release and deploy scripts: version checks and the guards of the test HA deploy."""

from __future__ import annotations

import json
import os
from pathlib import Path
import shutil
import subprocess

import pytest

from .gate_support import SCRIPTS, git, make_repo, run


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    return make_repo(tmp_path)


# deploy-test-ha.sh: guards only (--dry-run), with a fake docker


@pytest.fixture
def fake_docker(tmp_path: Path) -> Path:
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    docker = bin_dir / "docker"
    docker.write_text(
        '#!/bin/sh\n[ "$1" = inspect ] && printf "%s\\n" "$FAKE_MOUNT" && exit 0\nexit 1\n'
    )
    docker.chmod(0o755)
    return bin_dir


def deploy(
    repo: Path, fake_docker: Path, config: Path, mount: Path, *flags: str
) -> subprocess.CompletedProcess[str]:
    scripts = repo / "scripts"
    scripts.mkdir(exist_ok=True)
    shutil.copy(SCRIPTS / "deploy-test-ha.sh", scripts / "deploy-test-ha.sh")
    path = f"{fake_docker}:{os.environ['PATH']}"
    cmd = ["bash", "scripts/deploy-test-ha.sh", "--dry-run", *flags, str(config), "c"]
    return run(cmd, repo, PATH=path, FAKE_MOUNT=str(mount))


def test_deploy_dry_run_passes_with_the_mounted_dev_config(
    repo: Path, fake_docker: Path, tmp_path: Path
) -> None:
    config = tmp_path / "art-frame-studio-dev" / "config"
    config.mkdir(parents=True)
    result = deploy(repo, fake_docker, config, config)
    assert result.returncode == 0, result.stderr
    assert "dry run ok" in result.stdout


def test_deploy_refuses_a_config_dir_with_another_name(
    repo: Path, fake_docker: Path, tmp_path: Path
) -> None:
    config = tmp_path / "other" / "config"
    config.mkdir(parents=True)
    result = deploy(repo, fake_docker, config, config)
    assert result.returncode == 1
    assert "does not end in art-frame-studio-dev/config" in result.stderr


def test_deploy_refuses_a_container_without_the_mount(
    repo: Path, fake_docker: Path, tmp_path: Path
) -> None:
    config = tmp_path / "art-frame-studio-dev" / "config"
    config.mkdir(parents=True)
    result = deploy(repo, fake_docker, config, tmp_path / "elsewhere")
    assert result.returncode == 1
    assert "does not mount" in result.stderr


def test_deploy_refuses_a_dirty_tree_unless_worktree(
    repo: Path, fake_docker: Path, tmp_path: Path
) -> None:
    config = tmp_path / "art-frame-studio-dev" / "config"
    config.mkdir(parents=True)
    integration = repo / "custom_components" / "artframe_studio"
    integration.mkdir(parents=True)
    (integration / "x.py").write_text("x = 1\n")
    dirty = deploy(repo, fake_docker, config, config)
    assert dirty.returncode == 1
    assert "uncommitted changes" in dirty.stderr
    assert deploy(repo, fake_docker, config, config, "--worktree").returncode == 0


# verify-release.sh --meta-only


@pytest.fixture
def release_repo(repo: Path) -> Path:
    (repo / "custom_components" / "artframe_studio").mkdir(parents=True)
    (repo / "frontend").mkdir()
    (repo / "scripts").mkdir()
    shutil.copy(SCRIPTS / "verify-release.sh", repo / "scripts" / "verify-release.sh")
    write_versions(repo, "1.2.3", "1.2.3", "1.2.3")
    git(repo, "add", ".")
    git(repo, "commit", "-qm", "release")
    return repo


def write_versions(repo: Path, manifest: str, pyproject: str, package: str) -> None:
    manifest_path = repo / "custom_components" / "artframe_studio" / "manifest.json"
    manifest_path.write_text(json.dumps({"version": manifest}))
    (repo / "pyproject.toml").write_text(f'[project]\nversion = "{pyproject}"\n')
    (repo / "frontend" / "package.json").write_text(json.dumps({"version": package}))


def verify(repo: Path) -> subprocess.CompletedProcess[str]:
    return run(["bash", "scripts/verify-release.sh", "--meta-only"], repo)


def test_verify_release_passes_with_one_version(release_repo: Path) -> None:
    assert verify(release_repo).returncode == 0


@pytest.mark.parametrize(
    "versions",
    [("1.2.4", "1.2.3", "1.2.3"), ("1.2.3", "1.2.4", "1.2.3"), ("1.2.3", "1.2.3", "1.2")],
)
def test_verify_release_fails_on_a_version_mismatch(
    release_repo: Path, versions: tuple[str, str, str]
) -> None:
    write_versions(release_repo, *versions)
    result = verify(release_repo)
    assert result.returncode == 1
    assert "versions differ" in result.stderr


def test_verify_release_checks_the_tag(release_repo: Path) -> None:
    git(release_repo, "tag", "v1.2.3")
    assert verify(release_repo).returncode == 0
    git(release_repo, "tag", "v9.9.9")
    result = verify(release_repo)
    assert result.returncode == 1
    assert "tag v9.9.9" in result.stderr


def test_deploy_refuses_a_bundle_over_its_budget(
    repo: Path, fake_docker: Path, tmp_path: Path
) -> None:
    config = tmp_path / "art-frame-studio-dev" / "config"
    config.mkdir(parents=True)
    check = repo / "frontend" / "scripts" / "check-bundle.mjs"
    check.parent.mkdir(parents=True)
    check.write_text('console.log("check-bundle: 1 problem(s)"); process.exit(1);\n')
    result = deploy(repo, fake_docker, config, config)
    assert result.returncode == 1
    assert "bundle check failed" in result.stderr
    check.write_text('console.log("check-bundle: ok");\n')
    assert deploy(repo, fake_docker, config, config).returncode == 0
