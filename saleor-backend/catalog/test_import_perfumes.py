import importlib.util
import json
import pathlib
import unittest
from unittest.mock import Mock, patch


MODULE_PATH = pathlib.Path(__file__).with_name("import_perfumes.py")
SPEC = importlib.util.spec_from_file_location("import_perfumes", MODULE_PATH)
catalog = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(catalog)


def perfume(**values):
    row = {"slug": "inspire-test", "perfume": "Éclat Test", "brand": "Maison Test",
           "family": "floral", "gender": "femme", "accords": [], "status": "draft"}
    row.update(values)
    return row


class ReconciliationTests(unittest.TestCase):
    def test_normalization_is_accent_and_punctuation_insensitive(self):
        self.assertEqual(catalog.normalize("Inspir\u00e9 de \u00c9clat\u2014Test"), "eclat test")

    def test_exact_slug_wins_and_manifest_duplicates_are_conflicts(self):
        current = [{"id": "p1", "slug": "inspire-test", "name": "Inspiré de Éclat Test – Maison Test",
                    "variants": []}]
        report = catalog.classify_catalog([perfume(), perfume(slug="inspire-copy")], current)
        self.assertEqual(report[0]["action"], "existing")
        self.assertEqual(report[1]["action"], "conflict")

    def test_sku_collision_is_never_auto_merged(self):
        current = [{"id": "p1", "slug": "other", "name": "Other",
                    "variants": [{"sku": "TEST-30"}]}]
        self.assertEqual(catalog.classify_catalog([perfume()], current)[0]["action"], "conflict")

    def test_unmatched_product_is_created_as_draft(self):
        item = catalog.classify_catalog([perfume()], [])[0]
        self.assertEqual((item["action"], item["publication"]), ("create", "draft"))

    def test_empty_accords_do_not_render_empty_notes(self):
        rendered = json.loads(catalog.description(perfume()))
        text = " ".join(block["data"]["text"] for block in rendered["blocks"])
        self.assertNotIn("Accords :", text)

    def test_dry_run_only_reads_products(self):
        api = Mock()
        api.products.return_value = []
        with patch.object(catalog, "Saleor", return_value=api), \
             patch.object(catalog, "CATALOG", {**catalog.CATALOG, "perfumes": [perfume()]}):
            result = catalog.reconcile_catalog(False)
        self.assertEqual(result["summary"]["existing"], 0)
        self.assertEqual(result["summary"]["create"], 1)
        self.assertEqual(result["summary"]["conflict"], 0)
        api.gql.assert_not_called()

    def test_apply_refuses_every_conflict_before_setup_or_mutation(self):
        api = Mock()
        api.products.return_value = []
        rows = [perfume(), perfume(slug="duplicate")]
        with patch.object(catalog, "Saleor", return_value=api), \
             patch.object(catalog, "CATALOG", {**catalog.CATALOG, "perfumes": rows}), \
             patch.object(catalog, "ensure_setup") as setup:
            with self.assertRaisesRegex(RuntimeError, "conflicts remain"):
                catalog.reconcile_catalog(True)
        setup.assert_not_called()
        api.gql.assert_not_called()

    def test_create_product_marks_draft_unpublished(self):
        api = Mock()
        api.gql.side_effect = [{"productCreate": {"product": {"id": "p1"}}}, {}, {}]
        setup = ("channel", "warehouse", "attribute", "type", {"floral": "category"})
        with patch.object(catalog, "order_variants"):
            catalog.create_product(api, perfume(), setup)
        listing_variables = api.gql.call_args_list[1].args[1]
        self.assertFalse(listing_variables["published"])


if __name__ == "__main__":
    unittest.main()
