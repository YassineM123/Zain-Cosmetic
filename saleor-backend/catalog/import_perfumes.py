"""Organise the WhatsApp perfume photos and import the perfume catalogue into local Saleor.

Usage (from the repository root, with the saleor-backend Compose stack running):
    python saleor-backend/catalog/import_perfumes.py organize   # sort public/Whatsup-Photo by family
    python saleor-backend/catalog/import_perfumes.py import     # create missing products in Saleor

Both steps are idempotent: existing folders, products and media are left untouched.
Local development only: a short-lived staff token is minted inside the api container.
"""
import json
import pathlib
import shutil
import subprocess
import sys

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
GENDER = {"femme": "pour femme", "mixte": "mixte"}


def short(perfume):
    return perfume["slug"].removeprefix("inspire-")


def source_name(number):
    return f"IMG-20261202-WA{number:04d}.jpg"


def photo_paths(perfume):
    folder = PHOTOS / FOLDERS[perfume["family"]] / short(perfume)
    return [folder / f"{short(perfume)}-{i}.jpg" for i in range(1, len(perfume["photos"]) + 1)]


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
        with path.open("rb") as handle:
            response = requests.post(API, headers=self.headers, timeout=120, data={
                "operations": json.dumps(operations), "map": json.dumps({"0": ["variables.image"]})},
                files={"0": (path.name, handle, "image/jpeg")})
        self.check(response.json())


def description(perfume):
    gender = GENDER[perfume["gender"]]
    blocks = [f"Parfum d'inspiration {gender}, dans l'esprit de {perfume['perfume']} de {perfume['brand']}."]
    if "accords" in perfume:
        blocks.append("Accords : " + ", ".join(perfume["accords"]) + ".")
    else:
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


def import_catalog():
    api = Saleor()
    channel, warehouse, attribute, product_type, categories = ensure_setup(api)
    created = skipped = 0
    for perfume in CATALOG["perfumes"]:
        api.refresh()  # access tokens live ~5 minutes; uploads can take longer
        existing = api.gql("query($s: [String!]) { products(first: 1, filter: { slugs: $s }) { edges { node { id media { id } } } } }",
                           {"s": [perfume["slug"]]})["products"]["edges"]
        if existing:
            order_variants(api, existing[0]["node"]["id"])
            skipped += 1
            continue
        name = f"Inspiré de {perfume['perfume']} – {perfume['brand']}"
        product = api.gql("""mutation($input: ProductCreateInput!) { productCreate(input: $input) { product { id } errors { field message } } }""",
                          {"input": {"productType": product_type, "category": categories[perfume["family"]], "name": name,
                                     "slug": perfume["slug"], "description": description(perfume)}})["productCreate"]["product"]["id"]
        api.gql("""mutation($p: ID!, $c: ID!) { productChannelListingUpdate(id: $p, input: { updateChannels: [
          { channelId: $c, isPublished: true, visibleInListings: true, isAvailableForPurchase: true } ] }) { errors { field message } } }""",
                {"p": product, "c": channel})
        variants = [{"name": size["name"], "sku": f"{short(perfume)}-{size['name'].split()[0]}".upper(),
                     "attributes": [{"id": attribute, "dropdown": {"value": size["name"]}}], "trackInventory": True,
                     "stocks": [{"warehouse": warehouse, "quantity": CATALOG["initialStock"]}],
                     "channelListings": [{"channelId": channel, "price": size["price"]}]} for size in CATALOG["sizes"]]
        api.gql("""mutation($p: ID!, $v: [ProductVariantBulkCreateInput!]!) { productVariantBulkCreate(product: $p, variants: $v)
          { errors { field message } } }""", {"p": product, "v": variants})
        order_variants(api, product)
        for path in photo_paths(perfume):
            api.upload(product, path, name)
        created += 1
        print(f"created {name} ({len(perfume['photos'])} photos)")
    print(f"done: {created} created, {skipped} already existed")


if __name__ == "__main__":
    {"organize": organize, "import": import_catalog}[sys.argv[1] if len(sys.argv) > 1 else ""]()
