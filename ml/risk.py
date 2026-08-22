"""
MuleGuard composite risk scoring.

Combines:
    - Isolation Forest anomaly score
    - Behavioral rule score
    - Transaction graph score

Final score is a composite risk score from 0-100.
It is NOT a probability of fraud.
"""

import pandas as pd


# Initial demo weights.
# These can be tuned later after proper validation.
WEIGHTS = {
    "ml": 0.80,
    "rule": 0.15,
    "graph": 0.05,
}
def classify_risk(score):
    """Convert final 0-100 score into a risk level."""

    if score >= 75:
        return "HIGH"

    if score >= 50:
        return "MEDIUM"

    return "LOW"


def combine_scores(ml_scores, rule_scores, graph_scores):
    """
    Combine ML, rule and graph scores.

    Returns one row per account.
    """

    # ---------------------------------------------------------
    # 1. Merge ML + behavioral rules
    # ---------------------------------------------------------

    df = ml_scores.merge(
        rule_scores,
        on="account_id",
        how="left"
    )

    # ---------------------------------------------------------
    # 2. Add graph intelligence
    # ---------------------------------------------------------

    df = df.merge(
        graph_scores,
        on="account_id",
        how="left"
    )

    # ---------------------------------------------------------
    # 3. Handle missing scores
    # ---------------------------------------------------------

    df["ml_score"] = df["ml_score"].fillna(0)
    df["rule_score"] = df["rule_score"].fillna(0)
    df["graph_score"] = df["graph_score"].fillna(0)

    # ---------------------------------------------------------
    # 4. Weighted final risk score
    # ---------------------------------------------------------

    df["final_score"] = (
        df["ml_score"] * WEIGHTS["ml"]
        + df["rule_score"] * WEIGHTS["rule"]
        + df["graph_score"] * WEIGHTS["graph"]
    )

    # Keep within 0-100
    df["final_score"] = df["final_score"].clip(0, 100)

    # ---------------------------------------------------------
    # 5. Risk classification
    # ---------------------------------------------------------

    df["risk_level"] = df["final_score"].apply(classify_risk)

    # ---------------------------------------------------------
    # 6. Build explainable reasons
    # ---------------------------------------------------------

    def build_reasons(row):

        reasons = []

        # ML explanation
        if row["ml_score"] >= 75:
            reasons.append(
                f"High ML anomaly score: "
                f"{row['ml_score']:.1f}/100."
            )

        elif row["ml_score"] >= 50:
            reasons.append(
                f"Moderate ML anomaly score: "
                f"{row['ml_score']:.1f}/100."
            )

        # Rule explanations
        rule_reasons = row.get("reasons", [])

        if isinstance(rule_reasons, list):
            reasons.extend(rule_reasons)

        # Graph explanations
        graph_reasons = row.get("graph_reasons", [])

        if isinstance(graph_reasons, list):
            reasons.extend(graph_reasons)

        # Fallback
        if not reasons:
            reasons.append(
                "No significant anomaly detected across "
                "ML, behavioral, or graph signals."
            )

        return reasons

    df["reasons"] = df.apply(build_reasons, axis=1)

    # ---------------------------------------------------------
    # 7. Round scores
    # ---------------------------------------------------------

    df["ml_score"] = df["ml_score"].round(2)
    df["rule_score"] = df["rule_score"].round(2)
    df["graph_score"] = df["graph_score"].round(2)
    df["final_score"] = df["final_score"].round(2)

    # ---------------------------------------------------------
    # 8. Return required columns
    # ---------------------------------------------------------

    return df[
        [
            "account_id",
            "ml_score",
            "rule_score",
            "graph_score",
            "final_score",
            "risk_level",
            "reasons",
        ]
    ]


if __name__ == "__main__":

    print("MuleGuard risk module loaded successfully.")
    print("Weights:", WEIGHTS)