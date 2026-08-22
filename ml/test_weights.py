import os
import psycopg
import pandas as pd
from dotenv import load_dotenv

load_dotenv()

DB_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/muleguard"
)

with psycopg.connect(DB_URL) as conn:
    df = pd.read_sql("""
        SELECT account_id, ml_score, rule_score, graph_score
        FROM risk_scores
    """, conn)

    accounts = pd.read_sql("""
        SELECT id FROM accounts
    """, conn)

mule_ids = set(
    accounts.loc[
        accounts["id"].str.startswith("M"),
        "id"
    ]
)

df["is_mule"] = df["account_id"].isin(mule_ids)

weights = [
    (1.00, 0.00, 0.00),
    (0.90, 0.10, 0.00),
    (0.85, 0.15, 0.00),
    (0.80, 0.20, 0.00),
    (0.75, 0.25, 0.00),
    (0.70, 0.30, 0.00),
    (0.90, 0.05, 0.05),
    (0.85, 0.10, 0.05),
    (0.80, 0.15, 0.05),
    (0.80, 0.10, 0.10),
    (0.75, 0.15, 0.10),
    (0.70, 0.20, 0.10),
    (0.65, 0.25, 0.10),
    (0.60, 0.30, 0.10),
]

results = []

for ml, rule, graph in weights:

    df["final"] = (
        df["ml_score"] * ml
        + df["rule_score"] * rule
        + df["graph_score"] * graph
    )

    top25 = df.nlargest(25, "final")
    mules = int(top25["is_mule"].sum())

    results.append({
        "ML": ml,
        "RULE": rule,
        "GRAPH": graph,
        "MULES_TOP25": mules,
        "PRECISION_%": mules / 25 * 100
    })

result = pd.DataFrame(results).sort_values(
    ["MULES_TOP25", "PRECISION_%"],
    ascending=False
)

print("=" * 70)
print("MuleGuard WEIGHT VALIDATION")
print("=" * 70)

print(result.to_string(index=False))

best = result.iloc[0]

print("\n" + "=" * 70)
print("BEST WEIGHTS")
print("=" * 70)

print(
    f"ML    = {best['ML']:.2f}\n"
    f"Rules = {best['RULE']:.2f}\n"
    f"Graph = {best['GRAPH']:.2f}"
)

print(
    f"\nMules in top-25: "
    f"{int(best['MULES_TOP25'])}/25"
)

print(
    f"Precision@25: "
    f"{best['PRECISION_%']:.1f}%"
)

ml = best["ML"]
rule = best["RULE"]
graph = best["GRAPH"]

df["final"] = (
    df["ml_score"] * ml
    + df["rule_score"] * rule
    + df["graph_score"] * graph
)

print("\nTOP 25 WITH BEST WEIGHTS")
print("-" * 70)

print(
    df.nlargest(25, "final")[
        [
            "account_id",
            "ml_score",
            "rule_score",
            "graph_score",
            "final",
            "is_mule"
        ]
    ].to_string(index=False)
)
