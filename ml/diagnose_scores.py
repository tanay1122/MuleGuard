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

        print("=" * 70)
        print("MuleGuard SCORE DIAGNOSTICS")
        print("=" * 70)

        print("\n1. SCORE DISTRIBUTIONS")
        print("-" * 70)

        cur.execute("""
            SELECT
                MIN(ml_score),
                AVG(ml_score),
                MAX(ml_score),
                MIN(rule_score),
                AVG(rule_score),
                MAX(rule_score),
                MIN(graph_score),
                AVG(graph_score),
                MAX(graph_score)
            FROM risk_scores
        """)

        r = cur.fetchone()

        print(f"ML    : min={r[0]:.2f}, mean={r[1]:.2f}, max={r[2]:.2f}")
        print(f"Rules : min={r[3]:.2f}, mean={r[4]:.2f}, max={r[5]:.2f}")
        print(f"Graph : min={r[6]:.2f}, mean={r[7]:.2f}, max={r[8]:.2f}")

        print("\n2. RULE SCORE DISTRIBUTION")
        print("-" * 70)

        cur.execute("""
            SELECT rule_score, COUNT(*)
            FROM risk_scores
            GROUP BY rule_score
            ORDER BY rule_score DESC
        """)

        for score, count in cur.fetchall():
            print(f"{score:6.2f} : {count}")

        print("\n3. GRAPH SCORE DISTRIBUTION")
        print("-" * 70)

        cur.execute("""
            SELECT
                CASE
                    WHEN graph_score >= 75 THEN '75-100'
                    WHEN graph_score >= 50 THEN '50-74'
                    WHEN graph_score >= 25 THEN '25-49'
                    ELSE '0-24'
                END AS bucket,
                COUNT(*)
            FROM risk_scores
            GROUP BY bucket
            ORDER BY bucket
        """)

        for bucket, count in cur.fetchall():
            print(f"{bucket:8} : {count}")

        print("\n4. HIGH ML ACCOUNTS THAT BECAME LOW RISK")
        print("-" * 70)

        cur.execute("""
            SELECT
                account_id,
                ml_score,
                rule_score,
                graph_score,
                final_score,
                risk_level
            FROM risk_scores
            WHERE ml_score >= 90
              AND risk_level = 'LOW'
            ORDER BY ml_score DESC
        """)

        rows = cur.fetchall()

        if rows:
            for row in rows:
                print(row)
        else:
            print("None")

        print("\n5. TOP 25 BY ML SCORE")
        print("-" * 70)

        cur.execute("""
            SELECT
                account_id,
                ml_score,
                rule_score,
                graph_score,
                final_score,
                risk_level
            FROM risk_scores
            ORDER BY ml_score DESC
            LIMIT 25
        """)

        for row in cur.fetchall():
            print(row)

        print("\n6. TOP 25 BY FINAL SCORE")
        print("-" * 70)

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
            LIMIT 25
        """)

        for row in cur.fetchall():
            print(row)

