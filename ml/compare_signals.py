import os
import psycopg
import pandas as pd
from dotenv import load_dotenv

load_dotenv()

DB_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/muleguard"
)

TOP_K = 25


def precision_at_k(df, score_col):
    top = df.sort_values(score_col, ascending=False).head(TOP_K)
    return int(top["is_mule"].sum()), float(top["is_mule"].mean() * 100)


def recall_at_k(df, score_col, total_mules):
    top = df.sort_values(score_col, ascending=False).head(TOP_K)
    return float(top["is_mule"].sum() / total_mules * 100)


def main():

    with psycopg.connect(DB_URL) as conn:

        df = pd.read_sql("""
            SELECT
                rs.account_id,
                rs.ml_score,
                rs.rule_score,
                rs.graph_score,
                a.id
            FROM risk_scores rs
            JOIN accounts a
                ON rs.account_id = a.id
        """, conn)

    # Synthetic labels are used ONLY for diagnostics.
    df["is_mule"] = df["account_id"].str.startswith("M")

    total_mules = int(df["is_mule"].sum())

    print("=" * 70)
    print("MuleGuard SIGNAL COMPARISON")
    print("=" * 70)

    print(f"\nAccounts: {len(df)}")
    print(f"Synthetic mule accounts: {total_mules}")
    print(f"Evaluation: Precision@{TOP_K} and Recall@{TOP_K}")

    signals = [
        ("ML", "ml_score"),
        ("RULES", "rule_score"),
        ("GRAPH", "graph_score"),
    ]

    results = []

    for name, column in signals:

        tp, precision = precision_at_k(df, column)
        recall = recall_at_k(df, column, total_mules)

        results.append({
            "SIGNAL": name,
            f"MULES_TOP_{TOP_K}": tp,
            "PRECISION_%": precision,
            "RECALL_%": recall,
        })

    result_df = pd.DataFrame(results)

    print("\n" + "-" * 70)
    print(result_df.to_string(index=False, float_format=lambda x: f"{x:.1f}"))

    print("\n" + "=" * 70)
    print("TOP 25 BY EACH SIGNAL")
    print("=" * 70)

    for name, column in signals:

        print(f"\n{'-' * 70}")
        print(f"{name}")
        print(f"{'-' * 70}")

        top = df.sort_values(column, ascending=False).head(TOP_K).copy()

        display = top[
            [
                "account_id",
                "ml_score",
                "rule_score",
                "graph_score",
                "is_mule"
            ]
        ]

        print(display.to_string(index=False))

    print("\n" + "=" * 70)
    print("MULE AVERAGES")
    print("=" * 70)

    mule_df = df[df["is_mule"]]
    normal_df = df[~df["is_mule"]]

    for name, column in signals:

        mule_mean = mule_df[column].mean()
        normal_mean = normal_df[column].mean()

        separation = mule_mean - normal_mean

        print(
            f"{name:<7} "
            f"Mule mean={mule_mean:6.2f} | "
            f"Normal mean={normal_mean:6.2f} | "
            f"Separation={separation:6.2f}"
        )

    print("\n" + "=" * 70)
    print("INTERPRETATION")
    print("=" * 70)

    best = result_df.sort_values("PRECISION_%", ascending=False).iloc[0]

    print(
        f"\nBest standalone signal by Precision@{TOP_K}: "
        f"{best['SIGNAL']} ({best['PRECISION_%']:.1f}%)"
    )

    print(
        "\nIMPORTANT: synthetic mule labels are used only for "
        "post-hoc evaluation, never for model training."
    )


if __name__ == "__main__":
    main()