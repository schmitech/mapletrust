"""Canadian mortgage payment calculation (semi-annual compounding, per the
Interest Act convention for fixed-rate mortgages). Illustrative only."""

from decimal import ROUND_HALF_UP, Decimal

FREQUENCIES = {
    "monthly": 12,
    "semi_monthly": 24,
    "biweekly": 26,
    "weekly": 52,
    "accelerated_biweekly": 26,
    "accelerated_weekly": 52,
}


def _q(v: float) -> Decimal:
    return Decimal(str(v)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def minimum_down_payment(price: float) -> float:
    if price >= 1_500_000:
        return price * 0.20
    if price <= 500_000:
        return price * 0.05
    return 500_000 * 0.05 + (price - 500_000) * 0.10


def insurance_rate(down_ratio: float) -> float:
    if down_ratio >= 0.20:
        return 0.0
    if down_ratio >= 0.15:
        return 0.028
    if down_ratio >= 0.10:
        return 0.031
    return 0.04


def _periodic_payment(principal: float, annual_rate: float, periods_per_year: int, years: int) -> tuple[float, float]:
    r = (1 + annual_rate / 2) ** (2 / periods_per_year) - 1
    n = years * periods_per_year
    if r == 0:
        return principal / n, 0.0
    return principal * r / (1 - (1 + r) ** -n), r


def calculate(price: float, down_payment: float, annual_rate_pct: float, amortization_years: int, frequency: str) -> dict:
    errors = []
    min_down = minimum_down_payment(price)
    if down_payment < min_down - 0.005:
        errors.append(f"The minimum down payment for this price is ${min_down:,.2f}.")
    if down_payment >= price:
        errors.append("Down payment must be less than the purchase price.")
    down_ratio = down_payment / price
    if down_ratio < 0.20 and amortization_years > 30:
        errors.append("Insured mortgages (less than 20% down) are limited to a 30-year amortization.")
    if errors:
        return {"errors": errors}

    premium = (price - down_payment) * insurance_rate(down_ratio)
    principal = price - down_payment + premium
    rate = annual_rate_pct / 100
    periods = FREQUENCIES[frequency]
    if frequency.startswith("accelerated"):
        monthly, _ = _periodic_payment(principal, rate, 12, amortization_years)
        payment = monthly / (2 if frequency == "accelerated_biweekly" else 4)
        r = (1 + rate / 2) ** (2 / periods) - 1
    else:
        payment, r = _periodic_payment(principal, rate, periods, amortization_years)

    balance, total_paid, total_interest, schedule, period = principal, 0.0, 0.0, [], 0
    year_interest = year_principal = 0.0
    while balance > 0.005 and period < amortization_years * periods + periods:
        period += 1
        interest = balance * r
        pay = min(payment, balance + interest)
        balance -= pay - interest
        total_paid += pay
        total_interest += interest
        year_interest += interest
        year_principal += pay - interest
        if period % periods == 0 or balance <= 0.005:
            schedule.append({
                "year": (period - 1) // periods + 1,
                "principal_paid": _q(year_principal),
                "interest_paid": _q(year_interest),
                "ending_balance": _q(max(balance, 0)),
            })
            year_interest = year_principal = 0.0

    return {
        "errors": [],
        "mortgage_amount": _q(price - down_payment),
        "insurance_premium": _q(premium),
        "total_principal": _q(principal),
        "payment": _q(payment),
        "payments_per_year": periods,
        "total_interest": _q(total_interest),
        "total_cost": _q(total_paid),
        "payoff_years": round(period / periods, 1),
        "schedule": schedule,
    }
