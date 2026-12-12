import time

from app.seeds.perf_seed import seed_performance_dataset

async def test_catalog_and_pricing_under_300ms_with_1000_services_and_10000_orders(client, db_session):
    counts = await seed_performance_dataset(db_session, target_services=1000, target_orders=10000)
    assert counts["services"] >= 1000
    assert counts["orders"] >= 10000

    await client.get("/api/v1/catalog/services?page=1&page_size=20")
    await client.post(
        "/api/v1/pricing/calculate",
        json={"service_slug": "credits-farming", "configuration": {"credits_millions": 25, "wn8_tier": "unicum"}},
    )

    t0 = time.perf_counter()
    r_cat = await client.get("/api/v1/catalog/services?page=1&page_size=20")
    cat_ms = (time.perf_counter() - t0) * 1000.0
    assert r_cat.status_code == 200
    assert r_cat.json()["total"] >= 1000
    assert cat_ms < 300.0, f"Catalog endpoint took {cat_ms:.2f} ms (>= 300 ms)"

    t1 = time.perf_counter()
    r_prc = await client.post(
        "/api/v1/pricing/calculate",
        json={"service_slug": "credits-farming", "configuration": {"credits_millions": 25, "wn8_tier": "unicum"}},
    )
    prc_ms = (time.perf_counter() - t1) * 1000.0
    assert r_prc.status_code == 200
    assert r_prc.json()["total_price_cents"] == 15625
    assert prc_ms < 300.0, f"Pricing endpoint took {prc_ms:.2f} ms (>= 300 ms)"
