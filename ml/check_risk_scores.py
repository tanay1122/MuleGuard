import os
import psycopg
from dotenv import load_dotenv

load_dotenv()

DB_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/muleguard"
)

with psycopg.connect(DB_URL) as conn:
    with conn.cursor() as cur:

        print("=" * 60)
        print("RISK SCORES DATABASE CHECK")
        print("=" * 60)

        cur.execute("SELECT COUNT(*) FROM risk_scores")
        print("\nTotal risk scores:", cur.fetchone()[0])

        print("\nTOP 15 HIGHEST RISK:")
        cur.execute("""
            SELECT
                account_id,
                ml_score,
                rule_score,
                graph_score,
                final_score,
                risk_level
            FROM risk_scores
            ORDER BY final_score DESC
            LIMIT 15
        """)

        for row in cur.fetchall():
            print(row)

        print("\nRISK LEVEL DISTRIBUTION:")
        cur.execute("""
            SELECT risk_level, COUNT(*)
            FROM risk_scores
            GROUP BY risk_level
            ORDER BY
                CASE risk_level
                    WHEN 'HIGH' THEN 1
                    WHEN 'MEDIUM' THEN 2
                    WHEN 'LOW' THEN 3
                END
        """)

        for row in cur.fetchall():
            print(row)

        print("\nSELECTED MULE ACCOUNTS:")
        cur.execute("""
            SELECT
                account_id,
                ml_score,
                rule_score,
                graph_score,
                final_score,
                risk_level
            FROM risk_scores
            WHERE account_id IN (
                'M0001',
                'M0003',
                'M0004',
                'M0008',
                'M0009',
                'M0010'
            )
            ORDER BY final_score DESC
        """)

        for row in cur.fetchall():
            print(row)
