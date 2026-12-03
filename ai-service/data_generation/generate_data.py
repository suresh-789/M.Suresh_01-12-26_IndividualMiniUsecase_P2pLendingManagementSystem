"""
Synthetic dataset generator for the P2P Lending AI service.

Generates internally consistent, reproducible synthetic data:
  - borrowers.csv
  - loan_applications.csv
  - repayments.csv
  - transactions.csv

All records are SYNTHETIC and must not be used to represent real credit risk.

Run:
    python data_generation/generate_data.py
"""

import os
import numpy as np
import pandas as pd

SEED = 42
N_BORROWERS = 20000
N_APPLICATIONS = 20000
N_TRANSACTIONS = 30000

DATASETS_DIR = os.path.join(os.path.dirname(__file__), "..", "datasets")
PLOTS_DIR = os.path.join(os.path.dirname(__file__), "..", "evaluation", "plots")
os.makedirs(DATASETS_DIR, exist_ok=True)
os.makedirs(PLOTS_DIR, exist_ok=True)


def emi(principal, annual_rate, months):
    """Standard reducing-balance EMI. Vectorised."""
    P = np.asarray(principal, dtype=float)
    R = np.asarray(annual_rate, dtype=float) / 12.0 / 100.0
    N = np.asarray(months, dtype=float)
    out = np.where(
        R == 0,
        P / N,
        (P * R * (1 + R) ** N) / ((1 + R) ** N - 1),
    )
    return out


def generate_borrowers(rng):
    n = N_BORROWERS
    employment_types = np.array(
        ["salaried", "self-employed", "business", "student", "unemployed"],
        dtype=object,
    )
    emp_p = [0.50, 0.22, 0.15, 0.08, 0.05]

    age = rng.integers(21, 65, n)
    employment_type = rng.choice(employment_types, n, p=emp_p)

    base_income = np.where(
        employment_type == "salaried", rng.normal(55000, 18000, n),
        np.where(
            employment_type == "self-employed", rng.normal(48000, 20000, n),
            np.where(
                employment_type == "business", rng.normal(70000, 30000, n),
                np.where(employment_type == "student", rng.normal(12000, 5000, n),
                         rng.normal(8000, 4000, n)),
            ),
        ),
    )
    monthly_income = np.clip(base_income, 5000, 500000).round(2)

    work_experience = np.clip(
        (age - 22) * rng.uniform(0.4, 0.9, n), 0, 40
    ).round(1)
    work_experience = np.where(employment_type == "student", 0, work_experience)

    other_income = np.clip(rng.normal(3000, 4000, n), 0, 60000).round(2)

    expense_ratio = np.clip(rng.normal(0.55, 0.12, n), 0.25, 0.95)
    monthly_expenses = (monthly_income * expense_ratio).round(2)

    existing_loans = rng.integers(0, 5, n)
    existing_emi = np.clip(
        existing_loans * rng.uniform(1500, 6000, n), 0, monthly_income * 0.5
    ).round(2)

    savings = np.clip(
        monthly_income * rng.uniform(0, 6, n) - existing_emi * rng.uniform(0, 3, n),
        0, 5000000,
    ).round(2)

    credit_history_length = np.clip(
        age - 22 - rng.integers(0, 5, n), 0, 40
    )

    return pd.DataFrame(
        {
            "borrower_id": [f"B{ i:06d}" for i in range(n)],
            "age": age,
            "employment_type": employment_type,
            "work_experience": work_experience,
            "monthly_income": monthly_income,
            "other_income": other_income,
            "monthly_expenses": monthly_expenses,
            "existing_loans": existing_loans,
            "existing_emi": existing_emi,
            "savings": savings,
            "credit_history_length": credit_history_length,
            "is_synthetic": True,
        }
    )


def generate_applications(rng, borrowers):
    n = N_APPLICATIONS
    borrower = borrowers.iloc[rng.integers(0, len(borrowers), n)].reset_index(drop=True)

    requested_amount = np.clip(
        borrower["monthly_income"] * rng.uniform(0.5, 8, n), 10000, 5000000
    ).round(2)
    interest_rate = np.clip(rng.normal(11, 2.5, n), 5, 20).round(2)
    tenure_months = rng.choice([6, 12, 18, 24, 36, 48, 60], n, p=[0.1, 0.25, 0.2, 0.2, 0.15, 0.07, 0.03])

    monthly_emi = emi(requested_amount, interest_rate, tenure_months).round(2)
    total_repayment = (monthly_emi * tenure_months).round(2)
    total_interest = (total_repayment - requested_amount).round(2)

    total_income = borrower["monthly_income"] + borrower["other_income"]
    loan_to_income_ratio = (requested_amount / total_income).round(4)
    debt_to_income_ratio = (
        (borrower["existing_emi"] + monthly_emi) / total_income
    ).round(4)

    # Latent default propensity (documented probabilistic rule, no label leakage).
    dti_c = np.clip(debt_to_income_ratio, 0, 3)
    lti_c = np.clip(loan_to_income_ratio, 0, 10)
    logit = (
        -5.0
        + 1.6 * dti_c
        + 0.7 * lti_c
        + 0.6 * (borrower["existing_loans"] >= 3).astype(float)
        - 0.7 * (borrower["employment_type"] == "salaried").astype(float)
        - 0.4 * (borrower["employment_type"] == "business").astype(float)
        + 0.6 * (borrower["employment_type"] == "unemployed").astype(float)
        - 0.8 * np.log1p(borrower["monthly_income"]) / 10
        + rng.normal(0, 0.5, n)
    )
    default_prob = 1 / (1 + np.exp(-logit))
    defaulted = (rng.random(n) < default_prob).astype(int)

    # Application status correlated with default propensity (documented rule).
    status = np.where(
        defaulted == 1,
        rng.choice(["APPROVED", "REJECTED"], n, p=[0.35, 0.65]),
        rng.choice(["APPROVED", "REJECTED"], n, p=[0.85, 0.15]),
    )

    return pd.DataFrame(
        {
            "loan_id": [f"L{i:06d}" for i in range(n)],
            "borrower_id": borrower["borrower_id"],
            "requested_amount": requested_amount,
            "interest_rate": interest_rate,
            "tenure_months": tenure_months,
            "monthly_emi": monthly_emi,
            "total_interest": total_interest,
            "total_repayment": total_repayment,
            "loan_to_income_ratio": loan_to_income_ratio,
            "debt_to_income_ratio": debt_to_dti(borrower, monthly_emi, total_income),
            "application_status": status,
            "defaulted": defaulted,
            "is_synthetic": True,
        }
    )


def debt_to_dti(borrower, monthly_emi, total_income):
    return ((borrower["existing_emi"] + monthly_emi) / total_income).round(4)


def generate_repayments(rng, applications):
    rows = []
    rid = 0
    for _, app in applications.iterrows():
        n = int(app["tenure_months"])
        defaulted = int(app["defaulted"])
        # Default-related pattern: stop paying after a random month.
        stop_at = rng.integers(1, n + 1) if defaulted else n + 1
        for k in range(1, n + 1):
            if k > stop_at:
                status = "MISSED"
                paid = 0.0
                days_late = rng.integers(30, 120)
                paid_date = None
            else:
                roll = rng.random()
                if defaulted and roll < 0.25:
                    status = "PARTIAL"
                    paid = round(app["monthly_emi"] * rng.uniform(0.3, 0.9), 2)
                    days_late = rng.integers(0, 45)
                    paid_date = pd.Timestamp("2025-01-01") + pd.Timedelta(days=int(30 * k + days_late))
                elif roll < 0.15:
                    status = "LATE"
                    paid = app["monthly_emi"]
                    days_late = rng.integers(1, 30)
                    paid_date = pd.Timestamp("2025-01-01") + pd.Timedelta(days=int(30 * k + days_late))
                else:
                    status = "PAID"
                    paid = app["monthly_emi"]
                    days_late = 0
                    paid_date = pd.Timestamp("2025-01-01") + pd.Timedelta(days=int(30 * k))
            rows.append(
                {
                    "repayment_id": f"R{rid:07d}",
                    "loan_id": app["loan_id"],
                    "borrower_id": app["borrower_id"],
                    "installment_number": k,
                    "due_date": pd.Timestamp("2025-01-01") + pd.Timedelta(days=int(30 * k)),
                    "paid_date": paid_date,
                    "emi_amount": app["monthly_emi"],
                    "paid_amount": paid,
                    "days_late": int(days_late),
                    "repayment_status": status,
                    "is_synthetic": True,
                }
            )
            rid += 1
    return pd.DataFrame(rows)


def generate_transactions(rng, borrowers):
    n = N_TRANSACTIONS
    borrower = borrowers.iloc[rng.integers(0, len(borrowers), n)].reset_index(drop=True)
    types = np.array(["credit", "debit", "emi", "investment", "refund"], dtype=object)
    ttype = rng.choice(types, n, p=[0.3, 0.3, 0.2, 0.12, 0.08])
    amount = np.where(
        ttype == "emi", borrower["existing_emi"],
        np.where(ttype == "investment", rng.uniform(5000, 100000, n),
                 rng.uniform(100, 50000, n)),
    ).round(2)
    amount = np.clip(amount, 0, 1000000)

    is_anomaly = (rng.random(n) < 0.03).astype(int)
    # Inject unusual magnitudes for anomalies.
    amount = np.where(is_anomaly == 1, amount * rng.uniform(5, 20, n), amount).round(2)

    freq = rng.choice(["one-time", "weekly", "monthly"], n, p=[0.5, 0.2, 0.3])
    status = rng.choice(["completed", "pending", "failed"], n, p=[0.9, 0.06, 0.04])
    date = pd.Timestamp("2025-01-01") + pd.to_timedelta(rng.integers(0, 365, n), unit="D")

    return pd.DataFrame(
        {
            "transaction_id": [f"T{i:06d}" for i in range(n)],
            "borrower_id": borrower["borrower_id"],
            "transaction_type": ttype,
            "amount": amount,
            "transaction_date": date,
            "transaction_frequency": freq,
            "transaction_status": status,
            "is_anomaly": is_anomaly,
            "is_synthetic": True,
        }
    )


def validate(borrowers, applications, repayments, transactions):
    report = []
    report.append(f"Borrowers: {len(borrowers)} rows, duplicates={borrowers['borrower_id'].duplicated().sum()}, nulls={int(borrowers.isnull().sum().sum())}")
    report.append(f"Applications: {len(applications)} rows, duplicates={applications['loan_id'].duplicated().sum()}, nulls={int(applications.isnull().sum().sum())}")
    report.append(f"Repayments: {len(repayments)} rows, duplicates={repayments['repayment_id'].duplicated().sum()}, nulls={int(repayments.isnull().sum().sum())}")
    report.append(f"Transactions: {len(transactions)} rows, duplicates={transactions['transaction_id'].duplicated().sum()}, nulls={int(transactions.isnull().sum().sum())}")
    orphan = (~applications["borrower_id"].isin(borrowers["borrower_id"])).sum()
    report.append(f"Orphan application borrower_ids: {orphan}")
    rep_orphan = (~repayments["loan_id"].isin(applications["loan_id"])).sum()
    report.append(f"Orphan repayment loan_ids: {rep_orphan}")
    neg = (applications["requested_amount"] <= 0).sum() + (borrowers["monthly_income"] < 0).sum()
    report.append(f"Non-positive amounts: {neg}")
    emi_check = emi(applications["requested_amount"], applications["interest_rate"], applications["tenure_months"])
    max_diff = float(np.max(np.abs(emi_check - applications["monthly_emi"])))
    report.append(f"Max EMI recompute diff: {max_diff:.4f}")
    report.append(f"Default class distribution: {applications['defaulted'].value_counts().to_dict()}")
    report.append(f"Anomaly distribution: {transactions['is_anomaly'].value_counts().to_dict()}")
    return "\n".join(report)


def make_plots(borrowers, applications, repayments, transactions):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import seaborn as sns

    sns.set_theme(style="whitegrid")

    def save(fig, name):
        fig.tight_layout()
        fig.savefig(os.path.join(PLOTS_DIR, name), dpi=120)
        plt.close(fig)

    specs = [
        ("income_distribution.png", borrowers["monthly_income"], "hist", "Monthly Income"),
        ("loan_amount_distribution.png", applications["requested_amount"], "hist", "Requested Amount"),
        ("dti_distribution.png", applications["debt_to_income_ratio"], "hist", "Debt-to-Income Ratio"),
        ("employment_type_distribution.png", borrowers["employment_type"], "count", "Employment Type"),
        ("default_class_distribution.png", applications["defaulted"], "count", "Defaulted"),
        ("repayment_delay_distribution.png", repayments["days_late"], "hist", "Days Late"),
        ("transaction_anomaly_distribution.png", transactions["is_anomaly"], "count", "Is Anomaly"),
    ]
    for name, series, kind, title in specs:
        fig, ax = plt.subplots()
        if kind == "hist":
            sns.histplot(series, bins=50, kde=True, ax=ax)
        else:
            sns.countplot(x=series, ax=ax)
        ax.set_title(title)
        save(fig, name)


def main():
    rng = np.random.default_rng(SEED)

    borrowers = generate_borrowers(rng)
    applications = generate_applications(rng, borrowers)
    repayments = generate_repayments(rng, applications)
    transactions = generate_transactions(rng, borrowers)

    borrowers.to_csv(os.path.join(DATASETS_DIR, "borrowers.csv"), index=False)
    applications.to_csv(os.path.join(DATASETS_DIR, "loan_applications.csv"), index=False)
    repayments.to_csv(os.path.join(DATASETS_DIR, "repayments.csv"), index=False)
    transactions.to_csv(os.path.join(DATASETS_DIR, "transactions.csv"), index=False)

    print("=== VALIDATION ===")
    print(validate(borrowers, applications, repayments, transactions))

    make_plots(borrowers, applications, repayments, transactions)
    print("=== DONE ===")
    print(f"Datasets written to {os.path.abspath(DATASETS_DIR)}")
    print(f"Plots written to {os.path.abspath(PLOTS_DIR)}")


if __name__ == "__main__":
    main()