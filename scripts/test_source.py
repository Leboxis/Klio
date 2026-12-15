import pathlib
import re
import tempfile
import unittest
import zipfile

from update_source import update_source_payload, validate_ipa


class SourceTests(unittest.TestCase):
    def test_validate_ipa_and_update_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            ipa = pathlib.Path(tmp) / "Klio-0.1.7.ipa"
            with zipfile.ZipFile(ipa, "w") as zf:
                zf.writestr("Payload/Klio.app/Info.plist", b"plist")
                zf.writestr("Payload/Klio.app/Klio", b"binary")

            size = validate_ipa(ipa)
            self.assertGreater(size, 0)

            payload = update_source_payload(
                None,
                repo="Leboxis/Klio",
                version="0.1.7",
                build_version="7",
                ipa_name=ipa.name,
                size=size,
                description="Premier build CI",
            )
            self.assertEqual(payload["identifier"], "com.leboxis.klio.source")
            self.assertEqual(payload["apps"][0]["bundleIdentifier"], "com.leboxis.klio")
            self.assertEqual(payload["apps"][0]["version"], "0.1.7")
            self.assertEqual(payload["apps"][0]["versions"][0]["minOSVersion"], "27.0")
            self.assertIn("releases/download/v0.1.7/Klio-0.1.7.ipa", payload["apps"][0]["downloadURL"])

    def test_reject_invalid_ipa(self):
        with tempfile.TemporaryDirectory() as tmp:
            bad = pathlib.Path(tmp) / "bad.ipa"
            with zipfile.ZipFile(bad, "w") as zf:
                zf.writestr("Payload/Other.app/Info.plist", b"x")
            with self.assertRaises(ValueError):
                validate_ipa(bad)

    def test_swift_calls_and_labels_match_uniffi_bindings(self):
        root = pathlib.Path(__file__).resolve().parent.parent
        gen = root / "Klio" / "Generated" / "klio_core.swift"
        if not gen.is_file():
            self.skipTest("Generated klio_core.swift not yet present")
        gen_text = gen.read_text(encoding="utf-8")

        # Build map of function name -> exact parameter label list from KlioEngineProtocol
        proto_match = re.search(
            r"public protocol KlioEngineProtocol:.*?\{(.*?)\n\}",
            gen_text,
            re.DOTALL,
        )
        self.assertIsNotNone(proto_match, "KlioEngineProtocol missing from klio_core.swift")
        signatures: dict[str, list[str]] = {}
        for m in re.finditer(r"func\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)", proto_match.group(1)):
            fn = m.group(1)
            raw_params = m.group(2).strip()
            labels = []
            if raw_params:
                for p in raw_params.split(","):
                    label = p.strip().split(":")[0].strip().split()[0]
                    labels.append(label)
            signatures[fn] = labels

        swift_files = [p for p in (root / "Klio").rglob("*.swift") if p != gen]
        self.assertTrue(swift_files, "No Swift files found under Klio/")

        for sf in swift_files:
            txt = sf.read_text(encoding="utf-8")
            for m in re.finditer(r"\bengine\.([a-zA-Z0-9_]+)\s*\(", txt):
                fn = m.group(1)
                self.assertIn(fn, signatures, f"{sf.name}: engine.{fn} missing from KlioEngineProtocol")
                expected_labels = signatures[fn]
                if expected_labels:
                    # Extract slice up to balanced closing paren
                    start = m.end()
                    depth = 1
                    i = start
                    while i < len(txt) and depth > 0:
                        if txt[i] == "(":
                            depth += 1
                        elif txt[i] == ")":
                            depth -= 1
                        i += 1
                    args_slice = txt[start : max(start, i - 1)]
                    first_label = expected_labels[0]
                    self.assertRegex(
                        args_slice.lstrip(),
                        rf"^{re.escape(first_label)}\s*:",
                        f"{sf.name}: engine.{fn} expected first label '{first_label}:' in ({args_slice[:60]})",
                    )


if __name__ == "__main__":
    unittest.main()
