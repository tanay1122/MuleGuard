import os
import psycopg
import pandas as pd
from dotenv import load_dotenv

load_dotenv()

DB_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/muleguard"
)

IDS = [
    "M0001",
    "M0002",
    "M0003",
    "M0004",
    "M0005",
    "M0010",
    "C0073",
    "C0244",
    "C0231",
]

with psycopg.connect(DB_URL) as conn:

    scores = pd.read_sql(
        """
        SELECT
            account_id,
            ml_score,
            rule_score,
            graph_score,
            final_score,
            risk_level
        FROM risk_scores
        WHERE account_id = ANY(%s)
        ORDER BY final_score DESC
        """,
        conn,
        params=(IDS,)
    )

    df = pd.read_sql(
        """
        SELECT *
        FROM account_features
        WHERE account_id = ANY(%s)
        ORDER BY account_id
        """,
        conn,
        params=(IDS,)
    )

print("=" * 80)
print("MuleGuard ACCOUNT INSPECTION")
print("=" * 80)

print("\nRISK SCORES")
print("-" * 80)
print(scores.to_string(index=False))

print("\nACCOUNT FEATURES")
print("-" * 80)
print(df.to_string(index=False))