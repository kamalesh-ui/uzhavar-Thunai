"""
Zero-cost distance & transport cost estimator using approximate Tamil Nadu district
coordinates and the Haversine formula with a road-winding factor.

NOTE: All returned distances and costs are estimates only, not exact carrier quotes.
"""

import math

# Approximate district headquarters latitude/longitude for all 38 Tamil Nadu districts
TAMIL_NADU_DISTRICT_COORDS: dict[str, tuple[float, float]] = {
    "ariyalur": (11.1401, 79.0786),
    "chengalpattu": (12.6921, 79.9765),
    "chennai": (13.0827, 80.2707),
    "coimbatore": (11.0168, 76.9558),
    "cuddalore": (11.7480, 79.7714),
    "dharmapuri": (12.1211, 78.1582),
    "dindigul": (10.3673, 77.9803),
    "erode": (11.3410, 77.7172),
    "kallakurichi": (11.7384, 78.9639),
    "kanchipuram": (12.8342, 79.7036),
    "kanyakumari": (8.0883, 77.5385),
    "karur": (10.9601, 78.0766),
    "krishnagiri": (12.5186, 78.2137),
    "madurai": (9.9252, 78.1198),
    "mayiladuthurai": (11.1018, 79.6520),
    "nagapattinam": (10.7672, 79.8449),
    "namakkal": (11.2189, 78.1674),
    "nilgiris": (11.4102, 76.6950),
    "perambalur": (11.2342, 78.8807),
    "pudukkottai": (10.3833, 78.8001),
    "ramanathapuram": (9.3639, 78.8395),
    "ranipet": (12.9277, 79.3193),
    "salem": (11.6643, 78.1460),
    "sivaganga": (9.8433, 78.4809),
    "tenkasi": (8.9594, 77.3161),
    "thanjavur": (10.7870, 79.1378),
    "theni": (10.0104, 77.4768),
    "thoothukudi": (8.7642, 78.1348),
    "tiruchirappalli": (10.7905, 78.7047),
    "tirunelveli": (8.7139, 77.7567),
    "tirupattur": (12.4950, 78.5678),
    "tiruppur": (11.1085, 77.3411),
    "tiruvallur": (13.1430, 79.9089),
    "tiruvannamalai": (12.2253, 79.0747),
    "tiruvarur": (10.7661, 79.6344),
    "vellore": (12.9165, 79.1325),
    "viluppuram": (11.9401, 79.4861),
    "virudhunagar": (9.5680, 77.9624),
}

# Common spelling aliases from government APIs
_ALIASES = {
    "trichy": "tiruchirappalli",
    "tiruchi": "tiruchirappalli",
    "thiruchirappalli": "tiruchirappalli",
    "tuticorin": "thoothukudi",
    "villupuram": "viluppuram",
    "sivagangai": "sivaganga",
    "the nilgiris": "nilgiris",
    "ooty": "nilgiris",
    "nagercoil": "kanyakumari",
    "kannyakumari": "kanyakumari",
    "kanniyakumari": "kanyakumari",
    "tirupur": "tiruppur",
    "thiruppur": "tiruppur",
    "thirupur": "tiruppur",
    "thiruvallur": "tiruvallur",
    "thiruvarur": "tiruvarur",
    "thiruvannamalai": "tiruvannamalai",
    "kancheepuram": "kanchipuram",
    "vellore dist": "vellore",
}

ROAD_FACTOR = 1.25
SAME_DISTRICT_DEFAULT_KM = 10.0
DEFAULT_RATE_PER_KM_PER_TON = 25.0
MIN_LOCAL_TRIP_COST = 150.0


def _lookup_coords(district: str | None) -> tuple[float, float] | None:
    if not district:
        return None
    key = district.strip().lower()
    key = _ALIASES.get(key, key)
    return TAMIL_NADU_DISTRICT_COORDS.get(key)


def estimate_road_distance_km(
    origin_district: str | None, destination_district: str | None
) -> float | None:
    """Return estimated road distance (km) between two Tamil Nadu districts."""
    if not origin_district or not destination_district:
        return None
    o_key = _ALIASES.get(origin_district.strip().lower(), origin_district.strip().lower())
    d_key = _ALIASES.get(destination_district.strip().lower(), destination_district.strip().lower())
    if o_key == d_key and o_key in TAMIL_NADU_DISTRICT_COORDS:
        return SAME_DISTRICT_DEFAULT_KM

    c1 = TAMIL_NADU_DISTRICT_COORDS.get(o_key)
    c2 = TAMIL_NADU_DISTRICT_COORDS.get(d_key)
    if not c1 or not c2:
        return None

    lat1, lon1 = math.radians(c1[0]), math.radians(c1[1])
    lat2, lon2 = math.radians(c2[0]), math.radians(c2[1])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    straight_km = 6371.0 * 2 * math.asin(math.sqrt(a))
    return round(straight_km * ROAD_FACTOR, 1)


def estimate_transport_cost(
    distance_km: float | None,
    quantity_kg: float,
    rate_per_km_per_ton: float = DEFAULT_RATE_PER_KM_PER_TON,
) -> float | None:
    """Estimate transport cost (₹) from distance and load weight."""
    if distance_km is None or quantity_kg <= 0:
        return None
    tons = max(quantity_kg / 1000.0, 0.5)  # Minimum half-ton mini-truck equivalent
    raw = distance_km * tons * rate_per_km_per_ton
    return round(max(raw, MIN_LOCAL_TRIP_COST), 0)
