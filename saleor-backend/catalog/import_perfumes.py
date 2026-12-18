"""Organise, reconcile and import the perfume catalogue into local Saleor.

Usage (from the repository root, with the saleor-backend Compose stack running):
    python saleor-backend/catalog/import_perfumes.py organize   # sort public/Whatsup-Photo by family
    python saleor-backend/catalog/import_perfumes.py reconcile  # JSON report; no mutations
    python saleor-backend/catalog/import_perfumes.py apply      # apply the reviewed report

Both steps are idempotent: existing folders, products and media are left untouched.
Local development only: a short-lived staff token is minted inside the api container.
"""
import argparse
import hashlib
import json
import pathlib
import re
import shutil
import subprocess
import sys
import unicodedata

import requests

ROOT = pathlib.Path(__file__).resolve().parents[2]
CATALOG = json.loads((pathlib.Path(__file__).parent / "perfumes.json").read_text(encoding="utf-8"))
PHOTOS = ROOT / "public" / "Whatsup-Photo"
API = "http://localhost:8000/graphql/"
CHANNEL = "default-channel"
WAREHOUSE = "zain-tunis"
FOLDERS = {"floral": "1-Floral", "gourmand": "2-Gourmand-Vanille", "fruite": "3-Fruite",
           "oriental": "4-Oriental-Boise", "musque": "5-Musque-Poudre"}
UNIDENTIFIED = "0-A-verifier"
GENDER = {"femme": "pour femme", "homme": "pour homme", "mixte": "mixte"}
CATALOG_DIR = pathlib.Path(__file__).parent
MAX_IMAGE_BYTES = 20 * 1024 * 1024


def short(perfume):
    return perfume["slug"].removeprefix("inspire-")


def source_name(number):
    return f"IMG-20261202-WA{number:04d}.jpg"


def photo_paths(perfume):
    if "images" in perfume:
        return [(CATALOG_DIR / value).resolve() for value in perfume["images"]]
    if not perfume.get("photos"):
        return []
    folder = PHOTOS / FOLDERS[perfume["family"]] / short(perfume)
    return [folder / f"{short(perfume)}-{i}.jpg" for i in range(1, len(perfume["photos"]) + 1)]


def normalize(value):
    """Stable comparison key for human-entered perfume, brand, slug and SKU text."""
    value = "".join(character for character in unicodedata.normalize("NFKD", str(value or ""))
                    if not unicodedata.combining(character))
    value = re.sub(r"[^\w]+", " ", value)
    value = value.encode("ascii", "ignore").decode().lower()
    value = re.sub(r"\binspir(?:e|ee|ed)\s+de\b", " ", value)
    return re.sub(r"[^a-z0-9]+", " ", value).strip()


def perfume_identity(perfume):
    return normalize(f"{perfume.get('perfume', '')} {perfume.get('brand', '')}")


def file_hash(path):
    digest = hashlib.sha256()
    with pathlib.Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate_image(path):
    path = pathlib.Path(path).resolve()
    if not path.is_relative_to(ROOT.resolve()):
        raise ValueError(f"Image is outside the repository: {path}")
    if not path.is_file() or path.stat().st_size == 0:
        raise ValueError(f"Missing or empty image: {path}")
    if path.stat().st_size > MAX_IMAGE_BYTES:
        raise ValueError(f"Image exceeds {MAX_IMAGE_BYTES} bytes: {path}")
    with path.open("rb") as handle:
        signature = handle.read(12)
    valid = signature.startswith(b"\xff\xd8\xff") or signature.startswith(b"\x89PNG\r\n\x1a\n") \
        or (signature.startswith(b"RIFF") and signature[8:12] == b"WEBP")
    if not valid:
        raise ValueError(f"Unsupported or invalid image: {path}")
    return path


def expected_skus(perfume):
    return {f"{short(perfume)}-{size['name'].split()[0]}".upper() for size in CATALOG["sizes"]}


def organize():
    moved = 0
    plan = [(n, path) for p in CATALOG["perfumes"] for n, path in zip(p["photos"], photo_paths(p))]
    plan += [(n, PHOTOS / UNIDENTIFIED / source_name(n)) for n in CATALOG["unidentifiedPhotos"]]
    for number, target in plan:
        source = PHOTOS / source_name(number)
        if target.exists():
            continue
        if not source.exists():
            sys.exit(f"Missing photo {source.name} for {target}")
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(source, target)
        moved += 1
    left = sorted(p.name for p in PHOTOS.glob("*.jpg"))
    print(f"organized {moved} photos; unsorted left: {left or 'none'}")


class Saleor:
    def __init__(self):
        self.refresh()

    def refresh(self):
        script = ("from saleor.account.models import User\n"
                  "from saleor.core.jwt import create_access_token\n"
                  "print(create_access_token(User.objects.filter(is_staff=True, is_superuser=True).first()))")
        out = subprocess.run(["docker", "compose", "exec", "-T", "api", "python3", "manage.py", "shell", "-c", script],
                             cwd=ROOT / "saleor-backend", capture_output=True, text=True, check=True).stdout
        self.headers = {"Authorization": f"Bearer {out.strip().splitlines()[-1]}"}

    def check(self, body):
        if body.get("errors"):
            sys.exit(f"GraphQL errors: {body['errors']}")
        for value in body["data"].values():
            if isinstance(value, dict) and value.get("errors"):
                sys.exit(f"Mutation errors: {value['errors']}")
        return body["data"]

    def gql(self, query, variables=None):
        response = requests.post(API, json={"query": query, "variables": variables or {}}, headers=self.headers, timeout=60)
        return self.check(response.json())

    def upload(self, product_id, path, alt):
        query = """mutation($product: ID!, $image: Upload!, $alt: String) {
          productMediaCreate(input: { product: $product, image: $image, alt: $alt }) { errors { field message } } }"""
        operations = {"query": query, "variables": {"product": product_id, "image": None, "alt": alt}}
        signature = path.read_bytes()[:12]
        mime = "image/png" if signature.startswith(b"\x89PNG") else \
            "image/webp" if signature.startswith(b"RIFF") and signature[8:12] == b"WEBP" else "image/jpeg"
        with path.open("rb") as handle:
            response = requests.post(API, headers=self.headers, timeout=120, data={
                "operations": json.dumps(operations), "map": json.dumps({"0": ["variables.image"]})},
                files={"0": (path.name, handle, mime)})
        self.check(response.json())

    def products(self):
        """Return the complete staff-visible catalogue, including unpublished drafts."""
        query = """query($after: String) { products(first: 100, after: $after) {
          pageInfo { hasNextPage endCursor } edges { node { id slug name media { id url alt }
            variants { id name sku } } } } }"""
        rows, after, seen = [], None, set()
        while True:
            page = self.gql(query, {"after": after})["products"]
            rows.extend(edge["node"] for edge in page["edges"])
            if not page["pageInfo"]["hasNextPage"]:
                return rows
            after = page["pageInfo"]["endCursor"]
            if not after or after in seen:
                raise RuntimeError("Saleor returned a repeated catalogue cursor")
            seen.add(after)


def classify_catalog(perfumes, products):
    """Classify without mutating; conflicts are deliberately never auto-resolved."""
    by_slug = {normalize(row.get("slug")): row for row in products}
    by_identity, by_sku = {}, {}
    for row in products:
        by_identity.setdefault(normalize(row.get("name")), []).append(row)
        for variant in row.get("variants") or []:
            if variant.get("sku"):
                by_sku.setdefault(normalize(variant["sku"]), []).append(row)

    report, manifest_identities = [], {}
    for perfume in perfumes:
        slug, identity = normalize(perfume.get("slug")), perfume_identity(perfume)
        item = {"slug": perfume.get("slug"), "identity": identity,
                "publication": "draft" if perfume.get("status") == "draft" else "published"}
        if not slug or not identity:
            item.update(action="conflict", reason="missing slug or product identity")
        elif identity in manifest_identities:
            item.update(action="conflict", reason=f"duplicate manifest identity: {manifest_identities[identity]}")
        elif slug in by_slug:
            action = "sync" if perfume.get("images") and perfume.get("status") == "published" else "existing"
            item.update(action=action, match=by_slug[slug]["slug"], reason="exact slug")
        else:
            identity_matches = [row for key, rows in by_identity.items()
                                if key == identity or key.endswith(" " + identity) for row in rows]
            matches = {row["id"]: row for row in identity_matches}
            for sku in expected_skus(perfume):
                matches.update({row["id"]: row for row in by_sku.get(normalize(sku), [])})
            if matches:
                item.update(action="conflict", reason="probable name or SKU duplicate",
                            matches=sorted(row["slug"] for row in matches.values()))
            else:
                item.update(action="create", reason="no existing identity, slug, or SKU")
        manifest_identities.setdefault(identity, perfume.get("slug"))
        report.append(item)
    return report


def remote_media_hashes(media):
    """Hash existing Saleor files so reruns never append the same binary media."""
    hashes = set()
    for item in media or []:
        response = requests.get(item["url"], timeout=60, stream=True)
        response.raise_for_status()
        digest, size = hashlib.sha256(), 0
        for chunk in response.iter_content(1024 * 1024):
            size += len(chunk)
            if size > MAX_IMAGE_BYTES:
                raise ValueError(f"Remote image exceeds {MAX_IMAGE_BYTES} bytes: {item['url']}")
            digest.update(chunk)
        hashes.add(digest.hexdigest())
    return hashes


def description(perfume):
    gender = GENDER[perfume["gender"]]
    blocks = [f"Parfum d'inspiration {gender}, dans l'esprit de {perfume['perfume']} de {perfume['brand']}."]
    if perfume.get("accords"):
        blocks.append("Accords : " + ", ".join(perfume["accords"]) + ".")
    elif all(key in perfume for key in ("top", "heart", "base")):
        blocks.append("Notes de tête : " + ", ".join(perfume["top"]) + ".")
        blocks.append("Notes de cœur : " + ", ".join(perfume["heart"]) + ".")
        blocks.append("Notes de fond : " + ", ".join(perfume["base"]) + ".")
    blocks.append(f"Ce n'est pas le parfum original : Zain Cosmetic n'est ni affilié à {perfume['brand']} ni approuvé par "
                  f"cette marque. Le nom est cité uniquement pour décrire le style olfactif.")
    return json.dumps({"blocks": [{"type": "paragraph", "data": {"text": text}} for text in blocks]}, ensure_ascii=False)


def ensure_setup(api):
    ids = api.gql("""query($channel: String!, $warehouse: [String!]) { channel(slug: $channel) { id }
      warehouses(first: 1, filter: { slugs: $warehouse }) { edges { node { id } } } }""",
                  {"channel": CHANNEL, "warehouse": [WAREHOUSE]})
    if not ids["channel"] or not ids["warehouses"]["edges"]:
        sys.exit("Configure the TND channel and the zain-tunis warehouse first.")
    channel, warehouse = ids["channel"]["id"], ids["warehouses"]["edges"][0]["node"]["id"]

    found = api.gql('{ attributes(first: 1, filter: { slugs: ["contenance"] }) { edges { node { id } } } }')["attributes"]["edges"]
    attribute = found[0]["node"]["id"] if found else api.gql("""mutation($values: [AttributeValueCreateInput!]) {
      attributeCreate(input: { name: "Contenance", slug: "contenance", type: PRODUCT_TYPE, inputType: DROPDOWN, values: $values })
      { attribute { id } errors { field message } } }""",
        {"values": [{"name": size["name"]} for size in CATALOG["sizes"]]})["attributeCreate"]["attribute"]["id"]

    found = api.gql('{ productTypes(first: 1, filter: { slugs: ["parfum"] }) { edges { node { id } } } }')["productTypes"]["edges"]
    if found:
        product_type = found[0]["node"]["id"]
    else:
        product_type = api.gql("""mutation { productTypeCreate(input: { name: "Parfum", slug: "parfum", kind: NORMAL,
          hasVariants: true, isShippingRequired: true }) { productType { id } errors { field message } } }""")["productTypeCreate"]["productType"]["id"]
        api.gql("""mutation($type: ID!, $attribute: ID!) { productAttributeAssign(productTypeId: $type,
          operations: [{ id: $attribute, type: VARIANT, variantSelection: true }]) { errors { field message } } }""",
                {"type": product_type, "attribute": attribute})

    categories = {}
    for key, name in CATALOG["families"].items():
        slug = f"parfums-{key}"
        found = api.gql("query($s: [String!]) { categories(first: 1, filter: { slugs: $s }) { edges { node { id } } } }",
                        {"s": [slug]})["categories"]["edges"]
        categories[key] = found[0]["node"]["id"] if found else api.gql(
            "mutation($n: String!, $s: String!) { categoryCreate(input: { name: $n, slug: $s }) { category { id } errors { field message } } }",
            {"n": name, "s": slug})["categoryCreate"]["category"]["id"]
    return channel, warehouse, attribute, product_type, categories


def order_variants(api, product_id):
    """Show sizes smallest first; new variants have no sort order, so Saleor's listing order is arbitrary."""
    wanted = [size["name"] for size in CATALOG["sizes"]]
    query = "query($id: ID!) { product(id: $id) { variants { id name } } }"
    for _ in range(len(wanted)):
        current = api.gql(query, {"id": product_id})["product"]["variants"]
        names = [v["name"] for v in current]
        if names == wanted:
            return
        name = next(n for i, n in enumerate(wanted) if names[i] != n)
        variant = current[names.index(name)]["id"]
        api.gql("""mutation($p: ID!, $m: [ReorderInput!]!) { productVariantReorder(productId: $p, moves: $m)
          { errors { field message } } }""", {"p": product_id, "m": [{"id": variant, "sortOrder": wanted.index(name) - names.index(name)}]})
    sys.exit(f"Could not order variants of product {product_id}")


def create_product(api, perfume, setup):
    channel, warehouse, attribute, product_type, categories = setup
    paths = [validate_image(path) for path in photo_paths(perfume)]
    name = f"Inspiré de {perfume['perfume']} – {perfume['brand']}"
    product = api.gql("""mutation($input: ProductCreateInput!) { productCreate(input: $input) {
      product { id } errors { field message } } }""", {"input": {
        "productType": product_type, "category": categories[perfume["family"]], "name": name,
        "slug": perfume["slug"], "description": description(perfume)}})["productCreate"]["product"]["id"]
    published = perfume.get("status") != "draft" and bool(paths)
    api.gql("""mutation($p: ID!, $c: ID!, $published: Boolean!) { productChannelListingUpdate(id: $p,
      input: { updateChannels: [{ channelId: $c, isPublished: $published, visibleInListings: $published,
      isAvailableForPurchase: $published }] }) { errors { field message } } }""",
            {"p": product, "c": channel, "published": published})
    variants = [{"name": size["name"], "sku": f"{short(perfume)}-{size['name'].split()[0]}".upper(),
                 "attributes": [{"id": attribute, "dropdown": {"value": size["name"]}}], "trackInventory": True,
                 "stocks": [{"warehouse": warehouse, "quantity": CATALOG["initialStock"]}],
                 "channelListings": [{"channelId": channel, "price": size["price"]}]}
                for size in CATALOG["sizes"]]
    api.gql("""mutation($p: ID!, $v: [ProductVariantBulkCreateInput!]!) { productVariantBulkCreate(product: $p,
      variants: $v) { errors { field message } } }""", {"p": product, "v": variants})
    order_variants(api, product)
    return product, name


def upload_missing_media(api, product, perfume, alt):
    paths = [validate_image(path) for path in photo_paths(perfume)]
    local = {file_hash(path): path for path in paths}
    existing = remote_media_hashes(product.get("media")) if product.get("media") else set()
    for digest, path in local.items():
        if digest not in existing:
            api.upload(product["id"], path, alt)
    return len(local.keys() - existing)


def reconcile_catalog(apply=False, output_path=None):
    api = Saleor()
    products = api.products()
    report = classify_catalog(CATALOG["perfumes"], products)
    unresolved = CATALOG.get("unresolvedReferences", [])
    output = {"mode": "apply" if apply else "dry-run", "summary": {
        action: sum(item["action"] == action for item in report)
        for action in ("existing", "sync", "create", "conflict")}, "items": report,
        "unresolvedReferences": unresolved}
    output["summary"]["unresolved"] = len(unresolved)
    if not apply:
        rendered = json.dumps(output, ensure_ascii=False, indent=2)
        if output_path:
            pathlib.Path(output_path).write_text(rendered + "\n", encoding="utf-8")
        print(rendered)
        return output
    if output["summary"]["conflict"]:
        raise RuntimeError("Refusing to apply while reconciliation conflicts remain; review the dry-run report")

    setup = ensure_setup(api) if output["summary"]["create"] else None
    created = uploaded = 0
    for perfume, item in zip(CATALOG["perfumes"], report):
        if item["action"] == "create":
            api.refresh()
            product_id, name = create_product(api, perfume, setup)
            product = {"id": product_id, "slug": perfume["slug"], "media": []}
            created += 1
            uploaded += upload_missing_media(api, product, perfume, name)
        elif item["action"] == "sync":
            product = next(row for row in products if row["slug"] == item["match"])
            uploaded += upload_missing_media(api, product, perfume, product["name"])
            channel = api.gql('query($slug: String!) { channel(slug: $slug) { id } }',
                              {"slug": CHANNEL})["channel"]
            api.gql("""mutation($p: ID!, $c: ID!) { productChannelListingUpdate(id: $p,
              input: { updateChannels: [{ channelId: $c, isPublished: true, visibleInListings: true,
              isAvailableForPurchase: true }] }) { errors { field message } } }""",
                    {"p": product["id"], "c": channel["id"]})
        # Existing Saleor records are intentionally a complete no-op. The screenshots
        # are not authoritative for live commerce fields or already-imported media.
    output["applied"] = {"created": created, "mediaUploaded": uploaded,
                         "existingCommerceFieldsPreserved": output["summary"]["existing"]}
    print(json.dumps(output, ensure_ascii=False, indent=2))
    return output


def import_catalog():
    """Backward-compatible alias for the guarded apply workflow."""
    return reconcile_catalog(apply=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("organize", "reconcile", "apply", "import"))
    parser.add_argument("--output", help="optional JSON report path (reconcile only)")
    args = parser.parse_args()
    {"organize": organize, "reconcile": lambda: reconcile_catalog(False, args.output),
     "apply": lambda: reconcile_catalog(True), "import": import_catalog}[args.command]()
