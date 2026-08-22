"""
MuleGuard Dataset Diagnostic
----------------------------
Inspects synthetic normal vs mule behavior.

IMPORTANT:
Labels are used ONLY for diagnosis/evaluation.
They are NOT used by the ML model.
"""

import os
import pandas as pd
import numpy as np
import psycopg
from dotenv import load_dotenv

load_dotenv()

DB_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/muleguard"
)


def load_data():
    with psycopg.connect(DB_URL) as conn:

        accounts = pd.read_sql(
            """
            SELECT id, name, type
            FROM accounts
            """,
            conn
        )

        transactions = pd.read_sql(
            """
            SELECT
                id,
                from_account,
                to_account,
                amount,
                timestamp,
                is_fraud_label
            FROM transactions
            """,
            conn
        )

    transactions["timestamp"] = pd.to_datetime(
        transactions["timestamp"],
        utc=True
    )

    transactions["amount"] = transactions["amount"].astype(float)

    return accounts, transactions


def extract_features(accounts, tx):
    rows = []

    for _, account in accounts.iterrows():

        aid = account["id"]

        incoming = tx[tx["to_account"] == aid]
        outgoing = tx[tx["from_account"] == aid]

        total_in = incoming["amount"].sum()
        total_out = outgoing["amount"].sum()

        cnt_in = len(incoming)
        cnt_out = len(outgoing)

        unique_senders = incoming["from_account"].nunique()
        unique_receivers = outgoing["to_account"].nunique()

        all_tx = pd.concat(
            [incoming, outgoing],
            ignore_index=True
        )

        if len(all_tx) > 0:

            avg_amount = all_tx["amount"].mean()
            max_amount = all_tx["amount"].max()

            amount_median = all_tx["amount"].median()

            if amount_median > 0:
                max_median_ratio = max_amount / amount_median
            else:
                max_median_ratio = 0

            first_time = all_tx["timestamp"].min()
            last_time = all_tx["timestamp"].max()

            duration_hours = (
                last_time - first_time
            ).total_seconds() / 3600

            duration_hours = max(duration_hours, 0.01)

            velocity = len(all_tx) / duration_hours

        else:

            avg_amount = 0
            max_amount = 0
            amount_median = 0
            max_median_ratio = 0
            duration_hours = 0
            velocity = 0

        tx_count = cnt_in + cnt_out

        if total_out > 0:
            inflow_outflow_ratio = total_in / total_out
        else:
            inflow_outflow_ratio = 0

        if total_in > 0:
            outflow_fraction = total_out / total_in
        else:
            outflow_fraction = 0

        counterparty_count = (
            unique_senders +
            unique_receivers
        )

        # ------------------------------------------------
        # Short-window transaction analysis
        # ------------------------------------------------

        short_window_max = 0
        short_window_velocity = 0

        if len(all_tx) >= 2:

            times = all_tx["timestamp"].sort_values()

            left = 0

            for right in range(len(times)):

                while (
                    times.iloc[right] -
                    times.iloc[left]
                ).total_seconds() > 600:

                    left += 1

                count = right - left + 1

                if count > short_window_max:
                    short_window_max = count

        if short_window_max > 0:
            short_window_velocity = short_window_max / (10 / 60)

        # ------------------------------------------------
        # Rapid drain detection
        # ------------------------------------------------

        drain_ratio = 0
        drain_time_minutes = None

        if not incoming.empty and not outgoing.empty:

            outgoing_sorted = outgoing.sort_values("timestamp")

            for _, inc in incoming.iterrows():

                inc_time = inc["timestamp"]
                inc_amount = inc["amount"]

                window_end = (
                    inc_time +
                    pd.Timedelta(minutes=30)
                )

                following_out = outgoing_sorted[
                    (outgoing_sorted["timestamp"] > inc_time) &
                    (outgoing_sorted["timestamp"] <= window_end)
                ]

                if not following_out.empty:

                    drained = following_out["amount"].sum()

                    ratio = drained / inc_amount

                    if ratio > drain_ratio:

                        drain_ratio = ratio

                        last_out_time = (
                            following_out["timestamp"].max()
                        )

                        drain_time_minutes = (
                            last_out_time - inc_time
                        ).total_seconds() / 60

        # ------------------------------------------------
        # Label ONLY for analysis
        # ------------------------------------------------

        label = 1 if aid.startswith("M") else 0

        rows.append({

            "account_id": aid,

            "label": label,

            "total_in": total_in,
            "total_out": total_out,

            "cnt_in": cnt_in,
            "cnt_out": cnt_out,

            "unique_senders": unique_senders,
            "unique_receivers": unique_receivers,

            "avg_amount": avg_amount,
            "max_amount": max_amount,
            "amount_median": amount_median,
            "max_median_ratio": max_median_ratio,

            "tx_count": tx_count,

            "inflow_outflow_ratio": inflow_outflow_ratio,
            "outflow_fraction": outflow_fraction,

            "counterparty_count": counterparty_count,

            "activity_duration_hours": duration_hours,
            "velocity_per_hour": velocity,

            "short_window_max_tx": short_window_max,
            "short_window_velocity": short_window_velocity,

            "drain_ratio_30m": drain_ratio,
            "drain_time_minutes": (
                drain_time_minutes
                if drain_time_minutes is not None
                else -1
            )
        })

    return pd.DataFrame(rows)


def print_distribution(df):

    print("\n")
    print("=" * 80)
    print("FEATURE DISTRIBUTION: NORMAL vs MULE")
    print("=" * 80)

    normal = df[df["label"] == 0]
    mule = df[df["label"] == 1]

    print(f"\nNormal accounts : {len(normal)}")
    print(f"Mule accounts   : {len(mule)}")

    features = [
        "total_in",
        "total_out",
        "cnt_in",
        "cnt_out",
        "unique_senders",
        "unique_receivers",
        "avg_amount",
        "max_amount",
        "max_median_ratio",
        "tx_count",
        "inflow_outflow_ratio",
        "outflow_fraction",
        "counterparty_count",
        "velocity_per_hour",
        "short_window_max_tx",
        "short_window_velocity",
        "drain_ratio_30m",
        "drain_time_minutes"
    ]

    for feature in features:

        n = normal[feature]
        m = mule[feature]

        print("\n" + "-" * 80)
        print(feature)

        print(
            f"  NORMAL : "
            f"median={n.median():.2f} "
            f"p90={n.quantile(.90):.2f} "
            f"p95={n.quantile(.95):.2f} "
            f"max={n.max():.2f}"
        )

        print(
            f"  MULE   : "
            f"median={m.median():.2f} "
            f"p90={m.quantile(.90):.2f} "
            f"p95={m.quantile(.95):.2f} "
            f"max={m.max():.2f}"
        )


def print_mule_accounts(df):

    print("\n")
    print("=" * 80)
    print("ALL SYNTHETIC MULE ACCOUNTS")
    print("=" * 80)

    mule = df[df["label"] == 1].copy()

    columns = [
        "account_id",
        "cnt_in",
        "cnt_out",
        "unique_senders",
        "unique_receivers",
        "tx_count",
        "velocity_per_hour",
        "short_window_max_tx",
        "drain_ratio_30m",
        "drain_time_minutes"
    ]

    print(
        mule[columns]
        .sort_values("account_id")
        .to_string(index=False)
    )


def print_top_separating_features(df):

    print("\n")
    print("=" * 80)
    print("FEATURE SEPARATION")
    print("=" * 80)

    normal = df[df["label"] == 0]
    mule = df[df["label"] == 1]

    results = []

    features = [
        c for c in df.columns
        if c not in ["account_id", "label"]
    ]

    for feature in features:

        n_median = normal[feature].median()
        m_median = mule[feature].median()

        n_std = normal[feature].std()

        if n_std == 0 or pd.isna(n_std):
            separation = 0
        else:
            separation = abs(m_median - n_median) / n_std

        results.append(
            (
                feature,
                separation,
                n_median,
                m_median
            )
        )

    result_df = pd.DataFrame(
        results,
        columns=[
            "feature",
            "separation",
            "normal_median",
            "mule_median"
        ]
    )

    result_df = result_df.sort_values(
        "separation",
        ascending=False
    )

    print(
        result_df.head(15).to_string(
            index=False,
            formatters={
                "separation": "{:.2f}".format,
                "normal_median": "{:.2f}".format,
                "mule_median": "{:.2f}".format
            }
        )
    )


def main():

    print("=" * 80)
    print("MULEGUARD DATASET DIAGNOSTIC")
    print("=" * 80)

    accounts, tx = load_data()

    print(f"\nAccounts loaded     : {len(accounts)}")
    print(f"Transactions loaded : {len(tx)}")

    print(
        f"Fraud-labelled transactions: "
        f"{tx['is_fraud_label'].sum()}"
    )

    df = extract_features(accounts, tx)

    output_path = os.path.join(
        os.path.dirname(__file__),
        "..",
        "data",
        "processed",
        "diagnostic_features.csv"
    )

    os.makedirs(
        os.path.dirname(output_path),
        exist_ok=True
    )

    df.to_csv(
        output_path,
        index=False
    )

    print(
        f"\nDiagnostic features saved to:\n"
        f"{os.path.abspath(output_path)}"
    )

    print_distribution(df)

    print_mule_accounts(df)

    print_top_separating_features(df)

    print("\n")
    print("=" * 80)
    print("DIAGNOSTIC COMPLETE")
    print("=" * 80)


if __name__ == "__main__":
    main()