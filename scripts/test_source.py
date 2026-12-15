import pathlib
import plistlib
import re
import tempfile
import unittest
import zipfile

from update_source import update_source_payload, validate_ipa
from verify_ipa import IpaVerificationError, verify_ipa


def write_ipa(
    path: pathlib.Path,
    *,
    version: str = "0.2.11",
    build: str = "11",
    binary: bytes = b"binary with KlioCoreModule symbols",
) -> pathlib.Path:
    info = plistlib.dumps(
        {
            "CFBundleIdentifier": "com.leboxis.klio",
            "CFBundleShortVersionString": version,
            "CFBundleVersion": build,
        }
    )
    with zipfile.ZipFile(path, "w") as zf:
        zf.writestr("Payload/Klio.app/Info.plist", info)
        zf.writestr("Payload/Klio.app/Klio", binary)
    return path


class SourceTests(unittest.TestCase):
    def test_validate_ipa_and_update_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            ipa = pathlib.Path(tmp) / "Klio-0.2.1.ipa"
            with zipfile.ZipFile(ipa, "w") as zf:
                zf.writestr("Payload/Klio.app/Info.plist", b"plist")
                zf.writestr("Payload/Klio.app/Klio", b"binary")

            size = validate_ipa(ipa)
            self.assertGreater(size, 0)

            payload = update_source_payload(
                None,
                repo="Leboxis/Klio",
                version="0.2.1",
                build_version="1",
                ipa_name=ipa.name,
                size=size,
                description="React Native + SwipeUI redesign",
                min_os_version="16.4",
            )
            self.assertEqual(payload["identifier"], "com.leboxis.klio.source")
            self.assertEqual(payload["apps"][0]["bundleIdentifier"], "com.leboxis.klio")
            self.assertEqual(payload["apps"][0]["version"], "0.2.1")
            self.assertEqual(payload["apps"][0]["versions"][0]["minOSVersion"], "16.4")
            self.assertIn("releases/download/v0.2.1/Klio-0.2.1.ipa", payload["apps"][0]["downloadURL"])

    def test_reject_invalid_ipa(self):
        with tempfile.TemporaryDirectory() as tmp:
            bad = pathlib.Path(tmp) / "bad.ipa"
            with zipfile.ZipFile(bad, "w") as zf:
                zf.writestr("Payload/Other.app/Info.plist", b"x")
            with self.assertRaises(ValueError):
                validate_ipa(bad)

    def test_react_native_rpc_methods_exist_in_rust_core(self):
        root = pathlib.Path(__file__).resolve().parent.parent
        rpc_rs = (root / "klio-core" / "src" / "rpc.rs").read_text(encoding="utf-8")
        ts_client = (root / "src" / "core" / "klioEngine.ts").read_text(encoding="utf-8")

        rust_methods = set(re.findall(r'"([a-z0-9_]+)"\s*=>', rpc_rs))
        ts_methods = set(re.findall(r"call(?:Sync|Async)(?:<[^>]+>)?\(\s*'([a-z0-9_]+)'", ts_client))

        self.assertTrue(ts_methods, "No RPC methods found in src/core/klioEngine.ts")
        missing = sorted(ts_methods - rust_methods)
        self.assertEqual(missing, [], f"TS calls missing from klio-core/src/rpc.rs: {missing}")

    def test_no_swiftui_remains(self):
        root = pathlib.Path(__file__).resolve().parent.parent
        self.assertFalse((root / "Klio").exists(), "Legacy SwiftUI Klio/ directory should be removed")
        self.assertFalse((root / "project.yml").exists(), "Legacy XcodeGen project.yml should be removed")

    def test_reject_unstamped_ipa_version(self):
        with tempfile.TemporaryDirectory() as tmp:
            ipa = write_ipa(pathlib.Path(tmp) / "Klio-0.2.11.ipa", version="0.2.0", build="1")
            with self.assertRaises(ValueError):
                validate_ipa(ipa, expected_version="0.2.11", expected_build="11")
            with self.assertRaises(IpaVerificationError):
                verify_ipa(ipa, expected_version="0.2.11", expected_build="11")

    def test_verify_ipa_accepts_stamped_ipa(self):
        with tempfile.TemporaryDirectory() as tmp:
            ipa = write_ipa(pathlib.Path(tmp) / "Klio-0.2.11.ipa")
            meta = verify_ipa(ipa, expected_version="0.2.11", expected_build="11")
            self.assertEqual(meta["version"], "0.2.11")
            self.assertEqual(meta["build"], "11")

    def test_verify_ipa_rejects_missing_native_engine(self):
        with tempfile.TemporaryDirectory() as tmp:
            ipa = write_ipa(
                pathlib.Path(tmp) / "Klio-0.2.11.ipa",
                binary=b"binary without the native engine",
            )
            with self.assertRaises(IpaVerificationError):
                verify_ipa(ipa, expected_version="0.2.11", expected_build="11")


if __name__ == "__main__":
    unittest.main()
