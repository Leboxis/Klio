"""Update SideStore / AltStore compatible source.json from a real built IPA."""
import argparse
import datetime
import json
import pathlib
import re
import zipfile

from verify_ipa import IpaVerificationError, read_ipa_metadata

DEFAULT_REPO = "Leboxis/Klio"
BUNDLE_ID = "com.leboxis.klio"
SOURCE_ID = "com.leboxis.klio.source"
MAX_VERSIONS = 20


def validate_ipa(
    ipa_path: pathlib.Path,
    expected_version: str | None = None,
    expected_build: str | None = None,
) -> int:
    if not ipa_path.is_file():
        raise FileNotFoundError(f"IPA not found: {ipa_path}")
    size = ipa_path.stat().st_size
    if size <= 0:
        raise ValueError("IPA file is empty")
    if expected_version is None and expected_build is None:
        with zipfile.ZipFile(ipa_path) as zf:
            names = set(zf.namelist())
            if "Payload/Klio.app/Info.plist" not in names:
                raise ValueError("IPA missing Payload/Klio.app/Info.plist")
            if "Payload/Klio.app/Klio" not in names:
                raise ValueError("IPA missing Payload/Klio.app/Klio executable")
        return size

    try:
        info = read_ipa_metadata(ipa_path)
    except IpaVerificationError as exc:
        raise ValueError(str(exc)) from exc
    actual_version = str(info.get("CFBundleShortVersionString", ""))
    actual_build = str(info.get("CFBundleVersion", ""))
    if expected_version is not None and actual_version != str(expected_version):
        raise ValueError(
            f"IPA version {actual_version or '(vide)'} != {expected_version} — Info.plist non stampé"
        )
    if expected_build is not None and actual_build != str(expected_build):
        raise ValueError(
            f"IPA build {actual_build or '(vide)'} != {expected_build} — Info.plist non stampé"
        )
    return size


def update_source_payload(
    existing: dict | None,
    *,
    repo: str,
    version: str,
    build_version: str,
    ipa_name: str,
    size: int,
    description: str,
    min_os_version: str = "27.0",
    date_iso: str | None = None,
) -> dict:
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo):
        raise ValueError(f"Invalid repository: {repo}")
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError(f"Version must be major.minor.patch: {version}")

    icon_url = f"https://raw.githubusercontent.com/{repo}/main/icon.png"
    source_url = f"https://raw.githubusercontent.com/{repo}/main/source.json"
    download_url = f"https://github.com/{repo}/releases/download/v{version}/{ipa_name}"
    date_str = date_iso or (
        datetime.datetime.now(datetime.timezone.utc)
        .isoformat(timespec="seconds")
        .replace("+00:00", "Z")
    )

    base = dict(existing) if isinstance(existing, dict) else {}
    base.setdefault("name", "Klio")
    base["identifier"] = SOURCE_ID
    base["subtitle"] = "Client Infomaniak kDrive 120Hz (Rust + SwiftUI)"
    base["description"] = (
        "Client personnel Infomaniak kDrive ultra-fluide 120Hz : cœur Rust (cache SWR, "
        "miniatures pleine résolution API, proxy Range) et interface SwiftUI iOS 27."
    )
    base["website"] = f"https://github.com/{repo}"
    base["sourceURL"] = source_url
    base["iconURL"] = icon_url
    base["tintColor"] = "#389BFF"
    base["featuredApps"] = [BUNDLE_ID]
    if not isinstance(base.get("news"), list):
        base["news"] = []

    apps = list(base.get("apps", [])) if isinstance(base.get("apps"), list) else []
    app = next((a for a in apps if isinstance(a, dict) and a.get("bundleIdentifier") == BUNDLE_ID), None)
    if app is None:
        app = {
            "name": "Klio",
            "bundleIdentifier": BUNDLE_ID,
            "developerName": repo.split("/")[0],
            "subtitle": "kDrive 120Hz & visionneuse fluide",
            "localizedDescription": (
                "Client Infomaniak kDrive natif iOS 27 propulsé par Rust et SwiftUI : "
                "navigation ProMotion 120Hz sur de grands dossiers, mode grille/liste haute "
                "résolution, lecteur vidéo Range et gestion complète des tags et partages."
            ),
            "iconURL": icon_url,
            "tintColor": "#389BFF",
            "category": "utilities",
            "screenshots": [],
            "versions": [],
            "appPermissions": {
                "entitlements": [],
                "privacy": {
                    "NSPhotoLibraryAddUsageDescription": "Enregistrer des photos et vidéos depuis kDrive.",
                    "NSFaceIDUsageDescription": "Protéger l'accès à votre kDrive avec Face ID.",
                },
            },
        }
        apps.insert(0, app)
    else:
        app["iconURL"] = icon_url
        app["tintColor"] = "#389BFF"

    entry = {
        "version": version,
        "buildVersion": str(build_version),
        "date": date_str,
        "localizedDescription": description.strip() or f"Version {version}",
        "downloadURL": download_url,
        "size": int(size),
        "minOSVersion": min_os_version,
    }

    prev = [v for v in app.get("versions", []) if isinstance(v, dict) and v.get("version") != version]
    app["versions"] = [entry, *prev][:MAX_VERSIONS]
    app["version"] = entry["version"]
    app["versionDate"] = entry["date"]
    app["versionDescription"] = entry["localizedDescription"]
    app["downloadURL"] = entry["downloadURL"]
    app["size"] = entry["size"]

    base["apps"] = apps
    return base


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", default=DEFAULT_REPO)
    parser.add_argument("--version", required=True)
    parser.add_argument("--build", default="")
    parser.add_argument("--ipa", required=True)
    parser.add_argument("--description", default="")
    parser.add_argument("--min-os", default="27.0")
    parser.add_argument("--output", default="source.json")
    args = parser.parse_args()

    ipa_path = pathlib.Path(args.ipa)
    size = validate_ipa(
        ipa_path,
        expected_version=args.version,
        expected_build=args.build or None,
    )
    out_path = pathlib.Path(args.output)
    existing = None
    if out_path.is_file():
        existing = json.loads(out_path.read_text(encoding="utf-8"))

    updated = update_source_payload(
        existing,
        repo=args.repo,
        version=args.version,
        build_version=args.build or args.version.split(".")[-1],
        ipa_name=ipa_path.name,
        size=size,
        description=args.description or f"Mise à jour Klio v{args.version}",
        min_os_version=args.min_os,
    )
    out_path.write_text(json.dumps(updated, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Updated {out_path} -> v{args.version} ({size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
