#!/usr/bin/env python3
"""Suíte unittest para descoberta padrão Python (`python -m unittest discover -s tests`)."""
from __future__ import annotations

import ast
import contextlib
import importlib.util
import io
import sys
import unittest
from pathlib import Path

TESTS_DIR = Path(__file__).resolve().parent
ROOT = TESTS_DIR.parent
VALIDATE_PATH = ROOT / "tools" / "validate_project.py"
E2E_PATH = TESTS_DIR / "test_e2e_compare.py"


def _load_validate_project():
    prev_dont_write = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    try:
        spec = importlib.util.spec_from_file_location("validate_project", VALIDATE_PATH)
        if spec is None or spec.loader is None:
            raise RuntimeError(f"Não foi possível carregar {VALIDATE_PATH}")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module
    finally:
        sys.dont_write_bytecode = prev_dont_write


class ProjectValidationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.vp = _load_validate_project()

    def test_i18n_parity(self) -> None:
        with contextlib.redirect_stdout(io.StringIO()):
            errors = self.vp.check_i18n_parity()
        self.assertEqual(errors, [], f"Falhas de paridade i18n: {errors}")

    def test_assets_integrity(self) -> None:
        with contextlib.redirect_stdout(io.StringIO()):
            errors = self.vp.check_assets()
        self.assertEqual(errors, [], f"Falhas de assets: {errors}")

    def test_code_patterns(self) -> None:
        with contextlib.redirect_stdout(io.StringIO()):
            errors = self.vp.check_code_patterns()
        self.assertEqual(errors, [], f"Falhas de padrão de código: {errors}")

    def test_secrets_hygiene(self) -> None:
        with contextlib.redirect_stdout(io.StringIO()):
            errors = self.vp.check_secrets()
        self.assertEqual(errors, [], f"Falhas de higiene de segredos: {errors}")

    def test_e2e_script_syntax_and_selectors(self) -> None:
        source = E2E_PATH.read_text(encoding="utf-8")
        tree = ast.parse(source, filename=str(E2E_PATH))
        fn_names = {node.name for node in tree.body if isinstance(node, ast.FunctionDef)}
        self.assertTrue({"check_ssr_and_seo", "run_browser_checks", "main"}.issubset(fn_names))
        for marker in ("filter-mobile-carousel", "filter-mobile-next", "about-formation-desc"):
            self.assertIn(marker, source)


if __name__ == "__main__":
    unittest.main()
