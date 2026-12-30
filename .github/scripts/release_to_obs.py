"""Publish a fully verified release using process-local broker credentials."""

from datetime import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time
from urllib.parse import quote

from obs_sync_debug import AWS, BUCKET, OperationFailure, configure, credentials, local_hashes, log, s3, verify_all, verify_one

READBACK_WORKERS = 2
LATEST = "PilotDeck/latest.json"


def release_prefix(release):
    tag = release.get("tag_name", "")
    match = re.fullmatch(r"v(\d{4}\.\d{2}\.\d{2})(?:-r[1-9]\d*)?", tag)
    if not match or release.get("draft") or release.get("prerelease") or not release.get("assets"):
        raise RuntimeError("A dated formal release with assets is required")
    datetime.strptime(match[1], "%Y.%m.%d")
    return f"PilotDeck/{tag}/"


def website_manifest(release):
    prefix = release_prefix(release)
    base = f"https://{BUCKET}.obs.cn-north-4.myhuaweicloud.com/"
    return {"tag": release["tag_name"], "published_at": release.get("published_at"), "assets": [
        {"name": asset["name"], "size": asset["size"],
         "url": base + quote(prefix + asset["name"], safe="/")} for asset in release["assets"]
        if asset['name'].lower().endswith(('.dmg', '.exe', '.deb', '.rpm'))]}


def release_order(tag):
    # release_prefix validates syntax and calendar dates first.
    numbers = [int(value) for value in re.findall(r'\d+', tag)]
    return tuple(numbers[:3] + [numbers[3] if len(numbers) == 4 else 1])


def verify_production_assets(directory):
    # Mandatory for scheduled repairs as well as the immediate release pipeline:
    # absent/mismatched legacy feeds must never reach the public pointer.
    verifier = Path(__file__).resolve().parents[2] / 'apps/desktop/scripts/verify-release-assets.mjs'
    subprocess.run(['node', str(verifier), str(directory.resolve()), '--allow-legacy'], check=True)


def release_objects(aws, prefix, sizes, stage):
    raw = aws.run(stage, s3("s3api", "list-objects-v2", "--bucket", BUCKET, "--prefix", prefix, "--output", "json"),
                  retry=True)
    names = set()
    for item in json.loads(raw).get("Contents", []):
        name = item["Key"].removeprefix(prefix)
        if item["Key"] != prefix + name or name in names or name not in sizes or item["Size"] != sizes[name]:
            raise RuntimeError("Existing version directory differs; publish a new revision")
        names.add(name)
    return names


def upload_missing(aws, prefix, directory, sizes, hashes):
    present = release_objects(aws, prefix, sizes, "list-existing")
    if present:
        verify_all(aws, prefix, {name: hashes[name] for name in sorted(present)}, sizes)
    log("upload-plan", existing=len(present), missing=len(sizes) - len(present))
    # A fresh GitHub download has a newer mtime even when the bytes match.
    # Copy only missing keys, with the runner's normal per-object timeout.
    for name, size in sizes.items():
        if name in present:
            continue
        args = s3("s3", "cp", str(directory / name), f"s3://{BUCKET}/{prefix}{name}", "--only-show-errors")
        try:
            aws.run("upload", args, file=name, size=size)
        except OperationFailure as error:
            transient = error.category in ("timeout", "client-or-network") or error.code in (
                "RequestTimeout", "SlowDown", "InternalError", "ServiceUnavailable")
            if not transient or time.monotonic() >= aws.deadline:
                raise
            # A lost response may hide a completed write. Reconcile before a
            # single retry, without overwriting any newly visible objects.
            log("upload-recheck", file=name, category=error.category, code=error.code)
            found = release_objects(aws, prefix, sizes, "list-existing")
            for other in sorted(found - present):
                verify_one(aws, prefix + other, hashes[other], sizes[other])
            present.update(found)
            if name not in present:
                log("upload-retry", file=name)
                aws.run("upload", args, file=name, size=size)
        present.add(name)


def publish(aws, release, directory, hashes):
    prefix = release_prefix(release)
    sizes = {asset["name"]: asset["size"] for asset in release["assets"]}
    # Save the old public pointer before any writes, so acceptance can restore it.
    with tempfile.TemporaryDirectory() as temporary:
        previous = Path(temporary) / "latest.json"
        aws.run("backup-latest", s3("s3", "cp", f"s3://{BUCKET}/{LATEST}", str(previous), "--only-show-errors"),
                retry=True)
        old_manifest = json.loads(previous.read_bytes())
        release_prefix({"tag_name": old_manifest["tag"], "assets": old_manifest["assets"]})
        Path("previous-latest.json").write_bytes(previous.read_bytes())
        if release_order(release['tag_name']) < release_order(old_manifest['tag']):
            log('skip-older-release', requested=release['tag_name'], current=old_manifest['tag'])
            return
    upload_missing(aws, prefix, directory, sizes, hashes)
    if release_objects(aws, prefix, sizes, "list") != sizes.keys():
        raise RuntimeError("OBS release names or sizes differ")
    verify_all(aws, prefix, hashes, sizes)
    manifest = json.dumps(website_manifest(release)).encode()
    Path("published-latest.json").write_bytes(manifest)
    try:
        with tempfile.TemporaryFile() as stream:
            stream.write(manifest)
            stream.seek(0)
            aws.run("publish-latest", s3("s3", "cp", "-", f"s3://{BUCKET}/{LATEST}",
                    "--content-type", "application/json", "--cache-control", "no-store", "--only-show-errors"), stdin=stream)
        verify_one(aws, LATEST, hashlib.sha256(manifest).hexdigest(), len(manifest))
    except RuntimeError:
        log("latest-publication-unconfirmed", backup="previous-latest.json",
            action="Keep scheduling disabled; inspect and restore the saved pointer if necessary")
        raise
    log("production-published", tag=release["tag_name"], objects=len(sizes))


def main():
    release = json.loads(Path("resolved-release.json").read_text())
    release_prefix(release)
    directory = Path("release-assets")
    verify_production_assets(directory)
    hashes = local_hashes(release, directory)
    auth = credentials(os.environ.get("OBS_CREDENTIALS_BEARER_TOKEN", ""), "n00069-minicpm-5-0-pilotdeck",
                       session_name="pilotdeck-production-sync")
    aws = AWS(auth, minutes=50, workers=READBACK_WORKERS)
    started = time.monotonic()
    try:
        with tempfile.TemporaryDirectory() as temporary:
            configure(aws, Path(temporary) / "config")
            publish(aws, release, directory, hashes)
        log("production-sync-success", tag=release["tag_name"], elapsed_seconds=round(time.monotonic() - started, 2))
    finally:
        aws.stop()


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, OSError, ValueError, KeyError, TypeError, subprocess.CalledProcessError) as error:
        raise SystemExit(str(error) if isinstance(error, RuntimeError) else "Production sync input or local I/O failure") from None
