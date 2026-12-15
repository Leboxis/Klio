"""Verify a built Klio IPA: stamped version/build and embedded Rust engine."""
from __future__ import annotations

import argparse
import plistlib
import sys
import zipfile
from pathlib import Path

INFO_PLIST = "Payload/Klio.app/Info.plist"
EXECUTABLE = "Payload/Klio.app/Klio"
ENGINE_SYMBOL = b"KlioCoreModule"


class IpaVerificationError(ValueError):
    pass


def read_ipa_metadata(ipa_path: Path) -> dict:
    try:
        with zipfile.ZipFile(ipa_path) as zf:
            names = set(zf.namelist())
            if INFO_PLIST not in names:
                raise IpaVerificationError(f"{ipa_path.name}: {INFO_PLIST} manquant")
            if EXECUTABLE not in names:
                raise IpaVerificationError(f"{ipa_path.name}: {EXECUTABLE} manquant")
            return plistlib.loads(zf.read(INFO_PLIST))
    except zipfile.BadZipFile as exc:
        raise IpaVerificationError(f"{ipa_path.name}: IPA illisible ({exc})") from exc


def verify_ipa(
    ipa_path: str | Path,
    expected_version: str | None = None,
    expected_build: str | None = None,
    require_engine: bool = True,
) -> dict:
    path = Path(ipa_path)
    if not path.is_file():
        raise IpaVerificationError(f"IPA introuvable : {path}")

    info = read_ipa_metadata(path)
    version = str(info.get("CFBundleShortVersionString", ""))
    build = str(info.get("CFBundleVersion", ""))

    if expected_version is not None and version != str(expected_version):
        raise IpaVerificationError(
            f"Version Info.plist {version or '(vide)'} != {expected_version} — IPA non stampé"
        )
    if expected_build is not None and build != str(expected_build):
        raise IpaVerificationError(
            f"Build Info.plist {build or '(vide)'} != {expected_build} — IPA non stampé"
        )

    if require_engine:
        with zipfile.ZipFile(path) as zf:
            binary = zf.read(EXECUTABLE)
        if ENGINE_SYMBOL not in binary:
            raise IpaVerificationError(
                "Le module natif KlioCore est absent du binaire — la connexion kDrive sera impossible"
            )

    return {"version": version, "build": build, "path": str(path)}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ipa")
    parser.add_argument("--version", default=None)
    parser.add_argument("--build", default=None)
    parser.add_argument(
        "--skip-engine-check",
        action="store_true",
        help="Ne pas vérifier la présence du module natif KlioCore",
    )
    args = parser.parse_args(argv)

    try:
        meta = verify_ipa(
            args.ipa,
            expected_version=args.version,
            expected_build=args.build,
            require_engine=not args.skip_engine_check,
        )
    except IpaVerificationError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    print(f"OK: {Path(meta['path']).name} version {meta['version']} build {meta['build']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
