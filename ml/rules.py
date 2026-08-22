"""
MuleGuard behavioral rule engine.

Rules focus on explainable transaction behavior:
- concentrated fan-in
- rapid transaction velocity
- short-lived account activity
- receive-only / funnel behavior
- rapid redistribution
- amount anomalies

Scores are heuristic signals, not probabilities.
"""

import pandas as pd


THRESHOLDS = {
    "FAN_IN_COUNT": 15,
    "FAN_OUT_COUNT": 12,

    "VELOCITY": 1.0,

    "SHORT_DURATION_HOURS": 10.0,

    "RECEIVE_ONLY_FAN_IN": 10,
    "RECEIVE_ONLY_RATIO": 5.0,

    "RAPID_DRAIN_RATIO_LOW": 0.85,
    "RAPID_DRAIN_RATIO_HIGH": 1.05,

    "HIGH_TX_COUNT": 30,

    "MAX_AMOUNT_FACTOR": 2.5,

    "COUNTERPARTY_EXPLOSION": 20,
}


def evaluate_rules(df):
    """
    Input:
        features DataFrame, one row per account.

    Output:
        DataFrame containing:
            account_id
            rule_score
            triggered_rules
            reasons
    """

    results = []

    for _, row in df.iterrows():

        triggered = []
        score = 0
        reasons = []

        fan_in = int(row["unique_senders"])
        fan_out = int(row["unique_receivers"])
        velocity = float(row["velocity_per_hour"])
        duration = float(row["activity_duration_hours"])
        total_in = float(row["total_in"])
        total_out = float(row["total_out"])
        ratio = float(row["inflow_outflow_ratio"])
        tx_count = int(row["tx_count"])
        avg_amount = float(row["avg_amount"])
        max_amount = float(row["max_amount"])

        # =====================================================
        # RULE 1: HIGH FAN-IN
        # =====================================================

        if fan_in > THRESHOLDS["FAN_IN_COUNT"]:

            triggered.append("HIGH_FAN_IN")
            score += 15

            reasons.append(
                f"Received funds from {fan_in} unique accounts "
                f"(threshold {THRESHOLDS['FAN_IN_COUNT']}) - possible funnel behavior."
            )

        # =====================================================
        # RULE 2: HIGH VELOCITY
        # =====================================================

        if velocity > THRESHOLDS["VELOCITY"]:

            triggered.append("HIGH_VELOCITY")
            score += 20

            reasons.append(
                f"High transaction velocity: "
                f"{velocity:.2f} transactions/hour "
                f"(threshold {THRESHOLDS['VELOCITY']})."
            )

        # =====================================================
        # RULE 3: SHORT ACTIVITY WINDOW
        # =====================================================

        if (
            duration <= THRESHOLDS["SHORT_DURATION_HOURS"]
            and tx_count >= 10
        ):

            triggered.append("SHORT_ACTIVITY_WINDOW")
            score += 15

            reasons.append(
                f"Account performed {tx_count} transactions "
                f"within only {duration:.2f} hours."
            )

        # =====================================================
        # RULE 4: RECEIVE-ONLY / FUNNEL ACCOUNT
        # =====================================================

        if (
            fan_in >= THRESHOLDS["RECEIVE_ONLY_FAN_IN"]
            and fan_out == 0
            and total_in > 5000
        ):

            triggered.append("RECEIVE_ONLY_FUNNEL")
            score += 30

            reasons.append(
                f"Received {total_in:.0f} total funds from "
                f"{fan_in} unique accounts with no outgoing transfers."
            )

        # =====================================================
        # RULE 5: HIGH FAN-IN + LOW FAN-OUT
        # =====================================================

        elif (
            fan_in >= THRESHOLDS["RECEIVE_ONLY_FAN_IN"]
            and fan_out <= 2
            and total_in > 5000
        ):

            triggered.append("HIGH_INFLOW_LOW_OUTFLOW")
            score += 20

            reasons.append(
                f"High inflow concentration: {fan_in} senders "
                f"but only {fan_out} receivers."
            )

        # =====================================================
        # RULE 6: RAPID DRAIN / REDISTRIBUTION
        # =====================================================

        if (
            total_in > 8000
            and total_out > 0
            and velocity > 0.5
            and THRESHOLDS["RAPID_DRAIN_RATIO_LOW"]
            <= ratio
            <= THRESHOLDS["RAPID_DRAIN_RATIO_HIGH"]
        ):

            triggered.append("RAPID_DRAIN")
            score += 25

            pct = min(
                (total_out / total_in) * 100
                if total_in > 0
                else 0,
                100,
            )

            reasons.append(
                f"Moved approximately {pct:.0f}% of incoming "
                f"funds while maintaining high transaction velocity."
            )

        # =====================================================
        # RULE 7: HIGH FAN-IN + HIGH VELOCITY
        # =====================================================

        if (
            fan_in >= THRESHOLDS["FAN_IN_COUNT"]
            and velocity > 2
        ):

            triggered.append("CONCENTRATED_HIGH_VELOCITY_INFLOW")
            score += 15

            reasons.append(
                f"High-volume inflow pattern: {fan_in} unique senders "
                f"combined with {velocity:.2f} transactions/hour."
            )

        # =====================================================
        # RULE 8: HIGH TRANSACTION COUNT
        # =====================================================

        if tx_count > THRESHOLDS["HIGH_TX_COUNT"]:

            triggered.append("HIGH_TX_COUNT")
            score += 5

            reasons.append(
                f"High transaction count: {tx_count} transactions."
            )

        # =====================================================
        # RULE 9: AMOUNT SPIKE
        # =====================================================

        if (
            avg_amount > 0
            and max_amount
            > THRESHOLDS["MAX_AMOUNT_FACTOR"] * avg_amount
            and max_amount > 5000
        ):

            triggered.append("AMOUNT_SPIKE")
            score += 5

            reasons.append(
                f"Large transaction deviation: "
                f"maximum {max_amount:.0f} vs average {avg_amount:.0f}."
            )

        # =====================================================
        # RULE 10: GENERIC COUNTERPARTY EXPLOSION
        # =====================================================
        #
        # Keep this as a weak signal because the diagnostics
        # showed that it produces false positives.

        total_cp = fan_in + fan_out

        if total_cp > THRESHOLDS["COUNTERPARTY_EXPLOSION"]:

            triggered.append("COUNTERPARTY_EXPLOSION")
            score += 3

            reasons.append(
                f"Large counterparty network: "
                f"{total_cp} unique counterparties."
            )

        # =====================================================
        # FINAL SCORE
        # =====================================================

        rule_score = min(score, 100)

        if not reasons:
            reasons = [
                "No significant behavioral anomaly detected."
            ]

        results.append(
            {
                "account_id": row["account_id"],
                "rule_score": rule_score,
                "triggered_rules": triggered,
                "reasons": reasons,
            }
        )

    return pd.DataFrame(results)


if __name__ == "__main__":

    from features import extract_features_from_db

    df = extract_features_from_db()

    out = evaluate_rules(df)

    print(
        out.sort_values(
            "rule_score",
            ascending=False
        )
        .head(15)
        .to_string(index=False)
    )

    print(
        f"\nTriggered accounts: "
        f"{(out.rule_score > 0).sum()} / {len(out)}"
    )