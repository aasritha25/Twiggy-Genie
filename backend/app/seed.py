"""Idempotent database seed script for Twiggy Genie official dataset."""

import json
import os
from pathlib import Path
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import Base, SessionLocal, engine, ensure_schema_columns
from app.models import Dish, Restaurant
from app.schemas.auth import CITY_DEFAULT_COORDS

SUPPLEMENTAL_MENUS = {
    "North Indian": [
        ("Paneer Butter Masala", "veg", False, 2, ["dairy"], 260, 15, 4.6),
        ("Dal Tadka (Jain)", "veg", True, 2, [], 190, 12, 4.5),
        ("Butter Chicken", "nonveg", False, 3, ["dairy"], 320, 18, 4.7),
        ("Chicken Tikka Masala", "nonveg", False, 4, ["dairy"], 340, 20, 4.6),
        ("Kadai Paneer", "veg", False, 3, ["dairy"], 250, 15, 4.4),
        ("Garlic Naan & Dal Makhani", "veg", False, 2, ["dairy", "gluten"], 240, 14, 4.5),
        ("Shahi Paneer Korma", "veg", False, 2, ["dairy", "tree_nut"], 285, 16, 4.6),
    ],
    "Chinese": [
        ("Veg Hakka Noodles", "veg", False, 3, ["gluten", "soy"], 210, 14, 4.5),
        ("Chicken Schezwan Noodles", "nonveg", False, 4, ["gluten", "soy"], 260, 16, 4.6),
        ("Paneer Chilli Dry", "veg", False, 4, ["dairy", "soy"], 240, 15, 4.5),
        ("Veg Fried Rice (Jain)", "veg", True, 2, [], 195, 12, 4.3),
        ("Chicken Manchurian Noodles", "nonveg", False, 3, ["gluten", "soy"], 275, 18, 4.6),
        ("Chilli Garlic Noodles", "veg", False, 4, ["gluten", "soy"], 220, 14, 4.4),
        ("Crispy Veg Spring Rolls", "veg", True, 2, ["gluten"], 175, 12, 4.4),
    ],
    "Street Food": [
        ("Punjabi Samosa (2 pcs)", "veg", True, 2, ["gluten"], 95, 10, 4.6),
        ("Pav Bhaji", "veg", False, 3, ["dairy", "gluten"], 160, 12, 4.7),
        ("Dahi Papdi Chaat", "veg", False, 2, ["dairy", "gluten"], 130, 10, 4.5),
        ("Chicken Kathi Roll", "nonveg", False, 3, ["gluten", "egg"], 210, 14, 4.6),
        ("Paneer Tikka Roll", "veg", False, 3, ["dairy", "gluten"], 190, 14, 4.5),
        ("Aloo Tikki Chole", "veg", True, 3, [], 140, 10, 4.5),
        ("Masala Bhel Puri", "veg", True, 3, ["gluten"], 115, 8, 4.4),
    ],
    "Desserts": [
        ("Gulab Jamun (2 pcs)", "veg", True, 0, ["dairy", "gluten"], 110, 10, 4.7),
        ("Chocolate Brownie Sundae", "veg", False, 0, ["dairy", "gluten"], 195, 12, 4.8),
        ("Rasmalai", "veg", True, 0, ["dairy", "tree_nut"], 145, 10, 4.6),
        ("Belgian Waffle", "veg", False, 0, ["dairy", "gluten", "egg"], 220, 12, 4.5),
        ("Kesar Pista Kulfi", "veg", True, 0, ["dairy", "tree_nut"], 135, 8, 4.6),
        ("Molten Choco Lava Cake", "veg", False, 0, ["dairy", "gluten"], 165, 12, 4.7),
        ("Mango Cheesecake Jar", "veg", False, 0, ["dairy", "gluten"], 210, 10, 4.5),
    ],
    "Biryani": [
        ("Hyderabadi Chicken Dum Biryani", "nonveg", False, 4, ["dairy"], 310, 20, 4.8),
        ("Subz Paneer Biryani", "veg", False, 3, ["dairy"], 260, 18, 4.5),
        ("Mutton Zafrani Biryani", "nonveg", False, 4, ["dairy"], 380, 22, 4.7),
        ("Jain Veg Pulao", "veg", True, 2, [], 220, 15, 4.4),
        ("Egg Dum Biryani", "nonveg", False, 3, ["egg", "dairy"], 250, 18, 4.5),
        ("Chicken 65 Biryani", "nonveg", False, 5, ["dairy"], 335, 20, 4.7),
        ("Kaju Paneer Biryani", "veg", False, 3, ["dairy", "tree_nut"], 295, 18, 4.6),
    ],
    "South Indian": [
        ("Mysore Masala Dosa", "veg", False, 4, [], 180, 12, 4.7),
        ("Idli Sambar (Jain)", "veg", True, 2, [], 130, 10, 4.6),
        ("Ghee Roast Dosa", "veg", False, 2, ["dairy"], 195, 12, 4.6),
        ("Chicken Chettinad Roast", "nonveg", False, 5, [], 290, 18, 4.7),
        ("Rava Onion Masala Dosa", "veg", False, 3, [], 185, 12, 4.5),
        ("Medu Vada (3 pcs)", "veg", True, 2, [], 125, 10, 4.6),
        ("Pongal & Filter Coffee Combo", "veg", True, 1, ["dairy"], 165, 12, 4.5),
    ],
    "Healthy": [
        ("Mediterranean Quinoa Salad", "veg", True, 1, [], 240, 12, 4.6),
        ("Grilled Chicken Protein Bowl", "nonveg", False, 2, [], 310, 15, 4.7),
        ("Paneer & Avocado Salad", "veg", False, 1, ["dairy"], 275, 12, 4.5),
        ("Sprouts & Berry Power Bowl", "veg", True, 1, [], 210, 10, 4.5),
        ("Herb Roasted Chicken Salad", "nonveg", False, 2, [], 295, 15, 4.6),
        ("Tofu & Broccoli Stir-Fry Bowl", "veg", True, 2, ["soy"], 260, 14, 4.4),
        ("Greek Chickpea & Feta Salad", "veg", False, 1, ["dairy"], 245, 12, 4.5),
    ],
    "Seafood": [
        ("Coastal Fish Fry", "nonveg", False, 4, [], 340, 18, 4.7),
        ("Garlic Butter Prawns", "nonveg", False, 3, ["shellfish", "dairy"], 390, 18, 4.8),
        ("Malabar Veg Curry & Rice", "veg", True, 2, [], 240, 15, 4.4),
        ("Goan Crab Masala", "nonveg", False, 4, ["shellfish"], 420, 22, 4.7),
        ("Prawn Ghee Roast", "nonveg", False, 4, ["shellfish", "dairy"], 385, 18, 4.7),
        ("Apollo Fish Bites", "nonveg", False, 4, [], 330, 16, 4.6),
        ("Coastal Paneer & Coconut Curry", "veg", False, 2, ["dairy"], 270, 15, 4.5),
    ],
}

SUPPLEMENTAL_RESTAURANT_NAMES = {
    "North Indian": ["Tandoor Darbar", "Punjabi Haveli", "Royal North Kitchen", "Kesar Dhaba"],
    "Chinese": ["Wok & Noodle Express", "Dragon Bowl", "Szechuan Noodle House", "Hakka Street"],
    "Street Food": ["Chaat Bazaar", "Gully Bites", "Desi Street Tadka", "Bombay Chaat Co"],
    "Desserts": ["Sweet Cravings", "Cocoa & Cream", "Mithai Studio", "Royal Mithai", "Gulab & Saffron"],
    "Biryani": ["Nizam Biryani House", "Deccan Dum Biryani", "Shahi Handi Biryani"],
    "South Indian": ["Dakshin Tiffin", "Madras Cafe", "Udupi Sagar"],
    "Healthy": ["Green Bowl Kitchen", "FitPlate Salads", "FreshHarvest Bowls"],
    "Seafood": ["Coastal Catch", "Bayfront Seafood", "Malabar Coast"],
}

TARGET_MIN_OPEN_PER_CITY = {
    "North Indian": 4,
    "Chinese": 4,
    "Street Food": 4,
    "Desserts": 5,
    "Biryani": 3,
    "South Indian": 3,
    "Healthy": 3,
    "Seafood": 3,
}


def resolve_dataset_dir() -> Path:
    """Resolve the official dataset directory relative to backend/ or repo root."""
    settings = get_settings()
    candidates = [
        Path(settings.dataset_dir),
        Path(__file__).resolve().parents[2] / "1797832421911-twiggy_genie_v1" / "twiggy_genie_v1",
        Path.cwd() / "1797832421911-twiggy_genie_v1" / "twiggy_genie_v1",
    ]
    for candidate in candidates:
        if (candidate / "restaurants.json").exists() and (candidate / "dishes.json").exists():
            return candidate
    raise FileNotFoundError(
        "Official dataset files (restaurants.json, dishes.json) not found. "
        f"Searched: {[str(c) for c in candidates]}"
    )


def seed_database(
    db: Session,
    dataset_dir: Path | None = None,
    *,
    include_supplemental: bool = False,
) -> dict[str, int]:
    """Idempotently upsert 120 official restaurants and 3,000 official dishes preserving official IDs."""
    ds_dir = dataset_dir or resolve_dataset_dir()
    restaurants_data = json.loads((ds_dir / "restaurants.json").read_text(encoding="utf-8"))
    dishes_data = json.loads((ds_dir / "dishes.json").read_text(encoding="utf-8"))

    existing_restaurants = {r.id: r for r in db.query(Restaurant).all()}
    r_created = 0
    r_updated = 0

    for item in restaurants_data:
        rid = item["id"]
        if rid in existing_restaurants:
            r = existing_restaurants[rid]
            r.name = item["name"]
            r.city = item["city"]
            r.cuisine = item["cuisine"]
            r.description = item.get("description", "")
            r.lat = item.get("lat")
            r.lng = item.get("lng")
            r.rating = float(item.get("rating", 4.0))
            r.open_hours = item.get("open_hours", "10:00-23:00")
            r.is_open = bool(item.get("is_open", True))
            r.price_band = int(item.get("price_band", 2))
            r_updated += 1
        else:
            db.add(
                Restaurant(
                    id=rid,
                    name=item["name"],
                    city=item["city"],
                    cuisine=item["cuisine"],
                    description=item.get("description", ""),
                    lat=item.get("lat"),
                    lng=item.get("lng"),
                    rating=float(item.get("rating", 4.0)),
                    open_hours=item.get("open_hours", "10:00-23:00"),
                    is_open=bool(item.get("is_open", True)),
                    price_band=int(item.get("price_band", 2)),
                )
            )
            r_created += 1

    db.flush()

    existing_dishes = {d.id: d for d in db.query(Dish).all()}
    d_created = 0
    d_updated = 0

    for item in dishes_data:
        did = item["id"]
        price_paise = int(round(float(item["price"]) * 100))
        allergens = item.get("allergens")
        if allergens is not None:
            allergens = [str(a).strip().lower() for a in allergens if str(a).strip()]

        if did in existing_dishes:
            d = existing_dishes[did]
            d.restaurant_id = item["restaurant_id"]
            d.name = item["name"]
            d.veg_type = item["veg_type"]
            d.jain_friendly = bool(item.get("jain_friendly", False))
            d.spice_level = int(item.get("spice_level", 2))
            d.allergens = allergens
            d.price_paise = price_paise
            d.prep_minutes = int(item.get("prep_minutes", 15))
            d.rating = float(item.get("rating", 4.0))
            d_updated += 1
        else:
            db.add(
                Dish(
                    id=did,
                    restaurant_id=item["restaurant_id"],
                    name=item["name"],
                    veg_type=item["veg_type"],
                    jain_friendly=bool(item.get("jain_friendly", False)),
                    spice_level=int(item.get("spice_level", 2)),
                    allergens=allergens,
                    price_paise=price_paise,
                    prep_minutes=int(item.get("prep_minutes", 15)),
                    rating=float(item.get("rating", 4.0)),
                )
            )
            d_created += 1

    db.commit()

    # Ensure every city has target minimum open restaurants for each cuisine (only when supplemental enabled)
    supp_r = 0
    supp_d = 0
    if not include_supplemental:
        return {
            "restaurants_created": r_created,
            "restaurants_updated": r_updated,
            "dishes_created": d_created,
            "dishes_updated": d_updated,
        }

    r_seq = 121
    d_seq = 3001
    for city, (lat, lng) in CITY_DEFAULT_COORDS.items():
        for cuisine, menu_items in SUPPLEMENTAL_MENUS.items():
            existing_open_count = (
                db.query(Restaurant)
                .filter(
                    Restaurant.city == city,
                    Restaurant.cuisine == cuisine,
                    Restaurant.is_open.is_(True),
                )
                .count()
            )
            needed = max(0, TARGET_MIN_OPEN_PER_CITY.get(cuisine, 1) - existing_open_count)
            names = SUPPLEMENTAL_RESTAURANT_NAMES.get(cuisine, [f"{cuisine} Kitchen"])

            for idx in range(needed):
                while db.query(Restaurant).filter(Restaurant.id == f"R{r_seq:03d}").first():
                    r_seq += 1
                rid = f"R{r_seq:03d}"
                r_seq += 1
                brand = names[idx % len(names)]
                db.add(
                    Restaurant(
                        id=rid,
                        name=f"{brand} – {city}",
                        city=city,
                        cuisine=cuisine,
                        description=f"Authentic {cuisine} favourites in {city}, freshly prepared.",
                        lat=lat + (idx * 0.008),
                        lng=lng + (idx * 0.008),
                        rating=round(4.4 + (idx % 4) * 0.1, 1),
                        open_hours="00:00-23:59",
                        is_open=True,
                        price_band=2,
                        data_source="supplemental",
                    )
                )
                supp_r += 1
                db.flush()

                for name, veg_type, jain, spice, allergens, price_rs, prep, rating in menu_items:
                    while db.query(Dish).filter(Dish.id == f"D{d_seq:04d}").first():
                        d_seq += 1
                    did = f"D{d_seq:04d}"
                    d_seq += 1
                    db.add(
                        Dish(
                            id=did,
                            restaurant_id=rid,
                            name=name,
                            veg_type=veg_type,
                            jain_friendly=jain,
                            spice_level=spice,
                            allergens=allergens,
                            price_paise=(price_rs + idx * 10) * 100,
                            prep_minutes=prep,
                            rating=rating,
                            data_source="supplemental",
                        )
                    )
                    supp_d += 1

    # Ensure all supplemental restaurants (R121+) have 24x7 hours and all 7 dishes from their cuisine template
    for r in db.query(Restaurant).all():
        if r.id.startswith("R") and r.id[1:].isdigit() and int(r.id[1:]) > 120:
            r.open_hours = "00:00-23:59"
            menu_items = SUPPLEMENTAL_MENUS.get(r.cuisine)
            if not menu_items:
                continue
            existing_names = {d.name for d in db.query(Dish).filter(Dish.restaurant_id == r.id).all()}
            for name, veg_type, jain, spice, allergens, price_rs, prep, rating in menu_items:
                if name in existing_names:
                    continue
                while db.query(Dish).filter(Dish.id == f"D{d_seq:04d}").first():
                    d_seq += 1
                did = f"D{d_seq:04d}"
                d_seq += 1
                db.add(
                    Dish(
                        id=did,
                        restaurant_id=r.id,
                        name=name,
                        veg_type=veg_type,
                        jain_friendly=jain,
                        spice_level=spice,
                        allergens=allergens,
                        price_paise=price_rs * 100,
                        prep_minutes=prep,
                        rating=rating,
                        data_source="supplemental",
                    )
                )
                supp_d += 1

    if supp_r or supp_d:
        db.commit()

    return {
        "restaurants_created": r_created + supp_r,
        "restaurants_updated": r_updated,
        "dishes_created": d_created + supp_d,
        "dishes_updated": d_updated,
    }


def main() -> None:
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns()
    include_supp = os.getenv("SEED_SUPPLEMENTAL", "true").strip().lower() in ("1", "true", "yes")
    with SessionLocal() as db:
        stats = seed_database(db, include_supplemental=include_supp)
        print(f"Seed complete (include_supplemental={include_supp}): {stats}")


if __name__ == "__main__":
    main()
